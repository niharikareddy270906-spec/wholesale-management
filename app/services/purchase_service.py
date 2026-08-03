from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation

from app.extensions import db
from app.models import (
    Product,
    Purchase,
    PurchaseItem,
    PaymentStatus,
    StockMovement,
    MovementType,
    ReferenceType,
)


class PurchaseError(Exception):
    """Raised for any validation failure while building a purchase.

    The caller (route) catches this and returns a 400 with the message.
    Raising before any DB mutation means we never need a partial rollback
    for these — but see the transactional commit path below for the case
    where something fails after items have started being processed.
    """


def _to_decimal(value, field_name):
    try:
        return Decimal(str(value))
    except (InvalidOperation, TypeError):
        raise PurchaseError(f"Invalid numeric value for '{field_name}'")


def _compute_payment_status(total_amount: Decimal, paid_amount: Decimal) -> str:
    if paid_amount <= 0:
        return PaymentStatus.UNPAID
    if paid_amount >= total_amount:
        return PaymentStatus.PAID
    return PaymentStatus.PARTIAL


def create_purchase(data: dict, user_id: int) -> Purchase:
    """Create a purchase with its line items inside a single DB transaction.

    On success: increases stock for every product involved and writes a
    matching stock_movements row for each. On any failure, the whole
    transaction is rolled back and nothing is persisted or half-applied.
    """
    items_data = data.get("items")
    if not items_data or not isinstance(items_data, list):
        raise PurchaseError("At least one purchase item is required")

    supplier_id = data.get("supplier_id")
    if not supplier_id:
        raise PurchaseError("supplier_id is required")

    discount = _to_decimal(data.get("discount", 0), "discount")
    tax = _to_decimal(data.get("tax", 0), "tax")
    paid_amount = _to_decimal(data.get("paid_amount", 0), "paid_amount")

    # ---- Validate every item up-front before mutating anything ----
    resolved_items = []
    subtotal = Decimal("0")

    for raw_item in items_data:
        product_id = raw_item.get("product_id")
        quantity = raw_item.get("quantity")
        purchase_price = raw_item.get("purchase_price")

        if not product_id or not quantity or purchase_price is None:
            raise PurchaseError("Each item requires product_id, quantity, and purchase_price")

        try:
            quantity = int(quantity)
        except (TypeError, ValueError):
            raise PurchaseError("Item quantity must be an integer")

        if quantity <= 0:
            raise PurchaseError("Item quantity must be greater than zero")

        purchase_price = _to_decimal(purchase_price, "purchase_price")

        product = Product.query.get(product_id)
        if not product:
            raise PurchaseError(f"Product with id {product_id} not found")

        total_price = purchase_price * quantity
        subtotal += total_price

        resolved_items.append(
            {
                "product": product,
                "quantity": quantity,
                "purchase_price": purchase_price,
                "total_price": total_price,
            }
        )

    total_amount = subtotal - discount + tax
    if total_amount < 0:
        raise PurchaseError("Total amount cannot be negative")

    due_amount = total_amount - paid_amount
    payment_status = _compute_payment_status(total_amount, paid_amount)

    try:
        purchase = Purchase(
            invoice_number="PENDING",  # replaced below once we have an id
            supplier_id=supplier_id,
            subtotal=subtotal,
            discount=discount,
            tax=tax,
            total_amount=total_amount,
            paid_amount=paid_amount,
            due_amount=due_amount,
            payment_status=payment_status,
            purchase_date=datetime.now(timezone.utc),
            created_by=user_id,
        )
        db.session.add(purchase)
        db.session.flush()  # assigns purchase.id without committing

        purchase.invoice_number = f"PUR-{datetime.now():%Y%m}-{purchase.id:05d}"

        for item in resolved_items:
            product = item["product"]
            previous_stock = product.stock_quantity
            new_stock = previous_stock + item["quantity"]

            db.session.add(
                PurchaseItem(
                    purchase_id=purchase.id,
                    product_id=product.id,
                    quantity=item["quantity"],
                    purchase_price=item["purchase_price"],
                    total_price=item["total_price"],
                )
            )

            product.stock_quantity = new_stock

            db.session.add(
                StockMovement(
                    product_id=product.id,
                    movement_type=MovementType.PURCHASE_IN,
                    quantity=item["quantity"],
                    previous_stock=previous_stock,
                    new_stock=new_stock,
                    reference_type=ReferenceType.PURCHASE,
                    reference_id=purchase.id,
                    user_id=user_id,
                )
            )

        db.session.commit()
        return purchase

    except Exception:
        db.session.rollback()
        raise

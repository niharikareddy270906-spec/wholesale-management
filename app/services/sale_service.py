from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation

from app.extensions import db
from app.models import (
    Product,
    Sale,
    SaleItem,
    PaymentStatus,
    PaymentMethod,
    StockMovement,
    MovementType,
    ReferenceType,
)


class SaleError(Exception):
    """Raised for any validation failure while building a sale, including
    insufficient stock. The caller (route) catches this and returns a 400."""


def _to_decimal(value, field_name):
    try:
        return Decimal(str(value))
    except (InvalidOperation, TypeError):
        raise SaleError(f"Invalid numeric value for '{field_name}'")


def _compute_payment_status(total_amount: Decimal, paid_amount: Decimal) -> str:
    if paid_amount <= 0:
        return PaymentStatus.UNPAID
    if paid_amount >= total_amount:
        return PaymentStatus.PAID
    return PaymentStatus.PARTIAL


def create_sale(data: dict, user_id: int) -> Sale:
    """Create a sale with its line items inside a single DB transaction.

    Stock sufficiency is validated for every item BEFORE any stock is
    decremented, so a sale either completes in full or makes no change
    at all — never a partial stock deduction.
    """
    items_data = data.get("items")
    if not items_data or not isinstance(items_data, list):
        raise SaleError("At least one sale item is required")

    discount = _to_decimal(data.get("discount", 0), "discount")
    tax = _to_decimal(data.get("tax", 0), "tax")
    paid_amount = _to_decimal(data.get("paid_amount", 0), "paid_amount")
    payment_method = data.get("payment_method", PaymentMethod.CASH)

    if payment_method not in PaymentMethod.ALL:
        raise SaleError(f"Invalid payment_method. Must be one of: {', '.join(PaymentMethod.ALL)}")

    customer_id = data.get("customer_id")  # optional — None means walk-in

    # ---- Validate every item AND stock sufficiency up-front ----
    resolved_items = []
    subtotal = Decimal("0")

    for raw_item in items_data:
        product_id = raw_item.get("product_id")
        quantity = raw_item.get("quantity")
        selling_price = raw_item.get("selling_price")

        if not product_id or not quantity:
            raise SaleError("Each item requires product_id and quantity")

        try:
            quantity = int(quantity)
        except (TypeError, ValueError):
            raise SaleError("Item quantity must be an integer")

        if quantity <= 0:
            raise SaleError("Item quantity must be greater than zero")

        product = Product.query.get(product_id)
        if not product:
            raise SaleError(f"Product with id {product_id} not found")

        if product.stock_quantity < quantity:
            raise SaleError(
                f"Insufficient stock for '{product.name}': "
                f"available {product.stock_quantity}, requested {quantity}"
            )

        # Default to the product's own selling price if none was supplied.
        unit_price = (
            _to_decimal(selling_price, "selling_price")
            if selling_price is not None
            else Decimal(str(product.selling_price))
        )
        total_price = unit_price * quantity
        subtotal += total_price

        resolved_items.append(
            {
                "product": product,
                "quantity": quantity,
                "selling_price": unit_price,
                "total_price": total_price,
            }
        )

    total_amount = subtotal - discount + tax
    if total_amount < 0:
        raise SaleError("Total amount cannot be negative")

    due_amount = total_amount - paid_amount
    payment_status = _compute_payment_status(total_amount, paid_amount)

    try:
        sale = Sale(
            invoice_number="PENDING",
            customer_id=customer_id,
            subtotal=subtotal,
            discount=discount,
            tax=tax,
            total_amount=total_amount,
            paid_amount=paid_amount,
            due_amount=due_amount,
            payment_method=payment_method,
            payment_status=payment_status,
            sale_date=datetime.now(timezone.utc),
            created_by=user_id,
        )
        db.session.add(sale)
        db.session.flush()

        sale.invoice_number = f"INV-{datetime.now():%Y%m}-{sale.id:05d}"

        for item in resolved_items:
            product = item["product"]
            previous_stock = product.stock_quantity
            new_stock = previous_stock - item["quantity"]

            db.session.add(
                SaleItem(
                    sale_id=sale.id,
                    product_id=product.id,
                    quantity=item["quantity"],
                    selling_price=item["selling_price"],
                    total_price=item["total_price"],
                )
            )

            product.stock_quantity = new_stock

            db.session.add(
                StockMovement(
                    product_id=product.id,
                    movement_type=MovementType.SALE_OUT,
                    quantity=item["quantity"],
                    previous_stock=previous_stock,
                    new_stock=new_stock,
                    reference_type=ReferenceType.SALE,
                    reference_id=sale.id,
                    user_id=user_id,
                )
            )

        db.session.commit()
        return sale

    except Exception:
        db.session.rollback()
        raise

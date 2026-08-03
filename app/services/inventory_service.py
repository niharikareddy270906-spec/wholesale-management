from app.extensions import db
from app.models import Product, StockMovement, MovementType, ReferenceType


class InventoryError(Exception):
    """Raised for any validation failure while adjusting stock."""


def adjust_stock(data: dict, user_id: int) -> dict:
    """Manually adjust a product's stock (e.g. stock take correction, damage,
    theft, found stock). Writes a stock_movements row so the change is
    always auditable, inside a single DB transaction.
    """
    product_id = data.get("product_id")
    quantity = data.get("quantity")
    direction = (data.get("direction") or "").strip().lower()  # "in" | "out"

    if not product_id:
        raise InventoryError("product_id is required")

    if direction not in ("in", "out"):
        raise InventoryError("direction must be 'in' or 'out'")

    try:
        quantity = int(quantity)
    except (TypeError, ValueError):
        raise InventoryError("quantity must be an integer")

    if quantity <= 0:
        raise InventoryError("quantity must be greater than zero")

    product = Product.query.get(product_id)
    if not product:
        raise InventoryError(f"Product with id {product_id} not found")

    previous_stock = product.stock_quantity

    if direction == "in":
        new_stock = previous_stock + quantity
        movement_type = MovementType.ADJUSTMENT_IN
    else:
        if previous_stock < quantity:
            raise InventoryError(
                f"Cannot remove {quantity} units — only {previous_stock} in stock"
            )
        new_stock = previous_stock - quantity
        movement_type = MovementType.ADJUSTMENT_OUT

    try:
        product.stock_quantity = new_stock

        movement = StockMovement(
            product_id=product.id,
            movement_type=movement_type,
            quantity=quantity,
            previous_stock=previous_stock,
            new_stock=new_stock,
            reference_type=ReferenceType.ADJUSTMENT,
            reference_id=None,
            user_id=user_id,
        )
        db.session.add(movement)
        db.session.commit()

        return {"product": product, "movement": movement}

    except Exception:
        db.session.rollback()
        raise

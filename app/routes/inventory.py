from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity

from app.models import Product, StockMovement, UserRole
from app.services.inventory_service import adjust_stock, InventoryError
from app.utils import roles_required

inventory_bp = Blueprint("inventory", __name__, url_prefix="/api/inventory")

INVENTORY_ROLES = (UserRole.ADMIN, UserRole.MANAGER, UserRole.INVENTORY_STAFF)


@inventory_bp.route("", methods=["GET"])
@roles_required(*INVENTORY_ROLES)
def current_stock():
    """Full current-stock view, optionally filtered to a stock band."""
    stock_status = request.args.get("stock_status", "").strip().lower()

    query = Product.query
    if stock_status == "low":
        query = query.filter(Product.stock_quantity <= Product.minimum_stock_level, Product.stock_quantity > 0)
    elif stock_status == "out":
        query = query.filter(Product.stock_quantity <= 0)

    products = query.order_by(Product.name.asc()).all()
    return jsonify({"products": [p.to_dict() for p in products]}), 200


@inventory_bp.route("/low-stock", methods=["GET"])
@roles_required(*INVENTORY_ROLES)
def low_stock():
    products = (
        Product.query.filter(
            Product.stock_quantity <= Product.minimum_stock_level, Product.stock_quantity > 0
        )
        .order_by(Product.stock_quantity.asc())
        .all()
    )
    return jsonify({"products": [p.to_dict() for p in products]}), 200


@inventory_bp.route("/out-of-stock", methods=["GET"])
@roles_required(*INVENTORY_ROLES)
def out_of_stock():
    products = Product.query.filter(Product.stock_quantity <= 0).order_by(Product.name.asc()).all()
    return jsonify({"products": [p.to_dict() for p in products]}), 200


@inventory_bp.route("/valuation", methods=["GET"])
@roles_required(*INVENTORY_ROLES)
def inventory_valuation():
    """Total inventory value at both cost (purchase price) and retail
    (selling price), plus a per-product breakdown.
    """
    products = Product.query.filter(Product.status == "active").all()

    breakdown = []
    total_cost_value = 0.0
    total_retail_value = 0.0

    for p in products:
        cost_value = float(p.purchase_price) * p.stock_quantity
        retail_value = float(p.selling_price) * p.stock_quantity
        total_cost_value += cost_value
        total_retail_value += retail_value
        breakdown.append(
            {
                "product_id": p.id,
                "name": p.name,
                "sku": p.sku,
                "stock_quantity": p.stock_quantity,
                "cost_value": round(cost_value, 2),
                "retail_value": round(retail_value, 2),
            }
        )

    return (
        jsonify(
            {
                "total_cost_value": round(total_cost_value, 2),
                "total_retail_value": round(total_retail_value, 2),
                "potential_profit": round(total_retail_value - total_cost_value, 2),
                "products": breakdown,
            }
        ),
        200,
    )


@inventory_bp.route("/movements", methods=["GET"])
@roles_required(*INVENTORY_ROLES)
def stock_movements():
    product_id = request.args.get("product_id", type=int)
    movement_type = request.args.get("movement_type", "").strip().lower()
    page = request.args.get("page", default=1, type=int)
    per_page = min(request.args.get("per_page", default=30, type=int), 100)

    query = StockMovement.query
    if product_id:
        query = query.filter(StockMovement.product_id == product_id)
    if movement_type:
        query = query.filter(StockMovement.movement_type == movement_type)

    query = query.order_by(StockMovement.created_at.desc())
    pagination = query.paginate(page=page, per_page=per_page, error_out=False)

    return (
        jsonify(
            {
                "movements": [m.to_dict() for m in pagination.items],
                "pagination": {
                    "page": pagination.page,
                    "per_page": pagination.per_page,
                    "total_items": pagination.total,
                    "total_pages": pagination.pages,
                },
            }
        ),
        200,
    )


@inventory_bp.route("/adjust", methods=["POST"])
@roles_required(*INVENTORY_ROLES)
def adjust():
    data = request.get_json(silent=True) or {}
    user_id = int(get_jwt_identity())

    try:
        result = adjust_stock(data, user_id)
    except InventoryError as e:
        return jsonify({"error": str(e)}), 400
    except Exception:
        return jsonify({"error": "Failed to adjust stock due to a server error"}), 500

    return (
        jsonify(
            {
                "message": "Stock adjusted",
                "product": result["product"].to_dict(),
                "movement": result["movement"].to_dict(),
            }
        ),
        200,
    )

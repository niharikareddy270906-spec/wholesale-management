from flask import Blueprint, jsonify, request
from flask_jwt_extended import jwt_required
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models import Product, ProductStatus, Category, UserRole
from app.utils import roles_required, missing_fields

products_bp = Blueprint("products", __name__, url_prefix="/api/products")

SORTABLE_FIELDS = {
    "name": Product.name,
    "sku": Product.sku,
    "selling_price": Product.selling_price,
    "stock_quantity": Product.stock_quantity,
    "created_at": Product.created_at,
}


@products_bp.route("", methods=["GET"])
@jwt_required()
def list_products():
    search = request.args.get("q", "").strip()
    category_id = request.args.get("category_id", type=int)
    stock_status = request.args.get("stock_status", "").strip().lower()  # low | out | in_stock
    status = request.args.get("status", "").strip().lower()
    sort_by = request.args.get("sort_by", "name").strip().lower()
    sort_dir = request.args.get("sort_dir", "asc").strip().lower()
    page = request.args.get("page", default=1, type=int)
    per_page = request.args.get("per_page", default=20, type=int)

    query = Product.query

    if search:
        like = f"%{search}%"
        query = query.filter(
            db.or_(
                Product.name.ilike(like),
                Product.sku.ilike(like),
                Product.barcode.ilike(like),
            )
        )

    if category_id:
        query = query.filter(Product.category_id == category_id)

    if status in ProductStatus.ALL:
        query = query.filter(Product.status == status)

    if stock_status == "low":
        query = query.filter(Product.stock_quantity <= Product.minimum_stock_level, Product.stock_quantity > 0)
    elif stock_status == "out":
        query = query.filter(Product.stock_quantity <= 0)
    elif stock_status == "in_stock":
        query = query.filter(Product.stock_quantity > Product.minimum_stock_level)

    sort_column = SORTABLE_FIELDS.get(sort_by, Product.name)
    if sort_dir == "desc":
        sort_column = sort_column.desc()
    query = query.order_by(sort_column)

    per_page = max(1, min(per_page, 100))
    pagination = query.paginate(page=page, per_page=per_page, error_out=False)

    return (
        jsonify(
            {
                "products": [p.to_dict() for p in pagination.items],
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


@products_bp.route("/<int:product_id>", methods=["GET"])
@jwt_required()
def get_product(product_id):
    product = Product.query.get(product_id)
    if not product:
        return jsonify({"error": "Product not found"}), 404
    return jsonify({"product": product.to_dict()}), 200


@products_bp.route("", methods=["POST"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER)
def create_product():
    data = request.get_json(silent=True) or {}

    required = ["name", "sku", "selling_price"]
    missing = missing_fields(data, required)
    if missing:
        return jsonify({"error": f"Missing required fields: {', '.join(missing)}"}), 400

    sku = data["sku"].strip()
    if Product.query.filter_by(sku=sku).first():
        return jsonify({"error": "A product with this SKU already exists"}), 409

    barcode = data.get("barcode", "").strip() or None
    if barcode and Product.query.filter_by(barcode=barcode).first():
        return jsonify({"error": "A product with this barcode already exists"}), 409

    category_id = data.get("category_id")
    if category_id and not Category.query.get(category_id):
        return jsonify({"error": "Invalid category_id"}), 400

    try:
        product = Product(
            name=data["name"].strip(),
            sku=sku,
            barcode=barcode,
            category_id=category_id,
            description=data.get("description", ""),
            purchase_price=data.get("purchase_price", 0),
            wholesale_price=data.get("wholesale_price", 0),
            selling_price=data["selling_price"],
            stock_quantity=data.get("stock_quantity", 0),
            minimum_stock_level=data.get("minimum_stock_level", 0),
            unit=data.get("unit", "pcs"),
            image=data.get("image"),
            status=data.get("status", ProductStatus.ACTIVE),
        )
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid numeric value supplied"}), 400

    db.session.add(product)
    db.session.commit()

    return jsonify({"message": "Product created", "product": product.to_dict()}), 201


@products_bp.route("/<int:product_id>", methods=["PUT"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER)
def update_product(product_id):
    product = Product.query.get(product_id)
    if not product:
        return jsonify({"error": "Product not found"}), 404

    data = request.get_json(silent=True) or {}

    if "sku" in data:
        sku = data["sku"].strip()
        duplicate = Product.query.filter(Product.sku == sku, Product.id != product_id).first()
        if duplicate:
            return jsonify({"error": "A product with this SKU already exists"}), 409
        product.sku = sku

    if "barcode" in data:
        barcode = (data["barcode"] or "").strip() or None
        if barcode:
            duplicate = Product.query.filter(
                Product.barcode == barcode, Product.id != product_id
            ).first()
            if duplicate:
                return jsonify({"error": "A product with this barcode already exists"}), 409
        product.barcode = barcode

    if "category_id" in data:
        category_id = data["category_id"]
        if category_id and not Category.query.get(category_id):
            return jsonify({"error": "Invalid category_id"}), 400
        product.category_id = category_id

    simple_fields = [
        "name",
        "description",
        "purchase_price",
        "wholesale_price",
        "selling_price",
        "stock_quantity",
        "minimum_stock_level",
        "unit",
        "image",
    ]
    for field in simple_fields:
        if field in data:
            setattr(product, field, data[field])

    if "status" in data:
        if data["status"] not in ProductStatus.ALL:
            return jsonify({"error": "Invalid status"}), 400
        product.status = data["status"]

    try:
        db.session.commit()
    except (TypeError, ValueError):
        db.session.rollback()
        return jsonify({"error": "Invalid numeric value supplied"}), 400

    return jsonify({"message": "Product updated", "product": product.to_dict()}), 200


@products_bp.route("/<int:product_id>", methods=["DELETE"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER)
def delete_product(product_id):
    product = Product.query.get(product_id)
    if not product:
        return jsonify({"error": "Product not found"}), 404

    try:
        db.session.delete(product)
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return (
            jsonify(
                {
                    "error": "Cannot delete this product because it has related "
                    "purchase, sale, or stock records. Deactivate it instead."
                }
            ),
            409,
        )

    return jsonify({"message": "Product deleted"}), 200

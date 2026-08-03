from flask import Blueprint, jsonify, request
from flask_jwt_extended import jwt_required
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models import Customer, UserRole
from app.utils import roles_required, missing_fields

customers_bp = Blueprint("customers", __name__, url_prefix="/api/customers")


@customers_bp.route("", methods=["GET"])
@jwt_required()
def list_customers():
    search = request.args.get("q", "").strip()

    query = Customer.query
    if search:
        like = f"%{search}%"
        query = query.filter(
            db.or_(Customer.name.ilike(like), Customer.phone.ilike(like), Customer.email.ilike(like))
        )

    customers = query.order_by(Customer.name.asc()).all()
    return jsonify({"customers": [c.to_dict() for c in customers]}), 200


@customers_bp.route("/<int:customer_id>", methods=["GET"])
@jwt_required()
def get_customer(customer_id):
    customer = Customer.query.get(customer_id)
    if not customer:
        return jsonify({"error": "Customer not found"}), 404
    return jsonify({"customer": customer.to_dict()}), 200


@customers_bp.route("", methods=["POST"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER, UserRole.SALES_STAFF)
def create_customer():
    data = request.get_json(silent=True) or {}

    missing = missing_fields(data, ["name"])
    if missing:
        return jsonify({"error": f"Missing required fields: {', '.join(missing)}"}), 400

    customer = Customer(
        name=data["name"].strip(),
        phone=data.get("phone", "").strip() or None,
        email=data.get("email", "").strip() or None,
        address=data.get("address", "").strip() or None,
        gst_number=data.get("gst_number", "").strip() or None,
        opening_balance=data.get("opening_balance", 0),
    )
    db.session.add(customer)
    db.session.commit()

    return jsonify({"message": "Customer created", "customer": customer.to_dict()}), 201


@customers_bp.route("/<int:customer_id>", methods=["PUT"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER, UserRole.SALES_STAFF)
def update_customer(customer_id):
    customer = Customer.query.get(customer_id)
    if not customer:
        return jsonify({"error": "Customer not found"}), 404

    data = request.get_json(silent=True) or {}

    if "name" in data:
        name = data["name"].strip()
        if not name:
            return jsonify({"error": "Customer name cannot be empty"}), 400
        customer.name = name

    for field in ["phone", "email", "address", "gst_number"]:
        if field in data:
            value = data[field]
            setattr(customer, field, (value or "").strip() or None if isinstance(value, str) else value)

    if "opening_balance" in data:
        customer.opening_balance = data["opening_balance"]

    db.session.commit()
    return jsonify({"message": "Customer updated", "customer": customer.to_dict()}), 200


@customers_bp.route("/<int:customer_id>", methods=["DELETE"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER)
def delete_customer(customer_id):
    customer = Customer.query.get(customer_id)
    if not customer:
        return jsonify({"error": "Customer not found"}), 404

    try:
        db.session.delete(customer)
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return (
            jsonify({"error": "Cannot delete this customer because it has related sale records"}),
            409,
        )

    return jsonify({"message": "Customer deleted"}), 200

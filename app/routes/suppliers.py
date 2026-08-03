from flask import Blueprint, jsonify, request
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models import Supplier, UserRole
from app.utils import roles_required, missing_fields

suppliers_bp = Blueprint("suppliers", __name__, url_prefix="/api/suppliers")


@suppliers_bp.route("", methods=["GET"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER)
def list_suppliers():
    search = request.args.get("q", "").strip()

    query = Supplier.query
    if search:
        like = f"%{search}%"
        query = query.filter(
            db.or_(Supplier.name.ilike(like), Supplier.company_name.ilike(like), Supplier.phone.ilike(like))
        )

    suppliers = query.order_by(Supplier.name.asc()).all()
    return jsonify({"suppliers": [s.to_dict() for s in suppliers]}), 200


@suppliers_bp.route("/<int:supplier_id>", methods=["GET"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER)
def get_supplier(supplier_id):
    supplier = Supplier.query.get(supplier_id)
    if not supplier:
        return jsonify({"error": "Supplier not found"}), 404
    return jsonify({"supplier": supplier.to_dict()}), 200


@suppliers_bp.route("", methods=["POST"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER)
def create_supplier():
    data = request.get_json(silent=True) or {}

    missing = missing_fields(data, ["name"])
    if missing:
        return jsonify({"error": f"Missing required fields: {', '.join(missing)}"}), 400

    supplier = Supplier(
        name=data["name"].strip(),
        company_name=data.get("company_name", "").strip() or None,
        phone=data.get("phone", "").strip() or None,
        email=data.get("email", "").strip() or None,
        address=data.get("address", "").strip() or None,
        gst_number=data.get("gst_number", "").strip() or None,
        opening_balance=data.get("opening_balance", 0),
    )
    db.session.add(supplier)
    db.session.commit()

    return jsonify({"message": "Supplier created", "supplier": supplier.to_dict()}), 201


@suppliers_bp.route("/<int:supplier_id>", methods=["PUT"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER)
def update_supplier(supplier_id):
    supplier = Supplier.query.get(supplier_id)
    if not supplier:
        return jsonify({"error": "Supplier not found"}), 404

    data = request.get_json(silent=True) or {}

    if "name" in data:
        name = data["name"].strip()
        if not name:
            return jsonify({"error": "Supplier name cannot be empty"}), 400
        supplier.name = name

    for field in ["company_name", "phone", "email", "address", "gst_number"]:
        if field in data:
            value = data[field]
            setattr(supplier, field, (value or "").strip() or None if isinstance(value, str) else value)

    if "opening_balance" in data:
        supplier.opening_balance = data["opening_balance"]

    db.session.commit()
    return jsonify({"message": "Supplier updated", "supplier": supplier.to_dict()}), 200


@suppliers_bp.route("/<int:supplier_id>", methods=["DELETE"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER)
def delete_supplier(supplier_id):
    supplier = Supplier.query.get(supplier_id)
    if not supplier:
        return jsonify({"error": "Supplier not found"}), 404

    try:
        db.session.delete(supplier)
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return (
            jsonify({"error": "Cannot delete this supplier because it has related purchase records"}),
            409,
        )

    return jsonify({"message": "Supplier deleted"}), 200

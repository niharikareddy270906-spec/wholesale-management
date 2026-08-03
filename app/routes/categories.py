from flask import Blueprint, jsonify, request
from flask_jwt_extended import jwt_required
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models import Category, UserRole
from app.utils import roles_required, missing_fields

categories_bp = Blueprint("categories", __name__, url_prefix="/api/categories")


@categories_bp.route("", methods=["GET"])
@jwt_required()
def list_categories():
    search = request.args.get("q", "").strip()

    query = Category.query
    if search:
        query = query.filter(Category.name.ilike(f"%{search}%"))

    categories = query.order_by(Category.name.asc()).all()
    return jsonify({"categories": [c.to_dict() for c in categories]}), 200


@categories_bp.route("/<int:category_id>", methods=["GET"])
@jwt_required()
def get_category(category_id):
    category = Category.query.get(category_id)
    if not category:
        return jsonify({"error": "Category not found"}), 404
    return jsonify({"category": category.to_dict()}), 200


@categories_bp.route("", methods=["POST"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER)
def create_category():
    data = request.get_json(silent=True) or {}

    missing = missing_fields(data, ["name"])
    if missing:
        return jsonify({"error": f"Missing required fields: {', '.join(missing)}"}), 400

    name = data["name"].strip()
    description = data.get("description", "")

    existing = Category.query.filter_by(name=name).first()
    if existing:
        return jsonify({"error": "A category with this name already exists"}), 409

    category = Category(name=name, description=description)
    db.session.add(category)
    db.session.commit()

    return jsonify({"message": "Category created", "category": category.to_dict()}), 201


@categories_bp.route("/<int:category_id>", methods=["PUT"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER)
def update_category(category_id):
    category = Category.query.get(category_id)
    if not category:
        return jsonify({"error": "Category not found"}), 404

    data = request.get_json(silent=True) or {}

    if "name" in data:
        name = data["name"].strip()
        if not name:
            return jsonify({"error": "Category name cannot be empty"}), 400
        duplicate = Category.query.filter(
            Category.name == name, Category.id != category_id
        ).first()
        if duplicate:
            return jsonify({"error": "A category with this name already exists"}), 409
        category.name = name

    if "description" in data:
        category.description = data["description"]

    db.session.commit()
    return jsonify({"message": "Category updated", "category": category.to_dict()}), 200


@categories_bp.route("/<int:category_id>", methods=["DELETE"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER)
def delete_category(category_id):
    category = Category.query.get(category_id)
    if not category:
        return jsonify({"error": "Category not found"}), 404

    try:
        db.session.delete(category)
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return (
            jsonify({"error": "Cannot delete this category due to related data"}),
            409,
        )

    return jsonify({"message": "Category deleted"}), 200

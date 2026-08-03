from datetime import datetime

from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity

from app.extensions import db
from app.models import Expense, UserRole
from app.utils import roles_required, missing_fields

expenses_bp = Blueprint("expenses", __name__, url_prefix="/api/expenses")


def _parse_date(value, field_name):
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except (TypeError, ValueError):
        raise ValueError(f"Invalid date for '{field_name}'. Use YYYY-MM-DD.")


@expenses_bp.route("", methods=["GET"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER)
def list_expenses():
    category = request.args.get("category", "").strip()
    date_from = request.args.get("date_from", "").strip()
    date_to = request.args.get("date_to", "").strip()
    page = request.args.get("page", default=1, type=int)
    per_page = min(request.args.get("per_page", default=30, type=int), 100)

    query = Expense.query

    if category:
        query = query.filter(Expense.category.ilike(f"%{category}%"))

    try:
        if date_from:
            query = query.filter(Expense.expense_date >= _parse_date(date_from, "date_from"))
        if date_to:
            query = query.filter(Expense.expense_date <= _parse_date(date_to, "date_to"))
    except ValueError as e:
        return jsonify({"error": str(e)}), 400

    query = query.order_by(Expense.expense_date.desc())
    pagination = query.paginate(page=page, per_page=per_page, error_out=False)

    total_amount = sum(float(e.amount) for e in query.all())

    return (
        jsonify(
            {
                "expenses": [e.to_dict() for e in pagination.items],
                "total_amount": round(total_amount, 2),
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


@expenses_bp.route("/<int:expense_id>", methods=["GET"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER)
def get_expense(expense_id):
    expense = Expense.query.get(expense_id)
    if not expense:
        return jsonify({"error": "Expense not found"}), 404
    return jsonify({"expense": expense.to_dict()}), 200


@expenses_bp.route("", methods=["POST"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER)
def create_expense():
    data = request.get_json(silent=True) or {}
    user_id = int(get_jwt_identity())

    missing = missing_fields(data, ["category", "amount", "expense_date"])
    if missing:
        return jsonify({"error": f"Missing required fields: {', '.join(missing)}"}), 400

    try:
        expense_date = _parse_date(data["expense_date"], "expense_date")
    except ValueError as e:
        return jsonify({"error": str(e)}), 400

    try:
        amount = float(data["amount"])
    except (TypeError, ValueError):
        return jsonify({"error": "amount must be a number"}), 400

    if amount <= 0:
        return jsonify({"error": "amount must be greater than zero"}), 400

    expense = Expense(
        category=data["category"].strip(),
        description=data.get("description", "").strip(),
        amount=amount,
        expense_date=expense_date,
        created_by=user_id,
    )
    db.session.add(expense)
    db.session.commit()

    return jsonify({"message": "Expense recorded", "expense": expense.to_dict()}), 201


@expenses_bp.route("/<int:expense_id>", methods=["PUT"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER)
def update_expense(expense_id):
    expense = Expense.query.get(expense_id)
    if not expense:
        return jsonify({"error": "Expense not found"}), 404

    data = request.get_json(silent=True) or {}

    if "category" in data:
        category = data["category"].strip()
        if not category:
            return jsonify({"error": "category cannot be empty"}), 400
        expense.category = category

    if "description" in data:
        expense.description = data["description"].strip()

    if "amount" in data:
        try:
            amount = float(data["amount"])
        except (TypeError, ValueError):
            return jsonify({"error": "amount must be a number"}), 400
        if amount <= 0:
            return jsonify({"error": "amount must be greater than zero"}), 400
        expense.amount = amount

    if "expense_date" in data:
        try:
            expense.expense_date = _parse_date(data["expense_date"], "expense_date")
        except ValueError as e:
            return jsonify({"error": str(e)}), 400

    db.session.commit()
    return jsonify({"message": "Expense updated", "expense": expense.to_dict()}), 200


@expenses_bp.route("/<int:expense_id>", methods=["DELETE"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER)
def delete_expense(expense_id):
    expense = Expense.query.get(expense_id)
    if not expense:
        return jsonify({"error": "Expense not found"}), 404

    db.session.delete(expense)
    db.session.commit()

    return jsonify({"message": "Expense deleted"}), 200

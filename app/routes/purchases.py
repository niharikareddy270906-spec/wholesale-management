from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity

from app.models import Purchase, PaymentStatus, UserRole, SupplierPayment
from app.services.purchase_service import create_purchase, PurchaseError
from app.services.payment_service import record_supplier_payment, PaymentError
from app.utils import roles_required

purchases_bp = Blueprint("purchases", __name__, url_prefix="/api/purchases")


@purchases_bp.route("", methods=["GET"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER)
def list_purchases():
    supplier_id = request.args.get("supplier_id", type=int)
    payment_status = request.args.get("payment_status", "").strip().lower()
    page = request.args.get("page", default=1, type=int)
    per_page = min(request.args.get("per_page", default=20, type=int), 100)

    query = Purchase.query

    if supplier_id:
        query = query.filter(Purchase.supplier_id == supplier_id)

    if payment_status in PaymentStatus.ALL:
        query = query.filter(Purchase.payment_status == payment_status)

    query = query.order_by(Purchase.purchase_date.desc())
    pagination = query.paginate(page=page, per_page=per_page, error_out=False)

    return (
        jsonify(
            {
                "purchases": [p.to_dict() for p in pagination.items],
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


@purchases_bp.route("/<int:purchase_id>", methods=["GET"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER)
def get_purchase(purchase_id):
    purchase = Purchase.query.get(purchase_id)
    if not purchase:
        return jsonify({"error": "Purchase not found"}), 404
    return jsonify({"purchase": purchase.to_dict(include_items=True)}), 200


@purchases_bp.route("", methods=["POST"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER)
def create_purchase_route():
    data = request.get_json(silent=True) or {}
    user_id = int(get_jwt_identity())

    try:
        purchase = create_purchase(data, user_id)
    except PurchaseError as e:
        return jsonify({"error": str(e)}), 400
    except Exception:
        return jsonify({"error": "Failed to create purchase due to a server error"}), 500

    return (
        jsonify({"message": "Purchase created", "purchase": purchase.to_dict(include_items=True)}),
        201,
    )


@purchases_bp.route("/<int:purchase_id>/payments", methods=["GET"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER)
def list_purchase_payments(purchase_id):
    purchase = Purchase.query.get(purchase_id)
    if not purchase:
        return jsonify({"error": "Purchase not found"}), 404

    payments = (
        SupplierPayment.query.filter_by(purchase_id=purchase_id)
        .order_by(SupplierPayment.payment_date.desc())
        .all()
    )
    return jsonify({"payments": [p.to_dict() for p in payments]}), 200


@purchases_bp.route("/<int:purchase_id>/payments", methods=["POST"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER)
def create_purchase_payment(purchase_id):
    data = request.get_json(silent=True) or {}

    try:
        payment = record_supplier_payment(purchase_id, data)
    except PaymentError as e:
        return jsonify({"error": str(e)}), 400
    except Exception:
        return jsonify({"error": "Failed to record payment due to a server error"}), 500

    purchase = Purchase.query.get(purchase_id)
    return (
        jsonify(
            {
                "message": "Payment recorded",
                "payment": payment.to_dict(),
                "purchase": purchase.to_dict(),
            }
        ),
        201,
    )

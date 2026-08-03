from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity

from app.models import Sale, PaymentStatus, UserRole, CustomerPayment
from app.services.sale_service import create_sale, SaleError
from app.services.payment_service import record_customer_payment, PaymentError
from app.utils import roles_required

sales_bp = Blueprint("sales", __name__, url_prefix="/api/sales")


@sales_bp.route("", methods=["GET"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER, UserRole.SALES_STAFF)
def list_sales():
    customer_id = request.args.get("customer_id", type=int)
    payment_status = request.args.get("payment_status", "").strip().lower()
    page = request.args.get("page", default=1, type=int)
    per_page = min(request.args.get("per_page", default=20, type=int), 100)

    query = Sale.query

    if customer_id:
        query = query.filter(Sale.customer_id == customer_id)

    if payment_status in PaymentStatus.ALL:
        query = query.filter(Sale.payment_status == payment_status)

    query = query.order_by(Sale.sale_date.desc())
    pagination = query.paginate(page=page, per_page=per_page, error_out=False)

    return (
        jsonify(
            {
                "sales": [s.to_dict() for s in pagination.items],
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


@sales_bp.route("/<int:sale_id>", methods=["GET"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER, UserRole.SALES_STAFF)
def get_sale(sale_id):
    sale = Sale.query.get(sale_id)
    if not sale:
        return jsonify({"error": "Sale not found"}), 404
    return jsonify({"sale": sale.to_dict(include_items=True)}), 200


@sales_bp.route("", methods=["POST"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER, UserRole.SALES_STAFF)
def create_sale_route():
    data = request.get_json(silent=True) or {}
    user_id = int(get_jwt_identity())

    try:
        sale = create_sale(data, user_id)
    except SaleError as e:
        return jsonify({"error": str(e)}), 400
    except Exception:
        return jsonify({"error": "Failed to create sale due to a server error"}), 500

    return (
        jsonify({"message": "Sale completed", "sale": sale.to_dict(include_items=True)}),
        201,
    )


@sales_bp.route("/<int:sale_id>/payments", methods=["GET"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER, UserRole.SALES_STAFF)
def list_sale_payments(sale_id):
    sale = Sale.query.get(sale_id)
    if not sale:
        return jsonify({"error": "Sale not found"}), 404

    payments = (
        CustomerPayment.query.filter_by(sale_id=sale_id)
        .order_by(CustomerPayment.payment_date.desc())
        .all()
    )
    return jsonify({"payments": [p.to_dict() for p in payments]}), 200


@sales_bp.route("/<int:sale_id>/payments", methods=["POST"])
@roles_required(UserRole.ADMIN, UserRole.MANAGER, UserRole.SALES_STAFF)
def create_sale_payment(sale_id):
    data = request.get_json(silent=True) or {}

    try:
        payment = record_customer_payment(sale_id, data)
    except PaymentError as e:
        return jsonify({"error": str(e)}), 400
    except Exception:
        return jsonify({"error": "Failed to record payment due to a server error"}), 500

    sale = Sale.query.get(sale_id)
    return (
        jsonify(
            {
                "message": "Payment recorded",
                "payment": payment.to_dict(),
                "sale": sale.to_dict(),
            }
        ),
        201,
    )

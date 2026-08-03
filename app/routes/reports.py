from flask import Blueprint, jsonify, request

from app.models import UserRole
from app.services.report_service import (
    get_sales_report,
    get_purchases_report,
    get_profit_loss_report,
    get_product_performance_report,
    get_customer_report,
    get_supplier_report,
    get_expense_report,
)
from app.utils import roles_required

reports_bp = Blueprint("reports", __name__, url_prefix="/api/reports")

REPORT_ROLES = (UserRole.ADMIN, UserRole.MANAGER)


def _date_args():
    return request.args.get("date_from", "").strip(), request.args.get("date_to", "").strip()


@reports_bp.route("/sales", methods=["GET"])
@roles_required(*REPORT_ROLES)
def sales_report():
    period = request.args.get("period", "daily").strip().lower()
    date_from, date_to = _date_args()
    return jsonify(get_sales_report(period, date_from, date_to)), 200


@reports_bp.route("/purchases", methods=["GET"])
@roles_required(*REPORT_ROLES)
def purchases_report():
    date_from, date_to = _date_args()
    return jsonify(get_purchases_report(date_from, date_to)), 200


@reports_bp.route("/profit-loss", methods=["GET"])
@roles_required(*REPORT_ROLES)
def profit_loss_report():
    date_from, date_to = _date_args()
    return jsonify(get_profit_loss_report(date_from, date_to)), 200


@reports_bp.route("/products", methods=["GET"])
@roles_required(*REPORT_ROLES)
def product_performance_report():
    date_from, date_to = _date_args()
    limit = request.args.get("limit", default=10, type=int)
    return jsonify(get_product_performance_report(date_from, date_to, limit)), 200


@reports_bp.route("/customers", methods=["GET"])
@roles_required(*REPORT_ROLES)
def customer_report():
    date_from, date_to = _date_args()
    limit = request.args.get("limit", default=10, type=int)
    return jsonify(get_customer_report(date_from, date_to, limit)), 200


@reports_bp.route("/suppliers", methods=["GET"])
@roles_required(*REPORT_ROLES)
def supplier_report():
    date_from, date_to = _date_args()
    return jsonify(get_supplier_report(date_from, date_to)), 200


@reports_bp.route("/expenses", methods=["GET"])
@roles_required(*REPORT_ROLES)
def expense_report():
    date_from, date_to = _date_args()
    return jsonify(get_expense_report(date_from, date_to)), 200

from flask import Blueprint, jsonify
from flask_jwt_extended import jwt_required

from app.services.report_service import get_dashboard_summary

dashboard_bp = Blueprint("dashboard", __name__, url_prefix="/api/dashboard")


@dashboard_bp.route("", methods=["GET"])
@jwt_required()
def dashboard():
    return jsonify(get_dashboard_summary()), 200

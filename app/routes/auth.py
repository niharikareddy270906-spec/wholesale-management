from flask import Blueprint, jsonify, request
from flask_jwt_extended import (
    create_access_token,
    get_jwt,
    get_jwt_identity,
    jwt_required,
)

from app.extensions import db
from app.models import User, UserRole, UserStatus
from app.utils.validators import is_valid_email, is_valid_password, missing_fields

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")

# In-memory blocklist of revoked JWT ids ("jti"). This is reset whenever the
# server restarts. For a production deployment you would back this with a
# persistent store (e.g. a Redis set or a database table), but an in-memory
# set is sufficient for this project's logout flow.
_REVOKED_TOKENS = set()


def register_jwt_callbacks(jwt_manager):
    """Wire up the token-blocklist check. Called once from create_app()."""

    @jwt_manager.token_in_blocklist_loader
    def check_if_token_revoked(jwt_header, jwt_payload):  # noqa: ARG001
        return jwt_payload["jti"] in _REVOKED_TOKENS


@auth_bp.route("/register", methods=["POST"])
def register():
    data = request.get_json(silent=True) or {}

    required = ["full_name", "email", "password"]
    missing = missing_fields(data, required)
    if missing:
        return (
            jsonify({"error": f"Missing required fields: {', '.join(missing)}"}),
            400,
        )

    full_name = data["full_name"].strip()
    email = data["email"].strip().lower()
    password = data["password"]
    phone = data.get("phone", "").strip() if data.get("phone") else None
    role = data.get("role", UserRole.SALES_STAFF)

    if not is_valid_email(email):
        return jsonify({"error": "Invalid email address"}), 400

    if not is_valid_password(password):
        return jsonify({"error": "Password must be at least 6 characters"}), 400

    if role not in UserRole.ALL:
        return (
            jsonify(
                {"error": f"Invalid role. Must be one of: {', '.join(UserRole.ALL)}"}
            ),
            400,
        )

    existing = User.query.filter_by(email=email).first()
    if existing:
        return jsonify({"error": "A user with this email already exists"}), 409

    user = User(
        full_name=full_name,
        email=email,
        phone=phone,
        role=role,
        status=UserStatus.ACTIVE,
    )
    user.set_password(password)

    db.session.add(user)
    db.session.commit()

    return jsonify({"message": "User registered successfully", "user": user.to_dict()}), 201


@auth_bp.route("/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}

    missing = missing_fields(data, ["email", "password"])
    if missing:
        return (
            jsonify({"error": f"Missing required fields: {', '.join(missing)}"}),
            400,
        )

    email = data["email"].strip().lower()
    password = data["password"]

    user = User.query.filter_by(email=email).first()

    if not user or not user.check_password(password):
        return jsonify({"error": "Invalid email or password"}), 401

    if not user.is_active():
        return jsonify({"error": "This account has been deactivated"}), 403

    additional_claims = {"role": user.role, "full_name": user.full_name}
    access_token = create_access_token(
        identity=str(user.id), additional_claims=additional_claims
    )

    return jsonify(
        {
            "message": "Login successful",
            "access_token": access_token,
            "user": user.to_dict(),
        }
    ), 200


@auth_bp.route("/me", methods=["GET"])
@jwt_required()
def me():
    user_id = get_jwt_identity()
    user = User.query.get(int(user_id))

    if not user:
        return jsonify({"error": "User not found"}), 404

    return jsonify({"user": user.to_dict()}), 200


@auth_bp.route("/logout", methods=["POST"])
@jwt_required()
def logout():
    jti = get_jwt()["jti"]
    _REVOKED_TOKENS.add(jti)
    return jsonify({"message": "Logged out successfully"}), 200

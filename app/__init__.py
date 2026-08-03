import os

from flask import Flask, jsonify, render_template

from app.config import config_by_name, BASE_DIR
from app.extensions import db, jwt, cors


def create_app(config_name: str = None) -> Flask:
    """Application factory for the Wholesale Management System backend."""

    config_name = config_name or os.environ.get("FLASK_ENV", "development")

    app = Flask(
        __name__,
        template_folder=os.path.join(BASE_DIR, "templates"),
        static_folder=os.path.join(BASE_DIR, "static"),
        static_url_path="/static",
    )
    app.config.from_object(config_by_name[config_name])

    # ---- Initialize extensions ----
    db.init_app(app)
    jwt.init_app(app)
    cors.init_app(
        app,
        resources={r"/api/*": {"origins": app.config["CORS_ORIGINS"]}},
        supports_credentials=True,
    )

    # ---- Import models so SQLAlchemy metadata is registered ----
    with app.app_context():
        from app import models  # noqa: F401

    # ---- JWT blocklist (for logout) ----
    from app.routes.auth import register_jwt_callbacks

    register_jwt_callbacks(jwt)

    # ---- Register blueprints ----
    # Route blueprints are added phase by phase. Each blueprint is imported
    # here only once it exists, so this stays valid at every phase.
    _register_blueprints(app)

    # ---- JWT error handlers ----
    @jwt.unauthorized_loader
    def missing_token_callback(reason):
        return jsonify({"error": "Missing authentication token", "detail": reason}), 401

    @jwt.invalid_token_loader
    def invalid_token_callback(reason):
        return jsonify({"error": "Invalid authentication token", "detail": reason}), 422

    @jwt.expired_token_loader
    def expired_token_callback(jwt_header, jwt_payload):  # noqa: ARG001
        return jsonify({"error": "Token has expired, please log in again"}), 401

    @jwt.revoked_token_loader
    def revoked_token_callback(jwt_header, jwt_payload):  # noqa: ARG001
        return jsonify({"error": "Token has been revoked, please log in again"}), 401

    # ---- Basic health check endpoint ----
    @app.route("/api/health", methods=["GET"])
    def health_check():
        return jsonify({"status": "ok", "service": "wholesale-management-system"})

    # ---- Frontend page routes ----
    # These serve the plain HTML/CSS/JS pages. Client-side JS (api.js)
    # handles the actual auth check and redirects for protected pages.
    @app.route("/")
    def index():
        return render_template("login.html")

    @app.route("/login.html")
    def login_page():
        return render_template("login.html")

    @app.route("/register.html")
    def register_page():
        return render_template("register.html")

    @app.route("/dashboard.html")
    def dashboard_page():
        return render_template("dashboard.html")

    @app.route("/products.html")
    def products_page():
        return render_template("products.html")

    @app.route("/categories.html")
    def categories_page():
        return render_template("categories.html")

    @app.route("/suppliers.html")
    def suppliers_page():
        return render_template("suppliers.html")

    @app.route("/customers.html")
    def customers_page():
        return render_template("customers.html")

    @app.route("/purchases.html")
    def purchases_page():
        return render_template("purchases.html")

    @app.route("/sales.html")
    def sales_page():
        return render_template("sales.html")

    @app.route("/inventory.html")
    def inventory_page():
        return render_template("inventory.html")

    @app.route("/expenses.html")
    def expenses_page():
        return render_template("expenses.html")

    @app.route("/invoice.html")
    def invoice_page():
        return render_template("invoice.html")

    @app.route("/reports.html")
    def reports_page():
        return render_template("reports.html")

    # ---- Global error handlers ----
    @app.errorhandler(404)
    def not_found(error):
        return jsonify({"error": "Resource not found"}), 404

    @app.errorhandler(500)
    def internal_error(error):
        db.session.rollback()
        return jsonify({"error": "Internal server error"}), 500

    return app


def _register_blueprints(app: Flask) -> None:
    """Register all route blueprints that exist so far.

    New blueprints (suppliers, customers, etc.) will be added to this
    function in the phase where they are introduced.
    """
    from app.routes.auth import auth_bp
    from app.routes.categories import categories_bp
    from app.routes.products import products_bp
    from app.routes.suppliers import suppliers_bp
    from app.routes.customers import customers_bp
    from app.routes.purchases import purchases_bp
    from app.routes.sales import sales_bp
    from app.routes.inventory import inventory_bp
    from app.routes.expenses import expenses_bp
    from app.routes.dashboard import dashboard_bp
    from app.routes.reports import reports_bp

    app.register_blueprint(auth_bp)
    app.register_blueprint(categories_bp)
    app.register_blueprint(products_bp)
    app.register_blueprint(suppliers_bp)
    app.register_blueprint(customers_bp)
    app.register_blueprint(purchases_bp)
    app.register_blueprint(sales_bp)
    app.register_blueprint(inventory_bp)
    app.register_blueprint(expenses_bp)
    app.register_blueprint(dashboard_bp)
    app.register_blueprint(reports_bp)

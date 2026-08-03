from app import create_app
from app.extensions import db

app = create_app()


@app.cli.command("init-db")
def init_db():
    """Create all tables in the configured MySQL database.

    Usage: flask --app run.py init-db
    """
    with app.app_context():
        db.create_all()
        print("Database tables created successfully.")


@app.cli.command("drop-db")
def drop_db():
    """Drop all tables in the configured MySQL database. Use with caution.

    Usage: flask --app run.py drop-db
    """
    with app.app_context():
        db.drop_all()
        print("Database tables dropped.")


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=app.config.get("DEBUG", True))

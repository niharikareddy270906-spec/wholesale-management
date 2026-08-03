from datetime import datetime, timezone

from app.extensions import db


class ProductStatus:
    ACTIVE = "active"
    INACTIVE = "inactive"

    ALL = [ACTIVE, INACTIVE]


class Product(db.Model):
    __tablename__ = "products"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(200), nullable=False, index=True)
    sku = db.Column(db.String(80), nullable=False, unique=True, index=True)
    barcode = db.Column(db.String(80), nullable=True, unique=True)
    category_id = db.Column(
        db.Integer, db.ForeignKey("categories.id", ondelete="SET NULL"), nullable=True
    )
    description = db.Column(db.Text, nullable=True)

    purchase_price = db.Column(db.Numeric(12, 2), nullable=False, default=0)
    wholesale_price = db.Column(db.Numeric(12, 2), nullable=False, default=0)
    selling_price = db.Column(db.Numeric(12, 2), nullable=False, default=0)

    stock_quantity = db.Column(db.Integer, nullable=False, default=0)
    minimum_stock_level = db.Column(db.Integer, nullable=False, default=0)
    unit = db.Column(db.String(30), nullable=False, default="pcs")

    image = db.Column(db.String(255), nullable=True)
    status = db.Column(db.String(20), nullable=False, default=ProductStatus.ACTIVE)

    created_at = db.Column(db.DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = db.Column(
        db.DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    category = db.relationship("Category", back_populates="products")
    purchase_items = db.relationship("PurchaseItem", back_populates="product")
    sale_items = db.relationship("SaleItem", back_populates="product")
    stock_movements = db.relationship("StockMovement", back_populates="product")

    __table_args__ = (
        db.Index("ix_products_category_status", "category_id", "status"),
    )

    def is_low_stock(self) -> bool:
        return self.stock_quantity <= self.minimum_stock_level

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "sku": self.sku,
            "barcode": self.barcode,
            "category_id": self.category_id,
            "category_name": self.category.name if self.category else None,
            "description": self.description,
            "purchase_price": float(self.purchase_price),
            "wholesale_price": float(self.wholesale_price),
            "selling_price": float(self.selling_price),
            "stock_quantity": self.stock_quantity,
            "minimum_stock_level": self.minimum_stock_level,
            "unit": self.unit,
            "image": self.image,
            "status": self.status,
            "is_low_stock": self.is_low_stock(),
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }

    def __repr__(self) -> str:
        return f"<Product {self.sku} - {self.name}>"

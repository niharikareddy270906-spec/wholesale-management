from datetime import datetime, timezone

from app.extensions import db


class SupplierPayment(db.Model):
    __tablename__ = "supplier_payments"

    id = db.Column(db.Integer, primary_key=True)
    supplier_id = db.Column(
        db.Integer, db.ForeignKey("suppliers.id", ondelete="CASCADE"), nullable=False
    )
    purchase_id = db.Column(
        db.Integer, db.ForeignKey("purchases.id", ondelete="SET NULL"), nullable=True
    )
    amount = db.Column(db.Numeric(12, 2), nullable=False)
    payment_method = db.Column(db.String(30), nullable=False, default="cash")
    payment_date = db.Column(
        db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    notes = db.Column(db.Text, nullable=True)

    supplier = db.relationship("Supplier", back_populates="payments")
    purchase = db.relationship("Purchase", back_populates="payments")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "supplier_id": self.supplier_id,
            "purchase_id": self.purchase_id,
            "amount": float(self.amount),
            "payment_method": self.payment_method,
            "payment_date": self.payment_date.isoformat()
            if self.payment_date
            else None,
            "notes": self.notes,
        }

    def __repr__(self) -> str:
        return f"<SupplierPayment supplier={self.supplier_id} amount={self.amount}>"


class CustomerPayment(db.Model):
    __tablename__ = "customer_payments"

    id = db.Column(db.Integer, primary_key=True)
    customer_id = db.Column(
        db.Integer, db.ForeignKey("customers.id", ondelete="CASCADE"), nullable=False
    )
    sale_id = db.Column(
        db.Integer, db.ForeignKey("sales.id", ondelete="SET NULL"), nullable=True
    )
    amount = db.Column(db.Numeric(12, 2), nullable=False)
    payment_method = db.Column(db.String(30), nullable=False, default="cash")
    payment_date = db.Column(
        db.DateTime, nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    notes = db.Column(db.Text, nullable=True)

    customer = db.relationship("Customer", back_populates="payments")
    sale = db.relationship("Sale", back_populates="payments")

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "customer_id": self.customer_id,
            "sale_id": self.sale_id,
            "amount": float(self.amount),
            "payment_method": self.payment_method,
            "payment_date": self.payment_date.isoformat()
            if self.payment_date
            else None,
            "notes": self.notes,
        }

    def __repr__(self) -> str:
        return f"<CustomerPayment customer={self.customer_id} amount={self.amount}>"

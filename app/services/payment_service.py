from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation

from app.extensions import db
from app.models import (
    Purchase,
    Sale,
    SupplierPayment,
    CustomerPayment,
    PaymentStatus,
)


class PaymentError(Exception):
    """Raised for any validation failure while recording a payment."""


def _to_decimal(value, field_name):
    try:
        d = Decimal(str(value))
    except (InvalidOperation, TypeError):
        raise PaymentError(f"Invalid numeric value for '{field_name}'")
    if d <= 0:
        raise PaymentError(f"'{field_name}' must be greater than zero")
    return d


def _compute_payment_status(total_amount: Decimal, paid_amount: Decimal) -> str:
    if paid_amount <= 0:
        return PaymentStatus.UNPAID
    if paid_amount >= total_amount:
        return PaymentStatus.PAID
    return PaymentStatus.PARTIAL


def record_supplier_payment(purchase_id: int, data: dict) -> SupplierPayment:
    purchase = Purchase.query.get(purchase_id)
    if not purchase:
        raise PaymentError("Purchase not found")

    amount = _to_decimal(data.get("amount"), "amount")
    due = Decimal(str(purchase.due_amount))

    if amount > due:
        raise PaymentError(
            f"Payment of {amount} exceeds the outstanding due amount of {due}"
        )

    payment_method = data.get("payment_method", "cash")
    notes = (data.get("notes") or "").strip()

    try:
        payment = SupplierPayment(
            supplier_id=purchase.supplier_id,
            purchase_id=purchase.id,
            amount=amount,
            payment_method=payment_method,
            payment_date=datetime.now(timezone.utc),
            notes=notes,
        )
        db.session.add(payment)

        purchase.paid_amount = Decimal(str(purchase.paid_amount)) + amount
        purchase.due_amount = Decimal(str(purchase.total_amount)) - purchase.paid_amount
        purchase.payment_status = _compute_payment_status(
            Decimal(str(purchase.total_amount)), purchase.paid_amount
        )

        db.session.commit()
        return payment

    except Exception:
        db.session.rollback()
        raise


def record_customer_payment(sale_id: int, data: dict) -> CustomerPayment:
    sale = Sale.query.get(sale_id)
    if not sale:
        raise PaymentError("Sale not found")

    amount = _to_decimal(data.get("amount"), "amount")
    due = Decimal(str(sale.due_amount))

    if amount > due:
        raise PaymentError(
            f"Payment of {amount} exceeds the outstanding due amount of {due}"
        )

    if not sale.customer_id:
        raise PaymentError("Cannot record a payment against a walk-in (no customer) sale")

    payment_method = data.get("payment_method", "cash")
    notes = (data.get("notes") or "").strip()

    try:
        payment = CustomerPayment(
            customer_id=sale.customer_id,
            sale_id=sale.id,
            amount=amount,
            payment_method=payment_method,
            payment_date=datetime.now(timezone.utc),
            notes=notes,
        )
        db.session.add(payment)

        sale.paid_amount = Decimal(str(sale.paid_amount)) + amount
        sale.due_amount = Decimal(str(sale.total_amount)) - sale.paid_amount
        sale.payment_status = _compute_payment_status(
            Decimal(str(sale.total_amount)), sale.paid_amount
        )

        db.session.commit()
        return payment

    except Exception:
        db.session.rollback()
        raise

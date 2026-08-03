from datetime import datetime

from sqlalchemy import func

from app.extensions import db
from app.models import (
    Product,
    Customer,
    Supplier,
    Purchase,
    Sale,
    SaleItem,
    Expense,
)

PERIOD_FORMATS = {
    "daily": "%Y-%m-%d",
    "weekly": "%Y-%u",
    "monthly": "%Y-%m",
    "yearly": "%Y",
}


def _parse_date(value):
    if not value:
        return None
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except ValueError:
        return None


def _apply_date_range(query, column, date_from, date_to):
    if date_from:
        query = query.filter(func.date(column) >= date_from)
    if date_to:
        query = query.filter(func.date(column) <= date_to)
    return query


# ---------------------------------------------------------------------------
# Dashboard summary
# ---------------------------------------------------------------------------

def get_dashboard_summary() -> dict:
    total_sales = db.session.query(func.coalesce(func.sum(Sale.total_amount), 0)).scalar()
    total_purchases = db.session.query(func.coalesce(func.sum(Purchase.total_amount), 0)).scalar()
    total_expenses = db.session.query(func.coalesce(func.sum(Expense.amount), 0)).scalar()

    total_sales = float(total_sales)
    total_purchases = float(total_purchases)
    total_expenses = float(total_expenses)

    # Approximate cost of goods sold from what was actually paid to suppliers,
    # since that is the clearest "cost" figure this schema tracks directly.
    net_profit = total_sales - total_purchases - total_expenses

    product_count = db.session.query(func.count(Product.id)).scalar()
    customer_count = db.session.query(func.count(Customer.id)).scalar()
    supplier_count = db.session.query(func.count(Supplier.id)).scalar()
    low_stock_count = (
        db.session.query(func.count(Product.id))
        .filter(Product.stock_quantity <= Product.minimum_stock_level, Product.stock_quantity > 0)
        .scalar()
    )
    out_of_stock_count = (
        db.session.query(func.count(Product.id)).filter(Product.stock_quantity <= 0).scalar()
    )

    recent_sales = Sale.query.order_by(Sale.sale_date.desc()).limit(5).all()
    recent_purchases = Purchase.query.order_by(Purchase.purchase_date.desc()).limit(5).all()

    return {
        "total_sales": round(total_sales, 2),
        "total_purchases": round(total_purchases, 2),
        "total_expenses": round(total_expenses, 2),
        "net_profit": round(net_profit, 2),
        "product_count": product_count,
        "customer_count": customer_count,
        "supplier_count": supplier_count,
        "low_stock_count": low_stock_count,
        "out_of_stock_count": out_of_stock_count,
        "recent_sales": [s.to_dict() for s in recent_sales],
        "recent_purchases": [p.to_dict() for p in recent_purchases],
    }


# ---------------------------------------------------------------------------
# Sales report
# ---------------------------------------------------------------------------

def get_sales_report(period: str, date_from_str: str, date_to_str: str) -> dict:
    period = period if period in PERIOD_FORMATS else "daily"
    date_from = _parse_date(date_from_str)
    date_to = _parse_date(date_to_str)

    fmt = PERIOD_FORMATS[period]
    period_label = func.date_format(Sale.sale_date, fmt)

    query = db.session.query(
        period_label.label("period"),
        func.count(Sale.id).label("total_orders"),
        func.coalesce(func.sum(Sale.total_amount), 0).label("total_sales"),
    ).group_by(period_label).order_by(period_label)

    query = _apply_date_range(query, Sale.sale_date, date_from, date_to)
    rows = query.all()

    return {
        "period": period,
        "data": [
            {"period": r.period, "total_orders": r.total_orders, "total_sales": float(r.total_sales)}
            for r in rows
        ],
    }


# ---------------------------------------------------------------------------
# Purchase report
# ---------------------------------------------------------------------------

def get_purchases_report(date_from_str: str, date_to_str: str) -> dict:
    date_from = _parse_date(date_from_str)
    date_to = _parse_date(date_to_str)

    period_label = func.date_format(Purchase.purchase_date, "%Y-%m-%d")

    query = db.session.query(
        period_label.label("period"),
        func.count(Purchase.id).label("total_purchases"),
        func.coalesce(func.sum(Purchase.total_amount), 0).label("total_amount"),
    ).group_by(period_label).order_by(period_label)

    query = _apply_date_range(query, Purchase.purchase_date, date_from, date_to)
    rows = query.all()

    return {
        "data": [
            {"period": r.period, "total_purchases": r.total_purchases, "total_amount": float(r.total_amount)}
            for r in rows
        ]
    }


# ---------------------------------------------------------------------------
# Profit & loss report
# ---------------------------------------------------------------------------

def get_profit_loss_report(date_from_str: str, date_to_str: str) -> dict:
    date_from = _parse_date(date_from_str)
    date_to = _parse_date(date_to_str)

    sales_query = _apply_date_range(
        db.session.query(func.coalesce(func.sum(Sale.total_amount), 0)), Sale.sale_date, date_from, date_to
    )
    purchases_query = _apply_date_range(
        db.session.query(func.coalesce(func.sum(Purchase.total_amount), 0)),
        Purchase.purchase_date,
        date_from,
        date_to,
    )
    expenses_query = _apply_date_range(
        db.session.query(func.coalesce(func.sum(Expense.amount), 0)),
        Expense.expense_date,
        date_from,
        date_to,
    )

    total_revenue = float(sales_query.scalar())
    total_purchase_cost = float(purchases_query.scalar())
    total_expenses = float(expenses_query.scalar())
    net_profit = total_revenue - total_purchase_cost - total_expenses

    return {
        "total_revenue": round(total_revenue, 2),
        "total_purchase_cost": round(total_purchase_cost, 2),
        "total_expenses": round(total_expenses, 2),
        "net_profit": round(net_profit, 2),
    }


# ---------------------------------------------------------------------------
# Product performance report
# ---------------------------------------------------------------------------

def get_product_performance_report(date_from_str: str, date_to_str: str, limit: int = 10) -> dict:
    date_from = _parse_date(date_from_str)
    date_to = _parse_date(date_to_str)

    query = (
        db.session.query(
            Product.id,
            Product.name,
            Product.sku,
            func.coalesce(func.sum(SaleItem.quantity), 0).label("total_quantity_sold"),
            func.coalesce(func.sum(SaleItem.total_price), 0).label("total_revenue"),
        )
        .join(SaleItem, SaleItem.product_id == Product.id)
        .join(Sale, Sale.id == SaleItem.sale_id)
        .group_by(Product.id, Product.name, Product.sku)
        .order_by(func.sum(SaleItem.total_price).desc())
        .limit(limit)
    )

    query = _apply_date_range(query, Sale.sale_date, date_from, date_to)
    rows = query.all()

    return {
        "products": [
            {
                "product_id": r.id,
                "name": r.name,
                "sku": r.sku,
                "total_quantity_sold": int(r.total_quantity_sold),
                "total_revenue": float(r.total_revenue),
            }
            for r in rows
        ]
    }


# ---------------------------------------------------------------------------
# Customer report
# ---------------------------------------------------------------------------

def get_customer_report(date_from_str: str, date_to_str: str, limit: int = 10) -> dict:
    date_from = _parse_date(date_from_str)
    date_to = _parse_date(date_to_str)

    query = (
        db.session.query(
            Customer.id,
            Customer.name,
            func.count(Sale.id).label("total_orders"),
            func.coalesce(func.sum(Sale.total_amount), 0).label("total_spent"),
        )
        .join(Sale, Sale.customer_id == Customer.id)
        .group_by(Customer.id, Customer.name)
        .order_by(func.sum(Sale.total_amount).desc())
        .limit(limit)
    )

    query = _apply_date_range(query, Sale.sale_date, date_from, date_to)
    rows = query.all()

    return {
        "customers": [
            {
                "customer_id": r.id,
                "name": r.name,
                "total_orders": r.total_orders,
                "total_spent": float(r.total_spent),
            }
            for r in rows
        ]
    }


# ---------------------------------------------------------------------------
# Supplier report
# ---------------------------------------------------------------------------

def get_supplier_report(date_from_str: str, date_to_str: str) -> dict:
    date_from = _parse_date(date_from_str)
    date_to = _parse_date(date_to_str)

    query = (
        db.session.query(
            Supplier.id,
            Supplier.name,
            func.count(Purchase.id).label("total_purchases"),
            func.coalesce(func.sum(Purchase.total_amount), 0).label("total_spent"),
        )
        .join(Purchase, Purchase.supplier_id == Supplier.id)
        .group_by(Supplier.id, Supplier.name)
        .order_by(func.sum(Purchase.total_amount).desc())
    )

    query = _apply_date_range(query, Purchase.purchase_date, date_from, date_to)
    rows = query.all()

    return {
        "suppliers": [
            {
                "supplier_id": r.id,
                "name": r.name,
                "total_purchases": r.total_purchases,
                "total_spent": float(r.total_spent),
            }
            for r in rows
        ]
    }


# ---------------------------------------------------------------------------
# Expense report
# ---------------------------------------------------------------------------

def get_expense_report(date_from_str: str, date_to_str: str) -> dict:
    date_from = _parse_date(date_from_str)
    date_to = _parse_date(date_to_str)

    query = db.session.query(
        Expense.category,
        func.count(Expense.id).label("count"),
        func.coalesce(func.sum(Expense.amount), 0).label("total_amount"),
    ).group_by(Expense.category).order_by(func.sum(Expense.amount).desc())

    if date_from:
        query = query.filter(Expense.expense_date >= date_from)
    if date_to:
        query = query.filter(Expense.expense_date <= date_to)

    rows = query.all()
    grand_total = sum(float(r.total_amount) for r in rows)

    return {
        "grand_total": round(grand_total, 2),
        "by_category": [
            {"category": r.category, "count": r.count, "total_amount": float(r.total_amount)}
            for r in rows
        ],
    }

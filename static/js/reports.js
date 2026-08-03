const pageAlert = document.getElementById("page-alert");
const reportOutput = document.getElementById("report-output");
const dateFromInput = document.getElementById("date-from");
const dateToInput = document.getElementById("date-to");
const periodSelect = document.getElementById("period-select");
const applyBtn = document.getElementById("apply-filters-btn");
const tabButtons = document.querySelectorAll(".report-tab");

let activeTab = "sales";

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

function money(value) {
  return `₹${Number(value || 0).toFixed(2)}`;
}

function tableHtml(headers, rows) {
  if (!rows.length) {
    return '<div class="empty-state">No data for this range.</div>';
  }
  const headHtml = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("");
  const bodyHtml = rows
    .map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`)
    .join("");
  return `<table><thead><tr>${headHtml}</tr></thead><tbody>${bodyHtml}</tbody></table>`;
}

function dateParams() {
  const params = new URLSearchParams();
  if (dateFromInput.value) params.set("date_from", dateFromInput.value);
  if (dateToInput.value) params.set("date_to", dateToInput.value);
  return params;
}

async function loadSalesReport() {
  const params = dateParams();
  params.set("period", periodSelect.value);
  const data = await api.get(`/reports/sales?${params.toString()}`);
  return tableHtml(
    ["Period", "Orders", "Total Sales"],
    data.data.map((r) => [escapeHtml(r.period), r.total_orders, money(r.total_sales)])
  );
}

async function loadPurchasesReport() {
  const data = await api.get(`/reports/purchases?${dateParams().toString()}`);
  return tableHtml(
    ["Date", "Purchases", "Total Amount"],
    data.data.map((r) => [escapeHtml(r.period), r.total_purchases, money(r.total_amount)])
  );
}

async function loadProfitLossReport() {
  const data = await api.get(`/reports/profit-loss?${dateParams().toString()}`);
  return `
    <div style="padding: 20px;">
      <div style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px solid var(--color-border);">
        <span>Total Revenue (Sales)</span><strong>${money(data.total_revenue)}</strong>
      </div>
      <div style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px solid var(--color-border);">
        <span>Total Purchase Cost</span><strong>-${money(data.total_purchase_cost)}</strong>
      </div>
      <div style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px solid var(--color-border);">
        <span>Total Expenses</span><strong>-${money(data.total_expenses)}</strong>
      </div>
      <div style="display:flex; justify-content:space-between; padding:12px 0; font-size:16px;">
        <span><strong>Net Profit</strong></span><strong>${money(data.net_profit)}</strong>
      </div>
    </div>
  `;
}

async function loadProductsReport() {
  const data = await api.get(`/reports/products?${dateParams().toString()}`);
  return tableHtml(
    ["Product", "SKU", "Quantity Sold", "Revenue"],
    data.products.map((p) => [escapeHtml(p.name), escapeHtml(p.sku), p.total_quantity_sold, money(p.total_revenue)])
  );
}

async function loadCustomersReport() {
  const data = await api.get(`/reports/customers?${dateParams().toString()}`);
  return tableHtml(
    ["Customer", "Orders", "Total Spent"],
    data.customers.map((c) => [escapeHtml(c.name), c.total_orders, money(c.total_spent)])
  );
}

async function loadSuppliersReport() {
  const data = await api.get(`/reports/suppliers?${dateParams().toString()}`);
  return tableHtml(
    ["Supplier", "Purchases", "Total Spent"],
    data.suppliers.map((s) => [escapeHtml(s.name), s.total_purchases, money(s.total_spent)])
  );
}

async function loadExpensesReport() {
  const data = await api.get(`/reports/expenses?${dateParams().toString()}`);
  const table = tableHtml(
    ["Category", "Count", "Total Amount"],
    data.by_category.map((e) => [escapeHtml(e.category), e.count, money(e.total_amount)])
  );
  return `${table}<div style="padding:14px 16px; font-weight:600;">Grand Total: ${money(data.grand_total)}</div>`;
}

const REPORT_LOADERS = {
  sales: loadSalesReport,
  purchases: loadPurchasesReport,
  "profit-loss": loadProfitLossReport,
  products: loadProductsReport,
  customers: loadCustomersReport,
  suppliers: loadSuppliersReport,
  expenses: loadExpensesReport,
};

async function loadActiveReport() {
  reportOutput.innerHTML = '<p class="text-muted" style="padding:20px;">Loading...</p>';
  try {
    reportOutput.innerHTML = await REPORT_LOADERS[activeTab]();
  } catch (err) {
    reportOutput.innerHTML = `<p class="text-muted" style="padding:20px;">Failed to load report: ${escapeHtml(err.message)}</p>`;
  }
}

tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    tabButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeTab = btn.dataset.tab;
    periodSelect.style.display = activeTab === "sales" ? "inline-block" : "none";
    loadActiveReport();
  });
});

applyBtn.addEventListener("click", loadActiveReport);

loadActiveReport();

const pageAlert = document.getElementById("page-alert");
const sheet = document.getElementById("invoice-sheet");

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

function money(value) {
  return `₹${Number(value || 0).toFixed(2)}`;
}

function formatDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

function statusBadge(status) {
  const map = { paid: "success", partial: "warning", unpaid: "error" };
  return `<span class="badge badge-${map[status] || "neutral"}">${status}</span>`;
}

function renderInvoice(opts) {
  const {
    type,
    invoiceNumber,
    date,
    partyLabel,
    partyName,
    partyDetails,
    items,
    itemPriceLabel,
    subtotal,
    discount,
    tax,
    total,
    paid,
    due,
    status,
    extraMeta,
  } = opts;

  const itemRows = items
    .map(
      (item) => `
      <tr>
        <td>${escapeHtml(item.name)}</td>
        <td class="num">${item.quantity}</td>
        <td class="num">${money(item.price)}</td>
        <td class="num">${money(item.total)}</td>
      </tr>`
    )
    .join("");

  sheet.innerHTML = `
    <div class="invoice-head">
      <div class="invoice-business">
        <h1>Your Wholesale Business</h1>
        <p>123 Market Street, Your City</p>
        <p>contact@yourbusiness.example</p>
      </div>
      <div class="invoice-meta">
        <h2>${type === "purchase" ? "PURCHASE INVOICE" : "SALES INVOICE"}</h2>
        <p><strong>${escapeHtml(invoiceNumber)}</strong></p>
        <p>${formatDate(date)}</p>
        <p>${statusBadge(status)}</p>
      </div>
    </div>

    <div class="invoice-parties">
      <div>
        <h4>${partyLabel}</h4>
        <p><strong>${escapeHtml(partyName)}</strong></p>
        ${partyDetails.map((d) => `<p class="text-muted">${escapeHtml(d)}</p>`).join("")}
      </div>
      <div style="text-align:right;">
        ${extraMeta.map((m) => `<p class="text-muted">${escapeHtml(m)}</p>`).join("")}
      </div>
    </div>

    <table class="invoice-table">
      <thead>
        <tr>
          <th>Item</th>
          <th class="num">Qty</th>
          <th class="num">${itemPriceLabel}</th>
          <th class="num">Total</th>
        </tr>
      </thead>
      <tbody>${itemRows}</tbody>
    </table>

    <div class="invoice-totals">
      <div class="row"><span>Subtotal</span><span>${money(subtotal)}</span></div>
      <div class="row"><span>Discount</span><span>-${money(discount)}</span></div>
      <div class="row"><span>Tax</span><span>${money(tax)}</span></div>
      <div class="row grand"><span>Total</span><span>${money(total)}</span></div>
      <div class="row"><span>Paid</span><span>${money(paid)}</span></div>
      <div class="row"><span>Due</span><span>${money(due)}</span></div>
    </div>

    <p class="invoice-footer-note">Thank you for your business.</p>
  `;
}

async function loadPurchaseInvoice(id) {
  const data = await api.get(`/purchases/${id}`);
  const p = data.purchase;

  renderInvoice({
    type: "purchase",
    invoiceNumber: p.invoice_number,
    date: p.purchase_date,
    partyLabel: "Supplier",
    partyName: p.supplier_name || "—",
    partyDetails: [],
    items: p.items.map((i) => ({
      name: i.product_name,
      quantity: i.quantity,
      price: i.purchase_price,
      total: i.total_price,
    })),
    itemPriceLabel: "Purchase Price",
    subtotal: p.subtotal,
    discount: p.discount,
    tax: p.tax,
    total: p.total_amount,
    paid: p.paid_amount,
    due: p.due_amount,
    status: p.payment_status,
    extraMeta: [],
  });
}

async function loadSaleInvoice(id) {
  const data = await api.get(`/sales/${id}`);
  const s = data.sale;

  renderInvoice({
    type: "sale",
    invoiceNumber: s.invoice_number,
    date: s.sale_date,
    partyLabel: "Customer",
    partyName: s.customer_name || "Walk-in",
    partyDetails: [],
    items: s.items.map((i) => ({
      name: i.product_name,
      quantity: i.quantity,
      price: i.selling_price,
      total: i.total_price,
    })),
    itemPriceLabel: "Unit Price",
    subtotal: s.subtotal,
    discount: s.discount,
    tax: s.tax,
    total: s.total_amount,
    paid: s.paid_amount,
    due: s.due_amount,
    status: s.payment_status,
    extraMeta: [`Payment Method: ${s.payment_method}`],
  });
}

(async function init() {
  const params = new URLSearchParams(window.location.search);
  const type = params.get("type");
  const id = params.get("id");

  if (!type || !id || !["purchase", "sale"].includes(type)) {
    sheet.innerHTML = '<p class="text-muted">No invoice specified. Use a link from the Purchases or Sales page.</p>';
    return;
  }

  try {
    if (type === "purchase") {
      await loadPurchaseInvoice(id);
    } else {
      await loadSaleInvoice(id);
    }
  } catch (err) {
    sheet.innerHTML = `<p class="text-muted">Failed to load invoice: ${escapeHtml(err.message)}</p>`;
  }
})();

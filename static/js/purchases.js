const pageAlert = document.getElementById("page-alert");
const supplierSelect = document.getElementById("supplier-select");
const itemsContainer = document.getElementById("items-container");
const addItemBtn = document.getElementById("add-item-btn");
const discountInput = document.getElementById("discount-input");
const taxInput = document.getElementById("tax-input");
const paidInput = document.getElementById("paid-input");
const subtotalDisplay = document.getElementById("subtotal-display");
const dueDisplay = document.getElementById("due-display");
const totalDisplay = document.getElementById("total-display");
const savePurchaseBtn = document.getElementById("save-purchase-btn");
const purchasesList = document.getElementById("purchases-list");

let products = [];
let itemRowSeq = 0;

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

function money(value) {
  return `₹${Number(value || 0).toFixed(2)}`;
}

async function loadSuppliers() {
  try {
    const data = await api.get("/suppliers");
    supplierSelect.innerHTML =
      '<option value="">Select a supplier...</option>' +
      data.suppliers.map((s) => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join("");
  } catch (err) {
    showAlert(pageAlert, "Failed to load suppliers: " + err.message);
  }
}

async function loadProducts() {
  try {
    const data = await api.get("/products?per_page=100");
    products = data.products;
  } catch (err) {
    showAlert(pageAlert, "Failed to load products: " + err.message);
  }
}

function productOptions(selectedId) {
  return (
    '<option value="">Select product...</option>' +
    products
      .map(
        (p) =>
          `<option value="${p.id}" data-price="${p.purchase_price}" ${p.id == selectedId ? "selected" : ""}>${escapeHtml(p.name)} (${escapeHtml(p.sku)})</option>`
      )
      .join("")
  );
}

function addItemRow() {
  const rowId = `item-${itemRowSeq++}`;
  const row = document.createElement("div");
  row.className = "item-row";
  row.dataset.rowId = rowId;
  row.innerHTML = `
    <select class="item-product">${productOptions()}</select>
    <input type="number" class="item-qty" min="1" value="1" placeholder="Qty" />
    <input type="number" class="item-price" min="0" step="0.01" placeholder="Price" />
    <div class="item-line-total text-muted">₹0.00</div>
    <button type="button" class="item-remove" title="Remove">&times;</button>
  `;
  itemsContainer.appendChild(row);

  const productSelect = row.querySelector(".item-product");
  const priceInput = row.querySelector(".item-price");

  productSelect.addEventListener("change", () => {
    const opt = productSelect.selectedOptions[0];
    if (opt && opt.dataset.price) {
      priceInput.value = opt.dataset.price;
    }
    recalculate();
  });

  row.querySelector(".item-qty").addEventListener("input", recalculate);
  priceInput.addEventListener("input", recalculate);
  row.querySelector(".item-remove").addEventListener("click", () => {
    row.remove();
    recalculate();
  });

  recalculate();
}

function getItemRows() {
  return Array.from(itemsContainer.querySelectorAll(".item-row"));
}

function recalculate() {
  let subtotal = 0;

  getItemRows().forEach((row) => {
    const qty = Number(row.querySelector(".item-qty").value || 0);
    const price = Number(row.querySelector(".item-price").value || 0);
    const lineTotal = qty * price;
    row.querySelector(".item-line-total").textContent = money(lineTotal);
    subtotal += lineTotal;
  });

  const discount = Number(discountInput.value || 0);
  const tax = Number(taxInput.value || 0);
  const paid = Number(paidInput.value || 0);
  const total = subtotal - discount + tax;
  const due = total - paid;

  subtotalDisplay.textContent = money(subtotal);
  totalDisplay.textContent = money(total);
  dueDisplay.textContent = money(due);
}

async function loadRecentPurchases() {
  try {
    const data = await api.get("/purchases?per_page=10");
    renderPurchases(data.purchases);
  } catch (err) {
    purchasesList.innerHTML = `<p class="text-muted">Failed to load: ${escapeHtml(err.message)}</p>`;
  }
}

function statusBadge(status) {
  const map = { paid: "success", partial: "warning", unpaid: "error" };
  return `<span class="badge badge-${map[status] || "neutral"}">${status}</span>`;
}

function renderPurchases(purchaseList) {
  if (!purchaseList.length) {
    purchasesList.innerHTML = '<p class="text-muted">No purchases recorded yet.</p>';
    return;
  }

  purchasesList.innerHTML = purchaseList
    .map(
      (p) => `
      <div style="padding: 10px 0; border-bottom: 1px solid var(--color-border);">
        <div style="display:flex; justify-content:space-between;">
          <strong>${escapeHtml(p.invoice_number)}</strong>
          ${statusBadge(p.payment_status)}
        </div>
        <div class="text-muted" style="font-size:12.5px; margin-top:2px;">
          ${escapeHtml(p.supplier_name || "—")} · ${money(p.total_amount)}
        </div>
        <div class="row-actions" style="margin-top:6px;">
          <a class="btn btn-secondary btn-sm" href="/invoice.html?type=purchase&id=${p.id}" target="_blank">View Invoice</a>
          ${p.payment_status !== "paid" ? `<button class="btn btn-secondary btn-sm" onclick="openPaymentPrompt(${p.id}, ${p.due_amount})">Record Payment</button>` : ""}
        </div>
      </div>`
    )
    .join("");
}

async function openPaymentPrompt(purchaseId, dueAmount) {
  const amountStr = prompt(`Record a payment for this purchase (due: ${money(dueAmount)}):`, dueAmount);
  if (amountStr === null) return;

  const amount = Number(amountStr);
  if (!amount || amount <= 0) {
    showAlert(pageAlert, "Enter a valid payment amount.");
    return;
  }

  try {
    await api.post(`/purchases/${purchaseId}/payments`, { amount, payment_method: "cash" });
    showAlert(pageAlert, "Payment recorded.", "success");
    setTimeout(() => hideAlert(pageAlert), 2500);
    loadRecentPurchases();
  } catch (err) {
    showAlert(pageAlert, err.message || "Failed to record payment.");
  }
}

async function savePurchase() {
  const supplierId = supplierSelect.value;
  if (!supplierId) {
    showAlert(pageAlert, "Please select a supplier.");
    return;
  }

  const items = getItemRows()
    .map((row) => ({
      product_id: Number(row.querySelector(".item-product").value) || null,
      quantity: Number(row.querySelector(".item-qty").value) || 0,
      purchase_price: Number(row.querySelector(".item-price").value) || 0,
    }))
    .filter((i) => i.product_id && i.quantity > 0);

  if (!items.length) {
    showAlert(pageAlert, "Add at least one valid item.");
    return;
  }

  const payload = {
    supplier_id: Number(supplierId),
    items,
    discount: Number(discountInput.value || 0),
    tax: Number(taxInput.value || 0),
    paid_amount: Number(paidInput.value || 0),
  };

  savePurchaseBtn.disabled = true;
  savePurchaseBtn.innerHTML = '<span class="spinner"></span> Saving...';

  try {
    await api.post("/purchases", payload);
    showAlert(pageAlert, "Purchase saved and stock updated.", "success");
    setTimeout(() => hideAlert(pageAlert), 3000);

    itemsContainer.innerHTML = "";
    addItemRow();
    discountInput.value = "0";
    taxInput.value = "0";
    paidInput.value = "0";
    supplierSelect.value = "";
    recalculate();

    loadRecentPurchases();
    loadProducts(); // refresh stock/price data used by the item rows
  } catch (err) {
    showAlert(pageAlert, err.message || "Failed to save purchase.");
  } finally {
    savePurchaseBtn.disabled = false;
    savePurchaseBtn.textContent = "Save Purchase";
  }
}

addItemBtn.addEventListener("click", addItemRow);
discountInput.addEventListener("input", recalculate);
taxInput.addEventListener("input", recalculate);
paidInput.addEventListener("input", recalculate);
savePurchaseBtn.addEventListener("click", savePurchase);

(async function init() {
  await Promise.all([loadSuppliers(), loadProducts()]);
  addItemRow();
  loadRecentPurchases();
})();

const pageAlert = document.getElementById("page-alert");
const productSearch = document.getElementById("product-search");
const productGrid = document.getElementById("product-grid");
const customerSelect = document.getElementById("customer-select");
const cartContainer = document.getElementById("cart-container");
const discountInput = document.getElementById("discount-input");
const taxInput = document.getElementById("tax-input");
const paidInput = document.getElementById("paid-input");
const paymentMethodSelect = document.getElementById("payment-method-select");
const subtotalDisplay = document.getElementById("subtotal-display");
const dueDisplay = document.getElementById("due-display");
const totalDisplay = document.getElementById("total-display");
const completeSaleBtn = document.getElementById("complete-sale-btn");
const salesList = document.getElementById("sales-list");

let allProducts = [];
let cart = []; // { product_id, name, sku, unit_price, quantity, available_stock }
let searchTimer = null;

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

function money(value) {
  return `₹${Number(value || 0).toFixed(2)}`;
}

async function loadCustomers() {
  try {
    const data = await api.get("/customers");
    customerSelect.innerHTML =
      '<option value="">Walk-in Customer</option>' +
      data.customers.map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("");
  } catch (err) {
    showAlert(pageAlert, "Failed to load customers: " + err.message);
  }
}

async function loadProducts(query = "") {
  try {
    const params = new URLSearchParams({ per_page: "60" });
    if (query) params.set("q", query);
    const data = await api.get(`/products?${params.toString()}`);
    allProducts = data.products;
    renderProductGrid();
  } catch (err) {
    productGrid.innerHTML = `<p class="text-muted">Failed to load products: ${escapeHtml(err.message)}</p>`;
  }
}

function renderProductGrid() {
  if (!allProducts.length) {
    productGrid.innerHTML = '<p class="text-muted">No products found.</p>';
    return;
  }

  productGrid.innerHTML = allProducts
    .map((p) => {
      const outOfStock = p.stock_quantity <= 0;
      return `
        <div class="product-tile ${outOfStock ? "disabled" : ""}" onclick="${outOfStock ? "" : `addToCart(${p.id})`}">
          <div class="p-name">${escapeHtml(p.name)}</div>
          <div class="p-price">${money(p.selling_price)}</div>
          <div class="p-stock">${outOfStock ? "Out of stock" : `${p.stock_quantity} ${escapeHtml(p.unit)} available`}</div>
        </div>`;
    })
    .join("");
}

function addToCart(productId) {
  const product = allProducts.find((p) => p.id === productId);
  if (!product) return;

  const existing = cart.find((item) => item.product_id === productId);
  if (existing) {
    if (existing.quantity + 1 > product.stock_quantity) {
      showAlert(pageAlert, `Only ${product.stock_quantity} of "${product.name}" available.`);
      return;
    }
    existing.quantity += 1;
  } else {
    cart.push({
      product_id: product.id,
      name: product.name,
      sku: product.sku,
      unit_price: Number(product.selling_price),
      quantity: 1,
      available_stock: product.stock_quantity,
    });
  }

  renderCart();
}

function renderCart() {
  if (!cart.length) {
    cartContainer.innerHTML = '<p class="text-muted">Cart is empty. Click a product to add it.</p>';
    recalculate();
    return;
  }

  const rows = cart
    .map(
      (item, index) => `
      <div class="cart-row">
        <div>
          <div>${escapeHtml(item.name)}</div>
          <div class="text-muted" style="font-size:11px;">${escapeHtml(item.sku)}</div>
        </div>
        <input type="number" min="1" max="${item.available_stock}" value="${item.quantity}"
               onchange="updateCartQty(${index}, this.value)" />
        <input type="number" min="0" step="0.01" value="${item.unit_price}"
               onchange="updateCartPrice(${index}, this.value)" />
        <button type="button" class="cart-remove" onclick="removeCartItem(${index})">&times;</button>
      </div>`
    )
    .join("");

  cartContainer.innerHTML = rows;
  recalculate();
}

function updateCartQty(index, value) {
  const item = cart[index];
  const qty = Math.max(1, Math.floor(Number(value) || 1));
  if (qty > item.available_stock) {
    showAlert(pageAlert, `Only ${item.available_stock} of "${item.name}" available.`);
    item.quantity = item.available_stock;
  } else {
    item.quantity = qty;
  }
  renderCart();
}

function updateCartPrice(index, value) {
  cart[index].unit_price = Math.max(0, Number(value) || 0);
  recalculate();
}

function removeCartItem(index) {
  cart.splice(index, 1);
  renderCart();
}

function recalculate() {
  const subtotal = cart.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
  const discount = Number(discountInput.value || 0);
  const tax = Number(taxInput.value || 0);
  const paid = Number(paidInput.value || 0);
  const total = subtotal - discount + tax;
  const due = total - paid;

  subtotalDisplay.textContent = money(subtotal);
  totalDisplay.textContent = money(total);
  dueDisplay.textContent = money(due);
}

function statusBadge(status) {
  const map = { paid: "success", partial: "warning", unpaid: "error" };
  return `<span class="badge badge-${map[status] || "neutral"}">${status}</span>`;
}

async function loadRecentSales() {
  try {
    const data = await api.get("/sales?per_page=10");
    renderSales(data.sales);
  } catch (err) {
    salesList.innerHTML = `<p class="text-muted">Failed to load: ${escapeHtml(err.message)}</p>`;
  }
}

function renderSales(saleList) {
  if (!saleList.length) {
    salesList.innerHTML = '<p class="text-muted">No sales recorded yet.</p>';
    return;
  }

  salesList.innerHTML = saleList
    .map(
      (s) => `
      <div style="padding: 10px 0; border-bottom: 1px solid var(--color-border);">
        <div style="display:flex; justify-content:space-between;">
          <strong>${escapeHtml(s.invoice_number)}</strong>
          ${statusBadge(s.payment_status)}
        </div>
        <div class="text-muted" style="font-size:12.5px; margin-top:2px;">
          ${escapeHtml(s.customer_name || "Walk-in")} · ${money(s.total_amount)}
        </div>
        <div class="row-actions" style="margin-top:6px;">
          <a class="btn btn-secondary btn-sm" href="/invoice.html?type=sale&id=${s.id}" target="_blank">View Invoice</a>
          ${s.payment_status !== "paid" && s.customer_id ? `<button class="btn btn-secondary btn-sm" onclick="openSalePaymentPrompt(${s.id}, ${s.due_amount})">Record Payment</button>` : ""}
        </div>
      </div>`
    )
    .join("");
}

async function openSalePaymentPrompt(saleId, dueAmount) {
  const amountStr = prompt(`Record a payment for this sale (due: ${money(dueAmount)}):`, dueAmount);
  if (amountStr === null) return;

  const amount = Number(amountStr);
  if (!amount || amount <= 0) {
    showAlert(pageAlert, "Enter a valid payment amount.");
    return;
  }

  try {
    await api.post(`/sales/${saleId}/payments`, { amount, payment_method: "cash" });
    showAlert(pageAlert, "Payment recorded.", "success");
    setTimeout(() => hideAlert(pageAlert), 2500);
    loadRecentSales();
  } catch (err) {
    showAlert(pageAlert, err.message || "Failed to record payment.");
  }
}

async function completeSale() {
  if (!cart.length) {
    showAlert(pageAlert, "Add at least one product to the cart.");
    return;
  }

  const payload = {
    customer_id: customerSelect.value ? Number(customerSelect.value) : null,
    items: cart.map((item) => ({
      product_id: item.product_id,
      quantity: item.quantity,
      selling_price: item.unit_price,
    })),
    discount: Number(discountInput.value || 0),
    tax: Number(taxInput.value || 0),
    payment_method: paymentMethodSelect.value,
    paid_amount: Number(paidInput.value || 0),
  };

  completeSaleBtn.disabled = true;
  completeSaleBtn.innerHTML = '<span class="spinner"></span> Processing...';

  try {
    const data = await api.post("/sales", payload);
    showAlert(pageAlert, `Sale ${data.sale.invoice_number} completed.`, "success");
    setTimeout(() => hideAlert(pageAlert), 3500);

    cart = [];
    discountInput.value = "0";
    taxInput.value = "0";
    paidInput.value = "0";
    customerSelect.value = "";
    renderCart();
    loadProducts(productSearch.value.trim()); // refresh stock levels shown in the grid
    loadRecentSales();
  } catch (err) {
    showAlert(pageAlert, err.message || "Failed to complete sale.");
  } finally {
    completeSaleBtn.disabled = false;
    completeSaleBtn.textContent = "Complete Sale";
  }
}

productSearch.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => loadProducts(productSearch.value.trim()), 300);
});
discountInput.addEventListener("input", recalculate);
taxInput.addEventListener("input", recalculate);
paidInput.addEventListener("input", recalculate);
completeSaleBtn.addEventListener("click", completeSale);

loadCustomers();
loadProducts();
renderCart();
loadRecentSales();

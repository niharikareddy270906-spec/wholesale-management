const pageAlert = document.getElementById("page-alert");
const tbody = document.getElementById("inventory-tbody");
const stockStatusFilter = document.getElementById("stock-status-filter");
const statCostValue = document.getElementById("stat-cost-value");
const statRetailValue = document.getElementById("stat-retail-value");
const statPotentialProfit = document.getElementById("stat-potential-profit");

const adjustBtn = document.getElementById("adjust-stock-btn");
const adjustModal = document.getElementById("adjust-modal");
const adjustModalAlert = document.getElementById("adjust-modal-alert");
const adjustModalCloseBtn = document.getElementById("adjust-modal-close-btn");
const adjustCancelBtn = document.getElementById("adjust-cancel-btn");
const adjustSaveBtn = document.getElementById("adjust-save-btn");
const adjustProductSelect = document.getElementById("adjust-product");
const adjustDirectionSelect = document.getElementById("adjust-direction");
const adjustQuantityInput = document.getElementById("adjust-quantity");

const viewMovementsBtn = document.getElementById("view-movements-btn");
const movementsModal = document.getElementById("movements-modal");
const movementsModalCloseBtn = document.getElementById("movements-modal-close-btn");
const movementsCloseBtn = document.getElementById("movements-close-btn");
const movementsList = document.getElementById("movements-list");

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

function money(value) {
  return `₹${Number(value || 0).toFixed(2)}`;
}

function stockBadge(p) {
  if (p.stock_quantity <= 0) return '<span class="badge badge-error">Out of stock</span>';
  if (p.is_low_stock) return '<span class="badge badge-warning">Low stock</span>';
  return '<span class="badge badge-success">In stock</span>';
}

async function loadValuation() {
  try {
    const data = await api.get("/inventory/valuation");
    statCostValue.textContent = money(data.total_cost_value);
    statRetailValue.textContent = money(data.total_retail_value);
    statPotentialProfit.textContent = money(data.potential_profit);
  } catch (err) {
    // Non-fatal — stat cards just stay blank.
  }
}

async function loadInventory() {
  tbody.innerHTML = '<tr class="loading-row"><td colspan="5">Loading inventory...</td></tr>';
  try {
    const params = new URLSearchParams();
    if (stockStatusFilter.value) params.set("stock_status", stockStatusFilter.value);
    const data = await api.get(`/inventory?${params.toString()}`);
    renderInventory(data.products);
  } catch (err) {
    tbody.innerHTML = `<tr class="loading-row"><td colspan="5">Failed to load inventory: ${escapeHtml(err.message)}</td></tr>`;
  }
}

function renderInventory(products) {
  if (!products.length) {
    tbody.innerHTML = '<tr><td colspan="5"><div class="empty-state">No products match this filter.</div></td></tr>';
    return;
  }

  tbody.innerHTML = products
    .map(
      (p) => `
      <tr>
        <td><strong>${escapeHtml(p.name)}</strong></td>
        <td class="text-muted">${escapeHtml(p.sku)}</td>
        <td>${p.stock_quantity} ${escapeHtml(p.unit)}</td>
        <td class="text-muted">${p.minimum_stock_level}</td>
        <td>${stockBadge(p)}</td>
      </tr>`
    )
    .join("");
}

async function loadProductOptions() {
  try {
    const data = await api.get("/products?per_page=100");
    adjustProductSelect.innerHTML =
      '<option value="">Select product...</option>' +
      data.products.map((p) => `<option value="${p.id}">${escapeHtml(p.name)} (${escapeHtml(p.sku)}) — ${p.stock_quantity} in stock</option>`).join("");
  } catch (err) {
    // Non-fatal
  }
}

function openAdjustModal() {
  adjustQuantityInput.value = "1";
  adjustDirectionSelect.value = "in";
  hideAlert(adjustModalAlert);
  adjustModal.classList.add("show");
}

function closeAdjustModal() {
  adjustModal.classList.remove("show");
}

async function saveAdjustment() {
  const productId = adjustProductSelect.value;
  const direction = adjustDirectionSelect.value;
  const quantity = Number(adjustQuantityInput.value);

  if (!productId) {
    showAlert(adjustModalAlert, "Please select a product.");
    return;
  }
  if (!quantity || quantity <= 0) {
    showAlert(adjustModalAlert, "Quantity must be greater than zero.");
    return;
  }

  adjustSaveBtn.disabled = true;
  adjustSaveBtn.innerHTML = '<span class="spinner"></span> Saving...';

  try {
    await api.post("/inventory/adjust", {
      product_id: Number(productId),
      direction,
      quantity,
    });
    closeAdjustModal();
    showAlert(pageAlert, "Stock adjustment recorded.", "success");
    setTimeout(() => hideAlert(pageAlert), 2500);
    loadInventory();
    loadValuation();
    loadProductOptions();
  } catch (err) {
    showAlert(adjustModalAlert, err.message || "Failed to adjust stock.");
  } finally {
    adjustSaveBtn.disabled = false;
    adjustSaveBtn.textContent = "Save Adjustment";
  }
}

function movementBadge(type) {
  const map = {
    purchase_in: "success",
    adjustment_in: "success",
    return_in: "success",
    sale_out: "error",
    adjustment_out: "error",
    return_out: "error",
  };
  return `<span class="badge badge-${map[type] || "neutral"}">${type.replace("_", " ")}</span>`;
}

async function openMovementsModal() {
  movementsModal.classList.add("show");
  movementsList.innerHTML = '<p class="text-muted">Loading...</p>';

  try {
    const data = await api.get("/inventory/movements?per_page=30");
    if (!data.movements.length) {
      movementsList.innerHTML = '<p class="text-muted">No stock movements recorded yet.</p>';
      return;
    }
    movementsList.innerHTML = data.movements
      .map(
        (m) => `
        <div style="padding: 10px 0; border-bottom: 1px solid var(--color-border);">
          <div style="display:flex; justify-content:space-between;">
            <strong>${escapeHtml(m.product_name || "—")}</strong>
            ${movementBadge(m.movement_type)}
          </div>
          <div class="text-muted" style="font-size:12.5px; margin-top:2px;">
            ${m.previous_stock} → ${m.new_stock} (${m.quantity > 0 ? "±" : ""}${m.quantity})
          </div>
        </div>`
      )
      .join("");
  } catch (err) {
    movementsList.innerHTML = `<p class="text-muted">Failed to load: ${escapeHtml(err.message)}</p>`;
  }
}

function closeMovementsModal() {
  movementsModal.classList.remove("show");
}

adjustBtn.addEventListener("click", openAdjustModal);
adjustModalCloseBtn.addEventListener("click", closeAdjustModal);
adjustCancelBtn.addEventListener("click", closeAdjustModal);
adjustSaveBtn.addEventListener("click", saveAdjustment);
adjustModal.addEventListener("click", (e) => {
  if (e.target === adjustModal) closeAdjustModal();
});

viewMovementsBtn.addEventListener("click", openMovementsModal);
movementsModalCloseBtn.addEventListener("click", closeMovementsModal);
movementsCloseBtn.addEventListener("click", closeMovementsModal);
movementsModal.addEventListener("click", (e) => {
  if (e.target === movementsModal) closeMovementsModal();
});

stockStatusFilter.addEventListener("change", loadInventory);

loadValuation();
loadInventory();
loadProductOptions();

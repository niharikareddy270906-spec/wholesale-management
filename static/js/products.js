const canManage = Auth.hasRole("admin", "manager");

const pageAlert = document.getElementById("page-alert");
const tbody = document.getElementById("products-tbody");
const paginationEl = document.getElementById("pagination");
const searchInput = document.getElementById("search-input");
const categoryFilter = document.getElementById("category-filter");
const stockFilter = document.getElementById("stock-filter");
const sortSelect = document.getElementById("sort-select");
const addBtn = document.getElementById("add-product-btn");

const modal = document.getElementById("product-modal");
const modalTitle = document.getElementById("modal-title");
const modalAlert = document.getElementById("modal-alert");
const modalCloseBtn = document.getElementById("modal-close-btn");
const modalCancelBtn = document.getElementById("modal-cancel-btn");
const modalSaveBtn = document.getElementById("modal-save-btn");
const productCategorySelect = document.getElementById("product-category");

const fields = {
  id: document.getElementById("product-id"),
  name: document.getElementById("product-name"),
  sku: document.getElementById("product-sku"),
  barcode: document.getElementById("product-barcode"),
  category: productCategorySelect,
  description: document.getElementById("product-description"),
  purchasePrice: document.getElementById("product-purchase-price"),
  wholesalePrice: document.getElementById("product-wholesale-price"),
  sellingPrice: document.getElementById("product-selling-price"),
  stock: document.getElementById("product-stock"),
  minStock: document.getElementById("product-min-stock"),
  unit: document.getElementById("product-unit"),
  status: document.getElementById("product-status"),
};

if (!canManage) {
  addBtn.style.display = "none";
}

let searchTimer = null;
let currentPage = 1;

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

function money(value) {
  return `₹${Number(value).toFixed(2)}`;
}

function stockBadge(product) {
  if (product.stock_quantity <= 0) {
    return '<span class="badge badge-error">Out of stock</span>';
  }
  if (product.is_low_stock) {
    return '<span class="badge badge-warning">Low stock</span>';
  }
  return '<span class="badge badge-success">In stock</span>';
}

async function loadCategoryOptions() {
  try {
    const data = await api.get("/categories");
    const options = data.categories
      .map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`)
      .join("");
    categoryFilter.innerHTML = '<option value="">All Categories</option>' + options;
    productCategorySelect.innerHTML = '<option value="">Uncategorized</option>' + options;
  } catch (_) {
    // Non-fatal — filters/select just stay empty.
  }
}

async function loadProducts(page = 1) {
  currentPage = page;
  tbody.innerHTML = '<tr class="loading-row"><td colspan="7">Loading products...</td></tr>';

  const params = new URLSearchParams();
  const q = searchInput.value.trim();
  if (q) params.set("q", q);
  if (categoryFilter.value) params.set("category_id", categoryFilter.value);
  if (stockFilter.value) params.set("stock_status", stockFilter.value);
  const [sortBy, sortDir] = sortSelect.value.split(":");
  params.set("sort_by", sortBy);
  params.set("sort_dir", sortDir);
  params.set("page", page);
  params.set("per_page", 15);

  try {
    const data = await api.get(`/products?${params.toString()}`);
    renderProducts(data.products);
    renderPagination(data.pagination);
  } catch (err) {
    tbody.innerHTML = `<tr class="loading-row"><td colspan="7">Failed to load products: ${escapeHtml(err.message)}</td></tr>`;
    paginationEl.innerHTML = "";
  }
}

function renderProducts(products) {
  if (!products.length) {
    tbody.innerHTML = '<tr><td colspan="7"><div class="empty-state">No products found.</div></td></tr>';
    return;
  }

  tbody.innerHTML = products
    .map(
      (p) => `
      <tr>
        <td><strong>${escapeHtml(p.name)}</strong></td>
        <td class="text-muted">${escapeHtml(p.sku)}</td>
        <td class="text-muted">${escapeHtml(p.category_name || "Uncategorized")}</td>
        <td>${money(p.selling_price)}</td>
        <td>${p.stock_quantity} ${escapeHtml(p.unit)}</td>
        <td>${stockBadge(p)}</td>
        <td>
          ${
            canManage
              ? `<div class="row-actions">
                  <button class="btn btn-secondary btn-sm" onclick='openEditModal(${p.id})'>Edit</button>
                  <button class="btn btn-danger btn-sm" onclick="deleteProduct(${p.id})">Delete</button>
                </div>`
              : ""
          }
        </td>
      </tr>`
    )
    .join("");
}

function renderPagination(pagination) {
  if (!pagination || pagination.total_pages <= 1) {
    paginationEl.innerHTML = pagination
      ? `<span>${pagination.total_items} product(s)</span>`
      : "";
    return;
  }

  const { page, total_pages, total_items } = pagination;
  paginationEl.innerHTML = `
    <span>Page ${page} of ${total_pages} (${total_items} products)</span>
    <div class="pagination-controls">
      <button class="btn btn-secondary btn-sm" ${page <= 1 ? "disabled" : ""} onclick="loadProducts(${page - 1})">Prev</button>
      <button class="btn btn-secondary btn-sm" ${page >= total_pages ? "disabled" : ""} onclick="loadProducts(${page + 1})">Next</button>
    </div>
  `;
}

function resetForm() {
  fields.id.value = "";
  fields.name.value = "";
  fields.sku.value = "";
  fields.barcode.value = "";
  fields.category.value = "";
  fields.description.value = "";
  fields.purchasePrice.value = "0";
  fields.wholesalePrice.value = "0";
  fields.sellingPrice.value = "";
  fields.stock.value = "0";
  fields.minStock.value = "0";
  fields.unit.value = "pcs";
  fields.status.value = "active";
}

function openAddModal() {
  resetForm();
  modalTitle.textContent = "Add Product";
  hideAlert(modalAlert);
  modal.classList.add("show");
}

async function openEditModal(id) {
  resetForm();
  modalTitle.textContent = "Edit Product";
  hideAlert(modalAlert);
  modal.classList.add("show");

  try {
    const data = await api.get(`/products/${id}`);
    const p = data.product;
    fields.id.value = p.id;
    fields.name.value = p.name;
    fields.sku.value = p.sku;
    fields.barcode.value = p.barcode || "";
    fields.category.value = p.category_id || "";
    fields.description.value = p.description || "";
    fields.purchasePrice.value = p.purchase_price;
    fields.wholesalePrice.value = p.wholesale_price;
    fields.sellingPrice.value = p.selling_price;
    fields.stock.value = p.stock_quantity;
    fields.minStock.value = p.minimum_stock_level;
    fields.unit.value = p.unit;
    fields.status.value = p.status;
  } catch (err) {
    showAlert(modalAlert, err.message || "Failed to load product details.");
  }
}

function closeModal() {
  modal.classList.remove("show");
}

async function saveProduct() {
  const name = fields.name.value.trim();
  const sku = fields.sku.value.trim();
  const sellingPrice = fields.sellingPrice.value;

  if (!name || !sku || sellingPrice === "") {
    showAlert(modalAlert, "Name, SKU, and selling price are required.");
    return;
  }

  const payload = {
    name,
    sku,
    barcode: fields.barcode.value.trim() || null,
    category_id: fields.category.value ? Number(fields.category.value) : null,
    description: fields.description.value.trim(),
    purchase_price: Number(fields.purchasePrice.value || 0),
    wholesale_price: Number(fields.wholesalePrice.value || 0),
    selling_price: Number(sellingPrice),
    stock_quantity: Number(fields.stock.value || 0),
    minimum_stock_level: Number(fields.minStock.value || 0),
    unit: fields.unit.value.trim() || "pcs",
    status: fields.status.value,
  };

  const id = fields.id.value;
  modalSaveBtn.disabled = true;
  modalSaveBtn.innerHTML = '<span class="spinner"></span> Saving...';

  try {
    if (id) {
      await api.put(`/products/${id}`, payload);
    } else {
      await api.post("/products", payload);
    }
    closeModal();
    showAlert(pageAlert, "Product saved successfully.", "success");
    setTimeout(() => hideAlert(pageAlert), 2500);
    loadProducts(currentPage);
  } catch (err) {
    showAlert(modalAlert, err.message || "Failed to save product.");
  } finally {
    modalSaveBtn.disabled = false;
    modalSaveBtn.textContent = "Save";
  }
}

async function deleteProduct(id) {
  if (!confirm("Delete this product? This cannot be undone.")) return;

  try {
    await api.delete(`/products/${id}`);
    showAlert(pageAlert, "Product deleted.", "success");
    setTimeout(() => hideAlert(pageAlert), 2500);
    loadProducts(currentPage);
  } catch (err) {
    showAlert(pageAlert, err.message || "Failed to delete product.");
  }
}

addBtn.addEventListener("click", openAddModal);
modalCloseBtn.addEventListener("click", closeModal);
modalCancelBtn.addEventListener("click", closeModal);
modalSaveBtn.addEventListener("click", saveProduct);
modal.addEventListener("click", (e) => {
  if (e.target === modal) closeModal();
});

searchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => loadProducts(1), 300);
});
categoryFilter.addEventListener("change", () => loadProducts(1));
stockFilter.addEventListener("change", () => loadProducts(1));
sortSelect.addEventListener("change", () => loadProducts(1));

loadCategoryOptions();
loadProducts(1);

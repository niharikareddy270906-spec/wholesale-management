const canManage = Auth.hasRole("admin", "manager");

const pageAlert = document.getElementById("page-alert");
const tbody = document.getElementById("categories-tbody");
const searchInput = document.getElementById("search-input");
const addBtn = document.getElementById("add-category-btn");

const modal = document.getElementById("category-modal");
const modalTitle = document.getElementById("modal-title");
const modalAlert = document.getElementById("modal-alert");
const modalCloseBtn = document.getElementById("modal-close-btn");
const modalCancelBtn = document.getElementById("modal-cancel-btn");
const modalSaveBtn = document.getElementById("modal-save-btn");

const categoryIdInput = document.getElementById("category-id");
const nameInput = document.getElementById("category-name");
const descriptionInput = document.getElementById("category-description");

if (!canManage) {
  addBtn.style.display = "none";
}

let searchTimer = null;

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

function formatDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

async function loadCategories() {
  tbody.innerHTML = '<tr class="loading-row"><td colspan="5">Loading categories...</td></tr>';
  try {
    const q = searchInput.value.trim();
    const data = await api.get(`/categories${q ? `?q=${encodeURIComponent(q)}` : ""}`);
    renderCategories(data.categories);
  } catch (err) {
    tbody.innerHTML = `<tr class="loading-row"><td colspan="5">Failed to load categories: ${escapeHtml(err.message)}</td></tr>`;
  }
}

function renderCategories(categories) {
  if (!categories.length) {
    tbody.innerHTML = '<tr><td colspan="5"><div class="empty-state">No categories found.</div></td></tr>';
    return;
  }

  tbody.innerHTML = categories
    .map(
      (c) => `
      <tr>
        <td><strong>${escapeHtml(c.name)}</strong></td>
        <td class="text-muted">${escapeHtml(c.description || "—")}</td>
        <td>${c.product_count ?? "—"}</td>
        <td class="text-muted">${formatDate(c.created_at)}</td>
        <td>
          ${
            canManage
              ? `<div class="row-actions">
                  <button class="btn btn-secondary btn-sm" onclick="openEditModal(${c.id}, '${encodeURIComponent(c.name)}', '${encodeURIComponent(c.description || "")}')">Edit</button>
                  <button class="btn btn-danger btn-sm" onclick="deleteCategory(${c.id})">Delete</button>
                </div>`
              : ""
          }
        </td>
      </tr>`
    )
    .join("");
}

function openAddModal() {
  categoryIdInput.value = "";
  nameInput.value = "";
  descriptionInput.value = "";
  modalTitle.textContent = "Add Category";
  hideAlert(modalAlert);
  modal.classList.add("show");
}

function openEditModal(id, encodedName, encodedDescription) {
  categoryIdInput.value = id;
  nameInput.value = decodeURIComponent(encodedName);
  descriptionInput.value = decodeURIComponent(encodedDescription);
  modalTitle.textContent = "Edit Category";
  hideAlert(modalAlert);
  modal.classList.add("show");
}

function closeModal() {
  modal.classList.remove("show");
}

async function saveCategory() {
  const name = nameInput.value.trim();
  if (!name) {
    showAlert(modalAlert, "Category name is required.");
    return;
  }

  const id = categoryIdInput.value;
  const payload = { name, description: descriptionInput.value.trim() };

  modalSaveBtn.disabled = true;
  modalSaveBtn.innerHTML = '<span class="spinner"></span> Saving...';

  try {
    if (id) {
      await api.put(`/categories/${id}`, payload);
    } else {
      await api.post("/categories", payload);
    }
    closeModal();
    showAlert(pageAlert, "Category saved successfully.", "success");
    setTimeout(() => hideAlert(pageAlert), 2500);
    loadCategories();
  } catch (err) {
    showAlert(modalAlert, err.message || "Failed to save category.");
  } finally {
    modalSaveBtn.disabled = false;
    modalSaveBtn.textContent = "Save";
  }
}

async function deleteCategory(id) {
  if (!confirm("Delete this category? Products in it will become uncategorized.")) return;

  try {
    await api.delete(`/categories/${id}`);
    showAlert(pageAlert, "Category deleted.", "success");
    setTimeout(() => hideAlert(pageAlert), 2500);
    loadCategories();
  } catch (err) {
    showAlert(pageAlert, err.message || "Failed to delete category.");
  }
}

addBtn.addEventListener("click", openAddModal);
modalCloseBtn.addEventListener("click", closeModal);
modalCancelBtn.addEventListener("click", closeModal);
modalSaveBtn.addEventListener("click", saveCategory);
modal.addEventListener("click", (e) => {
  if (e.target === modal) closeModal();
});

searchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadCategories, 300);
});

loadCategories();

const pageAlert = document.getElementById("page-alert");
const tbody = document.getElementById("suppliers-tbody");
const searchInput = document.getElementById("search-input");
const addBtn = document.getElementById("add-supplier-btn");

const modal = document.getElementById("supplier-modal");
const modalTitle = document.getElementById("modal-title");
const modalAlert = document.getElementById("modal-alert");
const modalCloseBtn = document.getElementById("modal-close-btn");
const modalCancelBtn = document.getElementById("modal-cancel-btn");
const modalSaveBtn = document.getElementById("modal-save-btn");

const fields = {
  id: document.getElementById("supplier-id"),
  name: document.getElementById("supplier-name"),
  company: document.getElementById("supplier-company"),
  phone: document.getElementById("supplier-phone"),
  email: document.getElementById("supplier-email"),
  address: document.getElementById("supplier-address"),
  gst: document.getElementById("supplier-gst"),
  openingBalance: document.getElementById("supplier-opening-balance"),
};

let searchTimer = null;

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

function money(value) {
  return `₹${Number(value).toFixed(2)}`;
}

async function loadSuppliers() {
  tbody.innerHTML = '<tr class="loading-row"><td colspan="6">Loading suppliers...</td></tr>';
  try {
    const q = searchInput.value.trim();
    const data = await api.get(`/suppliers${q ? `?q=${encodeURIComponent(q)}` : ""}`);
    renderSuppliers(data.suppliers);
  } catch (err) {
    tbody.innerHTML = `<tr class="loading-row"><td colspan="6">Failed to load suppliers: ${escapeHtml(err.message)}</td></tr>`;
  }
}

function renderSuppliers(suppliers) {
  if (!suppliers.length) {
    tbody.innerHTML = '<tr><td colspan="6"><div class="empty-state">No suppliers found.</div></td></tr>';
    return;
  }

  tbody.innerHTML = suppliers
    .map(
      (s) => `
      <tr>
        <td><strong>${escapeHtml(s.name)}</strong></td>
        <td class="text-muted">${escapeHtml(s.company_name || "—")}</td>
        <td class="text-muted">${escapeHtml(s.phone || "—")}</td>
        <td class="text-muted">${escapeHtml(s.email || "—")}</td>
        <td>${money(s.opening_balance)}</td>
        <td>
          <div class="row-actions">
            <button class="btn btn-secondary btn-sm" onclick="openEditModal(${s.id})">Edit</button>
            <button class="btn btn-danger btn-sm" onclick="deleteSupplier(${s.id})">Delete</button>
          </div>
        </td>
      </tr>`
    )
    .join("");
}

function resetForm() {
  fields.id.value = "";
  fields.name.value = "";
  fields.company.value = "";
  fields.phone.value = "";
  fields.email.value = "";
  fields.address.value = "";
  fields.gst.value = "";
  fields.openingBalance.value = "0";
}

function openAddModal() {
  resetForm();
  modalTitle.textContent = "Add Supplier";
  hideAlert(modalAlert);
  modal.classList.add("show");
}

async function openEditModal(id) {
  resetForm();
  modalTitle.textContent = "Edit Supplier";
  hideAlert(modalAlert);
  modal.classList.add("show");

  try {
    const data = await api.get(`/suppliers/${id}`);
    const s = data.supplier;
    fields.id.value = s.id;
    fields.name.value = s.name;
    fields.company.value = s.company_name || "";
    fields.phone.value = s.phone || "";
    fields.email.value = s.email || "";
    fields.address.value = s.address || "";
    fields.gst.value = s.gst_number || "";
    fields.openingBalance.value = s.opening_balance;
  } catch (err) {
    showAlert(modalAlert, err.message || "Failed to load supplier details.");
  }
}

function closeModal() {
  modal.classList.remove("show");
}

async function saveSupplier() {
  const name = fields.name.value.trim();
  if (!name) {
    showAlert(modalAlert, "Supplier name is required.");
    return;
  }

  const payload = {
    name,
    company_name: fields.company.value.trim(),
    phone: fields.phone.value.trim(),
    email: fields.email.value.trim(),
    address: fields.address.value.trim(),
    gst_number: fields.gst.value.trim(),
    opening_balance: Number(fields.openingBalance.value || 0),
  };

  const id = fields.id.value;
  modalSaveBtn.disabled = true;
  modalSaveBtn.innerHTML = '<span class="spinner"></span> Saving...';

  try {
    if (id) {
      await api.put(`/suppliers/${id}`, payload);
    } else {
      await api.post("/suppliers", payload);
    }
    closeModal();
    showAlert(pageAlert, "Supplier saved successfully.", "success");
    setTimeout(() => hideAlert(pageAlert), 2500);
    loadSuppliers();
  } catch (err) {
    showAlert(modalAlert, err.message || "Failed to save supplier.");
  } finally {
    modalSaveBtn.disabled = false;
    modalSaveBtn.textContent = "Save";
  }
}

async function deleteSupplier(id) {
  if (!confirm("Delete this supplier?")) return;

  try {
    await api.delete(`/suppliers/${id}`);
    showAlert(pageAlert, "Supplier deleted.", "success");
    setTimeout(() => hideAlert(pageAlert), 2500);
    loadSuppliers();
  } catch (err) {
    showAlert(pageAlert, err.message || "Failed to delete supplier.");
  }
}

addBtn.addEventListener("click", openAddModal);
modalCloseBtn.addEventListener("click", closeModal);
modalCancelBtn.addEventListener("click", closeModal);
modalSaveBtn.addEventListener("click", saveSupplier);
modal.addEventListener("click", (e) => {
  if (e.target === modal) closeModal();
});

searchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadSuppliers, 300);
});

loadSuppliers();

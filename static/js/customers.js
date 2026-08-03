const canEdit = Auth.hasRole("admin", "manager", "sales_staff");
const canDelete = Auth.hasRole("admin", "manager");

const pageAlert = document.getElementById("page-alert");
const tbody = document.getElementById("customers-tbody");
const searchInput = document.getElementById("search-input");
const addBtn = document.getElementById("add-customer-btn");

const modal = document.getElementById("customer-modal");
const modalTitle = document.getElementById("modal-title");
const modalAlert = document.getElementById("modal-alert");
const modalCloseBtn = document.getElementById("modal-close-btn");
const modalCancelBtn = document.getElementById("modal-cancel-btn");
const modalSaveBtn = document.getElementById("modal-save-btn");

const fields = {
  id: document.getElementById("customer-id"),
  name: document.getElementById("customer-name"),
  phone: document.getElementById("customer-phone"),
  email: document.getElementById("customer-email"),
  address: document.getElementById("customer-address"),
  gst: document.getElementById("customer-gst"),
  openingBalance: document.getElementById("customer-opening-balance"),
};

if (!canEdit) {
  addBtn.style.display = "none";
}

let searchTimer = null;

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

function money(value) {
  return `₹${Number(value).toFixed(2)}`;
}

async function loadCustomers() {
  tbody.innerHTML = '<tr class="loading-row"><td colspan="5">Loading customers...</td></tr>';
  try {
    const q = searchInput.value.trim();
    const data = await api.get(`/customers${q ? `?q=${encodeURIComponent(q)}` : ""}`);
    renderCustomers(data.customers);
  } catch (err) {
    tbody.innerHTML = `<tr class="loading-row"><td colspan="5">Failed to load customers: ${escapeHtml(err.message)}</td></tr>`;
  }
}

function renderCustomers(customers) {
  if (!customers.length) {
    tbody.innerHTML = '<tr><td colspan="5"><div class="empty-state">No customers found.</div></td></tr>';
    return;
  }

  tbody.innerHTML = customers
    .map(
      (c) => `
      <tr>
        <td><strong>${escapeHtml(c.name)}</strong></td>
        <td class="text-muted">${escapeHtml(c.phone || "—")}</td>
        <td class="text-muted">${escapeHtml(c.email || "—")}</td>
        <td>${money(c.opening_balance)}</td>
        <td>
          <div class="row-actions">
            ${canEdit ? `<button class="btn btn-secondary btn-sm" onclick="openEditModal(${c.id})">Edit</button>` : ""}
            ${canDelete ? `<button class="btn btn-danger btn-sm" onclick="deleteCustomer(${c.id})">Delete</button>` : ""}
          </div>
        </td>
      </tr>`
    )
    .join("");
}

function resetForm() {
  fields.id.value = "";
  fields.name.value = "";
  fields.phone.value = "";
  fields.email.value = "";
  fields.address.value = "";
  fields.gst.value = "";
  fields.openingBalance.value = "0";
}

function openAddModal() {
  resetForm();
  modalTitle.textContent = "Add Customer";
  hideAlert(modalAlert);
  modal.classList.add("show");
}

async function openEditModal(id) {
  resetForm();
  modalTitle.textContent = "Edit Customer";
  hideAlert(modalAlert);
  modal.classList.add("show");

  try {
    const data = await api.get(`/customers/${id}`);
    const c = data.customer;
    fields.id.value = c.id;
    fields.name.value = c.name;
    fields.phone.value = c.phone || "";
    fields.email.value = c.email || "";
    fields.address.value = c.address || "";
    fields.gst.value = c.gst_number || "";
    fields.openingBalance.value = c.opening_balance;
  } catch (err) {
    showAlert(modalAlert, err.message || "Failed to load customer details.");
  }
}

function closeModal() {
  modal.classList.remove("show");
}

async function saveCustomer() {
  const name = fields.name.value.trim();
  if (!name) {
    showAlert(modalAlert, "Customer name is required.");
    return;
  }

  const payload = {
    name,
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
      await api.put(`/customers/${id}`, payload);
    } else {
      await api.post("/customers", payload);
    }
    closeModal();
    showAlert(pageAlert, "Customer saved successfully.", "success");
    setTimeout(() => hideAlert(pageAlert), 2500);
    loadCustomers();
  } catch (err) {
    showAlert(modalAlert, err.message || "Failed to save customer.");
  } finally {
    modalSaveBtn.disabled = false;
    modalSaveBtn.textContent = "Save";
  }
}

async function deleteCustomer(id) {
  if (!confirm("Delete this customer?")) return;

  try {
    await api.delete(`/customers/${id}`);
    showAlert(pageAlert, "Customer deleted.", "success");
    setTimeout(() => hideAlert(pageAlert), 2500);
    loadCustomers();
  } catch (err) {
    showAlert(pageAlert, err.message || "Failed to delete customer.");
  }
}

addBtn.addEventListener("click", openAddModal);
modalCloseBtn.addEventListener("click", closeModal);
modalCancelBtn.addEventListener("click", closeModal);
modalSaveBtn.addEventListener("click", saveCustomer);
modal.addEventListener("click", (e) => {
  if (e.target === modal) closeModal();
});

searchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadCustomers, 300);
});

loadCustomers();

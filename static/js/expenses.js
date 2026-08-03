const pageAlert = document.getElementById("page-alert");
const tbody = document.getElementById("expenses-tbody");
const statTotal = document.getElementById("stat-total");
const categoryFilter = document.getElementById("category-filter");
const dateFromFilter = document.getElementById("date-from-filter");
const dateToFilter = document.getElementById("date-to-filter");
const addBtn = document.getElementById("add-expense-btn");

const modal = document.getElementById("expense-modal");
const modalTitle = document.getElementById("modal-title");
const modalAlert = document.getElementById("modal-alert");
const modalCloseBtn = document.getElementById("modal-close-btn");
const modalCancelBtn = document.getElementById("modal-cancel-btn");
const modalSaveBtn = document.getElementById("modal-save-btn");

const fields = {
  id: document.getElementById("expense-id"),
  category: document.getElementById("expense-category"),
  amount: document.getElementById("expense-amount"),
  date: document.getElementById("expense-date"),
  description: document.getElementById("expense-description"),
};

let searchTimer = null;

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
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

async function loadExpenses() {
  tbody.innerHTML = '<tr class="loading-row"><td colspan="5">Loading expenses...</td></tr>';

  const params = new URLSearchParams();
  if (categoryFilter.value.trim()) params.set("category", categoryFilter.value.trim());
  if (dateFromFilter.value) params.set("date_from", dateFromFilter.value);
  if (dateToFilter.value) params.set("date_to", dateToFilter.value);
  params.set("per_page", "50");

  try {
    const data = await api.get(`/expenses?${params.toString()}`);
    renderExpenses(data.expenses);
    statTotal.textContent = money(data.total_amount);
  } catch (err) {
    tbody.innerHTML = `<tr class="loading-row"><td colspan="5">Failed to load expenses: ${escapeHtml(err.message)}</td></tr>`;
  }
}

function renderExpenses(expenses) {
  if (!expenses.length) {
    tbody.innerHTML = '<tr><td colspan="5"><div class="empty-state">No expenses recorded yet.</div></td></tr>';
    return;
  }

  tbody.innerHTML = expenses
    .map(
      (e) => `
      <tr>
        <td class="text-muted">${formatDate(e.expense_date)}</td>
        <td><strong>${escapeHtml(e.category)}</strong></td>
        <td class="text-muted">${escapeHtml(e.description || "—")}</td>
        <td>${money(e.amount)}</td>
        <td>
          <div class="row-actions">
            <button class="btn btn-secondary btn-sm" onclick="openEditModal(${e.id})">Edit</button>
            <button class="btn btn-danger btn-sm" onclick="deleteExpense(${e.id})">Delete</button>
          </div>
        </td>
      </tr>`
    )
    .join("");
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function resetForm() {
  fields.id.value = "";
  fields.category.value = "";
  fields.amount.value = "";
  fields.date.value = todayIso();
  fields.description.value = "";
}

function openAddModal() {
  resetForm();
  modalTitle.textContent = "Add Expense";
  hideAlert(modalAlert);
  modal.classList.add("show");
}

async function openEditModal(id) {
  resetForm();
  modalTitle.textContent = "Edit Expense";
  hideAlert(modalAlert);
  modal.classList.add("show");

  try {
    const data = await api.get(`/expenses/${id}`);
    const e = data.expense;
    fields.id.value = e.id;
    fields.category.value = e.category;
    fields.amount.value = e.amount;
    fields.date.value = e.expense_date;
    fields.description.value = e.description || "";
  } catch (err) {
    showAlert(modalAlert, err.message || "Failed to load expense details.");
  }
}

function closeModal() {
  modal.classList.remove("show");
}

async function saveExpense() {
  const category = fields.category.value.trim();
  const amount = Number(fields.amount.value);
  const date = fields.date.value;

  if (!category || !amount || amount <= 0 || !date) {
    showAlert(modalAlert, "Category, a positive amount, and a date are required.");
    return;
  }

  const payload = {
    category,
    amount,
    expense_date: date,
    description: fields.description.value.trim(),
  };

  const id = fields.id.value;
  modalSaveBtn.disabled = true;
  modalSaveBtn.innerHTML = '<span class="spinner"></span> Saving...';

  try {
    if (id) {
      await api.put(`/expenses/${id}`, payload);
    } else {
      await api.post("/expenses", payload);
    }
    closeModal();
    showAlert(pageAlert, "Expense saved successfully.", "success");
    setTimeout(() => hideAlert(pageAlert), 2500);
    loadExpenses();
  } catch (err) {
    showAlert(modalAlert, err.message || "Failed to save expense.");
  } finally {
    modalSaveBtn.disabled = false;
    modalSaveBtn.textContent = "Save";
  }
}

async function deleteExpense(id) {
  if (!confirm("Delete this expense?")) return;

  try {
    await api.delete(`/expenses/${id}`);
    showAlert(pageAlert, "Expense deleted.", "success");
    setTimeout(() => hideAlert(pageAlert), 2500);
    loadExpenses();
  } catch (err) {
    showAlert(pageAlert, err.message || "Failed to delete expense.");
  }
}

addBtn.addEventListener("click", openAddModal);
modalCloseBtn.addEventListener("click", closeModal);
modalCancelBtn.addEventListener("click", closeModal);
modalSaveBtn.addEventListener("click", saveExpense);
modal.addEventListener("click", (e) => {
  if (e.target === modal) closeModal();
});

categoryFilter.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadExpenses, 300);
});
dateFromFilter.addEventListener("change", loadExpenses);
dateToFilter.addEventListener("change", loadExpenses);

loadExpenses();

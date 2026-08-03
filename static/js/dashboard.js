const pageAlert = document.getElementById("page-alert");

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

function money(value) {
  return `₹${Number(value || 0).toFixed(2)}`;
}

function statusBadge(status) {
  const map = { paid: "success", partial: "warning", unpaid: "error" };
  return `<span class="badge badge-${map[status] || "neutral"}">${status}</span>`;
}

function isoDateNDaysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

async function loadDashboard() {
  try {
    const data = await api.get("/dashboard");

    document.getElementById("stat-total-sales").textContent = money(data.total_sales);
    document.getElementById("stat-total-purchases").textContent = money(data.total_purchases);
    document.getElementById("stat-net-profit").textContent = money(data.net_profit);
    document.getElementById("stat-low-stock").textContent = data.low_stock_count;
    document.getElementById("stat-products").textContent = data.product_count;
    document.getElementById("stat-customers").textContent = data.customer_count;
    document.getElementById("stat-suppliers").textContent = data.supplier_count;
    document.getElementById("stat-out-of-stock").textContent = data.out_of_stock_count;

    renderRecentSales(data.recent_sales);
    renderRecentPurchases(data.recent_purchases);
  } catch (err) {
    showAlert(pageAlert, err.message || "Failed to load dashboard data.");
  }
}

function renderRecentSales(sales) {
  const el = document.getElementById("recent-sales");
  if (!sales.length) {
    el.innerHTML = '<p class="text-muted">No sales recorded yet.</p>';
    return;
  }
  el.innerHTML = sales
    .map(
      (s) => `
      <div class="activity-row">
        <div>
          <strong>${escapeHtml(s.invoice_number)}</strong>
          <div class="text-muted" style="font-size:11.5px;">${escapeHtml(s.customer_name || "Walk-in")}</div>
        </div>
        <div style="text-align:right;">
          <div>${money(s.total_amount)}</div>
          <div style="margin-top:2px;">${statusBadge(s.payment_status)}</div>
        </div>
      </div>`
    )
    .join("");
}

function renderRecentPurchases(purchases) {
  const el = document.getElementById("recent-purchases");
  if (!purchases.length) {
    el.innerHTML = '<p class="text-muted">No purchases recorded yet.</p>';
    return;
  }
  el.innerHTML = purchases
    .map(
      (p) => `
      <div class="activity-row">
        <div>
          <strong>${escapeHtml(p.invoice_number)}</strong>
          <div class="text-muted" style="font-size:11.5px;">${escapeHtml(p.supplier_name || "—")}</div>
        </div>
        <div style="text-align:right;">
          <div>${money(p.total_amount)}</div>
          <div style="margin-top:2px;">${statusBadge(p.payment_status)}</div>
        </div>
      </div>`
    )
    .join("");
}

async function loadSalesChart() {
  const chartCard = document.getElementById("sales-chart").closest(".card");
  try {
    const params = new URLSearchParams({
      period: "daily",
      date_from: isoDateNDaysAgo(13),
      date_to: isoDateNDaysAgo(0),
    });
    const data = await api.get(`/reports/sales?${params.toString()}`);

    const ctx = document.getElementById("sales-chart").getContext("2d");
    new Chart(ctx, {
      type: "line",
      data: {
        labels: data.data.map((d) => d.period),
        datasets: [
          {
            label: "Sales",
            data: data.data.map((d) => d.total_sales),
            borderColor: "#2563eb",
            backgroundColor: "rgba(37, 99, 235, 0.1)",
            tension: 0.3,
            fill: true,
          },
        ],
      },
      options: {
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true } },
      },
    });
  } catch (err) {
    // Sales/Inventory staff don't have report access — hide the chart card
    // gracefully rather than showing a 403 error on the dashboard.
    if (err.status === 403) {
      chartCard.style.display = "none";
    } else {
      chartCard.innerHTML = `<p class="text-muted">Failed to load sales chart: ${escapeHtml(err.message)}</p>`;
    }
  }
}

loadDashboard();
loadSalesChart();

/**
 * layout.js — renders the sidebar + topbar shell on every protected page.
 * Call renderLayout({ title, active }) after requireAuth() has passed.
 */

const NAV_ITEMS = [
  { href: "/dashboard.html", label: "Dashboard", icon: "▦", roles: null },
  { href: "/products.html", label: "Products", icon: "📦", roles: null },
  { href: "/categories.html", label: "Categories", icon: "🗂", roles: null },
  {
    href: "/suppliers.html",
    label: "Suppliers",
    icon: "🚚",
    roles: ["admin", "manager"],
  },
  { href: "/customers.html", label: "Customers", icon: "👥", roles: null },
  {
    href: "/purchases.html",
    label: "Purchases",
    icon: "🧾",
    roles: ["admin", "manager"],
  },
  {
    href: "/sales.html",
    label: "Sales / POS",
    icon: "🛒",
    roles: ["admin", "manager", "sales_staff"],
  },
  {
    href: "/inventory.html",
    label: "Inventory",
    icon: "🏷",
    roles: ["admin", "manager", "inventory_staff"],
  },
  {
    href: "/expenses.html",
    label: "Expenses",
    icon: "💵",
    roles: ["admin", "manager"],
  },
  {
    href: "/reports.html",
    label: "Reports",
    icon: "📊",
    roles: ["admin", "manager"],
  },
];

function renderLayout({ title = "", active = "" } = {}) {
  const user = Auth.getUser();
  if (!user) return;

  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.roles || item.roles.includes(user.role)
  );

  const navHtml = visibleItems
    .map((item) => {
      const isActive = item.href === active ? "active" : "";
      return `
        <a class="sidebar-link ${isActive}" href="${item.href}">
          <span class="sidebar-icon">${item.icon}</span>
          <span>${item.label}</span>
        </a>`;
    })
    .join("");

  const initials = user.full_name
    ? user.full_name
        .split(" ")
        .map((p) => p[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "U";

  const shell = document.createElement("div");
  shell.innerHTML = `
    <aside class="sidebar">
      <div class="sidebar-brand">
        <div class="sidebar-brand-icon">W</div>
        <div class="sidebar-brand-text">Wholesale Manager</div>
      </div>
      <nav class="sidebar-nav">${navHtml}</nav>
    </aside>

    <header class="topbar">
      <div class="topbar-title">${title}</div>
      <div class="topbar-user">
        <div class="topbar-user-info">
          <div class="topbar-user-name">${user.full_name}</div>
          <div class="topbar-user-role">${user.role.replace("_", " ")}</div>
        </div>
        <div class="avatar">${initials}</div>
        <button class="btn-logout" id="logout-btn">Logout</button>
      </div>
    </header>
  `;

  document.body.prepend(shell.querySelector("header"));
  document.body.prepend(shell.querySelector("aside"));

  document.getElementById("logout-btn").addEventListener("click", async () => {
    try {
      await api.post("/auth/logout", {});
    } catch (_) {
      // Even if the request fails, clear the local session.
    }
    Auth.clear();
    window.location.href = "/login.html";
  });
}

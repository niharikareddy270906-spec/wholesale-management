document.addEventListener("DOMContentLoaded", () => {
  // Already logged in? Skip straight to the dashboard.
  if (Auth.isLoggedIn()) {
    window.location.href = "/dashboard.html";
    return;
  }

  const form = document.getElementById("login-form");
  const alertBox = document.getElementById("login-alert");
  const submitBtn = document.getElementById("login-submit");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAlert(alertBox);

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    if (!email || !password) {
      showAlert(alertBox, "Please enter both email and password.");
      return;
    }

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner"></span> Signing in...';

    try {
      const data = await api.post("/auth/login", { email, password }, { auth: false });
      Auth.setToken(data.access_token);
      Auth.setUser(data.user);
      window.location.href = "/dashboard.html";
    } catch (err) {
      showAlert(alertBox, err.message || "Login failed. Please try again.");
      submitBtn.disabled = false;
      submitBtn.textContent = "Sign In";
    }
  });
});

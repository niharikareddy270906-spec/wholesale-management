document.addEventListener("DOMContentLoaded", () => {
  if (Auth.isLoggedIn()) {
    window.location.href = "/dashboard.html";
    return;
  }

  const form = document.getElementById("register-form");
  const alertBox = document.getElementById("register-alert");
  const submitBtn = document.getElementById("register-submit");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAlert(alertBox);

    const full_name = document.getElementById("full_name").value.trim();
    const email = document.getElementById("email").value.trim();
    const phone = document.getElementById("phone").value.trim();
    const role = document.getElementById("role").value;
    const password = document.getElementById("password").value;
    const confirm_password = document.getElementById("confirm_password").value;

    if (!full_name || !email || !password) {
      showAlert(alertBox, "Please fill in all required fields.");
      return;
    }

    if (password.length < 6) {
      showAlert(alertBox, "Password must be at least 6 characters.");
      return;
    }

    if (password !== confirm_password) {
      showAlert(alertBox, "Passwords do not match.");
      return;
    }

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner"></span> Creating account...';

    try {
      await api.post(
        "/auth/register",
        { full_name, email, phone, role, password },
        { auth: false }
      );
      showAlert(
        alertBox,
        "Account created successfully! Redirecting to login...",
        "success"
      );
      setTimeout(() => {
        window.location.href = "/login.html";
      }, 1200);
    } catch (err) {
      showAlert(alertBox, err.message || "Registration failed. Please try again.");
      submitBtn.disabled = false;
      submitBtn.textContent = "Create Account";
    }
  });
});

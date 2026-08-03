/**
 * api.js — shared fetch wrapper + auth/session helpers.
 * Loaded on every page. Attaches the JWT to every request automatically
 * and redirects to the login page on 401 responses.
 */

const API_BASE_URL = "/api";
const TOKEN_KEY = "wms_access_token";
const USER_KEY = "wms_current_user";

const Auth = {
  getToken() {
    return localStorage.getItem(TOKEN_KEY);
  },

  setToken(token) {
    localStorage.setItem(TOKEN_KEY, token);
  },

  getUser() {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  },

  setUser(user) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  },

  isLoggedIn() {
    return Boolean(this.getToken());
  },

  hasRole(...roles) {
    const user = this.getUser();
    return Boolean(user && roles.includes(user.role));
  },

  clear() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  },

  redirectToLogin() {
    this.clear();
    if (!window.location.pathname.endsWith("login.html")) {
      window.location.href = "/login.html";
    }
  },
};

/**
 * Core request wrapper. Automatically:
 *  - prefixes API_BASE_URL
 *  - attaches Authorization: Bearer <token>
 *  - sets JSON headers for non-GET requests with a body
 *  - redirects to login on 401
 *
 * Returns parsed JSON body. Throws an Error with `.status` and `.data`
 * set on failure so callers can show a useful message.
 */
async function apiRequest(path, { method = "GET", body = null, auth = true } = {}) {
  const headers = {};

  if (body !== null && body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (auth) {
    const token = Auth.getToken();
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== null && body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (networkErr) {
    const err = new Error(
      "Could not reach the server. Please check your connection and try again."
    );
    err.status = 0;
    throw err;
  }

  let data = null;
  try {
    data = await response.json();
  } catch (_) {
    data = null;
  }

  if (response.status === 401 && auth) {
    Auth.redirectToLogin();
  }

  if (!response.ok) {
    const message = (data && (data.error || data.message)) || "Request failed";
    const err = new Error(message);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}

const api = {
  get: (path, opts = {}) => apiRequest(path, { ...opts, method: "GET" }),
  post: (path, body, opts = {}) => apiRequest(path, { ...opts, method: "POST", body }),
  put: (path, body, opts = {}) => apiRequest(path, { ...opts, method: "PUT", body }),
  delete: (path, opts = {}) => apiRequest(path, { ...opts, method: "DELETE" }),
};

/**
 * Call at the top of any protected page to enforce login (and optionally
 * a set of allowed roles). Redirects and halts execution if the check
 * fails.
 */
function requireAuth(allowedRoles = null) {
  if (!Auth.isLoggedIn()) {
    Auth.redirectToLogin();
    throw new Error("redirecting-to-login");
  }
  if (allowedRoles && !Auth.hasRole(...allowedRoles)) {
    window.location.href = "/dashboard.html";
    throw new Error("redirecting-forbidden");
  }
}

function showAlert(el, message, type = "error") {
  el.textContent = message;
  el.className = `alert alert-${type} show`;
}

function hideAlert(el) {
  el.className = "alert";
  el.textContent = "";
}

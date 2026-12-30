/**
 * Tiny API helper shared by all frontend pages.
 * All requests carry the JWT automatically when present.
 */
const API_BASE = "/api";

const getToken = () => localStorage.getItem("token");

const setSession = (token, user) => {
  localStorage.setItem("token", token);
  localStorage.setItem("user", JSON.stringify(user));
};

const clearSession = () => {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
};

/**
 * @param {string} path  e.g. "/auth/login"
 * @param {object} options { method, body, auth }
 * @returns {Promise<{status:number, data:any}>}
 */
async function api(path, { method = "GET", body, auth = false } = {}) {
  const headers = { "Content-Type": "application/json" };

  const token = getToken();
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(API_BASE + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = { status: "false", message: "Unexpected server response" };
  }

  if (!res.ok) {
    const err = new Error(data?.message || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }

  return data;
}

/** Redirect to login if there is no valid session */
function requireAuth() {
  if (!getToken()) {
    window.location.href = "/";
    return false;
  }
  return true;
}

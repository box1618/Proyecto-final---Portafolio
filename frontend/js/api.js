window.Artfolio = (() => {
  const baseUrl = window.ARTFOLIO_CONFIG.apiBaseUrl.replace(/\/$/, "");
  const tokenKey = "artfolioToken";

  class ApiError extends Error {
    constructor(message, status, data) {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.data = data;
    }
  }

  function getToken() {
    return sessionStorage.getItem(tokenKey) || localStorage.getItem(tokenKey);
  }

  function clearToken() {
    localStorage.removeItem(tokenKey);
    sessionStorage.removeItem(tokenKey);
  }

  function setToken(token, remember) {
    clearToken();
    (remember ? localStorage : sessionStorage).setItem(tokenKey, token);
  }

  function goToLogin(returnTo) {
    clearToken();
    const target = returnTo ? `login.html?returnTo=${encodeURIComponent(returnTo)}` : "login.html";
    window.location.replace(target);
  }

  function showStatus(element, message, tone = "error") {
    if (!element) return;
    element.hidden = false;
    element.textContent = message;
    element.classList.toggle("error", tone === "error");
    element.classList.toggle("success", tone === "success");
  }

  function getInitials(name) {
    return (name || "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase();
  }

  function formatPrice(value) {
    return `$${Number(value).toFixed(2)} USD`;
  }

  function formatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? "Fecha no disponible"
      : new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric" }).format(date);
  }

  const STATUS_LABELS = {
    pending: "Pendiente",
    accepted: "Aceptada",
    in_progress: "En progreso",
    completed: "Completada",
    rejected: "Rechazada"
  };

  function statusLabel(status) {
    return STATUS_LABELS[status] || "Estado no disponible";
  }

  async function request(path, options = {}) {
    const {
      method = "GET",
      body,
      token = getToken(),
      headers: extraHeaders,
      ...rest
    } = options;

    const headers = new Headers(extraHeaders || {});
    if (token) headers.set("Authorization", `Bearer ${token}`);

    let requestBody = body;
    if (body !== undefined && !(body instanceof FormData)) {
      if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
      requestBody = JSON.stringify(body);
    }

    const response = await fetch(`${baseUrl}${path}`, {
      ...rest,
      method,
      headers,
      body: requestBody
    });

    const text = await response.text();
    let data = {};
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        const preview = text.trim().slice(0, 180);
        throw new ApiError(
          response.ok
            ? "El servidor devolvió una respuesta no válida."
            : `El servidor respondió (${response.status}): ${preview}`,
          response.status,
          text
        );
      }
    }

    if (!response.ok) {
      throw new ApiError(
        data.error || data.message || "No se pudo completar la solicitud.",
        response.status,
        data
      );
    }

    return data;
  }

  return {
    baseUrl,
    ApiError,
    getToken,
    setToken,
    clearToken,
    goToLogin,
    showStatus,
    getInitials,
    formatPrice,
    formatDate,
    statusLabel,
    request
  };
})();

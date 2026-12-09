window.Artfolio = (() => {
  const baseUrl = window.ARTFOLIO_CONFIG.apiBaseUrl.replace(/\/$/, "");
  const tokenKey = "artfolioToken";
  const userKey = "artfolioUser";
  const expiredKey = "artfolioSessionExpired";
  let sessionRequest;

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

  function getStoredUser() {
    try {
      return JSON.parse(sessionStorage.getItem(userKey) || localStorage.getItem(userKey) || "null");
    } catch {
      return null;
    }
  }

  function setStoredUser(user) {
    if (!user) return;
    const storage = sessionStorage.getItem(tokenKey) ? sessionStorage : localStorage;
    if (!storage.getItem(tokenKey)) return;
    storage.setItem(userKey, JSON.stringify(user));
  }

  function clearToken() {
    [localStorage, sessionStorage].forEach((storage) => {
      storage.removeItem(tokenKey);
      storage.removeItem(userKey);
    });
  }

  function setToken(token, remember, user) {
    clearToken();
    const storage = remember ? localStorage : sessionStorage;
    storage.setItem(tokenKey, token);
    if (user) storage.setItem(userKey, JSON.stringify(user));
  }

  function markSessionExpired() {
    try {
      sessionStorage.setItem(expiredKey, "1");
    } catch {
      // Storage can be unavailable in private modes; the session is cleared anyway.
    }
  }

  function consumeSessionExpired() {
    const expired = sessionStorage.getItem(expiredKey) === "1";
    sessionStorage.removeItem(expiredKey);
    return expired;
  }

  function isArtist(user) {
    return Boolean(user) && ["artist", "admin"].includes(user.role);
  }

  function canViewArtistServices(user, artistId) {
    return user?.role !== "artist" || user.id === artistId;
  }

  function updateSessionProfile(user) {
    const token = getToken();
    if (!token) return;
    setStoredUser(user);
    sessionRequest = { token, promise: Promise.resolve(user) };
    window.dispatchEvent(new CustomEvent("artfolio:profile-updated", { detail: user }));
  }

  function sessionUser() {
    const token = getToken();
    if (!token) return Promise.resolve(null);
    if (sessionRequest?.token !== token) {
      const promise = request("/users/me", { token }).then(({ user }) => {
        if (!user) throw new Error("No se pudo comprobar la sesión.");
        if (getToken() !== token) return null;
        setStoredUser(user);
        return user;
      }).catch((error) => {
        if (error.status === 401) return null;
        if (sessionRequest?.token === token) sessionRequest = undefined;
        throw error;
      });
      sessionRequest = { token, promise };
    }
    return sessionRequest.promise;
  }

  function dashboardPath(user) {
    return isArtist(user) ? "manage-commissions.html" : "home.html";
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

  function mediaUrl(url) {
    return url.startsWith("/api/media/") ? `${baseUrl}${url.slice(4)}` : url;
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
    delivered: "Entregada",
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
      const error = new ApiError(
        data.error || data.message || "No se pudo completar la solicitud.",
        response.status,
        data
      );

      if (response.status === 401 && token && token === getToken()) {
        error.expired = true;
        markSessionExpired();
        clearToken();
      }

      throw error;
    }

    return data;
  }

  return {
    baseUrl,
    ApiError,
    getToken,
    getStoredUser,
    setStoredUser,
    setToken,
    clearToken,
    consumeSessionExpired,
    isArtist,
    canViewArtistServices,
    updateSessionProfile,
    sessionUser,
    dashboardPath,
    goToLogin,
    showStatus,
    getInitials,
    mediaUrl,
    formatPrice,
    formatDate,
    statusLabel,
    request
  };
})();

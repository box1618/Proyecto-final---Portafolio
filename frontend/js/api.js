// Módulo compartido por todas las páginas: sesión, peticiones a la API y formatos.
window.Artfolio = (() => {
  // URL base de la API, sin barra final.
  const baseUrl = window.ARTFOLIO_CONFIG.apiBaseUrl.replace(/\/$/, "");
  // Clave del token de sesión.
  const tokenKey = "artfolioToken";
  // Clave del usuario guardado junto al token.
  const userKey = "artfolioUser";
  // Marca que permite avisar en el login que la sesión expiró.
  const expiredKey = "artfolioSessionExpired";
  // Petición en curso del usuario actual para no repetirla.
  let sessionRequest;

  /** Error de la API con el código HTTP y los datos enviados por el servidor. */
  class ApiError extends Error {
    // Crea un error de la API con el código HTTP y los datos enviados por el servidor.
    constructor(message, status, data) {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.data = data;
    }
  }

  // Devuelve el token de sesión guardado, primero en sessionStorage y luego en localStorage.
  function getToken() {
    return sessionStorage.getItem(tokenKey) || localStorage.getItem(tokenKey);
  }

  // Devuelve el usuario guardado en el navegador o null si no existe.
  function getStoredUser() {
    try {
      return JSON.parse(sessionStorage.getItem(userKey) || localStorage.getItem(userKey) || "null");
    } catch {
      return null;
    }
  }

  // Actualiza el usuario guardado en el mismo almacenamiento que el token.
  function setStoredUser(user) {
    if (!user) return;
    const storage = sessionStorage.getItem(tokenKey) ? sessionStorage : localStorage;
    if (!storage.getItem(tokenKey)) return;
    storage.setItem(userKey, JSON.stringify(user));
  }

  // Elimina el token y el usuario de ambos almacenamientos (cierre de sesión).
  function clearToken() {
    [localStorage, sessionStorage].forEach((storage) => {
      storage.removeItem(tokenKey);
      storage.removeItem(userKey);
    });
  }

  // Guarda la sesión en localStorage si se marcó "recordar"; de lo contrario, en sessionStorage.
  function setToken(token, remember, user) {
    clearToken();
    const storage = remember ? localStorage : sessionStorage;
    storage.setItem(tokenKey, token);
    if (user) storage.setItem(userKey, JSON.stringify(user));
  }

  // Marca que la sesión expiró para avisar al usuario en el login.
  function markSessionExpired() {
    try {
      sessionStorage.setItem(expiredKey, "1");
    } catch {
      // En modo privado puede no haber almacenamiento; la sesión se borra de todos modos.
    }
  }

  // Comprueba si la sesión expiró y elimina la marca.
  function consumeSessionExpired() {
    const expired = sessionStorage.getItem(expiredKey) === "1";
    sessionStorage.removeItem(expiredKey);
    return expired;
  }

  // Indica si el usuario es artista o administrador.
  function isArtist(user) {
    return Boolean(user) && ["artist", "admin"].includes(user.role);
  }

  // Comprueba si el usuario puede ver los servicios de un artista (un artista solo ve los suyos).
  function canViewArtistServices(user, artistId) {
    return user?.role !== "artist" || user.id === artistId;
  }

  // Actualiza el usuario de la sesión y notifica a la página que el perfil cambió.
  function updateSessionProfile(user) {
    const token = getToken();
    if (!token) return;
    setStoredUser(user);
    sessionRequest = { token, promise: Promise.resolve(user) };
    window.dispatchEvent(new CustomEvent("artfolio:profile-updated", { detail: user }));
  }

  // Consulta el usuario actual y reutiliza la misma petición mientras esté en curso.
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

  // Indica el panel de destino: solicitudes para artistas e inicio para clientes.
  function dashboardPath(user) {
    return isArtist(user) ? "manage-commissions.html" : "home.html";
  }

  // Cierra la sesión y redirige al login recordando la página de regreso.
  function goToLogin(returnTo) {
    clearToken();
    const target = returnTo ? `login.html?returnTo=${encodeURIComponent(returnTo)}` : "login.html";
    window.location.replace(target);
  }

  // Muestra un mensaje de estado (error o éxito) en el elemento indicado.
  function showStatus(element, message, tone = "error") {
    if (!element) return;
    element.hidden = false;
    element.textContent = message;
    element.classList.toggle("error", tone === "error");
    element.classList.toggle("success", tone === "success");
  }

  // Obtiene las iniciales del nombre para los avatares sin foto.
  function getInitials(name) {
    return (name || "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase();
  }

  // Da formato al precio, por ejemplo "$80.00 USD".
  function formatPrice(value) {
    return `$${Number(value).toFixed(2)} USD`;
  }

  // Completa la URL de las imágenes guardadas en MongoDB con la dirección del backend.
  function mediaUrl(url) {
    return url.startsWith("/api/media/") ? `${baseUrl}${url.slice(4)}` : url;
  }

  // Da formato a una fecha en español de México.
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

  // Traduce el estado de la comisión a texto (pendiente, en progreso, etc.).
  function statusLabel(status) {
    return STATUS_LABELS[status] || "Estado no disponible";
  }

  // Realiza la petición a la API con el token y el JSON, y lanza un error con el mensaje del servidor si falla.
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

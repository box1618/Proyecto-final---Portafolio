//esta funcion arma el modulo Artfolio con todo lo que comparten las paginas: sesion, peticiones a la api y formatos
window.Artfolio = (() => {
  const baseUrl = window.ARTFOLIO_CONFIG.apiBaseUrl.replace(/\/$/, "");
  const tokenKey = "artfolioToken";
  const userKey = "artfolioUser";
  const expiredKey = "artfolioSessionExpired";
  let sessionRequest;

  class ApiError extends Error {
    //esta funcion crea un error de la api con el codigo http y los datos que mando el servidor
    constructor(message, status, data) {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.data = data;
    }
  }

  //esta funcion regresa el token de sesion guardado (primero en sessionStorage y si no en localStorage)
  function getToken() {
    return sessionStorage.getItem(tokenKey) || localStorage.getItem(tokenKey);
  }

  //esta funcion regresa el usuario guardado en el navegador o null si no hay
  function getStoredUser() {
    try {
      return JSON.parse(sessionStorage.getItem(userKey) || localStorage.getItem(userKey) || "null");
    } catch {
      return null;
    }
  }

  //esta funcion actualiza el usuario guardado en el mismo lugar donde esta el token
  function setStoredUser(user) {
    if (!user) return;
    const storage = sessionStorage.getItem(tokenKey) ? sessionStorage : localStorage;
    if (!storage.getItem(tokenKey)) return;
    storage.setItem(userKey, JSON.stringify(user));
  }

  //esta funcion borra el token y el usuario de los dos almacenamientos (cerrar sesion)
  function clearToken() {
    [localStorage, sessionStorage].forEach((storage) => {
      storage.removeItem(tokenKey);
      storage.removeItem(userKey);
    });
  }

  //esta funcion guarda la sesion, en localStorage si marco recordar y si no en sessionStorage
  function setToken(token, remember, user) {
    clearToken();
    const storage = remember ? localStorage : sessionStorage;
    storage.setItem(tokenKey, token);
    if (user) storage.setItem(userKey, JSON.stringify(user));
  }

  //esta funcion deja una marca de que la sesion expiro para avisarle al usuario en el login
  function markSessionExpired() {
    try {
      sessionStorage.setItem(expiredKey, "1");
    } catch {
      //en modo privado puede no haber almacenamiento, la sesion se borra de todos modos
    }
  }

  //esta funcion revisa si la sesion expiro y borra la marca
  function consumeSessionExpired() {
    const expired = sessionStorage.getItem(expiredKey) === "1";
    sessionStorage.removeItem(expiredKey);
    return expired;
  }

  //esta funcion dice si el usuario es artista o admin
  function isArtist(user) {
    return Boolean(user) && ["artist", "admin"].includes(user.role);
  }

  //esta funcion revisa si el usuario puede ver los servicios de ese artista (un artista solo ve los suyos)
  function canViewArtistServices(user, artistId) {
    return user?.role !== "artist" || user.id === artistId;
  }

  //esta funcion actualiza el usuario de la sesion y avisa a la pagina que cambio el perfil
  function updateSessionProfile(user) {
    const token = getToken();
    if (!token) return;
    setStoredUser(user);
    sessionRequest = { token, promise: Promise.resolve(user) };
    window.dispatchEvent(new CustomEvent("artfolio:profile-updated", { detail: user }));
  }

  //esta funcion le pregunta al backend quien es el usuario actual y reutiliza la misma peticion si ya se hizo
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

  //esta funcion dice a que panel mandar al usuario: artista a solicitudes y cliente al inicio
  function dashboardPath(user) {
    return isArtist(user) ? "manage-commissions.html" : "home.html";
  }

  //esta funcion cierra la sesion y manda al login recordando a que pagina regresar
  function goToLogin(returnTo) {
    clearToken();
    const target = returnTo ? `login.html?returnTo=${encodeURIComponent(returnTo)}` : "login.html";
    window.location.replace(target);
  }

  //esta funcion muestra un mensaje de estado (error o exito) en el elemento indicado
  function showStatus(element, message, tone = "error") {
    if (!element) return;
    element.hidden = false;
    element.textContent = message;
    element.classList.toggle("error", tone === "error");
    element.classList.toggle("success", tone === "success");
  }

  //esta funcion saca las iniciales del nombre para los avatares sin foto
  function getInitials(name) {
    return (name || "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase();
  }

  //esta funcion da formato al precio, por ejemplo $80.00 USD
  function formatPrice(value) {
    return `$${Number(value).toFixed(2)} USD`;
  }

  //esta funcion completa la direccion de las imagenes guardadas en mongodb con la url del backend
  function mediaUrl(url) {
    return url.startsWith("/api/media/") ? `${baseUrl}${url.slice(4)}` : url;
  }

  //esta funcion da formato a una fecha en español de mexico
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

  //esta funcion traduce el estado de la comision a texto (pendiente, en progreso, etc)
  function statusLabel(status) {
    return STATUS_LABELS[status] || "Estado no disponible";
  }

  //esta funcion hace la peticion a la api con el token y el json, y lanza un error con el mensaje del servidor si falla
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

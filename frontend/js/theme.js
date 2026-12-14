// Módulo de tema claro y oscuro.
// Se carga en el head para aplicar el tema antes de pintar y evitar parpadeos.
// Guarda la preferencia del usuario y usa el tema del sistema si nunca eligió.
window.ArtfolioTheme = (() => {
  // Clave donde se guarda la preferencia de tema.
  const storageKey = "artfolioTheme";
  // Trazos SVG de los iconos del botón de tema y del menú de cuenta.
  const ICON_PATHS = {
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z"/>',
    layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m21 16-5-5-9 9"/>',
    userPen: '<circle cx="10" cy="8" r="4"/><path d="M2 21a8 8 0 0 1 11-7.4"/><path d="M18.4 13.6a1.9 1.9 0 0 1 2.7 2.7L16 21.4l-3.5.9.9-3.5z"/>',
    palette: '<path d="M12 22a10 10 0 1 1 10-10c0 2.8-2.2 4-4 4h-1.8a1.7 1.7 0 0 0-1.2 2.9A1.8 1.8 0 0 1 12 22z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10.5" cy="7" r="1"/><circle cx="15.5" cy="7.5" r="1"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>'
  };

  // Devuelve el código SVG del icono indicado.
  function icon(name) {
    return '<svg class="icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" ' +
      'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      (ICON_PATHS[name] || "") + "</svg>";
  }

  // Elemento raíz al que se aplica el tema.
  const root = document.documentElement;
  // Consulta el tema oscuro configurado en el sistema operativo.
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)");

  // Lee el tema elegido por el usuario o null si nunca eligió.
  function savedTheme() {
    try {
      const value = localStorage.getItem(storageKey);
      return value === "dark" || value === "light" ? value : null;
    } catch {
      return null;
    }
  }

  // Indica si el tema actual es claro u oscuro.
  function current() {
    return root.dataset.theme === "dark" ? "dark" : "light";
  }

  // Actualiza el icono y el texto del botón de tema.
  function updateToggle(button) {
    const dark = current() === "dark";
    const label = dark ? "Cambiar a modo claro" : "Cambiar a modo oscuro";
    button.innerHTML = icon(dark ? "sun" : "moon");
    button.title = label;
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-pressed", String(dark));
  }

  // Aplica el tema a la página y notifica el cambio.
  function apply(theme) {
    root.dataset.theme = theme;
    document.querySelectorAll("[data-theme-toggle]").forEach(updateToggle);
    window.dispatchEvent(new CustomEvent("artfolio:theme", { detail: theme }));
  }

  // Alterna entre claro y oscuro y guarda la elección.
  function toggle() {
    const next = current() === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // Sin almacenamiento (modo privado), el cambio dura solo esta página.
    }
    apply(next);
  }

  // Crea el botón de luna o sol para cambiar el tema.
  function createToggle() {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "theme-toggle";
    button.dataset.themeToggle = "";
    button.addEventListener("click", toggle);
    updateToggle(button);
    return button;
  }

  apply(savedTheme() || (systemDark.matches ? "dark" : "light"));

  systemDark.addEventListener("change", (event) => {
    if (!savedTheme()) apply(event.matches ? "dark" : "light");
  });

  // Sincroniza otras pestañas abiertas.
  window.addEventListener("storage", (event) => {
    if (event.key === storageKey) apply(savedTheme() || (systemDark.matches ? "dark" : "light"));
  });

  // Páginas sin barra de sesión (login, registro): botón flotante.
  document.addEventListener("DOMContentLoaded", () => {
    if (document.querySelector("[data-session-nav]")) return;
    const button = createToggle();
    button.classList.add("theme-toggle-floating");
    document.body.append(button);
  });

  return { toggle, createToggle, current, icon };
})();

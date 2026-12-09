// Modo claro / oscuro.
// Se carga en el <head> de cada página para aplicar el tema antes de pintar
// (evita el "parpadeo" blanco). La elección se guarda en localStorage; si el
// usuario nunca eligió, se respeta la preferencia del sistema operativo.
window.ArtfolioTheme = (() => {
  const storageKey = "artfolioTheme";
  const root = document.documentElement;
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)");

  function savedTheme() {
    try {
      const value = localStorage.getItem(storageKey);
      return value === "dark" || value === "light" ? value : null;
    } catch {
      return null;
    }
  }

  function current() {
    return root.dataset.theme === "dark" ? "dark" : "light";
  }

  function updateToggle(button) {
    const dark = current() === "dark";
    const label = dark ? "Cambiar a modo claro" : "Cambiar a modo oscuro";
    button.textContent = dark ? "☀" : "☾";
    button.title = label;
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-pressed", String(dark));
  }

  function apply(theme) {
    root.dataset.theme = theme;
    document.querySelectorAll("[data-theme-toggle]").forEach(updateToggle);
  }

  function toggle() {
    const next = current() === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // Sin almacenamiento (modo privado) el cambio dura solo esta página.
    }
    apply(next);
  }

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

  return { toggle, createToggle, current };
})();

(() => {
  const navs = document.querySelectorAll("[data-session-nav]");
  if (!navs.length) return;

  const base = document.body.dataset.base || "";
  const loginHref = `${base}pages/login.html`;
  const registerHref = `${base}pages/register.html`;

  function link(className, href, text) {
    const anchor = document.createElement("a");
    anchor.className = className;
    anchor.href = href;
    anchor.textContent = text;
    return anchor;
  }

  function themeToggle() {
    return window.ArtfolioTheme ? [window.ArtfolioTheme.createToggle()] : [];
  }

  function render(user) {
    navs.forEach((nav) => {
      nav.replaceChildren();

      if (!user) {
        nav.append(
          ...themeToggle(),
          link("session-login", loginHref, "Iniciar sesión"),
          link("session-register", registerHref, "Crear cuenta")
        );
        return;
      }

      const greeting = document.createElement("span");
      greeting.className = "session-user";
      greeting.textContent = user.name ? `Hola, ${user.name.split(/\s+/)[0]}` : "Sesión activa";

      const dashboard = link(
        "session-dashboard",
        `${base}pages/${Artfolio.dashboardPath(user)}`,
        Artfolio.isArtist(user) ? "Panel de artista" : "Mi panel"
      );

      const logout = document.createElement("button");
      logout.type = "button";
      logout.className = "session-logout";
      logout.textContent = "Cerrar sesión";
      logout.addEventListener("click", () => {
        Artfolio.clearToken();
        window.location.assign(loginHref);
      });

      nav.append(...themeToggle(), greeting, dashboard, logout);
    });
  }

  function renderChecking() {
    navs.forEach((nav) => {
      nav.replaceChildren();
      const checking = document.createElement("span");
      checking.className = "session-user";
      checking.textContent = "Comprobando sesión…";
      nav.append(...themeToggle(), checking);
    });
  }

  const token = Artfolio.getToken();
  window.addEventListener("storage", (event) => {
    if (event.storageArea !== localStorage || Artfolio.getToken() === token) return;
    // Re-run each page's access checks before displaying the new session.
    window.dispatchEvent(new Event("artfolio:shared-session-change"));
    window.location.reload();
  });

  if (!token) {
    render(null);
    return;
  }

  const cached = Artfolio.getStoredUser();
  if (cached) render(cached);
  else renderChecking();

  Artfolio.request("/users/me")
    .then((result) => {
      if (!result.user) throw new Error("Sesión sin usuario.");
      Artfolio.setStoredUser(result.user);
      render(result.user);
    })
    .catch((error) => {
      if (error && error.status === 401) {
        render(null);
        return;
      }
      if (!cached) render(null);
    });
})();

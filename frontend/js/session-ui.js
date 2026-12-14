// Barra de sesión de la esquina.
// Sin sesión muestra el botón de tema, iniciar sesión y crear cuenta.
// Con sesión muestra el círculo con la foto que abre el menú de la cuenta.
(() => {
  const navs = document.querySelectorAll("[data-session-nav]");
  if (!navs.length) return;

  const base = document.body.dataset.base || "";
  // Construye la ruta a una página de la carpeta "pages".
  const page = (file) => `${base}pages/${file}`;
  const loginHref = page("login.html");
  const registerHref = page("register.html");
  // Devuelve el icono SVG indicado.
  const icon = (name) => (window.ArtfolioTheme ? window.ArtfolioTheme.icon(name) : "");
  let menuCount = 0;
  const artistPages = [
    ["requests", "inbox", "Solicitudes recibidas", "manage-commissions.html"],
    ["services", "layers", "Servicios", "manage-services.html"],
    ["portfolio", "image", "Portafolio", "manage-portfolio.html"],
    ["profile", "userPen", "Editar perfil", "edit-profile.html"],
    ["public", "palette", "Perfil público", null]
  ];
  // Construye el enlace al perfil público del usuario.
  const publicProfile = (user) => `${base}index.html?id=${encodeURIComponent(user.id)}`;
  // Construye el enlace de una opción del menú del artista.
  const artistLink = (file, user) => file ? page(file) : publicProfile(user);

  // Crea un enlace con su clase y su texto.
  function link(className, href, text) {
    const anchor = document.createElement("a");
    anchor.className = className;
    anchor.href = href;
    anchor.textContent = text;
    return anchor;
  }

  // Crea el botón para alternar entre modo claro y oscuro.
  function themeToggle() {
    return window.ArtfolioTheme ? [window.ArtfolioTheme.createToggle()] : [];
  }

  // Crea el círculo con la foto del usuario o sus iniciales.
  function avatar(user, className) {
    const circle = document.createElement("span");
    circle.className = className;
    circle.setAttribute("aria-hidden", "true");
    if (user.avatarUrl) {
      const image = document.createElement("img");
      image.src = Artfolio.mediaUrl(user.avatarUrl);
      image.alt = "";
      circle.append(image);
    } else {
      circle.textContent = Artfolio.getInitials(user.name) || "?";
    }
    return circle;
  }

  // Crea una opción del menú con su icono.
  function menuItem(iconName, text, href) {
    const item = document.createElement(href ? "a" : "button");
    item.className = "account-item";
    if (href) item.href = href;
    else item.type = "button";
    item.innerHTML = icon(iconName);
    item.append(document.createTextNode(text));
    return item;
  }

  // Devuelve las opciones del menú según el rol del usuario.
  function menuLinks(user) {
    if (Artfolio.isArtist(user)) {
      const links = artistPages.map(([, symbol, label, file]) => menuItem(symbol, label, artistLink(file, user)));
      if (user.role === "admin") links.push(menuItem("compass", "Explorar artistas", page("home.html")));
      return links;
    }
    return [
      menuItem("compass", "Explorar artistas", page("home.html")),
      menuItem("list", "Mis solicitudes", page("client-dashboard.html")),
      menuItem("userPen", "Mi perfil", page("client-dashboard.html#perfil"))
    ];
  }

  // Crea el interruptor de modo oscuro dentro del menú.
  function themeItem() {
    const item = menuItem("moon", "Modo oscuro");
    item.setAttribute("role", "switch");
    const state = document.createElement("span");
    state.className = "account-switch";
    state.setAttribute("aria-hidden", "true");
    item.append(state);
    // Actualiza el interruptor cuando cambia el tema.
    const sync = () => {
      item.setAttribute("aria-checked", String(window.ArtfolioTheme?.current() === "dark"));
    };
    sync();
    item.addEventListener("click", () => window.ArtfolioTheme?.toggle());
    window.addEventListener("artfolio:theme", sync);
    return item;
  }

  // Crea la línea que separa las secciones del menú.
  function separator() {
    const line = document.createElement("div");
    line.className = "account-separator";
    line.setAttribute("role", "separator");
    return line;
  }

  // Crea el avatar y el menú desplegable de la cuenta.
  function accountMenu(user) {
    menuCount += 1;
    const menuId = `account-menu-${menuCount}`;
    const wrapper = document.createElement("div");
    wrapper.className = "account-menu";

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "account-trigger";
    trigger.setAttribute("aria-label", "Menú de cuenta");
    trigger.setAttribute("aria-haspopup", "true");
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-controls", menuId);
    trigger.title = user.name || "Mi cuenta";
    trigger.append(avatar(user, "account-avatar"));

    const dropdown = document.createElement("div");
    dropdown.className = "account-dropdown";
    dropdown.id = menuId;
    dropdown.hidden = true;

    const header = document.createElement("div");
    header.className = "account-header";
    const identity = document.createElement("div");
    identity.className = "account-identity";
    const name = document.createElement("strong");
    name.className = "account-name";
    name.textContent = user.name || "Mi cuenta";
    const detail = document.createElement("span");
    detail.className = "account-detail";
    detail.textContent = user.email || (user.handle ? `@${user.handle}` : "");
    const role = document.createElement("span");
    role.className = "account-role";
    role.textContent = user.role === "admin" ? "Administrador" : Artfolio.isArtist(user) ? "Artista" : "Cliente";
    identity.append(name, detail, role);
    header.append(avatar(user, "account-avatar account-avatar-lg"), identity);

    const logout = menuItem("logout", "Cerrar sesión");
    logout.classList.add("account-logout");
    logout.addEventListener("click", () => {
      Artfolio.clearToken();
      window.location.assign(loginHref);
    });

    dropdown.append(header, ...menuLinks(user), separator(), themeItem(), separator(), logout);
    wrapper.append(trigger, dropdown);

    // Abre o cierra el menú de la cuenta.
    function setOpen(open) {
      dropdown.hidden = !open;
      trigger.setAttribute("aria-expanded", String(open));
    }

    trigger.addEventListener("click", () => {
      const open = dropdown.hidden;
      setOpen(open);
      if (open) dropdown.querySelector(".account-item")?.focus();
    });
    document.addEventListener("click", (event) => {
      if (!wrapper.contains(event.target)) setOpen(false);
    });
    wrapper.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !dropdown.hidden) {
        setOpen(false);
        trigger.focus();
      }
    });
    wrapper.addEventListener("focusout", (event) => {
      if (event.relatedTarget && !wrapper.contains(event.relatedTarget)) setOpen(false);
    });

    return wrapper;
  }

  // Pinta la barra de sesión según haya usuario o no.
  function render(user) {
    document.querySelectorAll("[data-own-profile]").forEach((link) => {
      link.href = Artfolio.isArtist(user) ? publicProfile(user) : page("home.html");
    });
    document.querySelectorAll("[data-session-home]").forEach((link) => {
      link.href = user?.role === "artist" ? page("manage-commissions.html") : page("home.html");
    });
    document.querySelectorAll("[data-public-nav]").forEach((nav) => {
      nav.hidden = user?.role === "artist";
    });
    document.querySelectorAll("[data-artist-nav]").forEach((nav) => {
      const current = nav.dataset.artistNav;
      const show = current === "public" ? user?.role === "artist" : Artfolio.isArtist(user);
      nav.hidden = !show;
      if (!show) return;
      nav.replaceChildren(...artistPages.map(([key, , text, file]) => {
        const anchor = link(key === current ? "active" : "", artistLink(file, user), key === "requests" ? "Solicitudes" : text);
        if (key === current) anchor.setAttribute("aria-current", "page");
        return anchor;
      }));
    });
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

      nav.append(accountMenu(user));
    });
  }

  // Muestra "Comprobando sesión…" mientras responde el backend.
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
  window.addEventListener("artfolio:profile-updated", (event) => render(event.detail));
  window.addEventListener("storage", (event) => {
    if (event.storageArea !== localStorage || Artfolio.getToken() === token) return;
    // Se vuelven a comprobar los permisos de la página antes de mostrar la nueva sesión.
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

  Artfolio.sessionUser()
    .then(render)
    .catch(() => {
      if (!cached) render(null);
    });
})();

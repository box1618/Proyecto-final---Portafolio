//esta funcion pinta la barra de sesion de la esquina
//sin sesion muestra el boton de tema, iniciar sesion y crear cuenta
//con sesion muestra el circulo con la foto que abre el menu de la cuenta
(() => {
  const navs = document.querySelectorAll("[data-session-nav]");
  if (!navs.length) return;

  const base = document.body.dataset.base || "";
  //esta funcion arma la ruta a una pagina de la carpeta pages
  const page = (file) => `${base}pages/${file}`;
  const loginHref = page("login.html");
  const registerHref = page("register.html");
  //esta funcion regresa el icono svg indicado
  const icon = (name) => (window.ArtfolioTheme ? window.ArtfolioTheme.icon(name) : "");
  let menuCount = 0;
  const artistPages = [
    ["requests", "inbox", "Solicitudes recibidas", "manage-commissions.html"],
    ["services", "layers", "Servicios", "manage-services.html"],
    ["portfolio", "image", "Portafolio", "manage-portfolio.html"],
    ["profile", "userPen", "Editar perfil", "edit-profile.html"],
    ["public", "palette", "Perfil público", null]
  ];
  //esta funcion arma el enlace al perfil publico del usuario
  const publicProfile = (user) => `${base}index.html?id=${encodeURIComponent(user.id)}`;
  //esta funcion arma el enlace de una opcion del menu del artista
  const artistLink = (file, user) => file ? page(file) : publicProfile(user);

  //esta funcion crea un enlace con su clase y su texto
  function link(className, href, text) {
    const anchor = document.createElement("a");
    anchor.className = className;
    anchor.href = href;
    anchor.textContent = text;
    return anchor;
  }

  //esta funcion crea el boton para cambiar entre modo claro y oscuro
  function themeToggle() {
    return window.ArtfolioTheme ? [window.ArtfolioTheme.createToggle()] : [];
  }

  //esta funcion crea el circulo con la foto del usuario o sus iniciales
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

  //esta funcion crea una opcion del menu con su icono
  function menuItem(iconName, text, href) {
    const item = document.createElement(href ? "a" : "button");
    item.className = "account-item";
    if (href) item.href = href;
    else item.type = "button";
    item.innerHTML = icon(iconName);
    item.append(document.createTextNode(text));
    return item;
  }

  //esta funcion regresa las opciones del menu segun si es cliente o artista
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

  //esta funcion crea el interruptor de modo oscuro dentro del menu
  function themeItem() {
    const item = menuItem("moon", "Modo oscuro");
    item.setAttribute("role", "switch");
    const state = document.createElement("span");
    state.className = "account-switch";
    state.setAttribute("aria-hidden", "true");
    item.append(state);
    //esta funcion actualiza el interruptor cuando cambia el tema
    const sync = () => {
      item.setAttribute("aria-checked", String(window.ArtfolioTheme?.current() === "dark"));
    };
    sync();
    item.addEventListener("click", () => window.ArtfolioTheme?.toggle());
    window.addEventListener("artfolio:theme", sync);
    return item;
  }

  //esta funcion crea la linea que separa las secciones del menu
  function separator() {
    const line = document.createElement("div");
    line.className = "account-separator";
    line.setAttribute("role", "separator");
    return line;
  }

  //esta funcion crea el circulo del avatar y el menu desplegable de la cuenta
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

    //esta funcion abre o cierra el menu de la cuenta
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

  //esta funcion pinta la barra de sesion segun si hay usuario o no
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

  //esta funcion muestra comprobando sesion mientras responde el backend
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
    //se vuelven a revisar los permisos de la pagina antes de mostrar la nueva sesion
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

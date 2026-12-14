// Página de inicio: artistas disponibles y comisiones abiertas.
const homeStatus = document.querySelector("#home-status");
const artistGrid = document.querySelector("#artist-grid");
const workGrid = document.querySelector("#work-grid");
const categoryChips = document.querySelector("#category-chips");
const searchInput = document.querySelector("#home-search");

const ALL = "Todas";
// Artistas cargados para el listado y la búsqueda.
let artists = [];
// Servicios abiertos que se muestran como comisiones.
let services = [];
// Índice de artistas para resolver el autor de cada servicio.
let artistsById = new Map();
// Categoría activa en los filtros de comisiones.
let selectedCategory = ALL;
// Usuario con sesión, usado para saludarlo por su nombre.
let viewer = null;

// Crea un elemento HTML con su clase y su texto.
function el(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

// Construye el enlace a la página del artista.
function artistHref(artist) {
  return `../index.html?id=${encodeURIComponent(artist.id)}`;
}

// Elige uno de los cuatro fondos decorativos según el texto.
function toneFor(text) {
  let hash = 0;
  for (const char of String(text || "")) hash = (hash * 31 + char.charCodeAt(0)) % 997;
  return (hash % 4) + 1;
}

// Crea el círculo con la foto del artista o sus iniciales.
function avatarCircle(artist, className) {
  const circle = el("span", className);
  circle.setAttribute("aria-hidden", "true");
  if (artist && artist.avatarUrl) {
    const image = document.createElement("img");
    image.src = Artfolio.mediaUrl(artist.avatarUrl);
    image.alt = "";
    image.loading = "lazy";
    circle.append(image);
  } else {
    circle.textContent = Artfolio.getInitials(artist ? artist.name : "") || "A";
  }
  return circle;
}

// Elimina acentos y mayúsculas para mejorar las búsquedas.
function normalize(text) {
  return String(text || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

// Comprueba si algún texto coincide con la búsqueda escrita.
function matchesSearch(...fields) {
  const query = normalize(searchInput.value.trim());
  return !query || fields.some((field) => normalize(field).includes(query));
}

// Crea la tarjeta de un artista con su banner, foto y número de comisiones.
function createArtistCard(artist, serviceCount) {
  const card = el("article", "artist-card");

  const banner = el("div", `artist-banner commission-art tone-${toneFor(artist.id)}`);
  if (artist.bannerUrl) {
    const image = document.createElement("img");
    image.src = Artfolio.mediaUrl(artist.bannerUrl);
    image.alt = "";
    image.loading = "lazy";
    banner.append(image);
  }

  const body = el("div", "artist-body");
  const name = el("a", "artist-name stretched-link", artist.name);
  name.href = artistHref(artist);
  const handle = el("p", "artist-handle", artist.handle ? `@${artist.handle}` : "");
  const title = el("p", "artist-title", artist.artistTitle || "Artista");
  const portfolio = el("a", "artist-portfolio-link", "Ver portafolio");
  portfolio.href = `portfolio.html?id=${encodeURIComponent(artist.id)}`;
  portfolio.setAttribute("aria-label", `Ver portafolio de ${artist.name}`);
  body.append(avatarCircle(artist, "artist-avatar"), name, handle, title);
  const stats = el("p", "artist-stats");
  stats.append(
    el("strong", "", String(serviceCount)),
    document.createTextNode(serviceCount === 1 ? " comisión abierta" : " comisiones abiertas")
  );
  body.append(stats);
  body.append(portfolio);

  card.append(banner, body);
  return card;
}

// Crea la tarjeta de una comisión con imagen, artista y precio.
function createWorkCard(service) {
  const artist = artistsById.get(service.artistId);
  const card = el("article", "work-card");

  const art = el("div", `work-media commission-art tone-${toneFor(service.slug)}`);
  if (service.images[0]) {
    const image = document.createElement("img");
    image.src = Artfolio.mediaUrl(service.images[0]);
    image.alt = "";
    image.loading = "lazy";
    art.append(image);
  }
  art.append(el("span", "work-badge", "Abierto"), el("span", "commission-art-label", service.category));

  const body = el("div", "work-body");
  const title = el("a", "work-title stretched-link", service.title);
  title.href = `service.html?slug=${encodeURIComponent(service.slug)}`;
  body.append(title);

  const footer = el("div", "work-footer");
  if (artist) {
    // Enlace propio por encima del enlace de la tarjeta: lleva a la página del artista.
    const artistLink = el("a", "work-artist");
    artistLink.href = artistHref(artist);
    artistLink.append(avatarCircle(artist, "work-artist-avatar"), el("span", "", artist.name));
    footer.append(artistLink);
  }
  const lowestPrice = Math.min(...service.packages.map((item) => item.price));
  const price = el("span", "work-price");
  price.append(el("small", "", "Desde "), el("strong", "", Artfolio.formatPrice(lowestPrice)));
  footer.append(price);
  body.append(footer);

  card.append(art, body);
  return card;
}

// Pinta los botones para filtrar las comisiones por categoría.
function renderCategories() {
  const categories = [ALL, ...new Set(services.map((service) => service.category))];
  categoryChips.replaceChildren(...categories.map((category) => {
    const chip = el("button", "category-chip", category);
    chip.type = "button";
    chip.setAttribute("aria-pressed", String(category === selectedCategory));
    chip.addEventListener("click", () => {
      selectedCategory = category;
      renderCategories();
      renderWorks();
    });
    return chip;
  }));
}

// Pinta las tarjetas de los artistas que coinciden con la búsqueda.
function renderArtists() {
  const counts = new Map();
  services.forEach((service) => counts.set(service.artistId, (counts.get(service.artistId) || 0) + 1));
  const visible = artists.filter((artist) => matchesSearch(artist.name, artist.handle, artist.artistTitle));
  artistGrid.replaceChildren(...visible.map((artist) => createArtistCard(artist, counts.get(artist.id) || 0)));
  document.querySelector("#artists-count").textContent = `${visible.length} ${visible.length === 1 ? "artista" : "artistas"}`;
  if (!visible.length) artistGrid.append(el("p", "home-empty", "No encontramos artistas con esa búsqueda."));
}

// Pinta las comisiones que coinciden con la categoría y la búsqueda.
function renderWorks() {
  const visible = services.filter((service) => {
    const artist = artistsById.get(service.artistId);
    return (selectedCategory === ALL || service.category === selectedCategory) &&
      matchesSearch(service.title, service.category, service.description, artist && artist.name);
  });
  workGrid.replaceChildren(...visible.map(createWorkCard));
  document.querySelector("#works-count").textContent = `${visible.length} ${visible.length === 1 ? "comisión" : "comisiones"}`;
  if (!visible.length) workGrid.append(el("p", "home-empty", "No hay comisiones que coincidan."));
}

// Saluda al usuario por su nombre si inició sesión.
function greet() {
  const firstName = viewer?.name?.split(/\s+/)[0];
  if (!firstName) return;
  const greeting = document.querySelector("#home-greeting");
  greeting.textContent = `Hola, ${firstName}.`;
  greeting.hidden = false;
}

// Carga los artistas y los servicios al abrir la página de inicio.
async function loadHome() {
  try {
    viewer = await Artfolio.sessionUser();
    if (viewer?.role === "artist") {
      window.location.replace("manage-commissions.html");
      return;
    }
    greet();
    const [artistResult, serviceResult] = await Promise.all([
      Artfolio.request("/users/artists"),
      Artfolio.request("/services")
    ]);
    if (!Array.isArray(artistResult.artists) || !Array.isArray(serviceResult.services)) {
      throw new Error("La respuesta del servidor no es válida.");
    }
    artists = artistResult.artists;
    services = serviceResult.services;
    artistsById = new Map(artists.map((artist) => [artist.id, artist]));
    homeStatus.hidden = true;
    renderArtists();
    renderCategories();
    renderWorks();
  } catch (error) {
    Artfolio.showStatus(
      homeStatus,
      error instanceof Error ? error.message : "No se pudieron cargar los artistas.",
      "error"
    );
  }
}

searchInput.addEventListener("input", () => {
  renderArtists();
  renderWorks();
});

loadHome();

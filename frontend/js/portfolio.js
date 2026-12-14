//portafolio público: obras colgadas en una pared de galería
const portfolioParams = new URLSearchParams(window.location.search);
const portfolioId = portfolioParams.get("id");
const gallery = document.querySelector("#portfolio-gallery");
const portfolioStatus = document.querySelector("#portfolio-status");
const portfolioArtist = document.querySelector("#portfolio-artist");
const portfolioCount = document.querySelector("#portfolio-count");
const managePortfolioLink = document.querySelector("#manage-portfolio-link");

//esta funcion crea el marco de la obra con su imagen y la placa con titulo, año y tecnica
function workMedia(work) {
  const frame = document.createElement("figure");
  frame.className = "gallery-frame";

  const image = document.createElement("img");
  image.className = "gallery-art";
  image.src = Artfolio.mediaUrl(work.imageUrl);
  image.alt = work.title;
  image.loading = "lazy";

  const surround = document.createElement("div");
  surround.className = "gallery-surround";
  surround.append(image);
  for (let index = 0; index < 4; index += 1) {
    const corner = document.createElement("span");
    corner.className = "gallery-ornament";
    corner.setAttribute("aria-hidden", "true");
    surround.append(corner);
  }

  const plaque = document.createElement("figcaption");
  plaque.className = "gallery-plaque";

  const title = document.createElement("strong");
  title.textContent = work.title;

  const meta = document.createElement("span");
  meta.textContent = [work.year, work.medium].filter(Boolean).join(" · ");

  plaque.append(title);
  if (meta.textContent) plaque.append(meta);
  if (work.description) {
    const description = document.createElement("p");
    description.textContent = work.description;
    plaque.append(description);
  }

  frame.append(surround, plaque);
  return frame;
}

//esta funcion crea el cuadro colgado (clavo, alambre y marco) de una obra
function createPiece(work) {
  const piece = document.createElement("article");
  piece.className = "gallery-piece";

  const nail = document.createElement("span");
  nail.className = "gallery-nail";
  nail.setAttribute("aria-hidden", "true");

  const wire = document.createElement("span");
  wire.className = "gallery-wire";
  wire.setAttribute("aria-hidden", "true");

  piece.append(nail, wire, workMedia(work));

  const category = document.createElement("p");
  category.className = "gallery-category";
  category.textContent = work.category || "Obra";
  piece.append(category);

  return piece;
}

//esta funcion pinta todas las obras del artista en la galeria
function renderPortfolio(user) {
  const works = Array.isArray(user.portfolio) ? user.portfolio : [];
  portfolioArtist.textContent = `de ${user.name}`;
  portfolioCount.textContent = `${works.length} ${works.length === 1 ? "obra" : "obras"}`;
  document.title = `Portafolio de ${user.name} - Artfolio Studio`;

  gallery.replaceChildren(...works.map(createPiece));

  if (!works.length) {
    const empty = document.createElement("div");
    empty.className = "gallery-empty";
    const title = document.createElement("h2");
    title.textContent = "La pared aún está vacía";
    const text = document.createElement("p");
    text.textContent = "Cuando el artista publique sus obras, aparecerán aquí con su marco y su ficha.";
    empty.append(title, text);
    gallery.append(empty);
  }
}

//esta funcion carga el portafolio del artista de la url y muestra los enlaces que correspondan
async function loadPortfolio() {
  if (!portfolioId) {
    window.location.replace("home.html#artists");
    return;
  }

  try {
    const id = encodeURIComponent(portfolioId);
    const query = `?id=${id}`;
    const self = await Artfolio.sessionUser();
    if (self?.role === "artist" && self.id !== portfolioId) {
      window.location.replace(`portfolio.html?id=${encodeURIComponent(self.id)}`);
      return;
    }
    const result = await Artfolio.request(`/users/${id}`);
    if (!Artfolio.isArtist(result.user)) throw new Error("No se encontró el portafolio de este artista.");
    const about = document.querySelector("[data-portfolio-about]");
    about.href = `../index.html${query}#about`;
    about.hidden = false;
    document.querySelector(".profile-tabs [aria-current='page']").href = `portfolio.html${query}`;
    portfolioStatus.hidden = true;
    renderPortfolio(result.user);
    if (self !== undefined && Artfolio.canViewArtistServices(self, result.user.id)) {
      const commissions = document.querySelector("[data-portfolio-commissions]");
      commissions.href = `../index.html${query}`;
      commissions.hidden = false;
    }
    managePortfolioLink.hidden = self?.id !== result.user.id || !Artfolio.isArtist(self);
  } catch (error) {
    portfolioCount.hidden = true;
    Artfolio.showStatus(
      portfolioStatus,
      error instanceof Error ? error.message : "No se pudo cargar el portafolio.",
      "error"
    );
  }
}

loadPortfolio();

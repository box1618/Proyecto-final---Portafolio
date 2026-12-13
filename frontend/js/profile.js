const profileParams = new URLSearchParams(window.location.search);
const profileId = profileParams.get("id");
const manageServicesButton = document.getElementById("manage-services-button");
const manageRequestsButton = document.getElementById("manage-requests-button");
const managePortfolioButton = document.getElementById("manage-portfolio-button");
if (profileId) {
  const artistQuery = `?id=${encodeURIComponent(profileId)}`;
  document.querySelectorAll('a[href="pages/portfolio.html"], .profile-tabs a[href="index.html"]').forEach((link) => {
    const url = new URL(link.href);
    url.search = artistQuery;
    link.href = url.href;
  });
}

if (manageServicesButton) manageServicesButton.hidden = true;
if (manageRequestsButton) manageRequestsButton.hidden = true;
if (managePortfolioButton) managePortfolioButton.hidden = true;

//esta funcion muestra la foto del artista o sus iniciales
function updateProfileAvatar(name, avatarUrl) {
  const avatar = document.getElementById("profile-avatar");
  if (!avatarUrl) {
    avatar.textContent = Artfolio.getInitials(name);
    return;
  }

  const image = document.createElement("img");
  image.src = Artfolio.mediaUrl(avatarUrl);
  image.alt = "";
  avatar.replaceChildren(image);
}

//esta funcion muestra el banner del artista si tiene
function updateProfileBanner(bannerUrl) {
  const banner = document.getElementById("profile-banner-image");
  if (!bannerUrl) {
    banner.removeAttribute("src");
    banner.hidden = true;
    return;
  }

  banner.src = Artfolio.mediaUrl(bannerUrl);
  banner.hidden = false;
}

//esta funcion carga el perfil del artista de la url y muestra sus botones si es su propia pagina
async function loadProfile() {
  if (!profileId) return;
  let profile;
  try {
    const self = await Artfolio.sessionUser();
    if (self?.role === "artist" && self.id !== profileId) {
      window.location.replace(`index.html?id=${encodeURIComponent(self.id)}`);
      return false;
    }
    ({ user: profile } = await Artfolio.request(`/users/${encodeURIComponent(profileId)}`));
    if (!Artfolio.isArtist(profile)) throw new Error("No se encontró el artista.");
  } catch {
    document.getElementById("profile-name").textContent = "Perfil no disponible";
    document.querySelector(".profile-actions").hidden = true;
    return;
  }

  document.getElementById("profile-name").textContent = profile.name;
  document.title = `${profile.name} - Artfolio Studio`;
  for (const [id, value] of Object.entries({
    "profile-handle": profile.handle && `@${profile.handle}`,
    "profile-title": profile.artistTitle,
    "profile-bio": profile.bio,
    "profile-response": profile.responseTime
  })) {
    const field = document.getElementById(id);
    field.textContent = value || "";
    field.hidden = !value;
  }
  updateProfileAvatar(profile.name, profile.avatarUrl);
  updateProfileBanner(profile.bannerUrl);

  const self = await Artfolio.sessionUser().catch(() => undefined);
  if (self === undefined || !Artfolio.canViewArtistServices(self, profile.id)) return false;

  if (profile.id === self?.id && Artfolio.isArtist(self)) {
    managePortfolioButton.hidden = false;
    manageServicesButton.hidden = false;
    manageRequestsButton.hidden = false;
  }
  document.getElementById("profile-catalog").hidden = false;
  return true;
}

const profileReady = loadProfile();

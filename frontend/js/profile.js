const profileParams = new URLSearchParams(window.location.search);
const profileId = profileParams.get("id");
const editButton = document.getElementById("edit-profile-button");
const manageServicesButton = document.getElementById("manage-services-button");
const manageRequestsButton = document.getElementById("manage-requests-button");

if (editButton) editButton.hidden = true;
if (manageServicesButton) manageServicesButton.hidden = true;
if (manageRequestsButton) manageRequestsButton.hidden = true;

function updateProfileAvatar(name, avatarUrl) {
  const avatar = document.getElementById("profile-avatar");
  if (!avatarUrl) {
    avatar.textContent = Artfolio.getInitials(name);
    return;
  }

  const image = document.createElement("img");
  image.src = avatarUrl;
  image.alt = "";
  avatar.replaceChildren(image);
}

function updateProfileBanner(bannerUrl) {
  const banner = document.getElementById("profile-banner-image");
  if (!bannerUrl) {
    banner.removeAttribute("src");
    banner.hidden = true;
    return;
  }

  banner.src = bannerUrl;
  banner.hidden = false;
}

async function loadProfile() {
  const token = Artfolio.getToken();
  let profile = null;
  let selfProfile = Artfolio.getStoredUser();

  if (token) {
    try {
      selfProfile = (await Artfolio.request("/users/me")).user;
      Artfolio.setStoredUser(selfProfile);
    } catch (error) {
      if (error && error.status === 401) selfProfile = null;
      // The public fallback remains visible if the session cannot be validated.
    }
  }

  try {
    const path = profileId
      ? `/users/${encodeURIComponent(profileId)}`
      : "/users/artist";
    profile = (await Artfolio.request(path)).user;
  } catch {
    profile = null;
  }

  if (!profile) return;

  document.getElementById("profile-name").textContent = profile.name;
  document.getElementById("profile-handle").textContent = `@${profile.handle}`;
  document.getElementById("profile-title").textContent = profile.artistTitle;
  document.getElementById("profile-bio").textContent = profile.bio;
  document.getElementById("profile-response").textContent = profile.responseTime;
  updateProfileAvatar(profile.name, profile.avatarUrl);
  updateProfileBanner(profile.bannerUrl);

  const ownsProfile = selfProfile && profile.id === selfProfile.id;
  const canEdit = ownsProfile && (selfProfile.role === "admin" || selfProfile.role === "artist");
  if (editButton) editButton.hidden = !canEdit;
  if (manageServicesButton) manageServicesButton.hidden = !canEdit;
  if (manageRequestsButton) manageRequestsButton.hidden = !canEdit;
}

loadProfile();

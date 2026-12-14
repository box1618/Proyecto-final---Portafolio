// Edición del perfil del artista: foto, banner y datos públicos.
const form = document.getElementById("edit-profile-form");
const status = document.getElementById("edit-profile-status");
const avatarFileInput = document.getElementById("edit-avatar-file");
const bannerFileInput = document.getElementById("edit-banner-file");

// Muestra la foto de perfil o las iniciales.
function updateAvatar(name, avatarUrl) {
  const avatar = document.getElementById("edit-avatar");
  if (!avatarUrl) {
    avatar.textContent = Artfolio.getInitials(name);
    return;
  }

  const image = document.createElement("img");
  image.src = Artfolio.mediaUrl(avatarUrl);
  image.alt = "";
  avatar.replaceChildren(image);
}

// Muestra la vista previa del banner.
function updateBanner(bannerUrl) {
  const preview = document.getElementById("edit-banner-preview");
  if (!bannerUrl) {
    preview.removeAttribute("src");
    preview.hidden = true;
    return;
  }

  preview.src = Artfolio.mediaUrl(bannerUrl);
  preview.hidden = false;
}

// Redirige al login si la sesión dejó de ser válida.
function handleSessionError(error) {
  if (error && error.status === 401) {
    Artfolio.goToLogin("edit-profile.html");
    return true;
  }
  return false;
}

// Carga el perfil del artista en el formulario; los clientes se redirigen a su panel.
async function loadEditableProfile() {
  if (!Artfolio.getToken()) {
    Artfolio.goToLogin("edit-profile.html");
    return;
  }

  try {
    const result = await Artfolio.request("/users/me");
    const profile = result.user;
    if (!Artfolio.isArtist(profile)) {
      // Los clientes editan su perfil desde su propio panel.
      window.location.replace("client-dashboard.html");
      return;
    }

    Artfolio.setStoredUser(profile);
    document.getElementById("edit-name").value = profile.name;
    document.getElementById("edit-handle").value = profile.handle;
    document.getElementById("edit-title").value = profile.artistTitle;
    document.getElementById("edit-bio").value = profile.bio;
    document.getElementById("edit-response").value = profile.responseTime;
    updateAvatar(profile.name, profile.avatarUrl);
    updateBanner(profile.bannerUrl);
  } catch (error) {
    if (handleSessionError(error)) return;
    Artfolio.showStatus(
      status,
      error instanceof Error ? error.message : "No se pudo cargar el perfil.",
      "error"
    );
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!form.reportValidity()) return;

  const submitButton = form.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  Artfolio.showStatus(status, "Guardando cambios…", "");

  const payload = {
    name: document.getElementById("edit-name").value.trim(),
    handle: document.getElementById("edit-handle").value.trim(),
    artistTitle: document.getElementById("edit-title").value.trim(),
    bio: document.getElementById("edit-bio").value.trim(),
    responseTime: document.getElementById("edit-response").value.trim()
  };

  try {
    const result = await Artfolio.request("/users/me", {
      method: "PATCH",
      body: payload
    });
    Artfolio.updateSessionProfile(result.user);
    Artfolio.showStatus(status, "Perfil actualizado.", "success");
    updateAvatar(result.user.name, result.user.avatarUrl);
  } catch (error) {
    if (handleSessionError(error)) return;
    Artfolio.showStatus(
      status,
      error instanceof Error ? error.message : "No se pudo guardar el perfil.",
      "error"
    );
  } finally {
    submitButton.disabled = false;
  }
});

// Sube la foto de perfil o el banner y actualiza la vista previa.
async function uploadProfileImage(input, formField, endpoint, responseField, label, onUploaded) {
  const file = input.files && input.files[0];
  if (!file) return;

  const formData = new FormData();
  formData.append(formField, file);
  input.disabled = true;
  Artfolio.showStatus(status, `Subiendo ${label}…`, "");

  try {
    const result = await Artfolio.request(endpoint, {
      method: "POST",
      body: formData
    });
    const imageUrl = result[responseField];
    if (typeof imageUrl !== "string" || !imageUrl) {
      throw new Error(`El servidor no devolvió la URL de ${label}.`);
    }
    onUploaded(imageUrl);
    const user = Artfolio.getStoredUser();
    if (user) Artfolio.updateSessionProfile({ ...user, [responseField]: imageUrl });
    Artfolio.showStatus(
      status,
      formField === "avatar" ? "Foto de perfil actualizada." : "Banner actualizado.",
      "success"
    );
  } catch (error) {
    if (handleSessionError(error)) return;
    Artfolio.showStatus(
      status,
      error instanceof Error ? error.message : `No se pudo subir ${label}.`,
      "error"
    );
  } finally {
    input.value = "";
    input.disabled = false;
  }
}

avatarFileInput.addEventListener("change", () => {
  uploadProfileImage(
    avatarFileInput,
    "avatar",
    "/users/me/avatar",
    "avatarUrl",
    "foto de perfil",
    (avatarUrl) => updateAvatar(document.getElementById("edit-name").value.trim(), avatarUrl)
  );
});

bannerFileInput.addEventListener("change", () => {
  uploadProfileImage(bannerFileInput, "banner", "/users/me/banner", "bannerUrl", "banner", updateBanner);
});

loadEditableProfile();

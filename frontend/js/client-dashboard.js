const dashboardStatus = document.querySelector("#dashboard-status");
const ordersList = document.querySelector("#orders-list");
const filterButtons = document.querySelectorAll("[data-filter]");
const clientProfileForm = document.querySelector("#client-profile-form");
const clientProfileStatus = document.querySelector("#client-profile-status");
const clientProfileSection = document.querySelector("#client-profile");
const editClientProfileButton = document.querySelector("#edit-client-profile-button");
const avatarFileInput = document.querySelector("#profile-avatar-file");
let commissions = [];
let currentFilter = "all";
let clientProfile = null;

function updateClientAvatar(name, avatarUrl) {
  const image = document.querySelector("#client-avatar-image");
  document.querySelector("#client-avatar-initials").textContent = Artfolio.getInitials(name) || "C";
  if (avatarUrl) {
    image.src = Artfolio.mediaUrl(avatarUrl);
    image.hidden = false;
  } else {
    image.removeAttribute("src");
    image.hidden = true;
  }
}

function toggleClientProfile(forceOpen) {
  const shouldOpen = forceOpen === undefined ? clientProfileSection.hidden : forceOpen;
  clientProfileSection.hidden = !shouldOpen;
  editClientProfileButton.textContent = shouldOpen ? "Cerrar edición" : "Editar perfil";
  editClientProfileButton.setAttribute("aria-expanded", String(shouldOpen));
  if (shouldOpen) {
    clientProfileSection.scrollIntoView({ behavior: "smooth", block: "start" });
    document.querySelector("#profile-name").focus({ preventScroll: true });
    return;
  }

  if (clientProfile) {
    document.querySelector("#profile-name").value = clientProfile.name || "";
    document.querySelector("#profile-handle").value = clientProfile.handle || "";
    document.querySelector("#profile-bio").value = clientProfile.bio || "";
  }
  avatarFileInput.value = "";
  clientProfileStatus.hidden = true;
}

function createDeliveryView(commission) {
  const block = document.createElement("section");
  block.className = "delivery-block";

  const heading = document.createElement("div");
  heading.className = "delivery-heading";
  const title = document.createElement("h4");
  title.textContent = "Obra entregada";
  const date = document.createElement("span");
  date.textContent = commission.delivery.deliveredAt
    ? `Enviada el ${Artfolio.formatDate(commission.delivery.deliveredAt)}`
    : "Entrega reciente";
  heading.append(title, date);

  const media = document.createElement("a");
  media.className = "delivery-media";
  media.href = Artfolio.mediaUrl(commission.delivery.imageUrl);
  media.target = "_blank";
  media.rel = "noopener";
  const image = document.createElement("img");
  image.src = media.href;
  image.alt = `Obra entregada para ${commission.title}`;
  image.loading = "lazy";
  media.append(image);

  block.append(heading, media);
  if (commission.delivery.message) {
    const note = document.createElement("p");
    note.className = "delivery-note";
    note.textContent = commission.delivery.message;
    block.append(note);
  }
  return block;
}

function renderOrders() {
  ordersList.replaceChildren();
  const visibleOrders = commissions.filter((commission) => {
    if (currentFilter === "completed") return commission.status === "completed";
    if (currentFilter === "active") return !["completed", "rejected"].includes(commission.status);
    return true;
  });

  if (!visibleOrders.length) {
    Artfolio.showStatus(
      dashboardStatus,
      currentFilter === "completed"
        ? "Aún no tienes comisiones completadas."
        : currentFilter === "active"
          ? "No tienes solicitudes en progreso."
          : "Todavía no tienes solicitudes. Explora las comisiones para empezar.",
      ""
    );
    return;
  }

  dashboardStatus.hidden = true;
  visibleOrders.forEach((commission) => {
    const card = document.createElement("article");
    card.className = "order-card";

    const main = document.createElement("div");
    main.className = "order-main";
    const topline = document.createElement("div");
    topline.className = "order-topline";
    const title = document.createElement("h3");
    title.textContent = commission.title || "Comisión sin título";
    const badge = document.createElement("span");
    badge.className = `status-badge${commission.status === "completed" ? " completed" : ""}${commission.status === "rejected" ? " rejected" : ""}`;
    badge.textContent = Artfolio.statusLabel(commission.status);
    topline.append(title, badge);

    const meta = document.createElement("div");
    meta.className = "order-meta";
    const service = document.createElement("span");
    service.textContent = commission.serviceName || "Comisión";
    if (commission.packageName) {
      const packageName = document.createElement("span");
      packageName.textContent = `Paquete: ${commission.packageName}`;
      meta.append(service, packageName);
    } else {
      meta.append(service);
    }
    if (commission.referenceImageCount) {
      const references = document.createElement("span");
      references.textContent = `${commission.referenceImageCount} ${commission.referenceImageCount === 1 ? "imagen" : "imágenes"} de referencia`;
      meta.append(references);
    }
    const date = document.createElement("span");
    date.className = "order-date";
    date.textContent = commission.status === "completed" && commission.completedAt
      ? `Completada el ${Artfolio.formatDate(commission.completedAt)}`
      : `Solicitada el ${Artfolio.formatDate(commission.requestedAt)}`;
    meta.append(date);

    const price = document.createElement("p");
    price.className = "order-price";
    price.textContent = Artfolio.formatPrice(commission.budget || 0);
    main.append(topline, meta, price);
    card.append(main);
    if (commission.delivery?.imageUrl) card.append(createDeliveryView(commission));
    ordersList.append(card);
  });
}

function updateFilter(filter) {
  currentFilter = filter;
  filterButtons.forEach((button) => {
    const selected = button.dataset.filter === filter;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  renderOrders();
}

async function loadClientDashboard() {
  if (!Artfolio.getToken()) {
    Artfolio.goToLogin("client-dashboard.html");
    return;
  }

  try {
    const [profileResult, commissionsResult] = await Promise.all([
      Artfolio.request("/users/me"),
      Artfolio.request("/commissions")
    ]);

    if (profileResult.user?.role !== "client") {
      window.location.replace("../index.html");
      return;
    }
    if (!Array.isArray(commissionsResult.commissions)) {
      throw new Error("La respuesta de solicitudes no tiene un formato válido.");
    }

    Artfolio.setStoredUser(profileResult.user);
    document.querySelector("#client-name").textContent = profileResult.user.name;
    document.querySelector("#client-email").textContent = profileResult.user.email;
    clientProfile = {
      name: profileResult.user.name || "",
      handle: profileResult.user.handle || "",
      bio: profileResult.user.bio || "",
      avatarUrl: profileResult.user.avatarUrl || ""
    };
    document.querySelector("#profile-name").value = clientProfile.name;
    document.querySelector("#profile-handle").value = clientProfile.handle;
    document.querySelector("#profile-bio").value = clientProfile.bio;
    updateClientAvatar(profileResult.user.name || "", profileResult.user.avatarUrl);
    commissions = commissionsResult.commissions;
    document.querySelector("#total-count").textContent = String(commissions.length);
    document.querySelector("#active-count").textContent = String(
      commissions.filter((commission) => !["completed", "rejected"].includes(commission.status)).length
    );
    document.querySelector("#completed-count").textContent = String(
      commissions.filter((commission) => commission.status === "completed").length
    );
    renderOrders();
    openEditorFromHash();
  } catch (error) {
    if (error && error.status === 401) {
      Artfolio.goToLogin("client-dashboard.html");
      return;
    }
    if (error && error.status === 403) {
      window.location.replace("../index.html");
      return;
    }
    Artfolio.showStatus(
      dashboardStatus,
      error instanceof Error ? error.message : "No se pudieron cargar tus solicitudes.",
      "error"
    );
  }
}

clientProfileForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!clientProfileForm.reportValidity()) return;

  const saveButton = document.querySelector("#save-profile-button");
  saveButton.disabled = true;
  Artfolio.showStatus(clientProfileStatus, "Guardando tu perfil...", "");
  try {
    const result = await Artfolio.request("/users/me", {
      method: "PATCH",
      body: {
        name: document.querySelector("#profile-name").value.trim(),
        handle: document.querySelector("#profile-handle").value.trim(),
        bio: document.querySelector("#profile-bio").value.trim()
      }
    });
    clientProfile = {
      ...clientProfile,
      name: result.user.name,
      handle: result.user.handle || "",
      bio: result.user.bio || ""
    };
    document.querySelector("#client-name").textContent = result.user.name;
    updateClientAvatar(result.user.name, result.user.avatarUrl);
    Artfolio.setStoredUser(result.user);
    Artfolio.showStatus(clientProfileStatus, "Perfil actualizado.", "success");
  } catch (error) {
    if (error && error.status === 401) {
      Artfolio.goToLogin("client-dashboard.html");
      return;
    }
    Artfolio.showStatus(
      clientProfileStatus,
      error instanceof Error ? error.message : "No se pudo guardar tu perfil.",
      "error"
    );
  } finally {
    saveButton.disabled = false;
  }
});

avatarFileInput.addEventListener("change", async () => {
  const file = avatarFileInput.files && avatarFileInput.files[0];
  if (!file) return;
  avatarFileInput.value = "";

  if (file.size > 5 * 1024 * 1024) {
    Artfolio.showStatus(clientProfileStatus, "La foto debe pesar 5 MB o menos.", "error");
    return;
  }

  const formData = new FormData();
  formData.append("avatar", file);
  avatarFileInput.disabled = true;
  Artfolio.showStatus(clientProfileStatus, "Subiendo foto de perfil...", "");
  try {
    const result = await Artfolio.request("/users/me/avatar", {
      method: "POST",
      body: formData
    });
    clientProfile.avatarUrl = result.avatarUrl;
    updateClientAvatar(document.querySelector("#profile-name").value.trim(), result.avatarUrl);
    Artfolio.showStatus(clientProfileStatus, "Foto de perfil actualizada.", "success");
  } catch (error) {
    if (error && error.status === 401) {
      Artfolio.goToLogin("client-dashboard.html");
      return;
    }
    Artfolio.showStatus(
      clientProfileStatus,
      error instanceof Error ? error.message : "No se pudo actualizar la foto.",
      "error"
    );
  } finally {
    avatarFileInput.disabled = false;
  }
});

// "Editar perfil" del menú de cuenta llega como client-dashboard.html#editar-perfil.
function openEditorFromHash() {
  if (window.location.hash !== "#editar-perfil" || !clientProfile) return;
  toggleClientProfile(true);
  history.replaceState(null, "", window.location.pathname + window.location.search);
}

window.addEventListener("hashchange", openEditorFromHash);
editClientProfileButton.addEventListener("click", () => toggleClientProfile());

filterButtons.forEach((button) => {
  button.addEventListener("click", () => updateFilter(button.dataset.filter));
});

loadClientDashboard();

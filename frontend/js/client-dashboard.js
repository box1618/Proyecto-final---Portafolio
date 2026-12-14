// Panel del cliente: perfil y seguimiento de sus solicitudes.
const dashboardStatus = document.querySelector("#dashboard-status");
const ordersList = document.querySelector("#orders-list");
const filterButtons = document.querySelectorAll("[data-filter]");
const clientProfileForm = document.querySelector("#client-profile-form");
const clientProfileStatus = document.querySelector("#client-profile-status");
const clientProfileSection = document.querySelector("#client-profile");
const editClientProfileButton = document.querySelector("#edit-client-profile-button");
const avatarFileInput = document.querySelector("#profile-avatar-file");
// Solicitudes del cliente cargadas desde la API.
let commissions = [];
// Filtro activo de la lista de solicitudes.
let currentFilter = "all";
// Perfil del cliente que se muestra y se edita.
let clientProfile = null;

// Muestra la foto del cliente o sus iniciales si no tiene.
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

// Abre o cierra la sección de edición del perfil del cliente.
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
    document.querySelector("#profile-bio").value = clientProfile.bio || "";
  }
  avatarFileInput.value = "";
  clientProfileStatus.hidden = true;
}

// Rellena los datos del cliente en la página y en el formulario.
function renderClientProfile(user) {
  clientProfile = user;
  document.querySelector("#client-name").textContent = user.name;
  document.querySelector("#client-email").textContent = user.email;
  const bio = document.querySelector("#client-bio");
  bio.textContent = user.bio || "";
  bio.hidden = !user.bio;
  document.querySelector("#profile-name").value = user.name || "";
  document.querySelector("#profile-bio").value = user.bio || "";
  updateClientAvatar(user.name, user.avatarUrl);
  editClientProfileButton.disabled = false;
}

// Crea el botón "Ver ticket" de cada solicitud.
function createTicketButton(commission) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "ticket-button ticket-open-button";
  button.textContent = "Ver ticket";
  button.addEventListener("click", () => {
    const client = Artfolio.getStoredUser() || {};
    ArtfolioTicket.open({
      id: commission.id,
      requestedAt: commission.requestedAt,
      status: commission.status,
      clientName: client.name,
      clientEmail: client.email,
      artistName: commission.artist?.name,
      serviceName: commission.serviceName || commission.title,
      packageName: commission.packageName,
      packageDescription: commission.packageDescription,
      deliveryDays: commission.packageDeliveryDays,
      referenceCount: commission.referenceImageCount,
      total: commission.budget
    });
  });
  return button;
}

// Pinta las solicitudes del cliente según el filtro elegido.
function renderOrders() {
  ordersList.replaceChildren();
  const visibleOrders = commissions.filter((commission) => {
    if (currentFilter === "delivered") return CommissionCard.isDelivered(commission);
    if (currentFilter === "active") return CommissionCard.isActive(commission);
    return true;
  });

  if (!visibleOrders.length) {
    Artfolio.showStatus(
      dashboardStatus,
      currentFilter === "delivered"
        ? "Aún no tienes obras entregadas."
        : currentFilter === "active"
          ? "No tienes solicitudes en progreso."
          : "Todavía no tienes solicitudes. Explora las comisiones para empezar.",
      ""
    );
    return;
  }

  dashboardStatus.hidden = true;
  visibleOrders.forEach((commission) => {
    const { card, body } = CommissionCard.build(commission);
    if (commission.referenceImageCount) {
      const references = document.createElement("p");
      references.className = "muted";
      references.textContent = `${commission.referenceImageCount} ${commission.referenceImageCount === 1 ? "imagen" : "imágenes"} de referencia`;
      body.append(references);
    }
    const delivery = CommissionCard.delivery(commission);
    if (delivery) body.append(delivery);
    body.append(createTicketButton(commission));
    ordersList.append(card);
  });
}

// Cambia el filtro de solicitudes y vuelve a pintarlas.
function updateFilter(filter) {
  currentFilter = filter;
  filterButtons.forEach((button) => {
    const selected = button.dataset.filter === filter;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  renderOrders();
}

// Carga el perfil y las solicitudes del cliente al abrir el panel.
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
      window.location.replace("manage-commissions.html");
      return;
    }
    if (!Array.isArray(commissionsResult.commissions)) {
      throw new Error("La respuesta de solicitudes no tiene un formato válido.");
    }

    Artfolio.setStoredUser(profileResult.user);
    renderClientProfile(profileResult.user);
    commissions = commissionsResult.commissions;
    document.querySelector("#total-count").textContent = String(commissions.length);
    document.querySelector("#active-count").textContent = String(
      commissions.filter(CommissionCard.isActive).length
    );
    document.querySelector("#delivered-count").textContent = String(
      commissions.filter(CommissionCard.isDelivered).length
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
        bio: document.querySelector("#profile-bio").value.trim()
      }
    });
    renderClientProfile(result.user);
    Artfolio.updateSessionProfile(result.user);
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
    clientProfile = { ...clientProfile, avatarUrl: result.avatarUrl };
    updateClientAvatar(clientProfile.name, result.avatarUrl);
    Artfolio.updateSessionProfile(clientProfile);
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

// Abre la edición del perfil si la URL incluye #editar-perfil (enlaces anteriores).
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

// Panel del artista: solicitudes recibidas, cambios de estado y entregas.
const commissionsStatus = document.querySelector("#commissions-status");
const commissionsList = document.querySelector("#commissions-list");
const filterButtons = document.querySelectorAll("[data-filter]");
// Solicitudes cargadas que se filtran en el navegador.
let commissions = [];
// Filtro activo de la lista de solicitudes.
let currentFilter = "all";

// Actualiza los contadores de solicitudes (total, activas y entregadas).
function updateSummary() {
  document.querySelector("#total-count").textContent = String(commissions.length);
  document.querySelector("#active-count").textContent = String(
    commissions.filter(CommissionCard.isActive).length
  );
  document.querySelector("#delivered-count").textContent = String(
    commissions.filter(CommissionCard.isDelivered).length
  );
}

// Comprueba si una comisión entra en el filtro elegido.
function matchesFilter(commission) {
  if (currentFilter === "pending") return commission.status === "pending";
  if (currentFilter === "delivered") return CommissionCard.isDelivered(commission);
  if (currentFilter === "rejected") return commission.status === "rejected";
  if (currentFilter === "active") return CommissionCard.isActive(commission);
  return true;
}

// Crea los botones de cambio de estado solo con las opciones permitidas.
function createStatusControls(commission) {
  const available = (commission.availableStatuses ?? []).filter((status) => status !== "completed");
  if (!available.length) return document.createDocumentFragment();
  const wrapper = document.createElement("div");
  wrapper.className = "commission-actions";

  const message = document.createElement("p");
  message.className = "commission-message";
  message.setAttribute("role", "status");
  message.hidden = true;

  const labels = { accepted: "Aceptar solicitud", rejected: "Rechazar solicitud", in_progress: "Marcar en progreso" };
  const buttons = available.map((status) => {
    const button = document.createElement("button");
    button.className = status === "accepted" ? "primary-button" : "secondary-button";
    button.type = "button";
    button.textContent = labels[status];
    button.addEventListener("click", () => updateStatus(status));
    return button;
  });

  // Envía el nuevo estado a la API y pide confirmación antes de rechazar.
  async function updateStatus(status) {
    if (status === "rejected" && !window.confirm("¿Rechazar esta solicitud?")) return;
    buttons.forEach((button) => { button.disabled = true; });
    Artfolio.showStatus(message, "Guardando...", "");
    try {
      const result = await Artfolio.request(
        `/commissions/${encodeURIComponent(commission.id)}/status`,
        { method: "PATCH", body: { status } }
      );
      Object.assign(commission, result.commission);
      updateSummary();
      renderCommissions();
      Artfolio.showStatus(commissionsStatus, "Estado actualizado.", "success");
    } catch (error) {
      if (error && error.status === 401) {
        Artfolio.goToLogin("manage-commissions.html");
        return;
      }
      if (error && error.status === 403) {
        window.location.replace("../index.html");
        return;
      }
      Artfolio.showStatus(
        message,
        error instanceof Error ? error.message : "No se pudo actualizar el estado.",
        "error"
      );
      buttons.forEach((button) => { button.disabled = false; });
    }
  }

  wrapper.append(...buttons, message);
  return wrapper;
}

// Indica si ya se puede entregar la obra (comisión aceptada o en progreso).
function canDeliver(commission) {
  return CommissionCard.isActive(commission) || commission.status === "delivered";
}

// Crea el formulario para enviar la obra terminada al cliente.
function createDeliveryBlock(commission) {
  const block = document.createElement("section");
  block.className = "delivery-block";

  const form = document.createElement("form");
  form.className = "delivery-form";

  const title = document.createElement("h3");
  title.textContent = commission.status === "delivered" ? "Reemplazar una entrega" : "Entregar obra";
  const hint = document.createElement("p");
  hint.className = "muted";
  hint.textContent = commission.status === "delivered"
    ? "El nuevo archivo sustituirá la obra anterior."
    : "La solicitud se marcará como Entregada al enviar el archivo.";

  const fileLabel = document.createElement("label");
  fileLabel.textContent = commission.delivery ? "Reemplazar imagen" : "Imagen de la obra";
  const file = document.createElement("input");
  file.type = "file";
  file.name = "image";
  file.accept = "image/jpeg,image/png,image/webp,image/gif";
  file.required = true;
  fileLabel.append(file);

  const noteLabel = document.createElement("label");
  noteLabel.textContent = "Mensaje para el cliente (opcional)";
  const note = document.createElement("textarea");
  note.name = "message";
  note.maxLength = 500;
  note.rows = 2;
  note.placeholder = "Cuéntale qué incluye la entrega o cómo abrir el archivo.";
  noteLabel.append(note);

  const button = document.createElement("button");
  button.className = "primary-button delivery-button";
  button.type = "submit";
  button.textContent = commission.status === "delivered" ? "Reemplazar entrega" : "Entregar obra";

  const message = document.createElement("p");
  message.className = "commission-message";
  message.setAttribute("role", "status");
  message.hidden = true;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    if (!form.reportValidity()) return;

    const selected = file.files && file.files[0];
    if (!selected) {
      Artfolio.showStatus(message, "Selecciona la imagen de la obra.", "error");
      return;
    }
    if (selected.size > 5 * 1024 * 1024) {
      Artfolio.showStatus(message, "La imagen debe pesar 5 MB o menos.", "error");
      return;
    }

    const formData = new FormData();
    formData.append("image", selected);
    formData.append("message", note.value.trim());
    button.disabled = true;
    Artfolio.showStatus(message, "Enviando obra...", "");

    try {
      const result = await Artfolio.request(
        `/commissions/${encodeURIComponent(commission.id)}/delivery`,
        { method: "POST", body: formData }
      );
      Object.assign(commission, result.commission);
      updateSummary();
      renderCommissions();
      Artfolio.showStatus(commissionsStatus, result.message, "success");
    } catch (error) {
      if (error && error.status === 401) {
        Artfolio.goToLogin("manage-commissions.html");
        return;
      }
      if (error && error.status === 403) {
        window.location.replace("../index.html");
        return;
      }
      Artfolio.showStatus(
        message,
        error instanceof Error ? error.message : "No se pudo enviar la obra.",
        "error"
      );
      button.disabled = false;
    }
  });

  form.append(title, hint, fileLabel, noteLabel, button, message);
  block.append(form);
  return block;
}

// Convierte la URL de Cloudinary en una descarga agregando "fl_attachment".
function downloadUrl(url) {
  return url.replace("/image/upload/", "/image/upload/fl_attachment/");
}

// Muestra las imágenes de referencia del cliente con candado o con botones de descarga.
function createReferences(commission) {
  const count = commission.referenceImageCount || 0;
  if (!count) return null;
  // Devuelve el icono SVG indicado.
  const icon = (name) => (window.ArtfolioTheme ? window.ArtfolioTheme.icon(name) : "");
  const section = document.createElement("section");
  section.className = "commission-references";

  if (commission.referencesLocked) {
    const locked = document.createElement("p");
    locked.className = "references-locked";
    locked.innerHTML = icon("lock");
    locked.append(document.createTextNode(
      `${count} ${count === 1 ? "imagen" : "imágenes"} de referencia. Acepta la solicitud para verlas y descargarlas.`
    ));
    section.append(locked);
    return section;
  }

  const heading = document.createElement("div");
  heading.className = "references-heading";
  const title = document.createElement("p");
  title.className = "references-title";
  title.innerHTML = icon("image");
  title.append(document.createTextNode(`Referencias del cliente (${count})`));
  heading.append(title);

  const downloads = commission.referenceDownloads ?? commission.referenceImages.map(downloadUrl);
  if (!downloads.length) {
    heading.append(document.createTextNode(" · Las imágenes no están disponibles en este momento."));
  }
  if (downloads.length > 1) {
    const all = document.createElement("button");
    all.type = "button";
    all.className = "references-download-all";
    all.innerHTML = icon("download");
    all.append(document.createTextNode("Descargar todas"));
    all.addEventListener("click", async () => {
      for (const url of downloads) {
        const link = document.createElement("a");
        link.href = Artfolio.mediaUrl(url);
        link.download = "";
        document.body.append(link);
        link.click();
        link.remove();
        await new Promise((resolve) => setTimeout(resolve, 350));
      }
    });
    heading.append(all);
  }

  const grid = document.createElement("ul");
  grid.className = "references-grid";
  commission.referenceImages.forEach((url, index) => {
    const item = document.createElement("li");
    const preview = document.createElement("a");
    preview.className = "reference-thumb";
    preview.href = Artfolio.mediaUrl(url);
    preview.target = "_blank";
    preview.rel = "noopener";
    preview.setAttribute("aria-label", `Ver referencia ${index + 1}`);
    const image = document.createElement("img");
    image.src = preview.href;
    image.alt = "";
    image.loading = "lazy";
    preview.append(image);

    const download = document.createElement("a");
    download.className = "reference-download";
    download.href = Artfolio.mediaUrl(downloads[index]);
    download.download = "";
    download.title = "Descargar";
    download.setAttribute("aria-label", `Descargar referencia ${index + 1}`);
    download.innerHTML = icon("download");
    item.append(preview, download);
    grid.append(item);
  });
  section.append(heading, grid);
  return section;
}

// Construye la tarjeta completa de una solicitud recibida.
function createCommissionCard(commission) {
  const client = commission.client?.name || commission.client?.email;
  const { card, body } = CommissionCard.build(commission, client ? `Cliente: ${client}` : "");
  const references = createReferences(commission);
  if (references) body.append(references);
  body.append(createStatusControls(commission));
  const delivery = CommissionCard.delivery(commission);
  if (delivery) body.append(delivery);
  if (canDeliver(commission)) body.append(createDeliveryBlock(commission));
  return card;
}

// Pinta las solicitudes recibidas según el filtro.
function renderCommissions() {
  const expanded = new Set(Array.from(commissionsList.querySelectorAll(".order-card[open]"), (card) => card.dataset.commissionId));
  commissionsList.replaceChildren();
  const visible = commissions.filter(matchesFilter);
  if (!visible.length) {
    Artfolio.showStatus(
      commissionsStatus,
      currentFilter === "all"
        ? "Todavía no tienes solicitudes de comisión."
        : "No hay solicitudes con este filtro.",
      ""
    );
    return;
  }

  commissionsStatus.hidden = true;
  visible.forEach((commission) => {
    const card = createCommissionCard(commission);
    card.open = expanded.has(commission.id);
    commissionsList.append(card);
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
  renderCommissions();
}

// Carga las solicitudes recibidas por el artista al abrir el panel.
async function loadCommissions() {
  if (!Artfolio.getToken()) {
    Artfolio.goToLogin("manage-commissions.html");
    return;
  }

  try {
    const [profileResult, commissionsResult] = await Promise.all([
      Artfolio.request("/users/me"),
      Artfolio.request("/commissions")
    ]);

    if (!["artist", "admin"].includes(profileResult.user?.role)) {
      window.location.replace("client-dashboard.html");
      return;
    }
    if (!Array.isArray(commissionsResult.commissions)) {
      throw new Error("La respuesta de solicitudes no tiene un formato válido.");
    }

    Artfolio.setStoredUser(profileResult.user);
    commissions = commissionsResult.commissions;
    updateSummary();
    renderCommissions();
  } catch (error) {
    if (error && error.status === 401) {
      Artfolio.goToLogin("manage-commissions.html");
      return;
    }
    if (error && error.status === 403) {
      window.location.replace("../index.html");
      return;
    }
    Artfolio.showStatus(
      commissionsStatus,
      error instanceof Error ? error.message : "No se pudieron cargar las solicitudes.",
      "error"
    );
  }
}

filterButtons.forEach((button) => {
  button.addEventListener("click", () => updateFilter(button.dataset.filter));
});

loadCommissions();

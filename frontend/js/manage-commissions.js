const commissionsStatus = document.querySelector("#commissions-status");
const commissionsList = document.querySelector("#commissions-list");
const filterButtons = document.querySelectorAll("[data-filter]");
let commissions = [];
let currentFilter = "all";

function updateSummary() {
  document.querySelector("#total-count").textContent = String(commissions.length);
  document.querySelector("#active-count").textContent = String(
    commissions.filter((commission) => !["completed", "rejected"].includes(commission.status)).length
  );
  document.querySelector("#completed-count").textContent = String(
    commissions.filter((commission) => commission.status === "completed").length
  );
}

function matchesFilter(commission) {
  if (currentFilter === "pending") return commission.status === "pending";
  if (currentFilter === "completed") return commission.status === "completed";
  if (currentFilter === "rejected") return commission.status === "rejected";
  if (currentFilter === "active") return !["completed", "rejected"].includes(commission.status);
  return true;
}

function createStatusControls(commission) {
  const available = commission.availableStatuses ?? [];
  if (!available.length) return document.createDocumentFragment();
  const wrapper = document.createElement("div");
  wrapper.className = "commission-actions";

  const label = document.createElement("label");
  label.textContent = "Estado";
  const select = document.createElement("select");
  select.className = "status-select";
  select.setAttribute("aria-label", `Estado de ${commission.title}`);
  [commission.status, ...available].forEach((status) => {
    const option = document.createElement("option");
    option.value = status;
    option.textContent = Artfolio.statusLabel(status);
    option.selected = status === commission.status;
    select.append(option);
  });

  const button = document.createElement("button");
  button.className = "status-button";
  button.type = "button";
  button.textContent = "Guardar estado";
  button.disabled = true;

  const message = document.createElement("p");
  message.className = "commission-message";
  message.setAttribute("role", "status");
  message.hidden = true;

  select.addEventListener("change", () => {
    button.disabled = select.value === commission.status;
  });

  button.addEventListener("click", async () => {
    button.disabled = true;
    Artfolio.showStatus(message, "Guardando...", "");
    try {
      const result = await Artfolio.request(
        `/commissions/${encodeURIComponent(commission.id)}/status`,
        { method: "PATCH", body: { status: select.value } }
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
      button.disabled = false;
    }
  });

  label.append(select);
  wrapper.append(label, button, message);
  return wrapper;
}

function canDeliver(commission) {
  return ["accepted", "in_progress"].includes(commission.status);
}

function createDeliveryBlock(commission) {
  const block = document.createElement("section");
  block.className = "delivery-block";

  const heading = document.createElement("div");
  heading.className = "delivery-heading";
  const title = document.createElement("h4");
  title.textContent = commission.delivery ? "Obra entregada" : "Enviar obra al cliente";
  heading.append(title);
  if (commission.delivery?.deliveredAt) {
    const date = document.createElement("span");
    date.textContent = `Enviada el ${Artfolio.formatDate(commission.delivery.deliveredAt)}`;
    heading.append(date);
  }
  block.append(heading);

  if (commission.delivery?.imageUrl) {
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
    block.append(media);

    if (commission.delivery.message) {
      const note = document.createElement("p");
      note.className = "delivery-note";
      note.textContent = commission.delivery.message;
      block.append(note);
    }
  }

  if (!canDeliver(commission)) {
    if (commission.status === "pending") {
      const hint = document.createElement("p");
      hint.className = "delivery-hint";
      hint.textContent = "Acepta la solicitud para enviar el trabajo al cliente.";
      block.append(hint);
    }
    return block;
  }

  const form = document.createElement("form");
  form.className = "delivery-form";

  const fileLabel = document.createElement("label");
  fileLabel.textContent = commission.delivery ? "Reemplazar imagen" : "Imagen de la obra";
  const file = document.createElement("input");
  file.type = "file";
  file.name = "image";
  file.accept = "image/*";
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
  button.className = "status-button delivery-button";
  button.type = "submit";
  button.textContent = commission.delivery ? "Reemplazar entrega" : "Enviar trabajo";

  const message = document.createElement("p");
  message.className = "commission-message";
  message.setAttribute("role", "status");
  message.hidden = true;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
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
      renderCommissions();
      Artfolio.showStatus(commissionsStatus, "Trabajo enviado al cliente.", "success");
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

  form.append(fileLabel, noteLabel, button, message);
  block.append(form);
  return block;
}

// Cloudinary entrega el archivo como descarga si se agrega fl_attachment a la URL.
function downloadUrl(url) {
  return url.replace("/image/upload/", "/image/upload/fl_attachment/");
}

function createReferences(commission) {
  const count = commission.referenceImageCount || 0;
  if (!count) return null;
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

function createCommissionCard(commission) {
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
  if (commission.client) {
    const client = document.createElement("span");
    client.textContent = commission.client.name
      ? `Cliente: ${commission.client.name}`
      : `Cliente: ${commission.client.email}`;
    meta.append(client);
  }
  const service = document.createElement("span");
  service.textContent = commission.serviceName || "Comisión";
  meta.append(service);
  if (commission.packageName) {
    const packageName = document.createElement("span");
    packageName.textContent = `Paquete: ${commission.packageName}`;
    meta.append(packageName);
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

  const brief = document.createElement("p");
  brief.className = "commission-brief";
  brief.textContent = commission.description;

  main.append(topline, meta, price, brief);
  const references = createReferences(commission);
  if (references) main.append(references);
  card.append(main, createStatusControls(commission), createDeliveryBlock(commission));
  return card;
}

function renderCommissions() {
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
  visible.forEach((commission) => commissionsList.append(createCommissionCard(commission)));
}

function updateFilter(filter) {
  currentFilter = filter;
  filterButtons.forEach((button) => {
    const selected = button.dataset.filter === filter;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  renderCommissions();
}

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

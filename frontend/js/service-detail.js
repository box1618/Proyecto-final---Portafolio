// Detalle de un servicio: galería, paquetes y solicitud de comisión.
const detailSlug = new URLSearchParams(window.location.search).get("slug");
const detailStatus = document.querySelector("#service-status");
const detailContent = document.querySelector("#service-content");
const packageOptions = document.querySelector("#package-options");
const requestStatus = document.querySelector("#request-status");
const requestButton = document.querySelector("#submit-commission");
const commissionForm = document.querySelector("#commission-form");
const sessionNote = document.querySelector("#request-session-note");
const requestDescription = document.querySelector("#commission-message");
const referenceInput = document.querySelector("#commission-references");
const referenceDrop = document.querySelector("#reference-drop");
const referencePreviews = document.querySelector("#reference-previews");
// Servicio cargado desde la API.
let currentService = null;
// Paquete que el cliente tiene seleccionado.
let selectedPackage = null;
// Evita enviar la solicitud dos veces.
let submitting = false;
// Usuario que está viendo el servicio, si hay sesión.
let serviceViewer = null;

// Imágenes de referencia (máximo 10, 5 MB cada una).
// Límite de imágenes de referencia por solicitud.
const MAX_REFERENCES = 10;
// Tamaño máximo de cada imagen de referencia (5 MB).
const MAX_REFERENCE_BYTES = 5 * 1024 * 1024;
// Formatos de imagen aceptados como referencia.
const REFERENCE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
// Archivos de referencia elegidos y aún no enviados.
let referenceFiles = [];

// Pinta las miniaturas de las imágenes de referencia y el contador.
function renderReferences() {
  referencePreviews.replaceChildren();
  referenceFiles.forEach((reference, index) => {
    const item = document.createElement("li");
    const image = document.createElement("img");
    image.src = reference.url;
    image.alt = reference.file.name;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "reference-remove";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Quitar ${reference.file.name}`);
    remove.addEventListener("click", () => {
      URL.revokeObjectURL(reference.url);
      referenceFiles.splice(index, 1);
      renderReferences();
    });
    item.append(image, remove);
    referencePreviews.append(item);
  });

  const signedIn = Boolean(Artfolio.getToken());
  const full = referenceFiles.length >= MAX_REFERENCES;
  document.querySelector("#reference-count").textContent = `${referenceFiles.length} / ${MAX_REFERENCES}`;
  document.querySelector("#reference-drop-title").textContent = !signedIn
    ? "Inicia sesión para adjuntar imágenes"
    : full
      ? "Llegaste al máximo de 10 imágenes"
      : "+ Añadir imágenes";
  referenceInput.disabled = !signedIn || full;
  referenceDrop.classList.toggle("disabled", referenceInput.disabled);
}

// Agrega imágenes de referencia validando el máximo de 10, el tipo y los 5 MB.
function addReferenceFiles(fileList) {
  let problem = "";
  for (const file of fileList) {
    if (referenceFiles.length >= MAX_REFERENCES) {
      problem = `Puedes adjuntar máximo ${MAX_REFERENCES} imágenes.`;
      break;
    }
    if (!REFERENCE_TYPES.includes(file.type)) {
      problem = `"${file.name}" no es una imagen JPG, PNG, WebP o GIF.`;
      continue;
    }
    if (file.size > MAX_REFERENCE_BYTES) {
      problem = `"${file.name}" pesa más de 5 MB.`;
      continue;
    }
    referenceFiles.push({ file, url: URL.createObjectURL(file) });
  }
  renderReferences();
  if (problem) Artfolio.showStatus(requestStatus, problem, "error");
  else requestStatus.hidden = true;
}

// Quita todas las imágenes de referencia seleccionadas.
function clearReferences() {
  referenceFiles.forEach((reference) => URL.revokeObjectURL(reference.url));
  referenceFiles = [];
  renderReferences();
}

// Sube las imágenes de referencia y devuelve sus recibos.
async function uploadReferences() {
  if (!referenceFiles.length) return [];
  const formData = new FormData();
  referenceFiles.forEach((reference) => formData.append("images", reference.file));
  const result = await Artfolio.request("/commissions/references", { method: "POST", body: formData });
  if (!Array.isArray(result.images)) throw new Error("El servidor no devolvió las imágenes subidas.");
  return result.images;
}

referenceInput.addEventListener("change", () => {
  addReferenceFiles(referenceInput.files);
  referenceInput.value = "";
});

["dragenter", "dragover"].forEach((type) => referenceDrop.addEventListener(type, (event) => {
  event.preventDefault();
  if (!referenceInput.disabled) referenceDrop.classList.add("dragging");
}));
["dragleave", "drop"].forEach((type) => referenceDrop.addEventListener(type, (event) => {
  event.preventDefault();
  referenceDrop.classList.remove("dragging");
}));
referenceDrop.addEventListener("drop", (event) => {
  if (!referenceInput.disabled && event.dataTransfer) addReferenceFiles(event.dataTransfer.files);
});

// Elige uno de los cuatro fondos decorativos según el texto.
function toneFor(text) {
  const value = String(text || "");
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) % 997;
  }
  return (hash % 4) + 1;
}

// Muestra el formulario solo a clientes y cambia el botón si no hay sesión.
function updateRequestAccess() {
  const canRequest = !Artfolio.isArtist(serviceViewer);
  commissionForm.hidden = !canRequest;
  document.querySelector("#manage-service-link").hidden = canRequest;
  if (!canRequest) return;
  const signedIn = Boolean(Artfolio.getToken());
  requestButton.formNoValidate = !signedIn;
  requestButton.textContent = signedIn ? "Solicitar comisión" : "Iniciar sesión y solicitar";
  sessionNote.hidden = signedIn;
  sessionNote.textContent = signedIn
    ? ""
    : "Necesitas una cuenta para enviar tu solicitud. Te llevaremos al acceso y volveremos a esta ficha.";
  renderReferences();
}

// Construye la clave para guardar el borrador de ese servicio.
function draftKey(slug) {
  return `artfolioCommissionDraft:${slug}`;
}

// Guarda el paquete y la idea escrita para no perderlos al iniciar sesión.
function saveDraft() {
  if (!currentService || !selectedPackage) return;
  sessionStorage.setItem(draftKey(currentService.slug), JSON.stringify({
    packageId: selectedPackage.id,
    description: requestDescription.value
  }));
}

// Recupera el borrador guardado al regresar del login.
function restoreDraft(service) {
  const key = draftKey(service.slug);
  const saved = sessionStorage.getItem(key);
  if (!saved) return;
  sessionStorage.removeItem(key);
  try {
    const draft = JSON.parse(saved);
    const savedPackage = service.packages.find((item) => item.id === draft?.packageId);
    if (savedPackage) selectPackage(savedPackage);
    if (typeof draft?.description === "string") requestDescription.value = draft.description;
  } catch {
    // Un borrador dañado no debe impedir que cargue el servicio.
  }
}

// Guarda el borrador y redirige al login para poder solicitar.
function signInToContinue() {
  saveDraft();
  Artfolio.goToLogin(`service.html?slug=${encodeURIComponent(currentService.slug)}`);
}

// Marca el paquete elegido y muestra su precio, contenido y plazo de entrega.
function selectPackage(packageData) {
  selectedPackage = packageData;
  packageOptions.querySelectorAll(".package-choice").forEach((button) => {
    const active = button.dataset.packageId === packageData.id;
    button.classList.toggle("selected", active);
    button.setAttribute("aria-pressed", String(active));
  });

  const summary = document.querySelector("#selected-package");
  summary.replaceChildren();
  const priceRow = document.createElement("div");
  priceRow.className = "selected-price";
  const label = document.createElement("span");
  label.textContent = packageData.name;
  const price = document.createElement("strong");
  price.textContent = Artfolio.formatPrice(packageData.price);
  priceRow.append(label, price);
  const details = document.createElement("div");
  details.className = "package-details";
  const description = document.createElement("span");
  description.textContent = packageData.description;
  const included = document.createElement("span");
  included.textContent = `Incluye: ${packageData.included}`;
  const delivery = document.createElement("span");
  delivery.textContent = `Entrega estimada: ${packageData.deliveryDays} días`;
  details.append(description, included, delivery);
  summary.append(priceRow, details);
}

// Pinta el servicio: galería, descripción, reglas y paquetes.
function renderService(service) {
  currentService = service;
  document.title = `${service.title} - Artfolio Studio`;
  document.querySelector("#breadcrumb-title").textContent = service.title;
  document.querySelector("#service-category").textContent = service.category;
  document.querySelector("#service-title").textContent = service.title;
  document.querySelector("#service-description").textContent = service.description;
  document.querySelector("#service-rules").replaceChildren();
  service.rules.forEach((rule) => {
    const item = document.createElement("li");
    item.textContent = rule;
    document.querySelector("#service-rules").append(item);
  });

  const gallery = document.querySelector(".gallery");
  const mainImage = document.querySelector("#main-image");
  const thumbnails = document.querySelector("#image-thumbnails");
  gallery.querySelector(".main-image-art")?.remove();
  thumbnails.replaceChildren();

  if (service.images.length) {
    mainImage.src = Artfolio.mediaUrl(service.images[0]);
    mainImage.alt = `${service.title} - imagen de muestra`;
    mainImage.hidden = false;
    service.images.forEach((url, index) => {
      const button = document.createElement("button");
      button.className = `thumbnail-button${index === 0 ? " selected" : ""}`;
      button.type = "button";
      button.setAttribute("aria-label", `Ver imagen ${index + 1}`);
      const image = document.createElement("img");
      image.src = Artfolio.mediaUrl(url);
      image.alt = "";
      button.append(image);
      button.addEventListener("click", () => {
        mainImage.src = Artfolio.mediaUrl(url);
        mainImage.alt = `${service.title} - imagen ${index + 1}`;
        thumbnails.querySelectorAll(".thumbnail-button").forEach((item) => item.classList.remove("selected"));
        button.classList.add("selected");
      });
      thumbnails.append(button);
    });
  } else {
    mainImage.hidden = true;
    const art = document.createElement("div");
    art.className = `main-image-art tone-${toneFor(service.category)}`;
    art.setAttribute("aria-hidden", "true");
    const artLabel = document.createElement("span");
    artLabel.textContent = service.category;
    art.append(artLabel);
    gallery.prepend(art);
  }

  packageOptions.replaceChildren();
  service.packages.forEach((packageData, index) => {
    const button = document.createElement("button");
    button.className = "package-choice";
    button.type = "button";
    button.dataset.packageId = packageData.id;
    button.setAttribute("aria-pressed", "false");
    const main = document.createElement("div");
    main.className = "package-choice-main";
    const name = document.createElement("span");
    name.textContent = packageData.name;
    const price = document.createElement("span");
    price.textContent = Artfolio.formatPrice(packageData.price);
    main.append(name, price);
    const description = document.createElement("p");
    description.textContent = packageData.description;
    button.append(main, description);
    button.addEventListener("click", () => selectPackage(packageData));
    packageOptions.append(button);
    if (index === 0) selectPackage(packageData);
  });

  restoreDraft(service);
  detailStatus.hidden = true;
  detailContent.hidden = false;
  updateRequestAccess();
}

// Carga el servicio indicado en la URL y comprueba quién lo está viendo.
async function loadService() {
  if (!detailSlug) {
    Artfolio.showStatus(detailStatus, "No se indicó qué servicio consultar.", "error");
    return;
  }
  try {
    serviceViewer = await Artfolio.sessionUser();
    if (Artfolio.isArtist(serviceViewer)) {
      document.querySelectorAll("[data-service-back]").forEach((link) => {
        link.href = "manage-services.html";
        link.textContent = "Mis servicios";
      });
    }
    const result = await Artfolio.request(`/services/${encodeURIComponent(detailSlug)}`);
    if (!result.service || !Array.isArray(result.service.packages) || !result.service.packages.length) {
      throw new Error("Los datos del servicio están incompletos.");
    }
    renderService(result.service);
  } catch (error) {
    Artfolio.showStatus(
      detailStatus,
      error instanceof Error ? error.message : "No se pudo cargar el servicio.",
      "error"
    );
  }
}

commissionForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (submitting || commissionForm.hidden || !currentService || !selectedPackage) return;

  if (!Artfolio.getToken()) {
    signInToContinue();
    return;
  }
  if (!form.reportValidity()) return;

  submitting = true;
  requestButton.disabled = true;
  try {
    if (referenceFiles.length) {
      Artfolio.showStatus(requestStatus, `Subiendo ${referenceFiles.length} imagen(es) de referencia...`, "");
    }
    const referenceImages = await uploadReferences();
    Artfolio.showStatus(requestStatus, "Enviando solicitud...", "");
    const result = await Artfolio.request("/commissions", {
      method: "POST",
      body: {
        listingId: currentService.id,
        packageId: selectedPackage.id,
        description: requestDescription.value.trim(),
        referenceImages
      }
    });
    const attached = referenceImages.length
      ? ` Adjuntaste ${referenceImages.length} imagen(es) de referencia.`
      : "";
    Artfolio.showStatus(
      requestStatus,
      `Solicitud enviada. Total: ${Artfolio.formatPrice(result.commission.budget)}.${attached}`,
      "success"
    );
    const created = result.commission;
    const client = serviceViewer || Artfolio.getStoredUser() || {};
    ArtfolioTicket.open({
      id: created.id,
      requestedAt: created.requestedAt,
      status: created.status,
      clientName: client.name,
      clientEmail: client.email,
      artistName: created.artist?.name,
      serviceName: created.serviceName || currentService.title,
      packageName: created.packageName || selectedPackage.name,
      packageDescription: created.packageDescription || selectedPackage.description,
      deliveryDays: created.packageDeliveryDays || selectedPackage.deliveryDays,
      referenceCount: created.referenceImageCount,
      total: created.budget
    }, { dashboardHref: "client-dashboard.html" });
    form.reset();
    clearReferences();
  } catch (error) {
    if (error && error.status === 401) {
      signInToContinue();
      return;
    }
    Artfolio.showStatus(
      requestStatus,
      error instanceof Error ? error.message : "No se pudo enviar la solicitud.",
      "error"
    );
  } finally {
    submitting = false;
    requestButton.disabled = false;
  }
});

window.addEventListener("artfolio:shared-session-change", saveDraft);
void loadService();

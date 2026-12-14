// Editor de servicios del artista: ficha, paquetes, imágenes y publicación.
const serviceForm = document.querySelector("#service-form");
const editorStatus = document.querySelector("#editor-status");
const listStatus = document.querySelector("#list-status");
const serviceList = document.querySelector("#service-list");
const packageList = document.querySelector("#package-list");
const imageList = document.querySelector("#image-list");
const imageFiles = document.querySelector("#service-images");
const serviceIdInput = document.querySelector("#service-id");
const slugInput = document.querySelector("#service-slug");
const titleInput = document.querySelector("#service-title");
const categoryInput = document.querySelector("#service-category");
const rulesInput = document.querySelector("#service-rules");
const activeInput = document.querySelector("#service-active");
const hiddenInput = document.querySelector("#service-hidden");
const editorTitle = document.querySelector("#editor-title");
const steps = [...serviceForm.querySelectorAll(".editor-step")];
const stepButtons = [...document.querySelectorAll("[data-editor-step]")];
const nextButton = document.querySelector("#next-service-step");
const previousButton = document.querySelector("#previous-service-step");
const saveButton = serviceForm.querySelector(".save-button");
const newButton = document.querySelector("#new-service-button");
const cancelButton = document.querySelector("#cancel-edit-button");
const addPackageButton = document.querySelector("#add-package-button");
// Límite de paquetes que puede tener un servicio.
const MAX_PACKAGES = 5;
// Imágenes ya guardadas del servicio que se está editando.
let serviceImages = [];
// Servicios del artista cargados desde la API.
let services = [];
// Evita enviar dos veces las imágenes mientras se suben.
let uploadingImages = false;
// Evita guardar el servicio dos veces seguidas.
let saving = false;
// Indica si la sesión tiene permiso para editar servicios.
let authorized = false;
// Paso visible del editor.
let activeStep = 0;
// Indica si hay cambios sin guardar en el editor.
let dirty = false;
// Indica si el artista escribió una dirección propia.
let customSlug = false;

// Crea un campo del formulario de un paquete con su etiqueta.
function buildPackageField(labelText, name, value, type, attributes) {
  const label = document.createElement("label");
  label.textContent = labelText;
  const input = document.createElement(type === "textarea" ? "textarea" : "input");
  if (type !== "textarea") input.type = type;
  input.dataset.packageField = name;
  input.value = value ?? "";
  Object.assign(input, attributes);
  if (type === "textarea") label.className = "wide";
  input.required = true;
  label.append(input);
  return label;
}

// Lee los datos escritos en la tarjeta de un paquete.
function readPackage(card) {
  // Lee el valor de un campo del paquete y elimina los espacios.
  const value = (name) => card.querySelector(`[data-package-field="${name}"]`).value.trim();
  return {
    name: value("name"),
    price: Number(value("price")),
    description: value("description"),
    deliveryDays: Number(value("deliveryDays")),
    included: value("included")
  };
}

// Construye el resumen del paquete con precio y días de entrega.
function packageFacts({ price, deliveryDays }) {
  return [
    price > 0 ? Artfolio.formatPrice(price) : "",
    deliveryDays > 0 ? `${deliveryDays} ${deliveryDays === 1 ? "día" : "días"}` : ""
  ].filter(Boolean).join(" · ");
}

// Actualiza el título y el resumen de cada paquete.
function renderPackageSummaries() {
  const cards = [...packageList.children];
  cards.forEach((card, index) => {
    const data = readPackage(card);
    card.querySelector(".package-name").textContent = data.name || `Paquete ${index + 1}`;
    card.querySelector(".package-facts").textContent = packageFacts(data) || "Completa el precio y el plazo";
    card.querySelector(".package-remove").disabled = cards.length === 1;
  });
  document.querySelector("#package-count").textContent = `${cards.length} de ${MAX_PACKAGES} paquetes`;
  addPackageButton.disabled = cards.length >= MAX_PACKAGES;
}

// Agrega la tarjeta para editar un paquete nuevo.
function addPackageEditor(packageData = {}, open = true) {
  const card = document.createElement("details");
  card.className = "package-card";
  card.open = open;
  const summary = document.createElement("summary");
  const name = document.createElement("strong");
  name.className = "package-name";
  const facts = document.createElement("span");
  facts.className = "package-facts";
  summary.append(name, facts);
  const fields = document.createElement("div");
  fields.className = "package-fields";
  fields.append(
    buildPackageField("Nombre del paquete", "name", packageData.name, "text", { maxLength: 50, placeholder: "Ej. Retrato a color" }),
    buildPackageField("Precio en USD", "price", packageData.price, "number", { min: "0.01", max: "1000000", step: "0.01", placeholder: "55.00" }),
    buildPackageField("Entrega en días", "deliveryDays", packageData.deliveryDays, "number", { min: "1", max: "365", placeholder: "5" }),
    buildPackageField("Resumen del paquete", "description", packageData.description, "textarea", { maxLength: 500, rows: 2, placeholder: "Ej. Retrato de una persona con fondo sencillo" }),
    buildPackageField("Qué incluye", "included", packageData.included, "textarea", { maxLength: 500, rows: 2, placeholder: "Ej. Un archivo PNG y una revisión" })
  );
  fields.firstElementChild.className = "wide";

  const removeButton = document.createElement("button");
  removeButton.className = "secondary-button package-remove";
  removeButton.type = "button";
  removeButton.textContent = "Quitar paquete";
  removeButton.addEventListener("click", () => {
    const adjacent = card.previousElementSibling || card.nextElementSibling;
    card.remove();
    dirty = true;
    renderPackageSummaries();
    adjacent?.querySelector("summary").focus();
  });
  fields.append(removeButton);
  card.append(summary, fields);
  packageList.append(card);
  return card;
}

// Pinta las imágenes del servicio con su botón para quitarlas.
function renderImages() {
  imageList.replaceChildren();
  serviceImages.forEach((url, index) => {
    const item = document.createElement("div");
    item.className = "image-item";
    const image = document.createElement("img");
    image.src = Artfolio.mediaUrl(url);
    image.alt = `Imagen ${index + 1} del servicio`;
    const removeButton = document.createElement("button");
    removeButton.className = "image-remove";
    removeButton.type = "button";
    removeButton.setAttribute("aria-label", `Quitar imagen ${index + 1}`);
    removeButton.textContent = "×";
    removeButton.addEventListener("click", () => {
      serviceImages.splice(index, 1);
      dirty = true;
      renderImages();
    });
    item.append(image, removeButton);
    imageList.append(item);
  });
}

// Bloquea los botones mientras se guarda o se suben imágenes.
function updateControls() {
  const busy = uploadingImages || saving || !authorized;
  for (const button of [...stepButtons, nextButton, previousButton, saveButton, newButton, cancelButton,
    ...serviceList.querySelectorAll("button")]) {
    button.disabled = busy;
  }
  for (const step of steps) step.disabled = saving || !authorized;
  imageFiles.disabled = busy;
}

// Cambia el texto del botón de guardado según el caso.
function updateSaveLabel() {
  saveButton.textContent = saving ? "Guardando…" : serviceIdInput.value ? "Guardar cambios"
    : activeInput.checked ? "Publicar servicio" : "Guardar oculto";
}

// Muestra el paso indicado del editor y prepara el resumen del último paso.
function showStep(index, focus = true) {
  activeStep = index;
  steps.forEach((step, position) => { step.hidden = position !== index; });
  stepButtons.forEach((button, position) => {
    if (position === index) button.setAttribute("aria-current", "step");
    else button.removeAttribute("aria-current");
  });
  previousButton.hidden = index === 0;
  nextButton.hidden = index === 2;
  saveButton.hidden = index !== 2;
  nextButton.textContent = index === 0 ? "Continuar a paquetes" : "Revisar visibilidad";
  updateSaveLabel();
  if (index === 2) {
    document.querySelector("#review-title").textContent = titleInput.value.trim();
    document.querySelector("#review-category").textContent = categoryInput.value.trim();
    document.querySelector("#review-packages").replaceChildren(...[...packageList.children].map((card) => {
      const data = readPackage(card);
      const item = document.createElement("li");
      item.textContent = `${data.name} · ${packageFacts(data)}`;
      return item;
    }));
  }
  if (focus) steps[index].querySelector("h3").focus();
}

// Genera el identificador del servicio a partir del título.
function updateSlug() {
  if (customSlug || serviceIdInput.value) return;
  slugInput.value = titleInput.value.normalize("NFD").replace(/\p{Diacritic}/gu, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60).replace(/-$/, "");
  if (!slugInput.value && titleInput.value.trim()) slugInput.value = `servicio-${Date.now().toString(36)}`;
}

// Valida los campos del paso antes de avanzar.
function validateStep(index) {
  const fields = [...steps[index].querySelectorAll("input, textarea")];
  fields.forEach((field) => {
    field.setCustomValidity(field.required && !field.value.trim() ? "Completa este campo." : "");
  });
  if (index === 0) {
    const rules = rulesInput.value.split("\n").map((rule) => rule.trim()).filter(Boolean);
    rulesInput.setCustomValidity(rules.length > 20 || rules.some((rule) => rule.length > 300)
      ? "Escribe hasta 20 reglas de hasta 300 caracteres cada una." : "");
  }
  const invalid = fields.find((field) => !field.checkValidity());
  if (!invalid) return true;

  showStep(index, false);
  for (let disclosure = invalid.closest("details"); disclosure; disclosure = disclosure.parentElement.closest("details")) {
    disclosure.open = true;
  }
  invalid.reportValidity();
  return false;
}

// Avanza a otro paso solo si los anteriores están completos.
function goToStep(index) {
  if (uploadingImages || saving || !authorized) return;
  for (let previous = 0; previous < index; previous += 1) {
    if (!validateStep(previous)) return;
  }
  editorStatus.hidden = true;
  showStep(index);
}

// Rellena el editor con un servicio para editarlo o lo deja vacío para crear uno nuevo.
function loadEditor(service = null, index = 0, focus = true) {
  serviceForm.reset();
  serviceForm.querySelectorAll("input, textarea").forEach((field) => field.setCustomValidity(""));
  serviceForm.querySelectorAll(".editor-options").forEach((details) => { details.open = false; });
  serviceIdInput.value = service?.id || "";
  slugInput.value = service?.slug || "";
  slugInput.disabled = Boolean(service);
  titleInput.value = service?.title || "";
  categoryInput.value = service?.category || "";
  document.querySelector("#service-description").value = service?.description || "";
  rulesInput.value = service?.rules.join("\n") || "";
  document.querySelector("#service-order").value = service?.displayOrder ?? 0;
  activeInput.checked = service?.active ?? true;
  hiddenInput.checked = !activeInput.checked;
  editorTitle.textContent = service ? "Editar servicio" : "Nuevo servicio";
  cancelButton.hidden = !service;
  serviceImages = [...(service?.images || [])];
  packageList.replaceChildren();
  (service?.packages?.length ? service.packages : [{}]).forEach((data, position) => addPackageEditor(data, position === 0));
  renderPackageSummaries();
  renderImages();
  dirty = false;
  customSlug = false;
  editorStatus.hidden = true;
  showStep(index, focus);
}

// Cambia de servicio en el editor y pregunta si hay cambios sin guardar.
function switchEditor(service) {
  if (uploadingImages || saving || !authorized) return;
  if (dirty && !window.confirm("¿Salir del editor sin guardar los cambios?")) return;
  loadEditor(service, 0, false);
  editorTitle.focus();
}

// Pinta la lista de servicios del artista con su botón de edición.
function renderServiceList() {
  serviceList.replaceChildren();
  if (!services.length) {
    Artfolio.showStatus(listStatus, "Todavía no hay servicios. Puedes crear el primero desde el formulario.", "");
    return;
  }

  listStatus.hidden = true;
  services.forEach((service) => {
    const item = document.createElement("article");
    item.className = "service-item";
    const summary = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = service.title;
    const state = document.createElement("span");
    state.textContent = [service.category, service.active ? "Visible" : "Oculto",
      `${service.packages.length} ${service.packages.length === 1 ? "paquete" : "paquetes"}`].join(" · ");
    if (!service.active) state.classList.add("inactive-label");
    summary.append(title, state);

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "secondary-button";
    editButton.textContent = "Editar";
    editButton.setAttribute("aria-label", `Editar ${service.title}`);
    editButton.addEventListener("click", () => switchEditor(service));
    item.append(summary, editButton);
    serviceList.append(item);
  });
  updateControls();
}

// Solicita a la API los servicios que puede editar el artista.
async function loadServices() {
  const result = await Artfolio.request("/services/manage");
  services = result.services;
  renderServiceList();
}

// Comprueba la sesión de artista; si no existe, redirige al login o a su panel.
async function authorizeArtist() {
  if (!Artfolio.getToken()) {
    Artfolio.goToLogin("manage-services.html");
    return false;
  }

  try {
    const result = await Artfolio.request("/users/me");
    if (!["admin", "artist"].includes(result.user?.role)) {
      window.location.replace("client-dashboard.html");
      return false;
    }
    Artfolio.setStoredUser(result.user);
    return true;
  } catch (error) {
    if (error && error.status === 401) {
      Artfolio.goToLogin("manage-services.html");
      return false;
    }
    throw error;
  }
}

imageFiles.addEventListener("change", async () => {
  const files = Array.from(imageFiles.files || []);
  imageFiles.value = "";
  if (!files.length) return;
  if (uploadingImages || saving || !authorized) return;
  if (serviceImages.length + files.length > 6) {
    Artfolio.showStatus(editorStatus, "Puedes guardar hasta 6 imágenes por servicio.", "error");
    return;
  }

  const formData = new FormData();
  files.forEach((file) => formData.append("images", file));
  uploadingImages = true;
  updateControls();
  Artfolio.showStatus(editorStatus, "Subiendo imágenes...", "");
  try {
    const result = await Artfolio.request("/services/images", {
      method: "POST",
      body: formData
    });
    serviceImages.push(...result.images);
    dirty = true;
    renderImages();
    Artfolio.showStatus(editorStatus, "Imágenes subidas. Guarda el servicio para publicar los cambios.", "success");
  } catch (error) {
    if (error && error.status === 401) {
      Artfolio.goToLogin("manage-services.html");
      return;
    }
    Artfolio.showStatus(editorStatus, error instanceof Error ? error.message : "No se pudieron subir las imágenes.", "error");
  } finally {
    uploadingImages = false;
    updateControls();
  }
});

serviceForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (uploadingImages || saving || !authorized) return;
  if (activeStep < 2) {
    goToStep(activeStep + 1);
    return;
  }
  if (!steps.every((_, index) => validateStep(index))) return;

  const serviceData = {
    slug: slugInput.value.trim().toLowerCase(),
    category: categoryInput.value.trim(),
    title: titleInput.value.trim(),
    description: document.querySelector("#service-description").value.trim(),
    rules: rulesInput.value.split("\n").map((rule) => rule.trim()).filter(Boolean),
    images: serviceImages,
    packages: [...packageList.children].map(readPackage),
    active: activeInput.checked,
    displayOrder: Number(document.querySelector("#service-order").value)
  };
  const serviceId = serviceIdInput.value;
  let focusSlug = false;
  saving = true;
  updateControls();
  updateSaveLabel();
  Artfolio.showStatus(editorStatus, "Guardando servicio...", "");

  try {
    const result = await Artfolio.request(`/services${serviceId ? `/${encodeURIComponent(serviceId)}` : ""}`, {
      method: serviceId ? "PUT" : "POST",
      body: serviceData
    });
    const saved = result.service;
    services = [...services.filter((service) => service.id !== saved.id), saved]
      .sort((a, b) => a.displayOrder - b.displayOrder || a.title.localeCompare(b.title));
    renderServiceList();
    loadEditor(saved, 2, false);
    Artfolio.showStatus(editorStatus, saved.active ? "Servicio guardado y visible en tu perfil." : "Servicio guardado como oculto.", "success");
  } catch (error) {
    if (error && error.status === 401) {
      Artfolio.goToLogin("manage-services.html");
      return;
    }
    if (!serviceId && error.status === 409) {
      document.querySelector("#service-settings").open = true;
      focusSlug = true;
      Artfolio.showStatus(editorStatus, "Esa dirección ya existe. Cambia la dirección del servicio y vuelve a guardar.", "error");
    } else {
      Artfolio.showStatus(editorStatus, error instanceof Error ? error.message : "No se pudo guardar el servicio.", "error");
    }
  } finally {
    saving = false;
    updateControls();
    updateSaveLabel();
    if (focusSlug) {
      slugInput.focus();
      slugInput.select();
    }
  }
});

serviceForm.addEventListener("input", (event) => {
  if (event.target === imageFiles) return;
  dirty = true;
  if (event.target === slugInput) customSlug = true;
  if (event.target === titleInput) updateSlug();
  if (event.target.dataset.packageField) renderPackageSummaries();
  if (event.target.name === "visibility") updateSaveLabel();
});

addPackageButton.addEventListener("click", () => {
  for (const card of packageList.children) card.open = false;
  const card = addPackageEditor();
  dirty = true;
  renderPackageSummaries();
  card.querySelector("input").focus();
});
stepButtons.forEach((button) => button.addEventListener("click", () => goToStep(Number(button.dataset.editorStep))));
nextButton.addEventListener("click", () => goToStep(activeStep + 1));
previousButton.addEventListener("click", () => goToStep(activeStep - 1));
newButton.addEventListener("click", () => switchEditor(null));
cancelButton.addEventListener("click", () => switchEditor(null));

// Inicia la página: verifica permisos, prepara el editor y carga los servicios.
async function initializeManager() {
  updateControls();
  try {
    if (!(await authorizeArtist())) return;
    authorized = true;
    loadEditor(null, 0, false);
    updateControls();
    await loadServices();
  } catch (error) {
    if (error && error.status === 401) {
      Artfolio.goToLogin("manage-services.html");
      return;
    }
    Artfolio.showStatus(listStatus, error instanceof Error ? error.message : "No se pudo cargar el panel.", "error");
  }
}

void initializeManager();

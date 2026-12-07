const detailSlug = new URLSearchParams(window.location.search).get("slug");
const detailStatus = document.querySelector("#service-status");
const detailContent = document.querySelector("#service-content");
const packageOptions = document.querySelector("#package-options");
const requestStatus = document.querySelector("#request-status");
const requestButton = document.querySelector("#submit-commission");
const sessionNote = document.querySelector("#request-session-note");
const requestDescription = document.querySelector("#commission-message");
let currentService = null;
let selectedPackage = null;
let submitting = false;

function toneFor(text) {
  const value = String(text || "");
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) % 997;
  }
  return (hash % 4) + 1;
}

function updateRequestAccess() {
  const signedIn = Boolean(Artfolio.getToken());
  requestButton.formNoValidate = !signedIn;
  requestButton.textContent = signedIn ? "Solicitar comisión" : "Iniciar sesión y solicitar";
  sessionNote.hidden = signedIn;
  sessionNote.textContent = signedIn
    ? ""
    : "Necesitas una cuenta para enviar tu solicitud. Te llevaremos al acceso y volveremos a esta ficha.";
}

function draftKey(slug) {
  return `artfolioCommissionDraft:${slug}`;
}

function saveDraft() {
  if (!currentService || !selectedPackage) return;
  sessionStorage.setItem(draftKey(currentService.slug), JSON.stringify({
    packageId: selectedPackage.id,
    description: requestDescription.value
  }));
}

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
    // An unreadable draft should not prevent the service from loading.
  }
}

function signInToContinue() {
  saveDraft();
  Artfolio.goToLogin(`service.html?slug=${encodeURIComponent(currentService.slug)}`);
}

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
    mainImage.src = service.images[0];
    mainImage.alt = `${service.title} - imagen de muestra`;
    mainImage.hidden = false;
    service.images.forEach((url, index) => {
      const button = document.createElement("button");
      button.className = `thumbnail-button${index === 0 ? " selected" : ""}`;
      button.type = "button";
      button.setAttribute("aria-label", `Ver imagen ${index + 1}`);
      const image = document.createElement("img");
      image.src = url;
      image.alt = "";
      button.append(image);
      button.addEventListener("click", () => {
        mainImage.src = url;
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

async function loadService() {
  if (!detailSlug) {
    Artfolio.showStatus(detailStatus, "No se indicó qué servicio consultar.", "error");
    return;
  }
  try {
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

document.querySelector("#commission-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  if (submitting || !currentService || !selectedPackage) return;

  if (!Artfolio.getToken()) {
    signInToContinue();
    return;
  }
  if (!form.reportValidity()) return;

  submitting = true;
  requestButton.disabled = true;
  Artfolio.showStatus(requestStatus, "Enviando solicitud...", "");
  try {
    const result = await Artfolio.request("/commissions", {
      method: "POST",
      body: {
        listingId: currentService.id,
        packageId: selectedPackage.id,
        description: requestDescription.value.trim()
      }
    });
    Artfolio.showStatus(
      requestStatus,
      `Solicitud enviada. Presupuesto: ${Artfolio.formatPrice(result.commission.budget)}.`,
      "success"
    );
    form.reset();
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
updateRequestAccess();
void loadService();

// Panel del artista: agregar y quitar obras del portafolio público.
const workForm = document.querySelector("#work-form");
const editorStatus = document.querySelector("#editor-status");
const listStatus = document.querySelector("#list-status");
const workList = document.querySelector("#work-list");
const workSubmit = document.querySelector("#work-submit");
const imageInput = document.querySelector("#work-image");
const imageUrlInput = document.querySelector("#work-image-url");
const preview = document.querySelector("#work-preview");

// Obras del portafolio cargadas desde la API.
let works = [];
// Evita publicar la misma obra dos veces.
let submitting = false;
// URL temporal de la imagen elegida para la vista previa.
let previewObjectUrl;

// Muestra la vista previa de la obra antes de subirla.
function showPreview(url) {
  if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
  previewObjectUrl = url?.startsWith("blob:") ? url : undefined;
  preview.replaceChildren();
  if (!url) {
    preview.classList.remove("visible");
    return;
  }
  const image = document.createElement("img");
  image.src = url;
  image.alt = "Vista previa de la obra";
  image.addEventListener("error", () => {
    if (!preview.contains(image)) return;
    preview.classList.remove("visible");
    Artfolio.showStatus(editorStatus, "No se pudo cargar la vista previa de esa imagen.", "error");
  });
  preview.append(image);
  preview.classList.add("visible");
}

// Devuelve el archivo de imagen seleccionado o null.
function selectedFile() {
  return (imageInput.files || [])[0] || null;
}

// Pinta la lista de obras del portafolio con su botón para quitarlas.
function renderWorks() {
  workList.replaceChildren();
  if (!works.length) {
    listStatus.hidden = false;
    Artfolio.showStatus(listStatus, "Todavía no hay obras. Cuelga la primera desde el formulario.", "");
    return;
  }

  listStatus.hidden = true;
  works.forEach((work) => {
    const item = document.createElement("article");
    item.className = "work-item";

    const image = document.createElement("img");
    image.src = Artfolio.mediaUrl(work.imageUrl);
    image.alt = "";
    image.loading = "lazy";

    const copy = document.createElement("div");
    copy.className = "work-item-copy";
    const title = document.createElement("strong");
    title.textContent = work.title;
    const meta = document.createElement("span");
    meta.textContent = [work.category, work.year].filter(Boolean).join(" · ");
    copy.append(title, meta);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "secondary-button";
    remove.textContent = "Quitar";
    remove.setAttribute("aria-label", `Quitar «${work.title}» del portafolio`);
    remove.addEventListener("click", () => removeWork(work, remove));

    item.append(image, copy, remove);
    workList.append(item);
  });
}

// Quita una obra del portafolio después de confirmar.
async function removeWork(work, button) {
  if (!window.confirm(`¿Quitar «${work.title}» del portafolio?`)) return;

  button.disabled = true;
  try {
    await Artfolio.request(`/users/me/portfolio/${encodeURIComponent(work.id)}`, { method: "DELETE" });
    works = works.filter((item) => item.id !== work.id);
    renderWorks();
    Artfolio.showStatus(editorStatus, "Obra eliminada del portafolio.", "success");
  } catch (error) {
    button.disabled = false;
    Artfolio.showStatus(
      editorStatus,
      error instanceof Error ? error.message : "No se pudo quitar la obra.",
      "error"
    );
  }
}

// Comprueba la sesión de artista y carga sus obras.
async function authorizeArtist() {
  if (!Artfolio.getToken()) {
    Artfolio.goToLogin("manage-portfolio.html");
    return false;
  }

  try {
    const result = await Artfolio.request("/users/me");
    if (!["admin", "artist"].includes(result.user?.role)) {
      window.location.replace("client-dashboard.html");
      return false;
    }
    Artfolio.setStoredUser(result.user);
    works = result.user.portfolio ?? [];
    document.querySelector("#view-public-portfolio").href =
      `portfolio.html?id=${encodeURIComponent(result.user.id)}`;
    return true;
  } catch (error) {
    if (error && error.status === 401) {
      Artfolio.goToLogin("manage-portfolio.html");
      return false;
    }
    throw error;
  }
}

imageInput.addEventListener("change", () => {
  const file = selectedFile();
  if (file) {
    imageUrlInput.value = "";
    showPreview(URL.createObjectURL(file));
  } else {
    showPreview(imageUrlInput.value.trim());
  }
});

imageUrlInput.addEventListener("input", () => {
  if (imageUrlInput.value.trim()) {
    if (imageInput.files?.length) imageInput.value = "";
    const url = imageUrlInput.value.trim();
    showPreview(/^(https?:\/\/|\/images\/)/i.test(url) ? url : null);
  } else {
    showPreview(null);
  }
});

workForm.addEventListener("reset", () => {
  showPreview(null);
  editorStatus.hidden = true;
});

workForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (submitting || workSubmit.disabled) return;

  const file = selectedFile();
  const imageUrl = imageUrlInput.value.trim();
  if (!file && !imageUrl) {
    Artfolio.showStatus(editorStatus, "Sube una imagen o pega una URL para la obra.", "error");
    return;
  }

  const form = new FormData();
  form.append("title", document.querySelector("#work-title").value.trim());
  form.append("category", document.querySelector("#work-category").value.trim());
  form.append("description", document.querySelector("#work-description").value.trim());
  form.append("year", document.querySelector("#work-year").value.trim());
  form.append("medium", document.querySelector("#work-medium").value.trim());
  if (file) form.append("image", file);
  else form.append("imageUrl", imageUrl);

  submitting = true;
  workSubmit.disabled = true;
  workSubmit.textContent = "Guardando…";
  editorStatus.hidden = true;

  try {
    const result = await Artfolio.request("/users/me/portfolio", {
      method: "POST",
      body: form
    });
    works = [...works, result.work];
    renderWorks();
    workForm.reset();
    Artfolio.showStatus(editorStatus, "Obra agregada. Ya aparece en tu portafolio público.", "success");
  } catch (error) {
    Artfolio.showStatus(
      editorStatus,
      error instanceof Error ? error.message : "No se pudo agregar la obra.",
      "error"
    );
  } finally {
    submitting = false;
    workSubmit.disabled = false;
    workSubmit.textContent = "Agregar al portafolio";
  }
});

// Inicia la página: verifica permisos y pinta las obras.
(async () => {
  try {
    if (!(await authorizeArtist())) return;
    renderWorks();
    workSubmit.disabled = false;
  } catch (error) {
    Artfolio.showStatus(
      listStatus,
      error instanceof Error ? error.message : "No se pudo abrir el panel del portafolio.",
      "error"
    );
  }
})();

const commissionsStatus = document.querySelector("#commissions-status");
const commissionsList = document.querySelector("#commissions-list");
const filterButtons = document.querySelectorAll("[data-filter]");
let commissions = [];
let currentFilter = "all";

const STATUS_LABELS = {
  pending: "Pendiente",
  accepted: "Aceptada",
  in_progress: "En progreso",
  completed: "Completada",
  rejected: "Rechazada"
};

const STATUS_OPTIONS = ["pending", "accepted", "in_progress", "completed", "rejected"];

function statusLabel(status) {
  return STATUS_LABELS[status] || "Estado no disponible";
}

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
  const wrapper = document.createElement("div");
  wrapper.className = "commission-actions";

  const label = document.createElement("label");
  label.textContent = "Estado";
  const select = document.createElement("select");
  select.className = "status-select";
  select.setAttribute("aria-label", `Estado de ${commission.title}`);
  STATUS_OPTIONS.forEach((status) => {
    const option = document.createElement("option");
    option.value = status;
    option.textContent = statusLabel(status);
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
      commission.status = result.commission.status;
      commission.completedAt = result.commission.completedAt;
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
  badge.textContent = statusLabel(commission.status);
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
  card.append(main, createStatusControls(commission));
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

document.querySelector("#logout-button").addEventListener("click", () => {
  Artfolio.clearToken();
  window.location.assign("login.html");
});

loadCommissions();

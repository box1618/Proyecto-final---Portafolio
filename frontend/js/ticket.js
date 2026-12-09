// Ticket de solicitud de comisión.
// Muestra un comprobante con folio, datos del servicio y el precio total, y
// permite imprimirlo o guardarlo como PDF. Lo usan service-detail.js (al
// solicitar) y client-dashboard.js (botón "Ver ticket" en cada solicitud).
window.ArtfolioTicket = (() => {
  let dialog;

  function el(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  /** Folio corto y legible a partir del id de MongoDB (últimos 8 caracteres). */
  function folio(id) {
    return `AF-${String(id || "").slice(-8).toUpperCase()}`;
  }

  function formatDateTime(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? "Fecha no disponible"
      : new Intl.DateTimeFormat("es-MX", { dateStyle: "long", timeStyle: "short" }).format(date);
  }

  function row(label, value) {
    const item = el("div", "ticket-row");
    item.append(el("dt", "", label), el("dd", "", value || "—"));
    return item;
  }

  function ensureDialog() {
    if (dialog) return dialog;
    dialog = el("dialog", "ticket-dialog");
    dialog.setAttribute("aria-labelledby", "ticket-title");
    // Cerrar al hacer clic fuera del ticket.
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    document.body.append(dialog);
    return dialog;
  }

  /**
   * data: { id, requestedAt, status, clientName, clientEmail, artistName,
   *         serviceName, packageName, packageDescription, deliveryDays,
   *         referenceCount, total }
   */
  function open(data, { dashboardHref } = {}) {
    const modal = ensureDialog();
    const ticket = el("article", "ticket");

    const header = el("header", "ticket-header");
    const brand = el("p", "ticket-brand");
    brand.append(document.createTextNode("Artfolio "), el("span", "", "Studio"));
    const title = el("h2", "", "Ticket de solicitud");
    title.id = "ticket-title";
    const number = el("p", "ticket-folio", `Folio ${folio(data.id)}`);
    header.append(brand, title, number, el("p", "ticket-date", formatDateTime(data.requestedAt)));

    const status = el("p", "ticket-status", Artfolio.statusLabel(data.status || "pending"));

    const details = el("dl", "ticket-details");
    details.append(
      row("Cliente", [data.clientName, data.clientEmail].filter(Boolean).join(" · ")),
      row("Artista", data.artistName),
      row("Servicio", data.serviceName),
      row("Entrega estimada", data.deliveryDays ? `${data.deliveryDays} ${data.deliveryDays === 1 ? "día" : "días"}` : ""),
      row("Imágenes de referencia", String(data.referenceCount || 0))
    );

    // Conceptos: hoy una solicitud es un solo paquete, pero la tabla ya admite más.
    const items = el("table", "ticket-items");
    const head = el("thead");
    const headRow = el("tr");
    ["Concepto", "Cant.", "Importe"].forEach((text) => headRow.append(el("th", "", text)));
    head.append(headRow);
    const body = el("tbody");
    const line = el("tr");
    const concept = el("td");
    concept.append(el("strong", "", `Paquete ${data.packageName || ""}`.trim()));
    if (data.packageDescription) concept.append(el("small", "", data.packageDescription));
    line.append(concept, el("td", "", "1"), el("td", "", Artfolio.formatPrice(data.total)));
    body.append(line);
    items.append(head, body);

    const totals = el("div", "ticket-totals");
    const subtotal = el("p", "ticket-subtotal");
    subtotal.append(el("span", "", "Subtotal"), el("span", "", Artfolio.formatPrice(data.total)));
    const total = el("p", "ticket-total");
    total.append(el("span", "", "Total"), el("strong", "", Artfolio.formatPrice(data.total)));
    totals.append(subtotal, total);

    const note = el("p", "ticket-note",
      "Este ticket es el comprobante de tu solicitud. El artista la revisará y te avisará si la acepta; " +
      "el precio queda fijado según el paquete elegido.");

    const actions = el("div", "ticket-actions");
    const print = el("button", "ticket-button primary", "Imprimir / guardar PDF");
    print.type = "button";
    print.addEventListener("click", () => window.print());
    actions.append(print);
    if (dashboardHref) {
      const link = el("a", "ticket-button", "Ver mis solicitudes");
      link.href = dashboardHref;
      actions.append(link);
    }
    const close = el("button", "ticket-button", "Cerrar");
    close.type = "button";
    close.addEventListener("click", () => modal.close());
    actions.append(close);

    ticket.append(header, status, details, items, totals, note, actions);
    modal.replaceChildren(ticket);
    document.body.classList.add("ticket-open");
    modal.addEventListener("close", () => document.body.classList.remove("ticket-open"), { once: true });
    modal.showModal();
    print.focus();
  }

  return { open, folio };
})();

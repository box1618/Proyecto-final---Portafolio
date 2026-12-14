//esta funcion arma el modulo del ticket de la solicitud
//muestra el folio, los datos del servicio y el total, y se puede imprimir o guardar en pdf
window.ArtfolioTicket = (() => {
  let dialog;

  //esta funcion crea un elemento html con su clase y su texto
  function el(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  //esta funcion arma el folio corto del ticket con los ultimos 8 caracteres del id
  function folio(id) {
    return `AF-${String(id || "").slice(-8).toUpperCase()}`;
  }

  //esta funcion da formato a la fecha y hora de la solicitud
  function formatDateTime(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? "Fecha no disponible"
      : new Intl.DateTimeFormat("es-MX", { dateStyle: "long", timeStyle: "short" }).format(date);
  }

  //esta funcion crea una fila del ticket con su etiqueta y su valor
  function row(label, value) {
    const item = el("div", "ticket-row");
    item.append(el("dt", "", label), el("dd", "", value || "—"));
    return item;
  }

  //esta funcion crea la ventana del ticket una sola vez y la cierra al dar clic afuera
  function ensureDialog() {
    if (dialog) return dialog;
    dialog = el("dialog", "ticket-dialog");
    dialog.setAttribute("aria-labelledby", "ticket-title");
    //cerrar al hacer clic fuera del ticket
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    document.body.append(dialog);
    return dialog;
  }

  //esta funcion llena el ticket con los datos de la solicitud y lo muestra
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

    //conceptos: hoy una solicitud es un solo paquete, pero la tabla ya admite más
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

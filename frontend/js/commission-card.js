//esta funcion arma el modulo CommissionCard para crear las tarjetas de comisiones
window.CommissionCard = (() => {
  //esta funcion dice si la comision ya fue entregada o completada
  const isDelivered = (commission) => ["delivered", "completed"].includes(commission.status);
  //esta funcion dice si la comision esta aceptada o en progreso
  const isActive = (commission) => ["accepted", "in_progress"].includes(commission.status);

  //esta funcion crea la tarjeta desplegable de una comision con su estado, precio y descripcion
  function build(commission, participant) {
    const card = document.createElement("details");
    card.className = "order-card";
    card.dataset.commissionId = commission.id;
    const summary = document.createElement("summary");
    summary.className = "order-summary";
    const title = document.createElement("span");
    title.className = "order-title";
    title.textContent = commission.title || "Comisión sin título";
    const badge = document.createElement("span");
    badge.className = `status-badge ${commission.status}`;
    badge.textContent = Artfolio.statusLabel(commission.status);
    summary.append(title, badge);
    card.append(summary);

    const body = document.createElement("div");
    body.className = "order-details";
    const meta = document.createElement("p");
    meta.className = "order-meta";
    meta.textContent = [participant, commission.packageName, Artfolio.formatPrice(commission.budget || 0),
      `Solicitada el ${Artfolio.formatDate(commission.requestedAt)}`].filter(Boolean).join(" · ");
    body.append(meta);
    if (commission.description) {
      const brief = document.createElement("p");
      brief.className = "commission-brief";
      brief.textContent = commission.description;
      body.append(brief);
    }
    card.append(body);
    return { card, body };
  }

  //esta funcion crea el bloque de la obra entregada con su imagen y el mensaje del artista
  function delivery(commission) {
    if (!commission.delivery?.imageUrl) return null;
    const block = document.createElement("section");
    block.className = "delivery-block";
    const heading = document.createElement("header");
    heading.className = "delivery-heading";
    const title = document.createElement("h3");
    title.textContent = "Obra entregada";
    heading.append(title);
    if (commission.delivery.deliveredAt) {
      const date = document.createElement("span");
      date.textContent = Artfolio.formatDate(commission.delivery.deliveredAt);
      heading.append(date);
    }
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
    block.append(heading, media);
    if (commission.delivery.message) {
      const note = document.createElement("p");
      note.className = "delivery-note";
      note.textContent = commission.delivery.message;
      block.append(note);
    }
    return block;
  }

  return { build, delivery, isDelivered, isActive };
})();

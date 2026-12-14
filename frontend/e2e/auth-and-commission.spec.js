// Flujos completos de autenticación, comisiones y paneles.
const { expect, test } = require("@playwright/test");
const path = require("node:path");

test("the public profile only offers the profile sections, not duplicated actions", async ({ page }) => {
  await page.goto("/index.html");
  await expect(page).toHaveURL(/pages\/home\.html$/);
  await page.locator("#artist-grid").getByRole("link", { name: "E2E Artist", exact: true }).click();
  await expect(page.locator("#profile-name")).toHaveText("E2E Artist");
  await expect(page.locator(".profile-actions")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Sobre el artista" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Navegación principal" }).getByRole("link")).toHaveText(["Artistas"]);
  await expect(page.getByRole("navigation", { name: "Secciones del perfil" }).getByRole("link")).toHaveText([/Comisiones \d+/, "Portafolio"]);
});

test("admin signs in to the artist panel instead of the client dashboard", async ({ page }) => {
  await page.route("**/api/users/login", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      user: { id: "admin-test", name: "Admin Test", role: "admin" },
      token: "admin-test-token"
    })
  }));
  await page.route("**/api/users/me", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ user: { id: "admin-test", name: "Admin Test", role: "admin" } })
  }));
  await page.route("**/api/commissions", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ commissions: [] })
  }));

  await page.goto("/pages/login.html?returnTo=client-dashboard.html");
  await page.locator("#email").fill("admin@example.test");
  await page.locator("#password").fill("Example-pass1");
  await page.getByRole("button", { name: /Iniciar sesión en el portal/ }).click();

  await expect(page).toHaveURL(/manage-commissions\.html$/);
  await expect(page.locator(".session-nav")).toContainText("Solicitudes recibidas");
});

test("a signed-in client lands on the artists home and opens an artist page", async ({ page }) => {
  await page.goto("/pages/login.html");
  await page.locator("#email").fill("e2e-client@example.test");
  await page.locator("#password").fill("e2e-client-password");
  await page.getByRole("button", { name: /Iniciar sesión en el portal/ }).click();

  await expect(page).toHaveURL(/home.html$/);
  await expect(page.locator("#artist-grid")).toContainText("E2E Artist");
  await expect(page.locator("#work-grid")).toContainText("E2E Starter Service");
  await expect(page.locator("#work-grid")).toContainText("E2E Second Service");

  await page.locator(".work-artist").first().click();
  await expect(page).toHaveURL(/index\.html\?id=/);
  await expect(page.locator("#profile-name")).toHaveText("E2E Artist");
});

test("artists return to their panel from public links and keep the same navigation", async ({ page }) => {
  await page.goto("/pages/home.html");
  const directoryUrl = page.url();
  const otherCard = page.locator(".artist-card").filter({ hasText: "E2E Second Artist" });
  const otherProfile = await otherCard.getByRole("link", { name: "E2E Second Artist", exact: true }).getAttribute("href");
  const otherPortfolio = await otherCard.getByRole("link", { name: "Ver portafolio de E2E Second Artist" }).getAttribute("href");
  await page.goto("/pages/login.html");
  await page.locator("#email").fill("e2e-artist@example.test");
  await page.locator("#password").fill("e2e-artist-password");
  await page.getByRole("button", { name: /Iniciar sesión en el portal/ }).click();
  await expect(page).toHaveURL(/manage-commissions\.html$/);

  await page.goto("/pages/home.html");
  await expect(page).toHaveURL(/manage-commissions\.html$/);
  const nav = page.getByRole("navigation", { name: "Panel de artista" });
  const expectedLinks = ["Solicitudes", "Servicios", "Portafolio", "Editar perfil", "Perfil público"];
  for (const [label, destination] of [
    ["Servicios", /manage-services\.html$/], ["Portafolio", /manage-portfolio\.html$/],
    ["Editar perfil", /edit-profile\.html$/], ["Perfil público", /index\.html\?id=/]
  ]) {
    await nav.getByRole("link", { name: label, exact: true }).click();
    await expect(page).toHaveURL(destination);
    await expect(nav.getByRole("link")).toHaveText(expectedLinks);
  }
  await page.goto(new URL(otherProfile, directoryUrl).href);
  await expect(page.locator("#profile-name")).toHaveText("E2E Artist");
  await page.goto(new URL(otherPortfolio, directoryUrl).href);
  await expect(page.locator("#portfolio-artist")).toHaveText("de E2E Artist");

  await page.goto("/pages/service.html?slug=e2e-second-service");
  await expect(page.locator("#service-status")).toHaveText("No se encontró el servicio solicitado.");
  await expect(page.locator("#service-content")).toBeHidden();

  await page.goto("/pages/service.html?slug=e2e-starter-service");
  await expect(page.locator("#service-title")).toHaveText("E2E Starter Service");
  await expect(page.locator("#commission-form")).toBeHidden();
  await expect(page.getByRole("link", { name: "Gestionar servicios" })).toBeVisible();
});

// Sesión, navegación y recuperación de contraseña.
test("login reveals the password and opens account recovery", async ({ page }) => {
  await page.goto("/pages/login.html");
  await page.locator("#password").fill("Example-pass1");

  await page.getByRole("button", { name: "Mostrar contraseña" }).click();
  await expect(page.locator("#password")).toHaveAttribute("type", "text");
  await expect(page.getByRole("button", { name: "Ocultar contraseña" })).toBeVisible();

  await page.getByRole("link", { name: "¿Olvidaste tu contraseña?" }).click();
  await expect(page).toHaveURL(/reset-password\.html$/);
  await expect(page.getByRole("button", { name: "Enviar enlace de recuperación" })).toBeVisible();
});

test("a remembered session survives reload and logout updates the other tabs", async ({ page, context }) => {
  await page.goto("/pages/login.html");
  await page.locator("#email").fill("e2e-artist@example.test");
  await page.locator("#password").fill("e2e-artist-password");
  await page.locator("#remember").check();
  await page.getByRole("button", { name: /Iniciar sesión en el portal/ }).click();
  await expect(page).toHaveURL(/manage-commissions\.html$/);
  await page.reload();
  await expect(page.locator(".session-nav")).toContainText("Solicitudes recibidas");

  const storefront = await context.newPage();
  await storefront.goto("/pages/manage-commissions.html");
  await storefront.getByRole("link", { name: "Perfil público", exact: true }).click();
  await expect(storefront.locator(".session-nav")).toContainText("Solicitudes recibidas");
  await expect(storefront.getByRole("navigation", { name: "Panel de artista" }).getByRole("link", { name: "Servicios", exact: true })).toBeVisible();

  const panel = await context.newPage();
  await panel.goto("/pages/manage-commissions.html");
  await expect(panel.locator(".session-nav")).toContainText("Solicitudes recibidas");

  await page.getByRole("button", { name: "Menú de cuenta" }).click();
  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page).toHaveURL(/login\.html$/);
  await expect(panel).toHaveURL(/login\.html\?returnTo=manage-commissions\.html$/);
  await expect(storefront.locator(".session-nav")).toContainText("Iniciar sesión");
  await expect(storefront.getByRole("navigation", { name: "Panel de artista" })).toBeHidden();
});

// Gestión de servicios y portafolio del artista.
test("artist creates a service with two packages and reviews it before publishing", async ({ page }) => {
  await page.goto("/pages/login.html");
  await page.locator("#email").fill("e2e-artist@example.test");
  await page.locator("#password").fill("e2e-artist-password");
  await page.getByRole("button", { name: /Iniciar sesión en el portal/ }).click();
  await expect(page).toHaveURL(/manage-commissions\.html$/);
  await page.getByRole("link", { name: "Servicios", exact: true }).click();
  await expect(page).toHaveURL(/manage-services\.html$/);
  await expect(page.locator(".service-item")).toContainText("E2E Starter Service");

  await page.getByRole("button", { name: "Continuar a paquetes" }).click();
  await expect(page.locator('[aria-current="step"]')).toContainText("Ficha");
  await page.locator("#service-category").fill("Diseño");
  await page.locator("#service-title").fill("Servicio creado desde el panel");
  await page.locator("#service-description").fill("Descripción pública de prueba.");
  await page.getByText("Imágenes y condiciones", { exact: false }).click();
  await page.locator("#service-rules").fill("Regla de prueba");
  await page.getByRole("button", { name: "Continuar a paquetes" }).click();
  await page.locator('[data-package-field="name"]').fill("Paquete Básico");
  await page.locator('[data-package-field="price"]').fill("55");
  await page.locator('[data-package-field="description"]').fill("Paquete de prueba.");
  await page.locator('[data-package-field="deliveryDays"]').fill("5");
  await page.locator('[data-package-field="included"]').fill("Una entrega");
  await page.getByRole("button", { name: "Agregar otro paquete" }).click();
  const secondPackage = page.locator(".package-card").nth(1);
  await expect(page.locator(".package-card").first()).not.toHaveAttribute("open");
  await secondPackage.locator('[data-package-field="name"]').fill("Paquete Completo");
  await secondPackage.locator('[data-package-field="price"]').fill("90");
  await secondPackage.locator('[data-package-field="description"]').fill("Paquete con fondo ilustrado.");
  await secondPackage.locator('[data-package-field="deliveryDays"]').fill("8");
  await secondPackage.locator('[data-package-field="included"]').fill("Dos revisiones");
  await expect(secondPackage.locator("summary")).toContainText("$90.00 USD · 8 días");
  await page.getByRole("button", { name: "Revisar visibilidad" }).click();
  await expect(page.locator("#review-packages li")).toHaveCount(2);
  await expect(page.locator("#service-settings")).not.toHaveAttribute("open");
  await page.getByRole("radio", { name: /Guardar oculto/ }).check();
  await page.getByRole("button", { name: "Guardar oculto" }).click();
  await expect(page.locator(".service-item").filter({hasText: "Servicio creado desde el panel" })).toBeVisible();
  await expect(page.locator("#editor-status")).toHaveText("Servicio guardado como oculto.");
  await page.getByRole("radio", { name: /Mostrar en mi perfil/ }).check();
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(page.locator("#editor-status")).toHaveText("Servicio guardado y visible en tu perfil.");

  await page.getByRole("link", { name: "Perfil público", exact: true }).click();
  await expect(page.locator("#commission-list")).toContainText("Servicio creado desde el panel");
  await page.locator('a[href="pages/service.html?slug=servicio-creado-desde-el-panel"]').click();
  await expect(page.locator("#service-title")).toHaveText("Servicio creado desde el panel");
  await expect(page.locator(".package-choice")).toHaveCount(2);
  await expect(page.locator(".package-choice").first()).toContainText("$55.00 USD");
});

test("artist hangs a work in the public portfolio and can remove it", async ({ page }) => {
  await page.goto("/pages/login.html");
  await page.locator("#email").fill("e2e-artist@example.test");
  await page.locator("#password").fill("e2e-artist-password");
  await page.getByRole("button", { name: /Iniciar sesión en el portal/ }).click();
  await expect(page).toHaveURL(/manage-commissions\.html$/);

  await page.getByRole("link", { name: "Portafolio", exact: true }).click();
  await expect(page).toHaveURL(/manage-portfolio\.html$/);
  await expect(page.locator("#list-status")).toContainText("Todavía no hay obras");

  await page.locator("#work-title").fill("Obra de la galería");
  await page.locator("#work-category").fill("Personajes");
  await page.locator("#work-year").fill("2026");
  await page.locator("#work-medium").fill("Digital");
  await page.locator("#work-image").setInputFiles(path.resolve(__dirname, "../../images/portfolio/ola-kanagawa.jpg"));
  await expect(page.locator("#work-preview img")).toBeVisible();
  await page.getByRole("button", { name: "Agregar al portafolio" }).click();

  await expect(page.locator(".work-item").filter({ hasText: "Obra de la galería" })).toBeVisible();

  const visitor = await page.context().browser().newPage();
  await visitor.goto(new URL("home.html", page.url()).href);
  await visitor.getByRole("link", { name: "Ver portafolio de E2E Second Artist" }).click();
  await expect(visitor.locator("#portfolio-gallery")).toContainText("Retrato del segundo artista");
  await expect(visitor.locator("#portfolio-gallery")).not.toContainText("Obra de la galería");

  await visitor.getByRole("link", { name: "Artistas", exact: true }).click();
  await visitor.getByRole("link", { name: "Ver portafolio de E2E Artist" }).click();
  const piece = visitor.locator(".gallery-piece").filter({ hasText: "Obra de la galería" });
  await expect(piece).toBeVisible();
  await expect(piece.locator(".gallery-art")).toHaveAttribute("src", /\/api\/media\/public\/[a-f0-9-]+$/);
  await expect.poll(() => piece.locator(".gallery-art").evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
  await expect(piece.locator(".gallery-surround .gallery-ornament")).toHaveCount(4);
  await expect(visitor.locator("#portfolio-gallery")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(visitor.locator("#portfolio-gallery")).toHaveCSS("background-image", "none");
  await expect(visitor.locator("#portfolio-count")).toHaveText("1 obra");
  await visitor.close();

  page.once("dialog", (dialog) => dialog.accept());
  await page.locator(".work-item").filter({ hasText: "Obra de la galería" })
    .getByRole("button", { name: /Quitar/ })
    .click();
  await expect(page.locator("#list-status")).toContainText("Todavía no hay obras");
});

// Solicitudes de comisión y entrega de la obra.
test("guest can open login from a service without filling the commission form", async ({ page }) => {
  await page.goto("/pages/service.html?slug=e2e-starter-service");
  await page.getByRole("button", { name: "Iniciar sesión y solicitar" }).click();
  await expect(page).toHaveURL(/login\.html\?returnTo=service\.html%3Fslug%3De2e-starter-service$/);
});

test("client sees the artwork delivered by the artist", async ({ page }) => {
  await page.goto("/pages/login.html");
  await page.locator("#email").fill("e2e-client@example.test");
  await page.locator("#password").fill("e2e-client-password");
  await page.getByRole("button", { name: /Iniciar sesión en el portal/ }).click();
  await expect(page).toHaveURL(/home\.html$/);

  await page.goto("/pages/client-dashboard.html");
  await expect(page).toHaveURL(/client-dashboard\.html$/);

  const card = page.locator(".order-card").filter({ hasText: "E2E Delivered Service" });
  await expect(card.locator(".status-badge")).toHaveText("Entregada");
  await expect(card.locator(".delivery-media")).toBeHidden();
  await card.locator("summary").click();
  await expect(card).toContainText("Obra entregada");
  await expect(card).toContainText("Ilustración final con los ajustes aplicados.");
  await expect(card.locator(".delivery-media img")).toHaveAttribute(
    "src",
    "https://res.cloudinary.com/example/image/upload/artfolio/deliveries/e2e-delivered.png"
  );
});

test("guest registers, signs in, and submits a saved commission draft", async ({ page }) => {
  const email = `client-${Date.now()}@example.test`;
  const description = "Solicito este paquete de prueba.";

  await page.goto("/pages/service.html?slug=e2e-starter-service");
  await expect(page.locator("#service-title")).toHaveText("E2E Starter Service");
  await page.getByRole("button", { name: /Extended/ }).click();
  await page.locator("#commission-message").fill(description);
  await page.getByRole("button", { name: "Iniciar sesión y solicitar" }).click();
  await page.getByRole("link", { name: "Crea tu cuenta" }).click();
  await expect(page).toHaveURL(/register\.html\?returnTo=/);
  await page.locator("#username").fill("E2E Client");
  await page.locator("#email").fill(email);
  await page.locator("#birth-day").fill("1");
  await page.locator("#birth-month").selectOption("01");
  await page.locator("#birth-year").fill("2000");
  await page.locator("#password").fill("Example-pass1");
  await page.locator("#confirm-password").fill("Example-pass1");
  await page.locator("#terms").check();
  await page.getByRole("button", { name: /Completar registro/ }).click();
  // El registro abre la sesión y regresa directo a la ficha del servicio.
  await expect(page).toHaveURL(/service\.html\?slug=e2e-starter-service$/);
  await expect(page.getByRole("button", { name: /Extended/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#commission-message")).toHaveValue(description);
  await page.locator("#commission-references").setInputFiles(path.resolve(__dirname, "../../images/portfolio/berceuse.jpg"));
  await page.getByRole("button", { name: "Solicitar comisión", exact: true }).click();
  await expect(page.locator("#request-status")).toContainText("$65.00 USD");

  // Al solicitar se abre el ticket con el folio y el precio total del paquete.
  const ticket = page.getByRole("dialog", { name: "Ticket de solicitud" });
  await expect(ticket).toBeVisible();
  await expect(ticket).toContainText(/Folio AF-[0-9A-F]{8}/);
  await expect(ticket).toContainText("E2E Artist");
  await expect(ticket.locator(".ticket-total")).toContainText("$65.00 USD");
  await ticket.getByRole("button", { name: "Cerrar" }).click();
  await expect(ticket).toBeHidden();

  await page.getByRole("button", { name: "Menú de cuenta" }).click();
  await page.getByRole("link", { name: "Mis solicitudes" }).click();
  await expect(page).toHaveURL(/client-dashboard\.html$/);
  await expect(page.locator("#client-name")).toHaveText("E2E Client");
  await expect(page.locator("#client-profile")).toBeHidden();
  await expect(page.locator(".order-card")).toHaveCount(1);
  await expect(page.locator(".order-card")).toContainText("E2E Starter Service");
  await expect(page.locator(".order-card")).toContainText("Pendiente");

  // El ticket se puede volver a abrir desde la solicitud.
  await page.locator(".order-card summary").click();
  await page.getByRole("button", { name: "Ver ticket" }).click();
  const savedTicket = page.getByRole("dialog", { name: "Ticket de solicitud" });
  await expect(savedTicket.locator(".ticket-total")).toContainText("$65.00 USD");
  await expect(savedTicket).toContainText("E2E Artist");
  await savedTicket.getByRole("button", { name: "Cerrar" }).click();

  await page.getByRole("button", { name: "Editar perfil" }).click();
  await expect(page.locator("#client-profile")).toBeVisible();
  await expect(page.locator("#profile-handle")).toHaveCount(0);
  await page.getByLabel("Nombre visible").fill("E2E Client Updated");
  await page.locator("#profile-bio").fill("Perfil de cliente de prueba.");
  await page.getByRole("button", { name: "Guardar perfil" }).click();
  await expect(page.locator("#client-profile-status")).toHaveText("Perfil actualizado.");
  await expect(page.locator("#client-name")).toHaveText("E2E Client Updated");
  await expect(page.locator("#client-bio")).toHaveText("Perfil de cliente de prueba.");
  await page.reload();
  await expect(page.locator("#client-profile")).toBeHidden();
  await page.getByRole("button", { name: "Editar perfil" }).click();
  await expect(page.getByLabel("Nombre visible")).toHaveValue("E2E Client Updated");
  await expect(page.locator("#profile-bio")).toHaveValue("Perfil de cliente de prueba.");

  await page.goto("/pages/home.html");
  await page.locator("#artist-grid").getByRole("link", { name: "E2E Artist", exact: true }).click();
  await expect(page.locator("#profile-name")).toHaveText("E2E Artist");
  await expect(page.locator("#profile-avatar img")).toHaveAttribute(
    "src",
    "https://res.cloudinary.com/example/image/upload/artfolio/avatars/e2e-artist.png"
  );
  await expect(page.locator(".profile-actions")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Panel de artista" })).toBeHidden();
});

test("artist reviews a commission and updates its status", async ({ page }) => {
  await page.goto("/pages/login.html");
  await page.locator("#email").fill("e2e-artist@example.test");
  await page.locator("#password").fill("e2e-artist-password");
  await page.getByRole("button", { name: /Iniciar sesión en el portal/ }).click();
  await expect(page).toHaveURL(/manage-commissions\.html$/);

  const card = page.locator(".order-card").filter({ hasText: "E2E Starter Service" });
  await expect(card).toHaveCount(1);
  await expect(card.locator(".order-details")).toBeHidden();
  await card.locator("summary").click();
  await expect(card).toContainText("Cliente: E2E Client Updated");
  await expect(card).toContainText("Pendiente");
  await expect(card.locator(".references-locked")).toBeVisible();

  await card.getByRole("button", { name: "Aceptar solicitud" }).click();
  await expect(page.locator("#commissions-status")).toHaveText("Estado actualizado.");
  await expect(page.locator(".order-card").filter({ hasText: "E2E Starter Service" })).toContainText("Aceptada");
  await expect.poll(() => card.locator(".reference-thumb img").evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);

  await card.locator('.delivery-form input[type="file"]').setInputFiles(path.resolve(__dirname, "../../images/portfolio/ola-kanagawa.jpg"));
  await card.locator(".delivery-form textarea").fill("Aquí tienes la ilustración final.");
  await card.getByRole("button", { name: "Entregar obra", exact: true }).click();
  await expect(page.locator("#commissions-status")).toHaveText("Obra entregada al cliente.");
  await expect(card.locator(".status-badge")).toHaveText("Entregada");
  await expect(card).toContainText("Obra entregada");
  await expect(card).toContainText("Aquí tienes la ilustración final.");
  await expect(card.locator(".delivery-media img")).toHaveAttribute(
    "src",
    /\/api\/media\/private\/[a-f0-9-]+\?.*signature=/
  );
  await expect.poll(() => card.locator(".delivery-media img").evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator("#delivered-count")).toHaveText("2");
  await page.getByRole("button", { name: "Entregadas", exact: true }).click();
  await expect(card).toBeVisible();
});

// Registro de artistas.
test("a new artist registers and lands signed in on the artist panel", async ({ page }) => {
  await page.goto("/pages/register.html?tipo=artista");
  await expect(page.locator('input[name="accountType"][value="artist"]')).toBeChecked();
  await page.locator("#username").fill("E2E New Artist");
  await page.locator("#email").fill(`artist-${Date.now()}@example.test`);
  await page.locator("#birth-day").fill("1");
  await page.locator("#birth-month").selectOption("01");
  await page.locator("#birth-year").fill("1995");
  await page.locator("#password").fill("Example-pass1");
  await page.locator("#confirm-password").fill("Example-pass1");
  await page.locator("#terms").check();
  await page.getByRole("button", { name: /Completar registro/ }).click();

  await expect(page).toHaveURL(/manage-commissions\.html$/);
  await expect(page.locator(".session-nav")).toContainText("Solicitudes recibidas");
  await page.getByRole("link", { name: "Perfil público", exact: true }).click();
  await expect(page.locator("#catalog-status")).toHaveText("Este artista todavía no tiene comisiones abiertas.");
});

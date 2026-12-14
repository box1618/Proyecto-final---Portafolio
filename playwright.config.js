const { defineConfig } = require("@playwright/test");

// URL del frontend de pruebas; puede cambiarse por variable de entorno.
const frontendUrl = process.env.E2E_FRONTEND_URL || "http://127.0.0.1:5500";

// Configuración compartida por las pruebas de navegador.
module.exports = defineConfig({
  // Carpeta donde viven los archivos .spec.js.
  testDir: "./frontend/e2e",
  // Ejecuta en serie para compartir una sola base de datos.
  fullyParallel: false,
  // Reintenta una vez en CI para absorber fallos intermitentes.
  retries: process.env.CI ? 1 : 0,
  // Usa el reporte nativo de GitHub en CI y una lista legible en local.
  reporter: process.env.CI ? "github" : "list",
  // Opciones comunes de todos los navegadores.
  use: {
    // Permite navegar con rutas relativas en las pruebas.
    baseURL: frontendUrl,
    // Navegador usado por las pruebas.
    browserName: "chromium",
    // Ejecuta sin ventana para que funcione en CI.
    headless: true
  },
  // Levanta API y frontend antes de ejecutar las pruebas.
  webServer: {
    // Servidor de pruebas que prepara datos y puertos aislados.
    command: "node backend/tests/e2e-server.js",
    url: frontendUrl,
    // Siempre inicia un servidor limpio para no mezclar datos.
    reuseExistingServer: false,
    // Espera hasta tres minutos a que el servidor responda.
    timeout: 180000
  }
});

const express = require("express");
const path = require("node:path");

// Servidor estático que publica el frontend y genera su configuración.
const app = express();
// Puerto del frontend, con 5500 como valor por defecto.
const port = Number(process.env.FRONTEND_PORT || 5500);
// URL de la API: proxy relativo en producción o localhost en desarrollo.
const apiBaseUrl = process.env.FRONTEND_API_BASE_URL?.trim() ||
  (process.env.NODE_ENV === "production" ? "/api" : "http://localhost:3000/api");

// Rechaza puertos inválidos antes de iniciar el servidor.
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("FRONTEND_PORT must be a number between 1 and 65535");
}

// Valida la URL absoluta de la API cuando no se usa el proxy relativo.
if (apiBaseUrl !== "/api") {
  const api = new URL(apiBaseUrl);
  if (!["http:", "https:"].includes(api.protocol) || api.username || api.password || api.search || api.hash) {
    throw new Error("FRONTEND_API_BASE_URL must be /api or an HTTP(S) API URL without credentials, query or fragment");
  }
  if (process.env.NODE_ENV === "production" && api.protocol !== "https:") {
    throw new Error("FRONTEND_API_BASE_URL must use HTTPS in production");
  }
}

// Genera la configuración del navegador en tiempo de ejecución.
app.get("/js/config.js", (_req, res) => {
  res.set("Cache-Control", "no-store").type("application/javascript").send(
    `window.ARTFOLIO_CONFIG = ${JSON.stringify({ apiBaseUrl })};`
  );
});
// Publica las imágenes locales del proyecto.
app.use("/images", express.static(path.resolve(__dirname, "../images")));
// Publica el resto de los archivos del frontend.
app.use(express.static(path.resolve(__dirname)));
// Inicia el servidor del frontend.
app.listen(port, () => {
  console.log(`Frontend disponible en http://localhost:${port}`);
});

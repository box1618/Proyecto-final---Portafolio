const express = require("express");
const path = require("node:path");

const app = express();
const port = Number(process.env.FRONTEND_PORT || 5500);
const apiBaseUrl = process.env.FRONTEND_API_BASE_URL?.trim() ||
  (process.env.NODE_ENV === "production" ? "/api" : "http://localhost:3000/api");

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("FRONTEND_PORT must be a number between 1 and 65535");
}

if (apiBaseUrl !== "/api") {
  const api = new URL(apiBaseUrl);
  if (!["http:", "https:"].includes(api.protocol) || api.username || api.password || api.search || api.hash) {
    throw new Error("FRONTEND_API_BASE_URL must be /api or an HTTP(S) API URL without credentials, query or fragment");
  }
  if (process.env.NODE_ENV === "production" && api.protocol !== "https:") {
    throw new Error("FRONTEND_API_BASE_URL must use HTTPS in production");
  }
}

app.get("/js/config.js", (_req, res) => {
  res.set("Cache-Control", "no-store").type("application/javascript").send(
    `window.ARTFOLIO_CONFIG = ${JSON.stringify({ apiBaseUrl })};`
  );
});
app.use("/images", express.static(path.resolve(__dirname, "../images")));
app.use(express.static(path.resolve(__dirname)));
app.listen(port, () => {
  console.log(`Frontend disponible en http://localhost:${port}`);
});

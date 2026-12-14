// Servidor aislado que prepara datos y arranca API y frontend para Playwright.
const apiPort = Number(process.env.E2E_API_PORT || 3000);
const frontendPort = Number(process.env.E2E_FRONTEND_PORT || 5500);

process.env.JWT_SECRET = "e2e-test-secret-with-at-least-32-characters";
process.env.PORT = String(apiPort);
process.env.ALLOW_ORIGIN = `http://127.0.0.1:${frontendPort},http://localhost:${frontendPort}`;
process.env.MEDIA_STORAGE = "mongo";
process.env.CLOUDINARY_CLOUD_NAME = "";
process.env.CLOUDINARY_API_KEY = "";
process.env.CLOUDINARY_API_SECRET = "";

const bcrypt = require("bcrypt");
const express = require("express");
const path = require("node:path");
const mongoose = require("mongoose");
const app = require("../dist/app").default;
const { UserModel } = require("../dist/models/User");
const { ServiceListingModel } = require("../dist/models/ServiceListing");
const { CommissionModel } = require("../dist/models/Commission");
const serverClosers = [];

// Espera a que un servidor escuche y registra cómo cerrarlo.
async function listen(server, name) {
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  serverClosers.push(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  console.log(`${name} listo.`);
}

// Prepara la base de datos aislada y arranca API y frontend para Playwright.
async function start() {
  const mongoUri = process.env.E2E_MONGO_URI || "mongodb://127.0.0.1:27017/artfolio_e2e";
  const database = new URL(mongoUri).pathname.slice(1);
  if (database !== "artfolio_e2e") {
    throw new Error("E2E_MONGO_URI must point to the dedicated artfolio_e2e database.");
  }
  await mongoose.connect(mongoUri);
  await mongoose.connection.dropDatabase();
  const artist = await UserModel.create({
    name: "E2E Artist",
    email: "e2e-artist@example.test",
    passwordHash: await bcrypt.hash("e2e-artist-password", 10),
    role: "artist",
    handle: "e2e-artist",
    avatarUrl: "https://res.cloudinary.com/example/image/upload/artfolio/avatars/e2e-artist.png",
    birthDate: new Date("1990-01-01T00:00:00.000Z")
  });
  const secondArtist = await UserModel.create({
    name: "E2E Second Artist",
    email: "e2e-second-artist@example.test",
    passwordHash: await bcrypt.hash("e2e-artist-password", 10),
    role: "artist",
    portfolio: [{
      title: "Retrato del segundo artista",
      category: "Retrato",
      imageUrl: "/images/portfolio/berceuse.jpg"
    }]
  });
  const listing = await ServiceListingModel.create({
    artistId: artist._id,
    slug: "e2e-starter-service",
    category: "E2E",
    title: "E2E Starter Service",
    description: "Service used by the browser tests.",
    rules: ["Test rule"],
    images: [],
    packages: [{
      name: "Starter",
      description: "Starter package",
      price: 40,
      deliveryDays: 3,
      included: "One deliverable"
    }, {
      name: "Extended",
      description: "Extended package",
      price: 65,
      deliveryDays: 5,
      included: "Two deliverables"
    }],
    active: true,
    displayOrder: 0
  });
  await ServiceListingModel.create({
    artistId: secondArtist._id,
    slug: "e2e-second-service",
    title: "E2E Second Service",
    category: "Retrato",
    description: "Public commission from the second artist.",
    packages: [{ name: "Retrato", description: "Retrato completo", price: 80, deliveryDays: 7, included: "Una revisión" }],
    active: true,
    displayOrder: 5
  });

  const seededClient = await UserModel.create({
    name: "E2E Seed Client",
    email: "e2e-client@example.test",
    passwordHash: await bcrypt.hash("e2e-client-password", 10),
    role: "client",
    birthDate: new Date("1995-05-05T00:00:00.000Z")
  });
  await CommissionModel.create({
    clientId: seededClient._id,
    artistId: artist._id,
    catalogListingId: listing._id,
    service: listing.slug,
    serviceName: "E2E Delivered Service",
    packageName: "Final",
    packageTier: 0,
    title: "E2E Delivered Service",
    description: "Commission seeded with a delivered artwork.",
    budget: 60,
    status: "in_progress",
    requestedAt: new Date("2026-11-20T00:00:00.000Z"),
    delivery: {
      imageUrl: "https://res.cloudinary.com/example/image/upload/artfolio/deliveries/e2e-delivered.png",
      message: "Ilustración final con los ajustes aplicados.",
      deliveredAt: new Date("2026-12-01T00:00:00.000Z")
    }
  });

  const apiServer = app.listen(apiPort);
  await listen(apiServer, "API E2E");

  const frontend = express();
  frontend.get("/js/config.js", (_req, res) => {
    res.type("application/javascript").send(
      `window.ARTFOLIO_CONFIG = { apiBaseUrl: "http://localhost:${apiPort}/api" };`
    );
  });
  frontend.use("/images", express.static(path.resolve(__dirname, "../../images")));
  frontend.use(express.static(path.resolve(__dirname, "../../frontend")));
  const frontendServer = frontend.listen(frontendPort);
  await listen(frontendServer, "Frontend E2E");
}

// Cierra los servidores y la conexión a MongoDB en orden inverso.
async function shutdown() {
  for (const close of serverClosers.reverse()) {
    await close();
  }
  await mongoose.disconnect();
}

process.once("SIGINT", () => void shutdown().finally(() => process.exit(0)));
process.once("SIGTERM", () => void shutdown().finally(() => process.exit(0)));
process.once("uncaughtException", (error) => {
  console.error(error);
  void shutdown().finally(() => process.exit(1));
});

void start().catch((error) => {
  console.error("No se pudieron iniciar los servidores E2E:", error);
  void shutdown().finally(() => process.exit(1));
});

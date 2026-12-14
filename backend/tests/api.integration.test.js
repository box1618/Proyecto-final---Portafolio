// Pruebas de integración de la API contra una MongoDB real de prueba.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { SMTPServer } = require("smtp-server");
const { after, before, test } = require("node:test");
const bcrypt = require("bcrypt");
const mongoose = require("mongoose");
const app = require("../dist/app").default;
const { UserModel } = require("../dist/models/User");
const { ServiceListingModel } = require("../dist/models/ServiceListing");
const { CommissionModel } = require("../dist/models/Commission");
const { createAuthToken } = require("../dist/utils/auth.util");
const { v2: cloudinary } = require("cloudinary");

const testJwtSecret = "integration-test-secret-with-at-least-32-characters";
let server;
// Estado compartido por las pruebas de integración.
let baseUrl;
let artist;
let clientToken;
let serviceListing;

// Envía un cuerpo JSON y devuelve la respuesta sin interpretarla.
async function postJson(path, body, token) {
  return fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(body)
  });
}

/** Convierte temporalmente todas las cuentas de artista y administrador en clientes para probar el caso sin artista. */
async function withoutStudioAccounts(callback) {
  const staff = await UserModel.find({ role: { $in: ["artist", "admin"] } }).select("_id role").lean();
  await UserModel.updateMany({ _id: { $in: staff.map((user) => user._id) } }, { $set: { role: "client" } });
  try {
    return await callback();
  } finally {
    await Promise.all(staff.map((user) => UserModel.updateOne({ _id: user._id }, { $set: { role: user.role } })));
  }
}

before(async () => {
  process.env.JWT_SECRET = testJwtSecret;
  if (process.env.TEST_MONGO_URI) {
    const testDatabase = new URL(process.env.TEST_MONGO_URI).pathname.slice(1);
    if (testDatabase !== "artfolio_test") {
      throw new Error("TEST_MONGO_URI must point to the dedicated artfolio_test database.");
    }

    await mongoose.connect(process.env.TEST_MONGO_URI);
    await mongoose.connection.dropDatabase();
    await Promise.all([
      UserModel.syncIndexes(),
      ServiceListingModel.syncIndexes(),
      CommissionModel.syncIndexes()
    ]);
    artist = await UserModel.create({
      name: "Integration Artist",
      email: "integration-artist@example.test",
      passwordHash: await bcrypt.hash("artist-password", 10),
      role: "artist",
      handle: "integration-artist",
      avatarUrl: "https://res.cloudinary.com/example/image/upload/artfolio/avatars/artist.png",
      birthDate: new Date("1990-01-01T00:00:00.000Z")
    });
  }
  process.env.CLOUDINARY_CLOUD_NAME = "integration-cloud";
  process.env.MEDIA_STORAGE = "cloudinary";
  process.env.CLOUDINARY_API_KEY = "integration-key";
  process.env.CLOUDINARY_API_SECRET = "integration-secret";

  server = app.listen(0);
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
  await mongoose.disconnect();
});

// Salud de la API, rutas desconocidas y errores de entrada.
test("health endpoint reports the API as available", async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
});

test("unknown API routes return a JSON 404", async () => {
  const response = await fetch(`${baseUrl}/api/does-not-exist`);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "Recurso no encontrado." });
});

test("malformed JSON bodies return a JSON 400", async () => {
  const response = await fetch(`${baseUrl}/api/users/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{"
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "El cuerpo de la petición no es un JSON válido." });
});

test("commission creation rejects anonymous requests", async () => {
  const response = await postJson("/api/commissions", {
    title: "Test commission",
    description: "Test brief",
    service: "concept",
    tier: "1",
    licenses: []
  });
  assert.equal(response.status, 401);
});

test("service management endpoints reject requests without a token", async () => {
  const listResponse = await fetch(`${baseUrl}/api/services/manage`);
  assert.equal(listResponse.status, 401);

  const createResponse = await postJson("/api/services", {});
  assert.equal(createResponse.status, 401);

  const uploadResponse = await postJson("/api/services/images", {});
  assert.equal(uploadResponse.status, 401);
});

// Límites de peticiones y permisos de las rutas.
test("profile reads are not counted against the login rate limit", async () => {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const response = await fetch(`${baseUrl}/api/users/me`);
    assert.equal(response.status, 401);
  }
});

test("avatar upload requires an authenticated account", async () => {
  const response = await postJson("/api/users/me/avatar", {});
  assert.equal(response.status, 401);
});

// Perfiles públicos y datos privados.
test("configured artist profile is shown without exposing private fields", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const response = await fetch(`${baseUrl}/api/users/artist`);
  assert.equal(response.status, 200);
  const { user } = await response.json();
  assert.equal(user.name, "Integration Artist");
  assert.equal(user.handle, "integration-artist");
  assert.equal(user.avatarUrl, "https://res.cloudinary.com/example/image/upload/artfolio/avatars/artist.png");
  assert.equal(user.role, "artist");
  assert.equal("email" in user, false);
});

test("artist avatar uploads reach file validation", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const formData = new FormData();
  formData.append("avatar", new Blob(["not an image"], { type: "text/plain" }), "avatar.txt");

  const response = await fetch(`${baseUrl}/api/users/me/avatar`, {
    method: "POST",
    headers: { Authorization: `Bearer ${createAuthToken(artist.id)}` },
    body: formData
  });

  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /JPG, PNG, WebP o GIF/);
});

test("only artists and admins can upload a profile banner", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const client = await UserModel.create({
    name: "Banner Client",
    email: "banner-client@example.test",
    passwordHash: "unused-test-password",
    role: "client"
  });
  const artistForm = new FormData();
  artistForm.append("banner", new Blob(["not an image"], { type: "text/plain" }), "banner.txt");
  const artistResponse = await fetch(`${baseUrl}/api/users/me/banner`, {
    method: "POST",
    headers: { Authorization: `Bearer ${createAuthToken(artist.id)}` },
    body: artistForm
  });
  assert.equal(artistResponse.status, 400);
  assert.match((await artistResponse.json()).error, /JPG, PNG, WebP o GIF/);

  const clientForm = new FormData();
  clientForm.append("banner", new Blob(["not an image"], { type: "text/plain" }), "banner.txt");
  const clientResponse = await fetch(`${baseUrl}/api/users/me/banner`, {
    method: "POST",
    headers: { Authorization: `Bearer ${createAuthToken(client.id)}` },
    body: clientForm
  });
  assert.equal(clientResponse.status, 403);
});

test("artist public profile includes its saved banner URL", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const bannerUrl = "https://res.cloudinary.com/example/image/upload/artfolio/banners/test.png";
  await UserModel.findByIdAndUpdate(artist.id, { $set: { bannerUrl } });

  const response = await fetch(`${baseUrl}/api/users/${artist.id}`);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).user.bannerUrl, bannerUrl);
});

// Registro de cuentas y asignación de roles.
test("registration validates age and never accepts a requested role", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const weakPassword = await postJson("/api/users/register", {
    name: "Weak Password",
    email: "weak-password@example.test",
    password: "aaaaaaaa",
    repeatPassword: "aaaaaaaa",
    birthDate: "2000-01-01"
  });
  assert.equal(weakPassword.status, 400);

  const mismatch = await postJson("/api/users/register", {
    name: "Mismatch",
    email: "mismatch@example.test",
    password: "Example-pass1",
    repeatPassword: "Example-pass2",
    birthDate: "2000-01-01"
  });
  assert.equal(mismatch.status, 400);

  const underage = await postJson("/api/users/register", {
    name: "Underage",
    email: "underage@example.test",
    password: "Example-pass1",
    repeatPassword: "Example-pass1",
    birthDate: "2015-01-01"
  });
  assert.equal(underage.status, 400);

  const registration = await postJson("/api/users/register", {
    name: "Integration Client",
    email: "integration-client@example.test",
    password: "Example-pass1",
    repeatPassword: "Example-pass1",
    birthDate: "2000-01-01",
    role: "admin"
  });
  assert.equal(registration.status, 201);
  const registered = await registration.json();
  assert.equal(registered.user.role, "client");
  assert.equal("passwordHash" in registered.user, false);
  assert.equal(typeof registered.token, "string");
  clientToken = registered.token;
  const clientDocument = await UserModel.findOne({ email: "integration-client@example.test" }).lean();
  for (const field of ["handle", "artistTitle", "bio", "responseTime"]) {
    assert.equal(Object.hasOwn(clientDocument, field), false);
  }

  const clientProfileUpdate = await fetch(`${baseUrl}/api/users/me`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${clientToken}`
    },
    body: JSON.stringify({
      name: "Integration Client",
      handle: "cliente-cc",
      bio: "Perfil privado del cliente"
    })
  });
  assert.equal(clientProfileUpdate.status, 200);
  const updatedClient = (await clientProfileUpdate.json()).user;
  assert.equal(updatedClient.handle, "cliente-cc");
  assert.equal(updatedClient.bio, "Perfil privado del cliente");
  assert.equal("artistTitle" in updatedClient, false);

  const forbiddenProfessionalUpdate = await fetch(`${baseUrl}/api/users/me`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${clientToken}`
    },
    body: JSON.stringify({
      name: "Integration Client",
      artistTitle: "Artist"
    })
  });
  assert.equal(forbiddenProfessionalUpdate.status, 403);

  const duplicate = await postJson("/api/users/register", {
    name: "Duplicate",
    email: "integration-client@example.test",
    password: "Example-pass1",
    repeatPassword: "Example-pass1",
    birthDate: "2000-01-01"
  });
  assert.equal(duplicate.status, 409);

  const failedLogin = await postJson("/api/users/login", {
    email: "integration-client@example.test",
    password: "wrong-password"
  });
  assert.equal(failedLogin.status, 401);

  const login = await postJson("/api/users/login", {
    email: "integration-client@example.test",
    password: "Example-pass1"
  });
  assert.equal(login.status, 200);
  assert.equal((await login.json()).user.role, "client");
});

test("people can register as artists but never as admins", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const base = {
    password: "Example-pass1",
    repeatPassword: "Example-pass1",
    birthDate: "1995-05-05"
  };
  const admin = await postJson("/api/users/register", {
    ...base,
    name: "Wannabe Admin",
    email: "wannabe-admin@example.test",
    accountType: "admin"
  });
  assert.equal(admin.status, 400);

  const response = await postJson("/api/users/register", {
    ...base,
    name: "Nueva Artista",
    email: "new-artist@example.test",
    accountType: "artist"
  });
  assert.equal(response.status, 201);
  const registered = await response.json();
  assert.equal(registered.user.role, "artist");
  assert.equal(typeof registered.token, "string");

  const stored = await UserModel.findOne({ email: "new-artist@example.test" });
  assert.equal(stored.role, "artist");
  assert.equal(stored.handle, "nueva.artista");

  // Un artista nuevo no reemplaza al artista principal (la cuenta más antigua).
  const studio = await fetch(`${baseUrl}/api/users/artist`);
  assert.equal((await studio.json()).user.id, artist.id);

  await UserModel.deleteOne({ _id: stored._id });
});

// Recuperación de contraseña por correo.
test("a password reset is single-use and signs out previous sessions", { skip: !process.env.TEST_MONGO_URI }, async (t) => {
  const email = "recovery-test@example.test";
  const account = await UserModel.create({
    name: "Recovery Test",
    email,
    passwordHash: await bcrypt.hash("Original-key1", 10),
    role: "client"
  });
  t.after(() => UserModel.deleteOne({ _id: account.id }));

  const resetEnv = {
    SMTP_URL: "",
    RESEND_API_KEY: "test-email-key",
    PASSWORD_RESET_FROM: "Artfolio <test@example.test>",
    PUBLIC_FRONTEND_URL: "http://localhost:5500"
  };
  for (const [key, value] of Object.entries(resetEnv)) {
    const oldValue = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (oldValue === undefined) delete process.env[key];
      else process.env[key] = oldValue;
    });
  }
  let sentLink;
  const realFetch = global.fetch;
  t.mock.method(global, "fetch", (input, options) => {
    if (input !== "https://api.resend.com/emails") return realFetch(input, options);
    const message = JSON.parse(options.body);
    assert.deepEqual(message.to, [email]);
    sentLink = message.text.match(/https?:\/\/\S+/)[0];
    return Promise.resolve(new Response(null, { status: 202 }));
  });

  const tokenBeforeReset = createAuthToken(account.id);
  const requested = await postJson("/api/users/password-reset/request", { email });
  const missing = await postJson("/api/users/password-reset/request", { email: "unknown@example.test" });
  assert.equal(requested.status, 202);
  assert.equal(missing.status, 202);
  assert.deepEqual(await requested.json(), await missing.json());
  const token = new URLSearchParams(new URL(sentLink).hash.slice(1)).get("token");
  assert.ok(token);

  const oversize = await postJson("/api/users/password-reset", { token, password: `Reset1${"á".repeat(36)}` });
  assert.equal(oversize.status, 400);
  const password = "New-reset-key1";
  const updated = await postJson("/api/users/password-reset", { token, password });
  assert.equal(updated.status, 200);
  const replay = await postJson("/api/users/password-reset", { token, password });
  assert.equal(replay.status, 400);

  const oldSession = await fetch(`${baseUrl}/api/users/me`, { headers: authHeaders(tokenBeforeReset) });
  assert.equal(oldSession.status, 401);
  const signedIn = await postJson("/api/users/login", { email, password });
  assert.equal(signedIn.status, 200);
  const newSession = await fetch(`${baseUrl}/api/users/me`, { headers: authHeaders((await signedIn.json()).token) });
  assert.equal(newSession.status, 200);
});

test("password recovery delivers a usable link over SMTP", { skip: !process.env.TEST_MONGO_URI, timeout: 10000 }, async (t) => {
  let receive;
  const receivedMail = new Promise((resolve) => { receive = resolve; });
  const smtp = new SMTPServer({
    disabledCommands: ["AUTH", "STARTTLS"],
    onData(stream, session, callback) {
      const chunks = [];
      stream.on("data", (chunk) => chunks.push(chunk));
      stream.on("end", () => {
        receive({ to: session.envelope.rcptTo[0].address, raw: Buffer.concat(chunks).toString("utf8") });
        callback();
      });
    }
  });
  await new Promise((resolve, reject) => {
    smtp.once("error", reject);
    smtp.listen(0, "127.0.0.1", resolve);
  });
  t.after(() => new Promise((resolve) => smtp.close(resolve)));

  const email = "smtp-recovery@example.test";
  const account = await UserModel.create({ name: "SMTP Test", email, role: "client", passwordHash: "unused" });
  t.after(() => UserModel.deleteOne({ _id: account.id }));
  for (const [key, value] of Object.entries({
    SMTP_URL: `smtp://127.0.0.1:${smtp.server.address().port}`,
    PASSWORD_RESET_FROM: "Artfolio <test@example.test>",
    PUBLIC_FRONTEND_URL: "http://localhost:5500"
  })) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }

  const requested = await postJson("/api/users/password-reset/request", { email });
  assert.equal(requested.status, 202);
  const mail = await receivedMail;
  assert.equal(mail.to, email);
  const text = mail.raw.replace(/=\r?\n/g, "").replace(/=3D/g, "=");
  const link = text.match(/http:\/\/localhost:5500\/pages\/reset-password\.html#token=([a-f0-9]{64})/);
  assert.ok(link);
  const reset = await postJson("/api/users/password-reset", { token: link[1], password: "New-SMTP-password1" });
  assert.equal(reset.status, 200);
});

// Catálogo de servicios del artista.
test("artists can create and edit service listings while clients cannot", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const listing = {
    slug: "integration-portrait",
    category: "Illustration",
    title: "Portrait commission",
    description: "An editable illustration service.",
    rules: ["One revision included."],
    images: [],
    packages: [{
      name: "Color",
      description: "Full color portrait.",
      price: 85,
      deliveryDays: 7,
      included: "One character."
    }],
    active: true,
    displayOrder: 0
  };
  const clientCreate = await postJson("/api/services", listing, clientToken);
  assert.equal(clientCreate.status, 403);
  const clientManage = await fetch(`${baseUrl}/api/services/manage`, {
    headers: { Authorization: `Bearer ${clientToken}` }
  });
  assert.equal(clientManage.status, 403);

  const artistToken = createAuthToken(artist.id);
  const createResponse = await postJson("/api/services", listing, artistToken);
  assert.equal(createResponse.status, 201);
  serviceListing = (await createResponse.json()).service;
  assert.equal(typeof serviceListing.id, "string");
  assert.equal(serviceListing._id, undefined);
  assert.equal(typeof serviceListing.packages[0].id, "string");
  assert.equal(serviceListing.packages[0]._id, undefined);

  const publicResponse = await fetch(`${baseUrl}/api/services/${listing.slug}`);
  assert.equal(publicResponse.status, 200);
  assert.equal((await publicResponse.json()).service.packages[0].price, 85);

  const updateResponse = await fetch(`${baseUrl}/api/services/${serviceListing.id}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${artistToken}`
    },
    body: JSON.stringify({ ...listing, title: "Updated portrait", packages: [{ ...listing.packages[0], price: 95 }] })
  });
  assert.equal(updateResponse.status, 200);
  serviceListing = (await updateResponse.json()).service;
  assert.equal(serviceListing.packages[0].price, 95);
});

test("artist username updates are persisted in MongoDB", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const artistToken = createAuthToken(artist.id);
  const response = await fetch(`${baseUrl}/api/users/me`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${artistToken}`
    },
    body: JSON.stringify({
      name: "Integration Artist",
      handle: "cc",
      artistTitle: "Digital artist",
      bio: "Integration test profile",
      responseTime: "Two days"
    })
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).user.handle, "cc");

  const persistedArtist = await UserModel.findById(artist.id).lean();
  assert.equal(persistedArtist.handle, "cc");
});

// Solicitudes de comisión, permisos y precios.
test("commission routes enforce roles and scope records to their owners", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const listing = await ServiceListingModel.create({
    artistId: artist.id,
    slug: "integration-role-test",
    category: "Test",
    title: "Role test service",
    description: "Service used to test commission permissions.",
    rules: [],
    images: [],
    packages: [{
      name: "Basic",
      description: "Basic package",
      price: 100,
      deliveryDays: 5,
      included: "One deliverable"
    }],
    active: true,
    displayOrder: 0
  });

  const createdResponse = await postJson("/api/commissions", {
    listingId: String(listing._id),
    packageId: String(listing.packages[0]._id),
    description: "Test brief"
  }, clientToken);

  assert.equal(createdResponse.status, 201);
  const created = (await createdResponse.json()).commission;
  assert.equal(created.budget, 100);
  assert.equal(created.status, "pending");

  const clientList = await fetch(`${baseUrl}/api/commissions`, {
    headers: { Authorization: `Bearer ${clientToken}` }
  });
  assert.equal(clientList.status, 200);
  const clientCommissions = (await clientList.json()).commissions;
  assert.equal(clientCommissions.length, 1);
  assert.equal(typeof clientCommissions[0].id, "string");
  assert.equal(clientCommissions[0]._id, undefined);

  const forbiddenUpdate = await fetch(`${baseUrl}/api/commissions/${created.id}/status`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${clientToken}`
    },
    body: JSON.stringify({ status: "completed" })
  });
  assert.equal(forbiddenUpdate.status, 403);

  const artistToken = createAuthToken(artist.id);
  const artistList = await fetch(`${baseUrl}/api/commissions`, {
    headers: { Authorization: `Bearer ${artistToken}` }
  });
  assert.equal(artistList.status, 200);
  const artistCommissions = (await artistList.json()).commissions;
  assert.equal(artistCommissions.length, 1);
  assert.equal(artistCommissions[0].client.name, "Integration Client");
  assert.equal(artistCommissions[0].client.email, "integration-client@example.test");

  const updated = await fetch(`${baseUrl}/api/commissions/${created.id}/status`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${artistToken}`
    },
    body: JSON.stringify({ status: "accepted" })
  });
  assert.equal(updated.status, 200);
  assert.equal((await updated.json()).commission.status, "accepted");
});

test("catalog commission uses the stored package price instead of a client price", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const packageId = serviceListing.packages[0].id;
  const response = await postJson("/api/commissions", {
    listingId: serviceListing.id,
    packageId,
    description: "Please create a custom portrait.",
    price: 1
  }, clientToken);
  assert.equal(response.status, 201);
  const commission = (await response.json()).commission;
  assert.equal(commission.budget, 95);
  assert.equal(commission.title, "Updated portrait");
  // Datos del ticket que muestra el frontend al solicitar una comisión.
  assert.equal(commission.serviceName, "Updated portrait");
  assert.equal(commission.packageName, serviceListing.packages[0].name);
  assert.equal(commission.packageDeliveryDays, serviceListing.packages[0].deliveryDays);
  assert.deepEqual(commission.artist, { id: artist.id, name: "Integration Artist" });

  // La lista del cliente incluye el nombre del artista, pero nunca su correo.
  const list = await fetch(`${baseUrl}/api/commissions`, { headers: authHeaders(clientToken) });
  const listed = (await list.json()).commissions.find((item) => item.id === commission.id);
  assert.deepEqual(listed.artist, { id: artist.id, name: "Integration Artist" });
});

const originalUploadStream = cloudinary.uploader.upload_stream;

// Construye la cabecera Authorization con el token indicado.
function authHeaders(token) {
  return { Authorization: `Bearer ${token}` };
}

// Envía una actualización parcial en formato JSON.
function patchJson(path, body, token) {
  return fetch(`${baseUrl}${path}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify(body)
  });
}

// Envía una actualización completa en formato JSON.
function putJson(path, body, token) {
  return fetch(`${baseUrl}${path}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify(body)
  });
}

// Sustituye temporalmente la subida de Cloudinary por un doble de prueba.
function stubCloudinary(handler) {
  cloudinary.uploader.upload_stream = (options, callback) => ({
    end: () => handler(callback, options)
  });
}

// Restaura la implementación real de Cloudinary.
function restoreCloudinary() {
  cloudinary.uploader.upload_stream = originalUploadStream;
}

// Crea un formulario multipart con una imagen simulada.
function imageForm(field, filename, type = "image/png", content = "image-bytes") {
  const form = new FormData();
  form.append(field, new Blob([content], { type }), filename);
  return form;
}

// Devuelve un servicio válido para las pruebas de catálogo.
function validListingBody(slug) {
  return {
    slug,
    category: "Illustration",
    title: "Portrait commission",
    description: "An editable illustration service.",
    rules: ["One revision included."],
    images: [],
    packages: [{
      name: "Color",
      description: "Full color portrait.",
      price: 85,
      deliveryDays: 7,
      included: "One character."
    }],
    active: true,
    displayOrder: 0
  };
}

// Perfil propio, artistas y portafolio.
test("authenticated users can read their own profile", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const response = await fetch(`${baseUrl}/api/users/me`, { headers: authHeaders(clientToken) });
  assert.equal(response.status, 200);
  const { user } = await response.json();
  assert.equal(user.role, "client");
  assert.equal(user.email, "integration-client@example.test");
  assert.equal("bannerUrl" in user, false);
});

test("public profiles omit private fields and fill artist defaults", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const client = await UserModel.findOne({ email: "integration-client@example.test" });
  const clientResponse = await fetch(`${baseUrl}/api/users/${client.id}`);
  assert.equal(clientResponse.status, 200);
  const publicClient = (await clientResponse.json()).user;
  assert.equal(publicClient.role, "client");
  assert.equal("email" in publicClient, false);
  assert.equal("artistTitle" in publicClient, false);

  const bareArtist = await UserModel.create({
    name: "Bare Artist",
    email: "bare-artist@example.test",
    passwordHash: "unused-test-password",
    role: "artist"
  });
  const bareResponse = await fetch(`${baseUrl}/api/users/${bareArtist.id}`);
  assert.equal(bareResponse.status, 200);
  const bare = (await bareResponse.json()).user;
  assert.equal(bare.handle, undefined);
  assert.equal(bare.artistTitle, "Artista");
  assert.equal(bare.bio, undefined);
  assert.equal(bare.responseTime, undefined);

  const missing = await fetch(`${baseUrl}/api/users/${new mongoose.Types.ObjectId()}`);
  assert.equal(missing.status, 404);
  const invalid = await fetch(`${baseUrl}/api/users/not-an-id`);
  assert.equal(invalid.status, 404);
});

test("studio artist endpoint finds the artist by role and reports when none exists", { skip: !process.env.TEST_MONGO_URI }, async () => {
  let response = await fetch(`${baseUrl}/api/users/artist`);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).user.id, artist.id);

  await withoutStudioAccounts(async () => {
    response = await fetch(`${baseUrl}/api/users/artist`);
    assert.equal(response.status, 503);
    assert.match((await response.json()).error, /artista o administrador/);
  });
});

test("artists are listed and each artist sees and edits only their own services", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const listResponse = await fetch(`${baseUrl}/api/users/artists`);
  assert.equal(listResponse.status, 200);
  const { artists } = await listResponse.json();
  assert.ok(artists.some((item) => item.id === artist.id));
  assert.ok(artists.every((item) => !("email" in item)));

  const ownResponse = await fetch(`${baseUrl}/api/services?artist=${artist.id}`);
  assert.equal(ownResponse.status, 200);
  const own = (await ownResponse.json()).services;
  assert.ok(own.some((service) => service.id === serviceListing.id));
  assert.ok(own.every((service) => service.artistId === artist.id));

  const invalid = await fetch(`${baseUrl}/api/services?artist=not-an-id`);
  assert.equal(invalid.status, 400);

  const other = await UserModel.create({
    name: "Other Artist",
    email: "other-artist@example.test",
    passwordHash: "unused-test-password",
    role: "artist"
  });
  try {
    const otherServices = await fetch(`${baseUrl}/api/services?artist=${other.id}`);
    assert.deepEqual((await otherServices.json()).services, []);

    const otherToken = createAuthToken(other.id);
    const ownDirectory = await fetch(`${baseUrl}/api/users/artists`, { headers: authHeaders(otherToken) });
    assert.deepEqual((await ownDirectory.json()).artists.map((item) => item.id), [other.id]);
    assert.equal((await fetch(`${baseUrl}/api/users/${artist.id}`, { headers: authHeaders(otherToken) })).status, 404);
    assert.equal((await fetch(`${baseUrl}/api/users/${artist.id}`, { headers: authHeaders(clientToken) })).status, 200);
    const ownStudio = await fetch(`${baseUrl}/api/users/artist`, { headers: authHeaders(otherToken) });
    assert.equal((await ownStudio.json()).user.id, other.id);
    const manage = await fetch(`${baseUrl}/api/services/manage`, { headers: authHeaders(otherToken) });
    assert.deepEqual((await manage.json()).services, []);

    const foreignCatalog = await fetch(`${baseUrl}/api/services?artist=${artist.id}`, { headers: authHeaders(otherToken) });
    assert.equal(foreignCatalog.status, 200);
    assert.deepEqual((await foreignCatalog.json()).services, []);
    const detail = `${baseUrl}/api/services/${encodeURIComponent(serviceListing.slug)}`;
    assert.equal((await fetch(detail, { headers: authHeaders(otherToken) })).status, 404);
    assert.equal((await fetch(detail, { headers: authHeaders(clientToken) })).status, 200);
    assert.equal((await fetch(detail)).status, 200);
    assert.equal((await fetch(detail, { headers: authHeaders("invalid-token") })).status, 401);

    const newService = await postJson("/api/services", validListingBody("other-catalog-service"), otherToken);
    assert.equal(newService.status, 201);
    const { service } = await newService.json();
    const scopedCatalog = await fetch(`${baseUrl}/api/services`, { headers: authHeaders(otherToken) });
    assert.match(scopedCatalog.headers.get("vary"), /Authorization/i);
    assert.equal(scopedCatalog.headers.get("cache-control"), "private, no-store");
    assert.deepEqual((await scopedCatalog.json()).services.map((item) => item.id), [service.id]);
    assert.equal((await fetch(`${baseUrl}/api/services/${service.slug}`, { headers: authHeaders(otherToken) })).status, 200);

    const foreignUpdate = await putJson(`/api/services/${serviceListing.id}`, validListingBody("foreign"), otherToken);
    assert.equal(foreignUpdate.status, 404);
  } finally {
    await ServiceListingModel.deleteMany({ artistId: other.id });
    await UserModel.deleteOne({ _id: other._id });
  }
});

test("public and manageable service listings are available", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const publicResponse = await fetch(`${baseUrl}/api/services`);
  assert.equal(publicResponse.status, 200);
  assert.ok(Array.isArray((await publicResponse.json()).services));

  const manageResponse = await fetch(`${baseUrl}/api/services/manage`, {
    headers: authHeaders(createAuthToken(artist.id))
  });
  assert.equal(manageResponse.status, 200);
  assert.ok((await manageResponse.json()).services.length >= 2);

  const missing = await fetch(`${baseUrl}/api/services/does-not-exist`);
  assert.equal(missing.status, 404);
});

test("legacy services without an owner stay hidden and cannot receive commissions", { skip: !process.env.TEST_MONGO_URI }, async (t) => {
  const legacy = await ServiceListingModel.create(validListingBody("unassigned-test"));
  t.after(() => ServiceListingModel.deleteOne({ _id: legacy._id }));
  const catalog = await fetch(`${baseUrl}/api/services`);
  assert.ok(!(await catalog.json()).services.some((service) => service.id === legacy.id));
  const detail = await fetch(`${baseUrl}/api/services/${legacy.slug}`);
  assert.equal(detail.status, 404);
  const commission = await postJson("/api/commissions", {
    listingId: legacy.id,
    packageId: legacy.packages[0].id,
    description: "The service has no owner"
  }, clientToken);
  assert.equal(commission.status, 503);
});

test("service mutations validate input and reject duplicate slugs", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const artistToken = createAuthToken(artist.id);

  const invalid = await postJson("/api/services", {}, artistToken);
  assert.equal(invalid.status, 400);

  const duplicate = await postJson("/api/services", validListingBody("integration-portrait"), artistToken);
  assert.equal(duplicate.status, 409);

  const invalidId = await putJson("/api/services/not-an-id", validListingBody("anything"), artistToken);
  assert.equal(invalidId.status, 400);

  const missingId = await putJson(`/api/services/${new mongoose.Types.ObjectId()}`, validListingBody("missing"), artistToken);
  assert.equal(missingId.status, 404);

  const invalidBody = await putJson(`/api/services/${serviceListing.id}`, {}, artistToken);
  assert.equal(invalidBody.status, 400);
});

test("commission creation rejects inactive listings and unknown packages", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const inactive = await ServiceListingModel.create({
    ...validListingBody("integration-inactive"),
    active: false
  });
  const inactiveResponse = await postJson("/api/commissions", {
    listingId: String(inactive._id),
    packageId: String(inactive.packages[0]._id),
    description: "Inactive listing"
  }, clientToken);
  assert.equal(inactiveResponse.status, 404);

  const unknownPackage = await postJson("/api/commissions", {
    listingId: serviceListing.id,
    packageId: String(new mongoose.Types.ObjectId()),
    description: "Unknown package"
  }, clientToken);
  assert.equal(unknownPackage.status, 400);
});

test("commission creation requires an artist or admin account", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const payload = {
    listingId: serviceListing.id,
    packageId: serviceListing.packages[0].id,
    description: "Valid commission"
  };
  await withoutStudioAccounts(async () => {
    const response = await postJson("/api/commissions", payload, clientToken);
    assert.equal(response.status, 503);
    assert.match((await response.json()).error, /artista o administrador/);
  });
});

test("reference images are attached by the client and unlocked for the artist on acceptance", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const unauthenticated = await fetch(`${baseUrl}/api/commissions/references`, { method: "POST" });
  assert.equal(unauthenticated.status, 401);

  let assetId;
  stubCloudinary((callback, options) => {
    assert.equal(options.type, "authenticated");
    assetId = options.public_id;
    callback(null, { public_id: assetId, format: "png", type: "authenticated" });
  });
  let reference;
  try {
    const uploaded = await fetch(`${baseUrl}/api/commissions/references`, {
      method: "POST",
      headers: authHeaders(clientToken),
      body: imageForm("images", "reference.png")
    });
    assert.equal(uploaded.status, 201);
    [reference] = (await uploaded.json()).images;
    assert.doesNotMatch(reference, /^https?:/);
  } finally {
    restoreCloudinary();
  }
  const created = await postJson("/api/commissions", {
    listingId: serviceListing.id,
    packageId: serviceListing.packages[0].id,
    description: "With references",
    referenceImages: [reference]
  }, clientToken);
  assert.equal(created.status, 201);
  const { commission } = await created.json();
  assert.equal(commission.referenceImageCount, 1);

  const artistToken = createAuthToken(artist.id);
  // Busca la comisión creada dentro de la lista del artista.
  const findMine = async () => {
    const response = await fetch(`${baseUrl}/api/commissions`, { headers: authHeaders(artistToken) });
    return (await response.json()).commissions.find((item) => item.id === commission.id);
  };
  const locked = await findMine();
  assert.deepEqual(locked.referenceImages, []);
  assert.equal(locked.referencesLocked, true);

  const accepted = await fetch(`${baseUrl}/api/commissions/${commission.id}/status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...authHeaders(artistToken) },
    body: JSON.stringify({ status: "accepted" })
  });
  const acceptedCommission = (await accepted.json()).commission;
  const signed = new URL(acceptedCommission.referenceImages[0]);
  assert.equal(signed.searchParams.get("public_id"), assetId);
  assert.equal(signed.searchParams.get("type"), "authenticated");
  assert.ok(signed.searchParams.get("signature"));
  assert.ok(signed.searchParams.get("expires_at"));
  assert.equal(new URL(acceptedCommission.referenceDownloads[0]).searchParams.get("attachment"), "true");
  assert.equal((await findMine()).referenceImages.length, 1);

  await CommissionModel.deleteOne({ _id: commission.id });
});

test("admins see every commission and missing clients are returned as null", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const admin = await UserModel.create({
    name: "Integration Admin",
    email: "integration-admin@example.test",
    passwordHash: "unused-test-password",
    role: "admin"
  });
  const orphan = await CommissionModel.create({
    clientId: new mongoose.Types.ObjectId(),
    artistId: artist.id,
    service: "orphan",
    title: "Orphan commission",
    description: "Commission without a client row",
    budget: 5,
    packageTier: 0,
    status: "pending"
  });

  const response = await fetch(`${baseUrl}/api/commissions`, {
    headers: authHeaders(createAuthToken(admin.id))
  });
  assert.equal(response.status, 200);
  const { commissions } = await response.json();
  const found = commissions.find((commission) => commission.id === orphan.id);
  assert.ok(found);
  assert.equal(found.client, null);
});

test("commission status updates enforce ownership and reject reopening a completed commission", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const client = await UserModel.findOne({ email: "integration-client@example.test" });
  const admin = await UserModel.findOne({ email: "integration-admin@example.test" });
  const target = await CommissionModel.create({
    clientId: client.id,
    artistId: artist.id,
    service: "status-test",
    title: "Status test",
    description: "Commission used to test status transitions",
    budget: 10,
    packageTier: 0,
    status: "completed",
    completedAt: new Date()
  });
  const otherArtist = await UserModel.create({
    name: "Other Artist",
    email: "other-artist@example.test",
    passwordHash: "unused-test-password",
    role: "artist"
  });
  const artistToken = createAuthToken(artist.id);

  const pending = await patchJson(`/api/commissions/${target.id}/status`, { status: "pending" }, artistToken);
  assert.equal(pending.status, 409);
  assert.ok((await CommissionModel.findById(target.id)).completedAt);

  const foreign = await patchJson(
    `/api/commissions/${target.id}/status`,
    { status: "accepted" },
    createAuthToken(otherArtist.id)
  );
  assert.equal(foreign.status, 404);

  const adminUpdate = await patchJson(
    `/api/commissions/${target.id}/status`,
    { status: "accepted" },
    createAuthToken(admin.id)
  );
  assert.equal(adminUpdate.status, 409);

  const badStatus = await patchJson(`/api/commissions/${target.id}/status`, { status: "unknown" }, artistToken);
  assert.equal(badStatus.status, 400);

  const badId = await patchJson("/api/commissions/not-an-id/status", { status: "pending" }, artistToken);
  assert.equal(badId.status, 400);
});

test("oversized JSON bodies return a JSON 413", async () => {
  const response = await fetch(`${baseUrl}/api/users/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "artist@example.test",
      password: "Example-pass1",
      padding: "x".repeat(40 * 1024)
    })
  });
  assert.equal(response.status, 413);
  assert.deepEqual(await response.json(), { error: "La solicitud es demasiado grande." });
});

// Imágenes de perfil y de servicios.
test("profile image uploads require a file", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const response = await fetch(`${baseUrl}/api/users/me/avatar`, {
    method: "POST",
    headers: authHeaders(createAuthToken(artist.id)),
    body: new FormData()
  });
  assert.equal(response.status, 400);
});

test("profile image uploads store the secure URL", { skip: !process.env.TEST_MONGO_URI }, async () => {
  stubCloudinary((callback) => callback(null, {
    secure_url: "https://res.cloudinary.com/integration/image/upload/avatar.png"
  }));
  try {
    const avatarResponse = await fetch(`${baseUrl}/api/users/me/avatar`, {
      method: "POST",
      headers: authHeaders(createAuthToken(artist.id)),
      body: imageForm("avatar", "avatar.png")
    });
    assert.equal(avatarResponse.status, 200);
    assert.equal(
      (await avatarResponse.json()).avatarUrl,
      "https://res.cloudinary.com/integration/image/upload/avatar.png"
    );

    const bannerResponse = await fetch(`${baseUrl}/api/users/me/banner`, {
      method: "POST",
      headers: authHeaders(createAuthToken(artist.id)),
      body: imageForm("banner", "banner.jpg", "image/jpeg")
    });
    assert.equal(bannerResponse.status, 200);
    assert.equal(
      (await bannerResponse.json()).bannerUrl,
      "https://res.cloudinary.com/integration/image/upload/avatar.png"
    );
  } finally {
    restoreCloudinary();
  }
});

test("profile image uploads report Cloudinary failures", { skip: !process.env.TEST_MONGO_URI }, async () => {
  stubCloudinary((callback) => callback(new Error("cloudinary down"), undefined));
  try {
    const response = await fetch(`${baseUrl}/api/users/me/avatar`, {
      method: "POST",
      headers: authHeaders(createAuthToken(artist.id)),
      body: imageForm("avatar", "avatar.png")
    });
    assert.equal(response.status, 502);
  } finally {
    restoreCloudinary();
  }

  stubCloudinary((callback) => callback(null, {}));
  try {
    const response = await fetch(`${baseUrl}/api/users/me/avatar`, {
      method: "POST",
      headers: authHeaders(createAuthToken(artist.id)),
      body: imageForm("avatar", "avatar.png")
    });
    assert.equal(response.status, 502);
  } finally {
    restoreCloudinary();
  }
});

test("artists curate a portfolio that is visible on their public profile", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const artistToken = createAuthToken(artist.id);

  const anonymous = await fetch(`${baseUrl}/api/users/me/portfolio`, {
    method: "POST",
    body: new FormData()
  });
  assert.equal(anonymous.status, 401);

  const asClient = await fetch(`${baseUrl}/api/users/me/portfolio`, {
    method: "POST",
    headers: authHeaders(clientToken),
    body: new FormData()
  });
  assert.equal(asClient.status, 403);

  const otherArtist = await UserModel.create({
    name: "Portfolio Artist",
    email: "portfolio-artist@example.test",
    passwordHash: "unused-test-password",
    role: "artist"
  });
  stubCloudinary((callback) => callback(null, {
    secure_url: "https://res.cloudinary.com/integration/image/upload/portfolio.png"
  }));
  try {
    const form = new FormData();
    form.append("title", "Obra de integración");
    form.append("category", "Ilustración");
    form.append("description", "Una obra de prueba para el portafolio.");
    form.append("year", "2026");
    form.append("medium", "Digital");
    form.append("image", new Blob(["image-bytes"], { type: "image/png" }), "obra.png");

    const created = await fetch(`${baseUrl}/api/users/me/portfolio`, {
      method: "POST",
      headers: authHeaders(artistToken),
      body: form
    });
    assert.equal(created.status, 201);
    const body = await created.json();
    assert.ok(body.work.id);
    assert.equal(body.work._id, undefined);
    assert.equal(body.work.imageUrl, "https://res.cloudinary.com/integration/image/upload/portfolio.png");

    const publicProfile = await fetch(`${baseUrl}/api/users/${artist.id}`);
    const publicBody = await publicProfile.json();
    const listed = publicBody.user.portfolio.find((work) => work.id === body.work.id);
    assert.ok(listed, "the public profile should expose the uploaded work");
    assert.equal(listed._id, undefined);
    assert.equal(listed.title, "Obra de integración");
    assert.equal(listed.medium, "Digital");

    const otherProfile = await fetch(`${baseUrl}/api/users/${otherArtist.id}`);
    assert.deepEqual((await otherProfile.json()).user.portfolio, []);

    const foreignDelete = await fetch(`${baseUrl}/api/users/me/portfolio/${body.work.id}`, {
      method: "DELETE",
      headers: authHeaders(createAuthToken(otherArtist.id))
    });
    assert.equal(foreignDelete.status, 404);

    const invalid = new FormData();
    invalid.append("category", "Ilustración");
    invalid.append("image", new Blob(["image-bytes"], { type: "image/png" }), "obra.png");
    const rejected = await fetch(`${baseUrl}/api/users/me/portfolio`, {
      method: "POST",
      headers: authHeaders(artistToken),
      body: invalid
    });
    assert.equal(rejected.status, 400);

    const removed = await fetch(`${baseUrl}/api/users/me/portfolio/${body.work.id}`, {
      method: "DELETE",
      headers: authHeaders(artistToken)
    });
    assert.equal(removed.status, 200);

    const after = await (await fetch(`${baseUrl}/api/users/${artist.id}`)).json();
    assert.equal(after.user.portfolio.some((work) => work.id === body.work.id), false);

    const missing = await fetch(`${baseUrl}/api/users/me/portfolio/${body.work.id}`, {
      method: "DELETE",
      headers: authHeaders(artistToken)
    });
    assert.equal(missing.status, 404);
  } finally {
    restoreCloudinary();
    await UserModel.deleteOne({ _id: otherArtist._id });
  }
});

test("service images validate files and return secure URLs", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const artistToken = createAuthToken(artist.id);

  const empty = await fetch(`${baseUrl}/api/services/images`, {
    method: "POST",
    headers: authHeaders(artistToken),
    body: new FormData()
  });
  assert.equal(empty.status, 400);

  const notAnImage = await fetch(`${baseUrl}/api/services/images`, {
    method: "POST",
    headers: authHeaders(artistToken),
    body: imageForm("images", "notes.txt", "text/plain")
  });
  assert.equal(notAnImage.status, 400);
  assert.match((await notAnImage.json()).error, /Solo se permiten archivos de imagen/);

  stubCloudinary((callback) => callback(null, {
    secure_url: "https://res.cloudinary.com/integration/image/upload/service.png"
  }));
  try {
    const form = new FormData();
    form.append("images", new Blob(["one"], { type: "image/png" }), "one.png");
    form.append("images", new Blob(["two"], { type: "image/png" }), "two.png");
    const response = await fetch(`${baseUrl}/api/services/images`, {
      method: "POST",
      headers: authHeaders(artistToken),
      body: form
    });
    assert.equal(response.status, 201);
    assert.equal((await response.json()).images.length, 2);
  } finally {
    restoreCloudinary();
  }

  stubCloudinary((callback) => callback(new Error("cloudinary down"), undefined));
  try {
    const response = await fetch(`${baseUrl}/api/services/images`, {
      method: "POST",
      headers: authHeaders(artistToken),
      body: imageForm("images", "one.png")
    });
    assert.equal(response.status, 502);
  } finally {
    restoreCloudinary();
  }
});

// Entrega de la obra y acceso a medios privados.
test("artists send the finished artwork to the client", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const artistToken = createAuthToken(artist.id);
  const listing = await ServiceListingModel.create({
    artistId: artist.id,
    slug: "integration-delivery",
    category: "Test",
    title: "Delivery test service",
    description: "Service used to test artwork deliveries.",
    rules: [],
    images: [],
    packages: [{
      name: "Final",
      description: "Finished artwork",
      price: 120,
      deliveryDays: 7,
      included: "One finished piece"
    }],
    active: true,
    displayOrder: 0
  });

  const createdResponse = await postJson("/api/commissions", {
    listingId: String(listing._id),
    packageId: String(listing.packages[0]._id),
    description: "Brief for the delivery test"
  }, clientToken);
  assert.equal(createdResponse.status, 201);
  const created = (await createdResponse.json()).commission;
  const deliveryUrl = `${baseUrl}/api/commissions/${created.id}/delivery`;

  const pending = await fetch(deliveryUrl, {
    method: "POST",
    headers: authHeaders(artistToken),
    body: imageForm("image", "pending.png")
  });
  assert.equal(pending.status, 409);

  const forbidden = await fetch(deliveryUrl, {
    method: "POST",
    headers: authHeaders(clientToken),
    body: imageForm("image", "client.png")
  });
  assert.equal(forbidden.status, 403);

  const accepted = await patchJson(`/api/commissions/${created.id}/status`, { status: "accepted" }, artistToken);
  assert.equal(accepted.status, 200);
  const premature = await patchJson(`/api/commissions/${created.id}/status`, { status: "completed" }, artistToken);
  assert.equal(premature.status, 409);

  const withoutFile = await fetch(deliveryUrl, {
    method: "POST",
    headers: authHeaders(artistToken),
    body: new FormData()
  });
  assert.equal(withoutFile.status, 400);

  stubCloudinary((callback) => callback(new Error("cloudinary down"), undefined));
  try {
    const failed = await fetch(deliveryUrl, {
      method: "POST",
      headers: authHeaders(artistToken),
      body: imageForm("image", "final.png")
    });
    assert.equal(failed.status, 502);
  } finally {
    restoreCloudinary();
  }

  let assetId;
  const message = "Ilustración final con todos los ajustes aplicados.";
  stubCloudinary((callback, options) => {
    assert.equal(options.type, "authenticated");
    assetId = options.public_id;
    callback(null, { public_id: assetId, format: "png", type: "authenticated" });
  });
  try {
    const form = imageForm("image", "final.png");
    form.append("message", message);
    const response = await fetch(deliveryUrl, {
      method: "POST",
      headers: authHeaders(artistToken),
      body: form
    });
    assert.equal(response.status, 200);
    const delivered = (await response.json()).commission;
    assert.equal(delivered.status, "delivered");
    assert.equal((await CommissionModel.findById(created.id)).status, "delivered");
    assert.equal(new URL(delivered.delivery.imageUrl).searchParams.get("public_id"), assetId);
    assert.equal(delivered.delivery.privateAsset, undefined);
    assert.equal(delivered.delivery.message, message);
    assert.ok(delivered.delivery.deliveredAt);
  } finally {
    restoreCloudinary();
  }

  const clientList = await fetch(`${baseUrl}/api/commissions`, { headers: authHeaders(clientToken) });
  assert.equal(clientList.status, 200);
  const deliveredCommission = (await clientList.json()).commissions.find((item) => item.id === created.id);
  assert.equal(deliveredCommission.status, "delivered");
  assert.equal(new URL(deliveredCommission.delivery.imageUrl).searchParams.get("type"), "authenticated");
  assert.equal(deliveredCommission.delivery.message, message);
  const completed = await patchJson(`/api/commissions/${created.id}/status`, { status: "completed" }, artistToken);
  assert.equal(completed.status, 200);
  assert.ok((await completed.json()).commission.completedAt);
});

test("MongoDB serves real public uploads and denies unsigned access to private images without Cloudinary", {
  skip: !process.env.TEST_MONGO_URI
}, async (t) => {
  for (const name of ["MEDIA_STORAGE", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"]) {
    const previous = process.env[name];
    delete process.env[name];
    t.after(() => {
      if (previous !== undefined) process.env[name] = previous;
    });
  }
  const image = fs.readFileSync(path.resolve(__dirname, "../../images/portfolio/ola-kanagawa.jpg"));
  const artistToken = createAuthToken(artist.id);
  // Prepara una imagen real para las pruebas de subida.
  const realImage = (field) => imageForm(field, "photo.jpg", "image/jpeg", image);
  const upload = (route, field, token, form = realImage(field)) => fetch(`${baseUrl}${route}`, {
    method: "POST", headers: authHeaders(token), body: form
  });
  // Comprueba que una imagen pública se sirve con las cabeceras correctas.
  async function assertPublicImage(url) {
    assert.match(url, /^\/api\/media\/public\/[0-9a-f-]+$/);
    const response = await fetch(`${baseUrl}${url}`);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /^image\/jpeg/);
    assert.equal(response.headers.get("cross-origin-resource-policy"), "cross-origin");
    assert.ok((await response.arrayBuffer()).byteLength > 0);
  }

  for (const [field, resultKey] of [["avatar", "avatarUrl"], ["banner", "bannerUrl"]]) {
    const response = await upload(`/api/users/me/${field}`, field, artistToken);
    assert.equal(response.status, 200);
    await assertPublicImage((await response.json())[resultKey]);
  }

  const invalid = await upload("/api/services/images", "images", artistToken, imageForm("images", "bad.jpg", "image/jpeg", "not an image"));
  assert.equal(invalid.status, 400);
  const uploaded = await upload("/api/services/images", "images", artistToken);
  assert.equal(uploaded.status, 201);
  const { images } = await uploaded.json();
  await assertPublicImage(images[0]);
  const createdService = await postJson("/api/services", { ...validListingBody("mongo-photo-service"), images }, artistToken);
  assert.equal(createdService.status, 201);
  assert.deepEqual((await createdService.json()).service.images, images);

  const reference = await upload("/api/commissions/references", "images", clientToken);
  assert.equal(reference.status, 201);
  const referenceImages = (await reference.json()).images;
  assert.match(referenceImages[0], /^mongo\/artfolio\/references\//);
  const created = await postJson("/api/commissions", {
    listingId: serviceListing.id, packageId: serviceListing.packages[0].id,
    description: "MongoDB private media", referenceImages
  }, clientToken);
  assert.equal(created.status, 201);
  const { commission } = await created.json();
  const accepted = await patchJson(`/api/commissions/${commission.id}/status`, { status: "accepted" }, artistToken);
  assert.equal(accepted.status, 200);
  const view = (await accepted.json()).commission;
  const url = new URL(view.referenceImages[0], baseUrl);
  const signed = await fetch(url);
  assert.equal(signed.status, 200);
  assert.equal(signed.headers.get("cache-control"), "private, no-store");
  assert.match(signed.headers.get("content-type"), /^image\/jpeg/);
  const download = await fetch(`${baseUrl}${view.referenceDownloads[0]}`);
  assert.match(download.headers.get("content-disposition"), /^attachment/);
  assert.equal((await fetch(new URL(url.pathname, baseUrl))).status, 403);
  assert.equal((await fetch(new URL(url.pathname.replace("/private/", "/public/"), baseUrl))).status, 404);
  url.searchParams.set("download", "1");
  assert.equal((await fetch(url)).status, 403);
});

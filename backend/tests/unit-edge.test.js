// Pruebas de casos límite de utilidades, middleware y serializadores.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { v2: cloudinary } = require("cloudinary");

const {
  getCloudinaryConfig,
  getFrontendApiBaseUrl,
  getJwtSecret,
  getMongoUri,
  shouldServeFrontend,
  validateEnv
} = require("../dist/conf/env");
const { HttpError } = require("../dist/utils/httpError");
const { errorHandler } = require("../dist/middleware/error.middleware");
const { verifyAuthToken } = require("../dist/utils/auth.util");
const { isValidEmail, parseAdultBirthDate } = require("../dist/utils/authValidation");
const { toCommissionDto, toServiceDto } = require("../dist/utils/serializers");
const { validateServiceListingInput } = require("../dist/utils/serviceListingValidation");
const { UserModel } = require("../dist/models/User");
const { ServiceListingModel } = require("../dist/models/ServiceListing");
const { CommissionModel } = require("../dist/models/Commission");
const userController = require("../dist/controllers/user.controller");
const commissionController = require("../dist/controllers/commission.controller");
const serviceController = require("../dist/controllers/serviceListing.controller");
const { updateMyAvatar, updateMyBanner } = require("../dist/controllers/profileAvatar.controller");
const { uploadServiceImages } = require("../dist/controllers/serviceImage.controller");

process.env.JWT_SECRET = process.env.JWT_SECRET || "unit-test-secret-with-at-least-32-characters";

// Genera identificadores válidos de MongoDB para las pruebas.
const objectId = () => new mongoose.Types.ObjectId().toString();

// Crea una respuesta mínima de Express para inspeccionar el resultado.
function createResponse() {
  return {
    statusCode: null,
    payload: undefined,
    headersSent: false,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.payload = body;
      return this;
    }
  };
}

// Aplica variables de entorno temporales y las restaura al terminar.
async function withEnv(variables, callback) {
  const previous = {};
  for (const [key, value] of Object.entries(variables)) {
    previous[key] = process.env[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    return await callback();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

// Reemplaza un método estático del modelo y devuelve cómo restaurarlo.
function stubStatic(model, method, implementation) {
  const original = model[method];
  model[method] = implementation;
  return () => {
    model[method] = original;
  };
}

// Servicio válido reutilizado por varias pruebas.
const validListing = () => ({
  slug: "unit-listing",
  category: "Illustration",
  title: "Unit listing",
  description: "A valid service used by unit tests.",
  rules: ["One revision included."],
  images: ["https://res.cloudinary.com/example/image/upload/unit.png"],
  packages: [{
    name: "Color",
    description: "Full color portrait.",
    price: 85,
    deliveryDays: 7,
    included: "One character."
  }],
  active: true,
  displayOrder: 0
});

// Configuración, errores y serializadores.
test("environment helpers cover required and optional values", async () => {
  await withEnv({ MONGO_URI: "mongodb://127.0.0.1:27017/unit" }, () => {
    assert.equal(getMongoUri(), "mongodb://127.0.0.1:27017/unit");
  });
  await withEnv({ MONGO_URI: undefined }, () => {
    assert.throws(() => getMongoUri(), /MONGO_URI/);
  });

  await withEnv({ JWT_SECRET: "short" }, () => {
    assert.throws(() => getJwtSecret(), /32 caracteres/);
  });
  await withEnv({ JWT_SECRET: "x".repeat(32) }, () => {
    assert.equal(getJwtSecret(), "x".repeat(32));
  });

  await withEnv({
    CLOUDINARY_CLOUD_NAME: undefined,
    CLOUDINARY_API_KEY: undefined,
    CLOUDINARY_API_SECRET: undefined
  }, () => {
    assert.equal(getCloudinaryConfig(), null);
  });
  await withEnv({
    CLOUDINARY_CLOUD_NAME: "cloud",
    CLOUDINARY_API_KEY: "key",
    CLOUDINARY_API_SECRET: "secret"
  }, () => {
    assert.deepEqual(getCloudinaryConfig(), { cloudName: "cloud", apiKey: "key", apiSecret: "secret" });
  });
  await withEnv({
    CLOUDINARY_CLOUD_NAME: "cloud",
    CLOUDINARY_API_KEY: undefined,
    CLOUDINARY_API_SECRET: "secret"
  }, () => {
    assert.equal(getCloudinaryConfig(), null);
  });

  await withEnv({ PORT: "9090", MONGO_URI: "mongodb://127.0.0.1:27017/unit", JWT_SECRET: "y".repeat(32) }, () => {
    assert.deepEqual(validateEnv(), { port: 9090 });
  });
  await withEnv({ PORT: "not-a-port" }, () => {
    assert.throws(() => validateEnv(), /PORT/);
  });
  await withEnv({ PORT: "3000", MONGO_URI: undefined }, () => {
    assert.throws(() => validateEnv(), /MONGO_URI/);
  });
  await withEnv({ PORT: "3000", MONGO_URI: "mongodb://127.0.0.1:27017/unit", JWT_SECRET: "short" }, () => {
    assert.throws(() => validateEnv(), /32 caracteres/);
  });
});

test("production environment helpers validate the integrated frontend", async () => {
  await withEnv({ NODE_ENV: "production", SERVE_FRONTEND: undefined }, () => {
    assert.equal(shouldServeFrontend(), true);
  });
  await withEnv({ NODE_ENV: "development", SERVE_FRONTEND: undefined }, () => {
    assert.equal(shouldServeFrontend(), false);
  });
  await withEnv({ NODE_ENV: "production", SERVE_FRONTEND: "false" }, () => {
    assert.equal(shouldServeFrontend(), false);
  });
  await withEnv({ NODE_ENV: "development", SERVE_FRONTEND: "true" }, () => {
    assert.equal(shouldServeFrontend(), true);
  });
  await withEnv({ SERVE_FRONTEND: "yes" }, () => {
    assert.throws(() => shouldServeFrontend(), /SERVE_FRONTEND/);
  });

  await withEnv({ FRONTEND_API_BASE_URL: undefined }, () => {
    assert.equal(getFrontendApiBaseUrl(), "/api");
  });
  await withEnv({ FRONTEND_API_BASE_URL: "/api" }, () => {
    assert.equal(getFrontendApiBaseUrl(), "/api");
  });
  await withEnv({
    NODE_ENV: "production",
    FRONTEND_API_BASE_URL: "https://api.example.com/api"
  }, () => {
    assert.equal(getFrontendApiBaseUrl(), "https://api.example.com/api");
  });
  await withEnv({
    NODE_ENV: "development",
    FRONTEND_API_BASE_URL: "http://localhost:3000/api"
  }, () => {
    assert.equal(getFrontendApiBaseUrl(), "http://localhost:3000/api");
  });
  await withEnv({
    NODE_ENV: "production",
    FRONTEND_API_BASE_URL: "http://api.example.com/api"
  }, () => {
    assert.throws(() => getFrontendApiBaseUrl(), /HTTPS/);
  });
  await withEnv({
    NODE_ENV: "development",
    FRONTEND_API_BASE_URL: "ftp://api.example.com/api"
  }, () => {
    assert.throws(() => getFrontendApiBaseUrl(), /HTTP/);
  });
  await withEnv({
    NODE_ENV: "development",
    FRONTEND_API_BASE_URL: "https://user:secret@api.example.com/api"
  }, () => {
    assert.throws(() => getFrontendApiBaseUrl(), /credenciales/);
  });
});

test("HttpError keeps the status and message", () => {
  const error = new HttpError(418, "teapot");
  assert.equal(error.status, 418);
  assert.equal(error.message, "teapot");
  assert.equal(error.name, "HttpError");
});

test("error middleware maps each error type to the right response", () => {
  const originalConsoleError = console.error;
  console.error = () => {};
  try {
    let response = createResponse();
    errorHandler(new HttpError(400, "bad request"), {}, response, () => {});
    assert.equal(response.statusCode, 400);
    assert.deepEqual(response.payload, { error: "bad request" });

    response = createResponse();
    errorHandler(new HttpError(503, "unavailable"), {}, response, () => {});
    assert.equal(response.statusCode, 503);

    response = createResponse();
    errorHandler(new Error("boom"), {}, response, () => {});
    assert.equal(response.statusCode, 500);
    assert.deepEqual(response.payload, { error: "Error interno del servidor." });

    response = createResponse();
    response.headersSent = true;
    errorHandler(new Error("late"), {}, response, () => {});
    assert.equal(response.statusCode, null);

    response = createResponse();
    const malformed = new SyntaxError("bad json");
    malformed.status = 400;
    errorHandler(malformed, {}, response, () => {});
    assert.equal(response.statusCode, 400);
    assert.deepEqual(response.payload, { error: "El cuerpo de la petición no es un JSON válido." });

    response = createResponse();
    errorHandler({ type: "entity.too.large" }, {}, response, () => {});
    assert.equal(response.statusCode, 413);
    assert.deepEqual(response.payload, { error: "La solicitud es demasiado grande." });
  } finally {
    console.error = originalConsoleError;
  }
});

test("serializers expose id and drop internal MongoDB fields", () => {
  const service = toServiceDto({
    _id: "service-id",
    slug: "portrait",
    category: "Illustration",
    title: "Portrait",
    description: "Description",
    rules: [],
    images: [],
    packages: [
      { _id: "package-id", name: "Color", description: "Full color", price: 85, deliveryDays: 7, included: "One" },
      { id: "package-string-id", name: "Line", description: "Line art", price: 45, deliveryDays: 4, included: "One" }
    ],
    active: true,
    displayOrder: 0
  });
  assert.equal(service.id, "service-id");
  assert.equal(service.packages[0].id, "package-id");
  assert.equal(service.packages[1].id, "package-string-id");

  const commission = toCommissionDto({ _id: "commission-id", __v: 3, title: "Order" });
  assert.equal(commission.id, "commission-id");
  assert.equal("_id" in commission, false);
  assert.equal("__v" in commission, false);
});

// Validación del catálogo de servicios.
test("service listing validation rejects malformed input", () => {
  for (const body of [null, [], "text"]) {
    assert.equal("error" in validateServiceListingInput(body, true), true);
  }

  const listing = validListing();
  assert.equal("error" in validateServiceListingInput({ ...listing, slug: undefined }, true), true);
  assert.equal("error" in validateServiceListingInput({ ...listing, slug: "Bad Slug" }, true), true);
  assert.equal("error" in validateServiceListingInput({ ...listing, category: "" }, true), true);
  assert.equal("error" in validateServiceListingInput({ ...listing, title: "x".repeat(121) }, true), true);
  assert.equal("error" in validateServiceListingInput({ ...listing, description: "x".repeat(2001) }, true), true);
  assert.equal("error" in validateServiceListingInput({ ...listing, rules: "not-a-list" }, true), true);
  assert.equal("error" in validateServiceListingInput({ ...listing, rules: Array(21).fill("rule") }, true), true);
  assert.equal("error" in validateServiceListingInput({ ...listing, rules: [""] }, true), true);
  assert.equal("error" in validateServiceListingInput({ ...listing, rules: ["x".repeat(301)] }, true), true);
  assert.equal("error" in validateServiceListingInput({ ...listing, images: "not-a-list" }, true), true);
  assert.equal("error" in validateServiceListingInput({ ...listing, images: Array(7).fill("https://example.test/a.png") }, true), true);
  assert.equal("error" in validateServiceListingInput({ ...listing, images: [42] }, true), true);
  assert.equal("error" in validateServiceListingInput({ ...listing, images: ["ftp://example.test/a.png"] }, true), true);
  assert.equal("error" in validateServiceListingInput({ ...listing, images: ["http://[invalid"] }, true), true);
  assert.equal("error" in validateServiceListingInput({ ...listing, packages: "not-a-list" }, true), true);
  assert.equal("error" in validateServiceListingInput({ ...listing, packages: [] }, true), true);
  assert.equal("error" in validateServiceListingInput({ ...listing, packages: Array(6).fill(listing.packages[0]) }, true), true);
  assert.equal("error" in validateServiceListingInput({ ...listing, packages: ["not-an-object"] }, true), true);

  const packageBase = listing.packages[0];
  for (const brokenPackage of [
    { ...packageBase, name: "" },
    { ...packageBase, name: "x".repeat(51) },
    { ...packageBase, description: "" },
    { ...packageBase, description: "x".repeat(501) },
    { ...packageBase, included: "" },
    { ...packageBase, included: "x".repeat(501) },
    { ...packageBase, price: "85" },
    { ...packageBase, price: Number.NaN },
    { ...packageBase, price: 0 },
    { ...packageBase, price: 1000001 },
    { ...packageBase, deliveryDays: 1.5 },
    { ...packageBase, deliveryDays: 0 },
    { ...packageBase, deliveryDays: 366 }
  ]) {
    assert.equal("error" in validateServiceListingInput({ ...listing, packages: [brokenPackage] }, true), true);
  }

  assert.equal("error" in validateServiceListingInput({ ...listing, active: "yes" }, true), true);
  assert.equal("error" in validateServiceListingInput({ ...listing, displayOrder: 1.5 }, true), true);
  assert.equal("error" in validateServiceListingInput({ ...listing, displayOrder: -1001 }, true), true);

  const withoutSlug = validateServiceListingInput({ ...listing, slug: undefined }, false);
  assert.equal("value" in withoutSlug, true);
  assert.equal("slug" in withoutSlug.value, false);
  assert.equal(withoutSlug.value.active, true);
});

// Utilidades de autenticación y datos personales.
test("email and birth date helpers reject invalid values", () => {
  assert.equal(isValidEmail("artist@example.test"), true);
  assert.equal(isValidEmail("not-an-email"), false);
  assert.equal(isValidEmail(`${"a".repeat(250)}@example.test`), false);

  assert.equal(parseAdultBirthDate(null), null);
  assert.equal(parseAdultBirthDate(123), null);
  assert.equal(parseAdultBirthDate("2000-2-3"), null);
  assert.equal(parseAdultBirthDate("2000-02-30"), null);
  assert.equal(
    parseAdultBirthDate("2008-11-22", new Date("2026-11-22T12:00:00.000Z")).toISOString(),
    "2008-11-22T00:00:00.000Z"
  );
});

test("JWT verification fails closed without a secret or with a string payload", async () => {
  await withEnv({ JWT_SECRET: undefined }, () => {
    assert.equal(verifyAuthToken("token"), null);
  });
  await withEnv({ JWT_SECRET: "z".repeat(32) }, () => {
    assert.equal(verifyAuthToken("not-a-token"), null);
    const stringToken = jwt.sign("string-payload", "z".repeat(32));
    assert.equal(verifyAuthToken(stringToken), null);
  });
});

// Controlador de usuarios.
test("user controller rejects invalid registration and login payloads", async () => {
  const invalidRegistrationBodies = [
    [],
    { name: "", email: "artist@example.test", password: "Example-pass1", repeatPassword: "Example-pass1", birthDate: "2000-01-01" },
    { name: "Name", email: "bad", password: "Example-pass1", repeatPassword: "Example-pass1", birthDate: "2000-01-01" },
    { name: "Name", email: "artist@example.test", password: "weak", repeatPassword: "weak", birthDate: "2000-01-01" },
    { name: "Name", email: "artist@example.test", password: "Example-pass1", repeatPassword: "Example-pass2", birthDate: "2000-01-01" },
    { name: "Name", email: "artist@example.test", password: "Example-pass1", repeatPassword: "Example-pass1", birthDate: "2000-02-30" },
    { name: "Name", email: "artist@example.test", password: "Example-pass1", repeatPassword: "Example-pass1", birthDate: "2000-01-01", accountType: "admin" },
    { name: "Name", email: "artist@example.test", password: "Example-pass1", repeatPassword: "Example-pass1", birthDate: "2000-01-01", accountType: ["artist"] }
  ];
  for (const body of invalidRegistrationBodies) {
    const response = createResponse();
    await userController.registerUser({ body }, response);
    assert.equal(response.statusCode, 400);
  }

  const invalidLoginBodies = [
    [],
    { email: "bad", password: "Example-pass1" },
    { email: "artist@example.test", password: "" }
  ];
  for (const body of invalidLoginBodies) {
    const response = createResponse();
    await userController.loginUser({ body }, response);
    assert.equal(response.statusCode, 400);
  }
});

test("user controller reports a missing profile", async () => {
  const restore = stubStatic(UserModel, "findById", async () => null);
  try {
    let response = createResponse();
    response.locals = { userId: objectId() };
    await userController.getMyProfile({}, response);
    assert.equal(response.statusCode, 404);

    response = createResponse();
    response.locals = { userId: objectId(), userRole: "artist" };
    await userController.updateMyProfile({ body: { name: "Valid" } }, response);
    assert.equal(response.statusCode, 404);
  } finally {
    restore();
  }
});

test("profile updates reject invalid fields before touching the database", async () => {
  const cases = [
    { role: "client", body: { artistTitle: "Artist" }, status: 403 },
    { role: "client", body: { responseTime: "Two days" }, status: 403 },
    { role: "artist", body: { name: "" }, status: 400 },
    { role: "artist", body: { name: "x".repeat(51) }, status: 400 },
    { role: "artist", body: { handle: "@@" }, status: 400 },
    { role: "artist", body: { artistTitle: "x".repeat(81) }, status: 400 },
    { role: "artist", body: { bio: "x".repeat(301) }, status: 400 },
    { role: "artist", body: { responseTime: "x".repeat(101) }, status: 400 }
  ];
  for (const { role, body, status } of cases) {
    const response = createResponse();
    response.locals = { userId: objectId(), userRole: role };
    await userController.updateMyProfile({ body }, response);
    assert.equal(response.statusCode, status);
  }

  const response = createResponse();
  response.locals = { userId: objectId(), userRole: "artist" };
  await userController.updateMyProfile({ body: [] }, response);
  assert.equal(response.statusCode, 400);
});

test("registration surfaces duplicate keys as a conflict", async () => {
  const restoreFind = stubStatic(UserModel, "findOne", async () => null);
  const restoreCreate = stubStatic(UserModel, "create", async () => {
    throw { code: 11000 };
  });
  try {
    const response = createResponse();
    await userController.registerUser({
      body: { name: "Duplicate", email: "duplicate@example.test", password: "Example-pass1", repeatPassword: "Example-pass1", birthDate: "2000-01-01" }
    }, response);
    assert.equal(response.statusCode, 409);
  } finally {
    restoreCreate();
    restoreFind();
  }
});

// Controlador de comisiones.
test("commission controller rejects invalid payloads before touching the database", async () => {
  const invalidBodies = [
    [],
    { listingId: objectId(), packageId: objectId() },
    { listingId: objectId(), packageId: objectId(), description: "x".repeat(2001) },
    { listingId: "not-an-id", packageId: objectId(), description: "Valid" },
    { listingId: objectId(), packageId: "not-an-id", description: "Valid" }
  ];
  for (const body of invalidBodies) {
    const response = createResponse();
    response.locals = { userId: objectId() };
    await commissionController.createCommission({ body }, response);
    assert.equal(response.statusCode, 400);
  }

  let response = createResponse();
  response.locals = { userId: "not-an-id" };
  await commissionController.createCommission({
    body: { listingId: objectId(), packageId: objectId(), description: "Valid" }
  }, response);
  assert.equal(response.statusCode, 401);
});

test("studio artist profile is resolved from the account role", async () => {
  let query;
  const restoreMissing = stubStatic(UserModel, "findOne", (filter) => {
    query = filter;
    return { sort: async () => null };
  });
  try {
    const response = createResponse();
    response.locals = {};
    await userController.getStudioArtistProfile({}, response);
    assert.equal(response.statusCode, 503);
    assert.deepEqual(query, { role: { $in: ["artist", "admin"] } });
  } finally {
    restoreMissing();
  }

  const artist = new UserModel({
    name: "Studio Artist",
    email: "studio-artist@example.test",
    passwordHash: "unused",
    role: "artist",
    avatarUrl: "https://res.cloudinary.com/example/avatar.png",
    bannerUrl: "https://res.cloudinary.com/example/banner.png"
  });
  const restoreArtist = stubStatic(UserModel, "findOne", () => ({ sort: async () => artist }));
  try {
    const response = createResponse();
    response.locals = {};
    await userController.getStudioArtistProfile({}, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.payload.user.id, artist.id);
    assert.equal(response.payload.user.name, "Studio Artist");
    assert.equal(response.payload.user.avatarUrl, artist.avatarUrl);
    assert.equal(response.payload.user.bannerUrl, artist.bannerUrl);
    assert.equal(response.payload.user.email, undefined);
  } finally {
    restoreArtist();
  }
});

test("commission creation reports a missing listing, package and artist", async () => {
  const body = { listingId: objectId(), packageId: objectId(), description: "Valid" };
  // Ejecuta la creación de una comisión con el cuerpo indicado.
  const createWith = async () => {
    const response = createResponse();
    response.locals = { userId: objectId() };
    await commissionController.createCommission({ body }, response);
    return response;
  };

  let restoreListing = stubStatic(ServiceListingModel, "findOne", async () => null);
  try {
    assert.equal((await createWith()).statusCode, 404);
  } finally {
    restoreListing();
  }

  restoreListing = stubStatic(ServiceListingModel, "findOne", async () => ({ packages: [] }));
  try {
    assert.equal((await createWith()).statusCode, 400);
  } finally {
    restoreListing();
  }

  // Un servicio sin dueño se asigna al artista principal; si no existe, 503.
  restoreListing = stubStatic(ServiceListingModel, "findOne", async () => ({
    packages: [{ id: body.packageId }]
  }));
  const restoreStudio = stubStatic(UserModel, "findOne", () => ({ sort: async () => null }));
  try {
    assert.equal((await createWith()).statusCode, 503);
  } finally {
    restoreStudio();
    restoreListing();
  }

  // Un servicio con dueño se asigna a ese artista; si ya no es artista, 503.
  restoreListing = stubStatic(ServiceListingModel, "findOne", async () => ({
    artistId: new mongoose.Types.ObjectId(),
    packages: [{ id: body.packageId }]
  }));
  const restoreOwner = stubStatic(UserModel, "findOne", () => ({ select: async () => null }));
  try {
    assert.equal((await createWith()).statusCode, 503);
  } finally {
    restoreOwner();
    restoreListing();
  }
});

test("commission status updates validate input and ownership", async () => {
  for (const body of [[], { status: "unknown" }]) {
    const response = createResponse();
    response.locals = { userId: objectId(), userRole: "artist" };
    await commissionController.updateCommissionStatus({ body, params: { id: objectId() } }, response);
    assert.equal(response.statusCode, 400);
  }

  let response = createResponse();
  response.locals = { userId: objectId(), userRole: "artist" };
  await commissionController.updateCommissionStatus({ body: { status: "pending" }, params: { id: "not-an-id" } }, response);
  assert.equal(response.statusCode, 400);

  const restore = stubStatic(CommissionModel, "findOne", async () => null);
  try {
    response = createResponse();
    response.locals = { userId: objectId(), userRole: "artist" };
    await commissionController.updateCommissionStatus({ body: { status: "pending" }, params: { id: objectId() } }, response);
    assert.equal(response.statusCode, 404);
  } finally {
    restore();
  }
});

// Controlador de servicios.
test("service controller validates input and duplicate identifiers", async () => {
  let response = createResponse();
  await serviceController.createService({ body: {} }, response);
  assert.equal(response.statusCode, 400);

  response = createResponse();
  await serviceController.updateService({ body: validListing(), params: { id: "not-an-id" } }, response);
  assert.equal(response.statusCode, 400);

  response = createResponse();
  await serviceController.updateService({ body: {}, params: { id: objectId() } }, response);
  assert.equal(response.statusCode, 400);

  const restoreCreate = stubStatic(ServiceListingModel, "create", async () => {
    throw { code: 11000 };
  });
  try {
    response = createResponse();
    response.locals = { userId: objectId(), userRole: "artist" };
    await serviceController.createService({ body: validListing() }, response);
    assert.equal(response.statusCode, 409);
  } finally {
    restoreCreate();
  }

  const restoreUpdate = stubStatic(ServiceListingModel, "findOneAndUpdate", () => ({
    select: async () => {
      throw { code: 11000 };
    }
  }));
  try {
    response = createResponse();
    response.locals = { userId: objectId(), userRole: "admin" };
    await serviceController.updateService({ body: { ...validListing(), slug: undefined }, params: { id: objectId() } }, response);
    assert.equal(response.statusCode, 409);
  } finally {
    restoreUpdate();
  }

  const restoreMissing = stubStatic(ServiceListingModel, "findOneAndUpdate", () => ({
    select: async () => null
  }));
  try {
    response = createResponse();
    response.locals = { userId: objectId(), userRole: "admin" };
    await serviceController.updateService({ body: { ...validListing(), slug: undefined }, params: { id: objectId() } }, response);
    assert.equal(response.statusCode, 404);
  } finally {
    restoreMissing();
  }
});

// Carga de imágenes de perfil y de servicios.
test("profile avatar controller handles configuration, missing files and Cloudinary failures", async () => {
  const originalUploadStream = cloudinary.uploader.upload_stream;
  try {
    await withEnv({
      MEDIA_STORAGE: "cloudinary",
      CLOUDINARY_CLOUD_NAME: undefined,
      CLOUDINARY_API_KEY: undefined,
      CLOUDINARY_API_SECRET: undefined
    }, async () => {
      for (const upload of [updateMyAvatar, updateMyBanner]) {
        await assert.rejects(
          () => upload({ file: { buffer: Buffer.from("x") } }, createResponse()),
          (error) => error instanceof HttpError && error.status === 503
        );
      }
    });

    await withEnv({
      MEDIA_STORAGE: "cloudinary",
      CLOUDINARY_CLOUD_NAME: "cloud",
      CLOUDINARY_API_KEY: "key",
      CLOUDINARY_API_SECRET: "secret"
    }, async () => {
      let response = createResponse();
      await updateMyAvatar({}, response);
      assert.equal(response.statusCode, 400);

      cloudinary.uploader.upload_stream = (_options, callback) => ({
        end: () => callback(new Error("upload failed"), undefined)
      });
      await assert.rejects(
        () => updateMyAvatar({ file: { buffer: Buffer.from("x") } }, createResponse()),
        (error) => error instanceof HttpError && error.status === 502
      );

      cloudinary.uploader.upload_stream = (_options, callback) => ({
        end: () => callback(null, {})
      });
      await assert.rejects(
        () => updateMyBanner({ file: { buffer: Buffer.from("x") } }, createResponse()),
        (error) => error instanceof HttpError && error.status === 502
      );
    });
  } finally {
    cloudinary.uploader.upload_stream = originalUploadStream;
  }
});

test("service image controller handles configuration, empty files and Cloudinary results", async () => {
  const originalUploadStream = cloudinary.uploader.upload_stream;
  // Ejecuta la subida de imágenes con un usuario simulado.
  function upload(files, response = createResponse()) {
    response.locals = { userId: objectId() };
    return uploadServiceImages({ files }, response);
  }
  try {
    await withEnv({
      MEDIA_STORAGE: "cloudinary",
      CLOUDINARY_CLOUD_NAME: undefined,
      CLOUDINARY_API_KEY: undefined,
      CLOUDINARY_API_SECRET: undefined
    }, async () => {
      await assert.rejects(
        () => upload([{ buffer: Buffer.from("x") }]),
        (error) => error instanceof HttpError && error.status === 503
      );
    });

    await withEnv({
      MEDIA_STORAGE: "cloudinary",
      CLOUDINARY_CLOUD_NAME: "cloud",
      CLOUDINARY_API_KEY: "key",
      CLOUDINARY_API_SECRET: "secret"
    }, async () => {
      let response = createResponse();
      await uploadServiceImages({}, response);
      assert.equal(response.statusCode, 400);

      response = createResponse();
      await uploadServiceImages({ files: [] }, response);
      assert.equal(response.statusCode, 400);

      cloudinary.uploader.upload_stream = (_options, callback) => ({
        end: () => callback(null, { secure_url: "https://res.cloudinary.com/example/image/upload/service.png" })
      });
      response = createResponse();
      await upload([{ buffer: Buffer.from("a") }, { buffer: Buffer.from("b") }], response);
      assert.equal(response.statusCode, 201);
      assert.equal(response.payload.images.length, 2);

      cloudinary.uploader.upload_stream = (_options, callback) => ({
        end: () => callback(new Error("upload failed"), undefined)
      });
      await assert.rejects(
        () => upload([{ buffer: Buffer.from("a") }]),
        (error) => error instanceof HttpError && error.status === 502
      );

      cloudinary.uploader.upload_stream = (_options, callback) => ({
        end: () => callback(null, {})
      });
      await assert.rejects(
        () => upload([{ buffer: Buffer.from("a") }]),
        (error) => error instanceof HttpError && error.status === 502
      );
    });
  } finally {
    cloudinary.uploader.upload_stream = originalUploadStream;
  }
});

// Referencias privadas de las comisiones.
test("references require a signed receipt issued to the client", async () => {
  const { parseReferenceImages, referenceReceipt, MAX_REFERENCE_IMAGES } = require("../dist/utils/referenceImages");
  const client = objectId();
  const asset = `artfolio/references/${client}/facd7ecb-f209-4daf-b3ac-ba7fe41c0685.png`;
  await withEnv({ JWT_SECRET: "unit-test-secret-with-32-characters" }, () => {
    const valid = referenceReceipt(asset);
    assert.deepEqual(parseReferenceImages(undefined, client), { value: [] });
    assert.deepEqual(parseReferenceImages([valid, valid], client), { value: [asset] });
    assert.ok("error" in parseReferenceImages([valid], objectId()));
    assert.ok("error" in parseReferenceImages([valid.replace(".png:", ".jpg:")], client));
    assert.ok("error" in parseReferenceImages("not-an-array", client));
    assert.ok("error" in parseReferenceImages(["https://evil.example/a.png"], client));
    assert.match(parseReferenceImages(Array(MAX_REFERENCE_IMAGES + 1).fill(valid), client).error, /máximo 10/);
  });

  const response = createResponse();
  response.locals = { userId: objectId() };
  await commissionController.createCommission({
    body: { listingId: objectId(), packageId: objectId(), description: "Valid", referenceImages: ["https://evil.example/a.png"] }
  }, response);
  assert.equal(response.statusCode, 400);
});

test("artists only receive reference image links once the commission is accepted", () => {
  const { withReferenceAccess } = require("../dist/utils/referenceImages");
  const images = ["https://res.cloudinary.com/c/image/upload/artfolio/references/a.png"];

  const pending = withReferenceAccess({ status: "pending", referenceImages: images }, "artist");
  assert.deepEqual(pending.referenceImages, []);
  assert.equal(pending.referenceImageCount, 1);
  assert.equal(pending.referencesLocked, true);

  for (const status of ["accepted", "in_progress", "delivered", "completed"]) {
    const unlocked = withReferenceAccess({ status, referenceImages: images }, "artist");
    assert.deepEqual(unlocked.referenceImages, images);
    assert.equal(unlocked.referencesLocked, false);
  }

  assert.deepEqual(withReferenceAccess({ status: "rejected", referenceImages: images }, "admin").referenceImages, []);
  assert.deepEqual(withReferenceAccess({ status: "pending", referenceImages: images }, "client").referenceImages, images);
  assert.equal(withReferenceAccess({ status: "pending" }, "artist").referenceImageCount, 0);
});

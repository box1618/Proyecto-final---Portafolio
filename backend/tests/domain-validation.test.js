// Pruebas unitarias de validaciones, tokens y configuración.
const assert = require("node:assert/strict");
const test = require("node:test");
const { PASSWORD_PATTERN, parseAdultBirthDate } = require("../dist/utils/authValidation");
const { createAuthToken, verifyAuthToken } = require("../dist/utils/auth.util");
const { getAllowOrigin, getBcryptSaltRounds, getPort } = require("../dist/conf/env");
const { validateServiceListingInput } = require("../dist/utils/serviceListingValidation");
const { UserModel } = require("../dist/models/User");

// Validaciones de edad, contraseña y fechas.
test("accepts a valid birth date when the user is at least 18", () => {
  const birthDate = parseAdultBirthDate("2008-11-22", new Date("2026-11-22T12:00:00.000Z"));
  assert.equal(birthDate.toISOString(), "2008-11-22T00:00:00.000Z");
});

test("rejects underage and impossible birth dates", () => {
  const now = new Date("2026-11-22T12:00:00.000Z");
  assert.equal(parseAdultBirthDate("2008-11-23", now), null);
  assert.equal(parseAdultBirthDate("2000-02-30", now), null);
});

test("requires strong passwords with upper, lower and number", () => {
  assert.equal(PASSWORD_PATTERN.test("Example-pass1"), true);
  assert.equal(PASSWORD_PATTERN.test("aaaaaaaa"), false);
  assert.equal(PASSWORD_PATTERN.test("example-password"), false);
  assert.equal(PASSWORD_PATTERN.test("EXAMPLE-PASSWORD1"), false);
  assert.equal(PASSWORD_PATTERN.test("Short1"), false);
});

// Validación del formulario de servicios y sus paquetes.
test("validates editable service listings and their package prices", () => {
  const listing = {
    slug: "portrait-commission",
    category: "Illustration",
    title: "Portrait",
    description: "Custom portrait commission",
    rules: ["Two revisions included"],
    images: ["https://res.cloudinary.com/example/image/upload/portrait.png"],
    packages: [{
      name: "Color",
      description: "Full color portrait",
      price: 85,
      deliveryDays: 7,
      included: "One character and two revisions"
    }],
    active: true,
    displayOrder: 1
  };

  const valid = validateServiceListingInput(listing, true);
  assert.equal("value" in valid, true);
  assert.equal(valid.value.packages[0].price, 85);

  const invalidPrice = validateServiceListingInput({
    ...listing,
    packages: [{ ...listing.packages[0], price: -10 }]
  }, true);
  assert.equal("error" in invalidPrice, true);

  const invalidSlug = validateServiceListingInput({
    ...listing,
    slug: "../portrait"
  }, true);
  assert.equal("error" in invalidSlug, true);
});

// Esquema de usuario y emisión de tokens.
test("artist profile fields have no database defaults on new users", () => {
  for (const field of ["handle", "avatarUrl", "bannerUrl", "artistTitle", "bio", "responseTime"]) {
    assert.equal(UserModel.schema.path(field).options.default, undefined);
  }
});

test("issues valid JWTs and rejects invalid tokens", () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "test-secret-value-that-is-at-least-32-characters";
  try {
    const userId = "507f1f77bcf86cd799439011";
    const token = createAuthToken(userId);
    assert.equal(verifyAuthToken(token), userId);
    assert.equal(verifyAuthToken("not-a-token"), null);
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});

// Configuración del entorno del servidor.
test("environment helpers validate the port and clamp bcrypt rounds", () => {
  const previousPort = process.env.PORT;
  const previousRounds = process.env.BCRYPT_SALT_ROUNDS;
  const previousOrigin = process.env.ALLOW_ORIGIN;
  try {
    delete process.env.ALLOW_ORIGIN;
    assert.equal(getAllowOrigin(), undefined);
    process.env.ALLOW_ORIGIN = " https://artfolio.example ";
    assert.equal(getAllowOrigin(), "https://artfolio.example");

    process.env.PORT = "not-a-port";
    assert.throws(() => getPort(), /PORT/);
    process.env.PORT = "8080";
    assert.equal(getPort(), 8080);

    process.env.BCRYPT_SALT_ROUNDS = "99";
    assert.equal(getBcryptSaltRounds(), 10);
    process.env.BCRYPT_SALT_ROUNDS = "12";
    assert.equal(getBcryptSaltRounds(), 12);
  } finally {
    if (previousPort === undefined) delete process.env.PORT;
    else process.env.PORT = previousPort;
    if (previousRounds === undefined) delete process.env.BCRYPT_SALT_ROUNDS;
    else process.env.BCRYPT_SALT_ROUNDS = previousRounds;
    if (previousOrigin === undefined) delete process.env.ALLOW_ORIGIN;
    else process.env.ALLOW_ORIGIN = previousOrigin;
  }
});

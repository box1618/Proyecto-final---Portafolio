const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const bcrypt = require("bcrypt");
const mongoose = require("mongoose");
const { Server } = require("../dist/server");
const { AppRoutes } = require("../dist/routes");
const { UserModel } = require("../dist/models/User");
const { createAuthToken } = require("../dist/utils/jwt.util");

const testJwtSecret = "integration-test-secret-with-at-least-32-characters";
let server;
let baseUrl;
let artist;
let clientToken;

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

before(async () => {
  process.env.JWT_SECRET = testJwtSecret;
  if (process.env.TEST_MONGO_URI) {
    const testDatabase = new URL(process.env.TEST_MONGO_URI).pathname.slice(1);
    if (testDatabase !== "artfolio_test") {
      throw new Error("TEST_MONGO_URI must point to the dedicated artfolio_test database.");
    }

    await mongoose.connect(process.env.TEST_MONGO_URI);
    await mongoose.connection.dropDatabase();
    artist = await UserModel.create({
      name: "Integration Artist",
      email: "integration-artist@example.test",
      passwordHash: await bcrypt.hash("artist-password", 10),
      role: "artist",
      birthDate: new Date("1990-01-01T00:00:00.000Z")
    });
    process.env.ARTIST_USER_ID = artist.id;
  }

  const app = new Server({ port: 0, routes: AppRoutes.router }).app;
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

test("health endpoint reports the API as available", async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
});

test("commission creation rejects anonymous requests", async () => {
  const response = await postJson("/api/v1/commissions", {
    title: "Test commission",
    description: "Test brief",
    service: "concept",
    tier: "1",
    licenses: []
  });
  assert.equal(response.status, 401);
});

test("registration validates age and never accepts a requested role", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const underage = await postJson("/api/v1/auth/register", {
    name: "Underage",
    email: "underage@example.test",
    password: "Example-pass1",
    repeatPassword: "Example-pass1",
    birthDate: "2015-01-01"
  });
  assert.equal(underage.status, 400);

  const registration = await postJson("/api/v1/auth/register", {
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

  const duplicate = await postJson("/api/v1/auth/register", {
    name: "Duplicate",
    email: "integration-client@example.test",
    password: "Example-pass1",
    repeatPassword: "Example-pass1",
    birthDate: "2000-01-01"
  });
  assert.equal(duplicate.status, 409);

  const failedLogin = await postJson("/api/v1/auth/login", {
    email: "integration-client@example.test",
    password: "wrong-password"
  });
  assert.equal(failedLogin.status, 401);

  const login = await postJson("/api/v1/auth/login", {
    email: "integration-client@example.test",
    password: "Example-pass1"
  });
  assert.equal(login.status, 200);
  assert.equal((await login.json()).user.role, "client");
});

test("commission routes enforce roles and scope records to their owners", { skip: !process.env.TEST_MONGO_URI }, async () => {
  const createdResponse = await postJson("/api/v1/commissions", {
    title: "Test commission",
    description: "Test brief",
    service: "concept",
    tier: "1",
    licenses: ["commercial"]
  }, clientToken);
  assert.equal(createdResponse.status, 201);
  const created = (await createdResponse.json()).commission;
  assert.equal(created.budget, 360);
  assert.equal(created.status, "pending");

  const clientList = await fetch(`${baseUrl}/api/v1/commissions`, {
    headers: { Authorization: `Bearer ${clientToken}` }
  });
  assert.equal(clientList.status, 200);
  assert.equal((await clientList.json()).commissions.length, 1);

  const forbiddenUpdate = await fetch(`${baseUrl}/api/v1/commissions/${created.id}/status`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${clientToken}`
    },
    body: JSON.stringify({ status: "completed" })
  });
  assert.equal(forbiddenUpdate.status, 403);

  const artistToken = createAuthToken(artist.id);
  const artistList = await fetch(`${baseUrl}/api/v1/commissions`, {
    headers: { Authorization: `Bearer ${artistToken}` }
  });
  assert.equal(artistList.status, 200);
  assert.equal((await artistList.json()).commissions.length, 1);

  const updated = await fetch(`${baseUrl}/api/v1/commissions/${created.id}/status`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${artistToken}`
    },
    body: JSON.stringify({ status: "completed" })
  });
  assert.equal(updated.status, 200);
  assert.equal((await updated.json()).commission.status, "completed");
});

test("malformed JSON and unknown routes return JSON errors without stack traces", async () => {
  const malformed = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{bad"
  });
  assert.equal(malformed.status, 400);
  const malformedBody = await malformed.text();
  assert.doesNotMatch(malformedBody, /SyntaxError|node_modules|<html/i);
  assert.equal(typeof JSON.parse(malformedBody).error, "string");

  const missing = await fetch(`${baseUrl}/api/nope`);
  assert.equal(missing.status, 404);
  assert.equal(typeof (await missing.json()).error, "string");
});

test("registration rejects weak passwords and mismatched confirmation", async () => {
  const weak = await postJson("/api/v1/auth/register", {
    name: "Weak", email: "weak@example.test",
    password: "aaaaaaaa", repeatPassword: "aaaaaaaa", birthDate: "2000-01-01"
  });
  assert.equal(weak.status, 400);
  assert.match((await weak.json()).error, /mayúscula/);

  const mismatch = await postJson("/api/v1/auth/register", {
    name: "Mismatch", email: "mismatch@example.test",
    password: "Example-pass1", repeatPassword: "Example-pass2", birthDate: "2000-01-01"
  });
  assert.equal(mismatch.status, 400);
  assert.match((await mismatch.json()).error, /no coinciden/);
});

test("rate limit applies only to credentials and answers with JSON", async () => {
  const limitedApp = new Server({ port: 0, routes: AppRoutes.router }).app;
  const limitedServer = limitedApp.listen(0);
  await new Promise((resolve) => limitedServer.once("listening", resolve));
  const url = `http://127.0.0.1:${limitedServer.address().port}`;
  try {
    let last;
    for (let i = 0; i < 11; i++) {
      last = await fetch(`${url}/api/v1/auth/login`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{}"
      });
    }
    assert.equal(last.status, 429);
    assert.equal(typeof (await last.json()).error, "string");

    // Profile/session routes are not affected by the credentials limiter
    const me = await fetch(`${url}/api/v1/users/me`);
    assert.equal(me.status, 401);
  } finally {
    await new Promise((resolve) => limitedServer.close(resolve));
  }
});

test("session routes work repeatedly with a valid token", { skip: !process.env.TEST_MONGO_URI }, async () => {
  for (let i = 0; i < 15; i++) {
    const response = await fetch(`${baseUrl}/api/v1/users/me`, {
      headers: { Authorization: `Bearer ${clientToken}` }
    });
    assert.equal(response.status, 200);
  }
  const session = await fetch(`${baseUrl}/api/v1/auth/me`, {
    headers: { Authorization: `Bearer ${clientToken}` }
  });
  assert.equal(session.status, 200);
  const { user } = await session.json();
  assert.equal(user.email, "integration-client@example.test");
  assert.equal("passwordHash" in user, false);
});

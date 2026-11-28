const assert = require("node:assert/strict");
const test = require("node:test");
const { RegisterUserDto } = require("../dist/dtos/auth/RegisterUserDto");
const { LoginUserDto } = require("../dist/dtos/auth/LoginUserDto");
const { ResponseUserDto } = require("../dist/dtos/users/ResponseUserDto");
const { ValidationError } = require("../dist/errors/ValidationError");

const validRegistration = {
  name: "  Ana  ",
  email: " Ana@Example.TEST ",
  password: "Example-pass1",
  repeatPassword: "Example-pass1",
  birthDate: "2000-01-01",
  role: "admin"
};

test("RegisterUserDto normalizes input and ignores the requested role", () => {
  const dto = RegisterUserDto.create(validRegistration);
  assert.equal(dto.name, "Ana");
  assert.equal(dto.email, "ana@example.test");
  assert.equal(dto.birthDate.toISOString(), "2000-01-01T00:00:00.000Z");
  assert.equal("role" in dto, false);
});

test("RegisterUserDto rejects invalid data with ValidationError", () => {
  const cases = [
    null,
    [],
    { ...validRegistration, name: "" },
    { ...validRegistration, email: "not-an-email" },
    { ...validRegistration, password: "aaaaaaaa", repeatPassword: "aaaaaaaa" },
    { ...validRegistration, password: "Short1", repeatPassword: "Short1" },
    { ...validRegistration, repeatPassword: "Different1" },
    { ...validRegistration, birthDate: "2020-01-01" }
  ];
  for (const input of cases) {
    assert.throws(() => RegisterUserDto.create(input), ValidationError);
  }
});

test("LoginUserDto normalizes email and requires a password", () => {
  const dto = LoginUserDto.create({ email: " Ana@Example.test ", password: "x" });
  assert.equal(dto.email, "ana@example.test");
  assert.throws(() => LoginUserDto.create({ email: "ana@example.test", password: "" }), ValidationError);
  assert.throws(() => LoginUserDto.create({ email: { $ne: null }, password: { $ne: null } }), ValidationError);
});

test("ResponseUserDto exposes only public fields", () => {
  const dto = ResponseUserDto.create({
    id: "507f1f77bcf86cd799439011", name: "Ana", email: "ana@example.test",
    role: "client", passwordHash: "secret"
  });
  assert.deepEqual(JSON.parse(JSON.stringify(dto)), {
    id: "507f1f77bcf86cd799439011", name: "Ana", email: "ana@example.test", role: "client"
  });
});

# Refactor login & auth to the class-based (OOP) architecture

## Context
Login, register and JWT auth already work, but they're written as loose exported functions in
`user.controller.ts`. Our professor's reference backend
(`DarkTortilla/web-systems-programming-students` → `classes/A/pos/backend`) organizes everything in
classes: `Server`, `AppRoutes`, `*Routes`, `*Controller`, DTOs with a static `create()` factory,
`express-validator` chains, a `validate` middleware, and a connection class. This issue moves auth to
that structure **on MongoDB/Mongoose** (the professor uses Sequelize/MySQL, so models and the connection
are adapted, not copied).

## Goals
- [ ] `Server` class owns the Express setup (helmet, CORS from `ALLOW_ORIGIN`, JSON, routes, error handling)
- [ ] `MongoConnection` class (`connect()` / `disconnect()`), mirroring the professor's `SequelizeConnection`
- [ ] `AppRoutes` mounts `AuthRoutes`, `UserRoutes`, `CommissionRoutes`
- [ ] `AuthController` class with `register`, `login`, `me` (completes the professor's unfinished `login`)
- [ ] DTOs: `RegisterUserDto`, `LoginUserDto`, `ResponseUserDto` (ids are Mongo strings, not numbers)
- [ ] `express-validator` chains + `validate` middleware for register/login
- [ ] `AuthMiddleware` class (`requireAuth`, `requireRole`)
- [ ] `password.util.ts` (`hashPassword` / `comparePassword`) and `jwt.util.ts`
- [ ] Global JSON error handler + 404 handler
- [ ] Existing behaviour kept: role can't be set at registration, 18+ check, duplicate email → 409

## Bugs found while testing (fix in this issue)
1. **Rate limiter blocks the whole `/api/users` router.** It allows 10 requests / 15 min across login,
   register, `GET /me`, public profile and `PATCH /me`. After a few page loads the profile page returns
   429. → Apply the limiter only to `login` and `register`.
2. **429 responses are plain text.** `frontend/js/auth.js` calls `response.json()`, which fails, so the user
   sees a JSON parse error instead of a message. → Send a JSON `message`, and make the frontend handle
   non-JSON responses.
3. **Malformed JSON and unknown routes return Express's HTML error page with a full stack trace and the
   server's absolute paths.** → Global error handler returning `{ error }` JSON; no stack trace in responses.
4. **Weak passwords accepted** (`"aaaaaaaa"` registers fine). The professor's rule requires upper, lower and a
   digit, 8+ chars. → Enforce that in the validator + DTO and add the same `pattern` to `register.html`.
5. **No server-side password confirmation.** → Frontend sends `repeatPassword`; DTO rejects a mismatch
   (as the professor's `AuthController.register` does).
6. Minor: CORS allows any origin (`cors()`); JSON keys mix `mensaje` and `error`; Mongoose deprecation
   warning for `new: true` in `commission.controller.ts:123` (use `returnDocument: 'after'`).

## Files

### Create
| File | Purpose |
|---|---|
| `backend/src/conf/mongo.connection.ts` | `MongoConnection` class (replaces `dbConnection.ts`) |
| `backend/src/routes/index.ts` | `AppRoutes` with `static get router()` |
| `backend/src/routes/auth.routes.ts` | `AuthRoutes`: `POST /register`, `POST /login`, `GET /me` |
| `backend/src/controllers/auth.controller.ts` | `AuthController` class |
| `backend/src/dtos/auth/RegisterUserDto.ts` | Validate + normalize registration input |
| `backend/src/dtos/auth/LoginUserDto.ts` | Validate + normalize login input |
| `backend/src/dtos/users/ResponseUserDto.ts` | Public user shape (never `passwordHash`) |
| `backend/src/dtos/users/ProfileUserDto.ts` | Profile shape (replaces `profileUser()` helper) |
| `backend/src/validators/auth.ts` | `registerValidator`, `loginValidator` |
| `backend/src/middlewares/validateData.ts` | `validate` (same as the professor's) |
| `backend/src/middlewares/auth.middleware.ts` | `AuthMiddleware` class (moved from `middleware/`) |
| `backend/src/middlewares/errorHandler.ts` | JSON 404 + error handler |
| `backend/src/utils/password.util.ts` | bcrypt wrappers, honours `BCRYPT_SALT_ROUNDS` |
| `backend/src/utils/jwt.util.ts` | JWT sign/verify (replaces `auth.util.ts`) |
| `backend/src/models/index.ts` | Barrel export for models |
| `backend/src/errors/ValidationError.ts` | Thrown by DTOs; controllers turn it into a 400 |
| `backend/tests/auth-dto.test.js` | Unit tests for the DTOs |

### Modify
| File | Change |
|---|---|
| `backend/src/server.ts` | Becomes the `Server` class; exposes the Express app so tests can use it without listening |
| `backend/src/app.ts` | Becomes the entry point: dotenv → `MongoConnection.connect()` → `new Server(...).start()` |
| `backend/src/routes/user.routes.ts` | `UserRoutes` class; profile routes only |
| `backend/src/routes/commission.routes.ts` | `CommissionRoutes` class |
| `backend/src/controllers/user.controller.ts` | `UserController` class; remove register/login |
| `backend/src/models/User.ts` | `passwordHash` with `select: false` |
| `backend/src/.env.example` | Add `ALLOW_ORIGIN` |
| `package.json` | Add `express-validator`; point `dev`/`start` at the new entry point |
| `backend/tests/api.integration.test.js`, `backend/tests/e2e-server.js` | Import from the new paths |
| `frontend/js/config.js` | `apiBaseUrl` → `/api/v1` |
| `frontend/js/auth.js` | New endpoint, send `repeatPassword`, handle non-JSON errors |
| `README.md` | Endpoint list |
| `frontend/pages/register.html` | Password `pattern` matching the backend rule |

### Delete
`backend/src/conf/dbConnection.ts`, `backend/src/middleware/auth.middleware.ts`, `backend/src/utils/auth.util.ts`

## Decisions
- **Route prefix:** everything under `/api/v1` (`/auth`, `/users`, `/commissions`), like the professor's `AppRoutes`.
- **Module system:** stay on CommonJS + `ts-node` for now (the professor uses ESM + `tsx`); migrate in a separate issue.

## Acceptance criteria
- [ ] `npm test` passes, including the DB tests with `TEST_MONGO_URI` set
- [ ] `npm run test:e2e` passes
- [ ] Register → login → `GET /me` works from the frontend
- [ ] 15+ calls to `GET /me` in a row never return 429
- [ ] Malformed JSON → `400 { "error": ... }` with no HTML or stack trace
- [ ] `"aaaaaaaa"` is rejected as a password; `"Password1"` is accepted

const { createHash, randomBytes } = require("node:crypto");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const request = require("supertest");
const app = require("../../app");
const { AuthSession, Project, ProjectMember, User } = require("../../models");
const {
  clearIntegrationDatabase,
  INTEGRATION_TEST_PASSWORD,
  seedIntegrationUser,
  startIntegrationDatabase,
  stopIntegrationDatabase,
  TEST_AUTH_CONFIG,
} = require("../../test/integration-database");

function cookiePath(cookie) {
  const pathAttribute = cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("Path="));
  return pathAttribute?.slice("Path=".length);
}

function sessionHeaders(response) {
  const cookies = response.headers["set-cookie"].map(
    (cookie) => cookie.split(";")[0],
  );
  const csrfToken = cookies
    .find((cookie) => cookie.startsWith("devtrack.csrf="))
    .split("=")[1];

  return {
    Cookie: cookies.join("; "),
    "X-CSRF-Token": csrfToken,
  };
}

async function createSessionForUser(user, sessionOverrides = {}) {
  const csrfToken = randomBytes(32).toString("hex");
  const session = await AuthSession.create({
    userId: user._id,
    expiresAt: new Date(
      Date.now() + TEST_AUTH_CONFIG.JWT_ACCESS_TOKEN_TTL * 1000,
    ),
    csrfTokenHash: createHash("sha256").update(csrfToken).digest("hex"),
    ...sessionOverrides,
  });

  return { csrfToken, session };
}

function signAccessToken(
  payload,
  signOptions = {},
  secret = TEST_AUTH_CONFIG.JWT_SECRET,
) {
  return jwt.sign(payload, secret, {
    algorithm: "HS256",
    audience: TEST_AUTH_CONFIG.JWT_AUDIENCE,
    expiresIn: TEST_AUTH_CONFIG.JWT_ACCESS_TOKEN_TTL,
    issuer: TEST_AUTH_CONFIG.JWT_ISSUER,
    ...signOptions,
  });
}

describe("Authentication API integration", () => {
  beforeAll(async () => {
    await startIntegrationDatabase();
  }, 120000);

  beforeEach(async () => {
    await clearIntegrationDatabase();
  });

  afterAll(async () => {
    await stopIntegrationDatabase();
  });

  it("registers users with normalized email and never returns password hashes", async () => {
    const response = await request(app).post("/api/v1/auth/register").send({
      name: " Test User ",
      email: " TEST@example.test ",
      password: INTEGRATION_TEST_PASSWORD,
    });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      name: "Test User",
      email: "test@example.test",
      avatarUrl: null,
    });
    expect(Object.keys(response.body.data).sort()).toEqual([
      "avatarUrl",
      "createdAt",
      "email",
      "id",
      "name",
      "updatedAt",
    ]);
    expect(response.body.data).not.toHaveProperty("passwordHash");
    const storedUser = await User.findOne({
      email: "test@example.test",
    }).select("+passwordHash");
    expect(storedUser.passwordHash).not.toBe(INTEGRATION_TEST_PASSWORD);
    await expect(
      bcrypt.compare(INTEGRATION_TEST_PASSWORD, storedUser.passwordHash),
    ).resolves.toBe(true);
  });

  it("rejects weak passwords and unexpected registration fields", async () => {
    const weakPassword = await request(app)
      .post("/api/v1/auth/register")
      .send({ name: "User", email: "user@example.test", password: "short" });
    const extraField = await request(app).post("/api/v1/auth/register").send({
      name: "User",
      email: "user@example.test",
      password: INTEGRATION_TEST_PASSWORD,
      status: "active",
    });

    expect(weakPassword.status).toBe(400);
    expect(weakPassword.body.error.code).toBe("VALIDATION_ERROR");
    expect(extraField.status).toBe(400);
    expect(extraField.body.error.code).toBe("VALIDATION_ERROR");
    await expect(User.countDocuments()).resolves.toBe(0);
  });

  it("creates an HttpOnly access cookie and a readable CSRF cookie on login", async () => {
    const user = await seedIntegrationUser();
    const response = await request(app).post("/api/v1/auth/login").send({
      email: user.email.toUpperCase(),
      password: INTEGRATION_TEST_PASSWORD,
    });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: user._id.toString(),
      email: user.email,
    });
    expect(Object.keys(response.body.data).sort()).toEqual([
      "avatarUrl",
      "createdAt",
      "email",
      "id",
      "name",
      "updatedAt",
    ]);
    expect(response.body.data).not.toHaveProperty("status");
    expect(JSON.stringify(response.body)).not.toContain("passwordHash");
    expect(JSON.stringify(response.body)).not.toContain("devtrack.access");
    expect(response.headers["set-cookie"]).toEqual(
      expect.arrayContaining([
        expect.stringContaining("devtrack.access="),
        expect.stringContaining("devtrack.csrf="),
      ]),
    );
    const setCookies = response.headers["set-cookie"];
    const accessCookie = setCookies.find((cookie) =>
      cookie.startsWith("devtrack.access="),
    );
    const csrfCookie = setCookies.find((cookie) =>
      cookie.startsWith("devtrack.csrf="),
    );

    expect(accessCookie).toContain("HttpOnly");
    expect(accessCookie).toContain("SameSite=Lax");
    expect(cookiePath(accessCookie)).toBe("/api/v1");
    expect(csrfCookie).toContain("SameSite=Lax");
    expect(cookiePath(csrfCookie)).toBe("/");
    expect(csrfCookie).not.toContain("HttpOnly");
    await expect(AuthSession.countDocuments()).resolves.toBe(1);
  });

  it("uses a generic login error for invalid credentials and inactive users", async () => {
    const user = await seedIntegrationUser();
    const invalidPassword = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: "incorrect" });

    await User.updateOne({ _id: user._id }, { status: "disabled" });
    const inactiveUser = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: INTEGRATION_TEST_PASSWORD });

    expect(invalidPassword.status).toBe(401);
    expect(invalidPassword.body.error.code).toBe("INVALID_CREDENTIALS");
    expect(inactiveUser.status).toBe(401);
    expect(inactiveUser.body.error.code).toBe("INVALID_CREDENTIALS");
  });

  it("requires a valid JWT, active session and active account for current-user access", async () => {
    const user = await seedIntegrationUser();
    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: INTEGRATION_TEST_PASSWORD });
    const headers = sessionHeaders(login);

    const currentUser = await request(app).get("/api/v1/auth/me").set(headers);
    expect(currentUser.status).toBe(200);
    expect(currentUser.body.data).toMatchObject({
      id: user._id.toString(),
      email: user.email,
    });
    expect(Object.keys(currentUser.body.data).sort()).toEqual([
      "avatarUrl",
      "createdAt",
      "email",
      "id",
      "name",
      "updatedAt",
    ]);

    await request(app).post("/api/v1/auth/logout").set(headers).expect(204);
    const revokedSession = await request(app)
      .get("/api/v1/auth/me")
      .set(headers);
    expect(revokedSession.status).toBe(401);
    expect(revokedSession.body.error.code).toBe("AUTHENTICATION_REQUIRED");
  });

  it("rejects malformed tokens and sessions belonging to disabled users", async () => {
    const user = await seedIntegrationUser();
    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: INTEGRATION_TEST_PASSWORD });
    const headers = sessionHeaders(login);
    const malformedToken = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", "devtrack.access=not-a-jwt");

    await User.updateOne({ _id: user._id }, { status: "disabled" });
    const disabledAccount = await request(app)
      .get("/api/v1/auth/me")
      .set(headers);

    expect(malformedToken.status).toBe(401);
    expect(disabledAccount.status).toBe(401);
  });

  it("requires a matching CSRF cookie and header before logout", async () => {
    const user = await seedIntegrationUser();
    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: INTEGRATION_TEST_PASSWORD });
    const headers = sessionHeaders(login);
    const missingCsrfHeader = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", headers.Cookie);

    expect(missingCsrfHeader.status).toBe(403);
    expect(missingCsrfHeader.body.error.code).toBe("CSRF_VALIDATION_FAILED");
    await expect(AuthSession.countDocuments({ revokedAt: null })).resolves.toBe(
      1,
    );
  });

  it("rejects development actor headers as an authentication fallback", async () => {
    const user = await seedIntegrationUser();
    const response = await request(app)
      .get("/api/v1/projects")
      .set("X-DevTrack-User-ID", user._id.toString());

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("AUTHENTICATION_REQUIRED");
  });

  it("rejects duplicate email registration including case variations", async () => {
    await request(app)
      .post("/api/v1/auth/register")
      .send({
        name: "First User",
        email: "duplicate@example.test",
        password: INTEGRATION_TEST_PASSWORD,
      })
      .expect(201);

    const duplicateSameCase = await request(app)
      .post("/api/v1/auth/register")
      .send({
        name: "Second User",
        email: "duplicate@example.test",
        password: INTEGRATION_TEST_PASSWORD,
      });
    const duplicateMixedCase = await request(app)
      .post("/api/v1/auth/register")
      .send({
        name: "Third User",
        email: "DUPLICATE@Example.Test",
        password: INTEGRATION_TEST_PASSWORD,
      });

    expect(duplicateSameCase.status).toBe(409);
    expect(duplicateSameCase.body.error.code).toBe("DUPLICATE_RESOURCE");
    expect(duplicateMixedCase.status).toBe(409);
    expect(duplicateMixedCase.body.error.code).toBe("DUPLICATE_RESOURCE");
    await expect(User.countDocuments()).resolves.toBe(1);
  });

  it("rejects passwords exceeding 72 UTF-8 bytes during registration", async () => {
    const multiBytePassword = `${"a".repeat(70)}€`;
    expect(multiBytePassword.length).toBe(71);
    expect(Buffer.byteLength(multiBytePassword, "utf8")).toBe(73);

    const response = await request(app).post("/api/v1/auth/register").send({
      name: "Byte Limit User",
      email: "bytes@example.test",
      password: multiBytePassword,
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    await expect(User.countDocuments()).resolves.toBe(0);
  });

  it("runs bcrypt comparison and returns INVALID_CREDENTIALS for unknown emails", async () => {
    const compareSpy = vi.spyOn(bcrypt, "compare");

    try {
      const response = await request(app).post("/api/v1/auth/login").send({
        email: "unknown@example.test",
        password: INTEGRATION_TEST_PASSWORD,
      });

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("INVALID_CREDENTIALS");
      expect(response.headers["set-cookie"]).toBeUndefined();
      expect(compareSpy).toHaveBeenCalledOnce();
      await expect(AuthSession.countDocuments()).resolves.toBe(0);
    } finally {
      compareSpy.mockRestore();
    }
  });

  it("handles legacy users without passwordHash safely and returns INVALID_CREDENTIALS", async () => {
    const legacyEmail = "legacy@example.test";
    await User.collection.insertOne({
      email: legacyEmail,
      name: "Legacy User",
      avatarUrl: null,
      status: "active",
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const response = await request(app).post("/api/v1/auth/login").send({
      email: legacyEmail,
      password: INTEGRATION_TEST_PASSWORD,
    });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("INVALID_CREDENTIALS");
    expect(response.headers["set-cookie"]).toBeUndefined();
    await expect(AuthSession.countDocuments()).resolves.toBe(0);
  });

  it("rejects expired, differently signed, wrong-issuer/audience, and unsupported-algorithm JWTs", async () => {
    const user = await seedIntegrationUser();
    const { session } = await createSessionForUser(user);
    const sid = session._id.toString();
    const subject = user._id.toString();

    const expiredToken = signAccessToken({ sid }, { subject, expiresIn: -10 });
    const wrongSignatureToken = signAccessToken(
      { sid },
      { subject },
      "a-completely-different-secret-that-is-over-32-chars",
    );
    const wrongIssuerToken = signAccessToken(
      { sid },
      { subject, issuer: "wrong-issuer" },
    );
    const wrongAudienceToken = signAccessToken(
      { sid },
      { subject, audience: "wrong-audience" },
    );
    const hs512Token = signAccessToken(
      { sid },
      { subject, algorithm: "HS512" },
    );
    const algNoneHeader = Buffer.from(
      JSON.stringify({ alg: "none", typ: "JWT" }),
    ).toString("base64url");
    const algNonePayload = Buffer.from(
      JSON.stringify({
        sid,
        sub: subject,
        iss: TEST_AUTH_CONFIG.JWT_ISSUER,
        aud: TEST_AUTH_CONFIG.JWT_AUDIENCE,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 900,
      }),
    ).toString("base64url");
    const algNoneToken = `${algNoneHeader}.${algNonePayload}.`;

    for (const token of [
      expiredToken,
      wrongSignatureToken,
      wrongIssuerToken,
      wrongAudienceToken,
      hs512Token,
      algNoneToken,
    ]) {
      const response = await request(app)
        .get("/api/v1/auth/me")
        .set("Cookie", `devtrack.access=${token}`);

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("AUTHENTICATION_REQUIRED");
    }
  });

  it("rejects JWTs missing sid or sub claims or containing non-24-hex ObjectIds", async () => {
    const user = await seedIntegrationUser();
    const { session } = await createSessionForUser(user);
    const sid = session._id.toString();
    const subject = user._id.toString();

    const missingSidToken = signAccessToken({}, { subject });
    const missingSubToken = signAccessToken({ sid });
    const twelveCharSubToken = signAccessToken(
      { sid },
      { subject: "not-an-objec" },
    );
    const twelveCharSidToken = signAccessToken(
      { sid: "not-an-objec" },
      { subject },
    );

    for (const token of [
      missingSidToken,
      missingSubToken,
      twelveCharSubToken,
      twelveCharSidToken,
    ]) {
      const response = await request(app)
        .get("/api/v1/auth/me")
        .set("Cookie", `devtrack.access=${token}`);

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe("AUTHENTICATION_REQUIRED");
    }
  });

  it("rejects expired or revoked AuthSessions and updates lastUsedAt on valid requests", async () => {
    const user = await seedIntegrationUser();
    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: INTEGRATION_TEST_PASSWORD });
    const headers = sessionHeaders(login);

    const initialSession = await AuthSession.findOne({ userId: user._id });
    expect(initialSession.lastUsedAt).toBeNull();

    await request(app).get("/api/v1/auth/me").set(headers).expect(200);

    const usedSession = await AuthSession.findById(initialSession._id);
    expect(usedSession.lastUsedAt).toBeInstanceOf(Date);

    await AuthSession.updateOne(
      { _id: initialSession._id },
      { $set: { expiresAt: new Date(Date.now() - 1000) } },
    );
    const expiredSessionResponse = await request(app)
      .get("/api/v1/auth/me")
      .set(headers);
    expect(expiredSessionResponse.status).toBe(401);
    expect(expiredSessionResponse.body.error.code).toBe(
      "AUTHENTICATION_REQUIRED",
    );

    const { session: revokedSession } = await createSessionForUser(user, {
      revokedAt: new Date(),
    });
    const revokedToken = signAccessToken(
      { sid: revokedSession._id.toString() },
      { subject: user._id.toString() },
    );
    const revokedSessionResponse = await request(app)
      .get("/api/v1/auth/me")
      .set("Cookie", `devtrack.access=${revokedToken}`);
    expect(revokedSessionResponse.status).toBe(401);
    expect(revokedSessionResponse.body.error.code).toBe(
      "AUTHENTICATION_REQUIRED",
    );
  });

  it("rejects CSRF mismatches and forged CSRF cookie/header pairs without updating lastUsedAt", async () => {
    const user = await seedIntegrationUser();
    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: INTEGRATION_TEST_PASSWORD });
    const headers = sessionHeaders(login);
    const accessCookie = headers.Cookie.split("; ").find((cookie) =>
      cookie.startsWith("devtrack.access="),
    );
    const forgedToken = "f".repeat(64);

    const mismatch = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", headers.Cookie)
      .set("X-CSRF-Token", forgedToken);
    const forgedPair = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", `${accessCookie}; devtrack.csrf=${forgedToken}`)
      .set("X-CSRF-Token", forgedToken);

    expect(mismatch.status).toBe(403);
    expect(mismatch.body.error.code).toBe("CSRF_VALIDATION_FAILED");
    expect(forgedPair.status).toBe(403);
    expect(forgedPair.body.error.code).toBe("CSRF_VALIDATION_FAILED");

    const session = await AuthSession.findOne({ userId: user._id });
    expect(session.revokedAt).toBeNull();
    expect(session.lastUsedAt).toBeNull();
  });

  it("enforces CSRF protection on project mutation routes", async () => {
    const owner = await seedIntegrationUser();
    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: owner.email, password: INTEGRATION_TEST_PASSWORD });
    const headers = sessionHeaders(login);
    const project = await Project.create({
      name: "CSRF Protected",
      key: "CSRF",
      owner: owner._id,
    });
    await ProjectMember.create({
      projectId: project._id,
      userId: owner._id,
      role: "owner",
    });

    const postNoCsrf = await request(app)
      .post("/api/v1/projects")
      .set("Cookie", headers.Cookie)
      .send({ name: "Blocked", key: "BLK" });
    const patchMismatchCsrf = await request(app)
      .patch(`/api/v1/projects/${project._id}`)
      .set("Cookie", headers.Cookie)
      .set("X-CSRF-Token", "0".repeat(64))
      .send({ name: "Blocked Update" });
    const deleteNoCsrf = await request(app)
      .delete(`/api/v1/projects/${project._id}`)
      .set("Cookie", headers.Cookie);

    expect(postNoCsrf.status).toBe(403);
    expect(postNoCsrf.body.error.code).toBe("CSRF_VALIDATION_FAILED");
    expect(patchMismatchCsrf.status).toBe(403);
    expect(patchMismatchCsrf.body.error.code).toBe("CSRF_VALIDATION_FAILED");
    expect(deleteNoCsrf.status).toBe(403);
    expect(deleteNoCsrf.body.error.code).toBe("CSRF_VALIDATION_FAILED");

    await request(app)
      .patch(`/api/v1/projects/${project._id}`)
      .set(headers)
      .send({ name: "Allowed Update" })
      .expect(200);
  });

  it("creates a project with the login cookies a browser sends from /projects/create", async () => {
    const owner = await seedIntegrationUser();
    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: owner.email, password: INTEGRATION_TEST_PASSWORD });
    const cookies = login.headers["set-cookie"];
    const accessCookie = cookies
      .find((cookie) => cookie.startsWith("devtrack.access="))
      .split(";")[0];
    const csrfCookie = cookies.find(
      (cookie) =>
        cookie.startsWith("devtrack.csrf=") && cookiePath(cookie) === "/",
    );
    expect(csrfCookie).toBeDefined();
    const csrfToken = csrfCookie.split(";")[0].slice("devtrack.csrf=".length);

    const response = await request(app)
      .post("/api/v1/projects")
      .set("Cookie", `${accessCookie}; ${csrfCookie}`)
      .set("X-CSRF-Token", csrfToken)
      .send({ name: "Browser Flow", key: "BRWFLOW" });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      name: "Browser Flow",
      key: "BRWFLOW",
    });
  });

  it("sets and clears Secure cookies when NODE_ENV is production", async () => {
    const user = await seedIntegrationUser();
    const previousConfig = app.locals.config;
    app.locals.config = { ...TEST_AUTH_CONFIG, NODE_ENV: "production" };

    try {
      const login = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: user.email, password: INTEGRATION_TEST_PASSWORD });

      expect(login.status).toBe(200);
      const loginCookies = login.headers["set-cookie"];
      expect(loginCookies).toHaveLength(2);
      const accessCookie = loginCookies.find((cookie) =>
        cookie.startsWith("devtrack.access="),
      );
      const csrfCookie = loginCookies.find((cookie) =>
        cookie.startsWith("devtrack.csrf="),
      );
      for (const cookie of [accessCookie, csrfCookie]) {
        expect(cookie).toContain("Secure");
        expect(cookie).toContain("SameSite=None");
      }
      expect(cookiePath(accessCookie)).toBe("/api/v1");
      expect(cookiePath(csrfCookie)).toBe("/");

      const logout = await request(app)
        .post("/api/v1/auth/logout")
        .set(sessionHeaders(login));

      expect(logout.status).toBe(204);
      const logoutCookies = logout.headers["set-cookie"];
      expect(logoutCookies).toHaveLength(2);
      const clearedAccessCookie = logoutCookies.find((cookie) =>
        cookie.startsWith("devtrack.access="),
      );
      const clearedCsrfCookie = logoutCookies.find((cookie) =>
        cookie.startsWith("devtrack.csrf="),
      );
      for (const cookie of [clearedAccessCookie, clearedCsrfCookie]) {
        expect(cookie).toContain("Secure");
        expect(cookie).toContain("SameSite=None");
        expect(cookie).toMatch(/Max-Age=0|Expires=Thu, 01 Jan 1970/);
      }
      expect(cookiePath(clearedAccessCookie)).toBe("/api/v1");
      expect(cookiePath(clearedCsrfCookie)).toBe("/");
    } finally {
      app.locals.config = previousConfig;
    }
  });

  it("does not set Secure on cookies when NODE_ENV is not production", async () => {
    const user = await seedIntegrationUser();
    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: INTEGRATION_TEST_PASSWORD });

    expect(login.status).toBe(200);
    const loginCookies = login.headers["set-cookie"];
    expect(loginCookies).toHaveLength(2);
    const accessCookie = loginCookies.find((cookie) =>
      cookie.startsWith("devtrack.access="),
    );
    const csrfCookie = loginCookies.find((cookie) =>
      cookie.startsWith("devtrack.csrf="),
    );

    expect(accessCookie).toContain("HttpOnly");
    expect(accessCookie).toContain("SameSite=Lax");
    expect(cookiePath(accessCookie)).toBe("/api/v1");
    expect(csrfCookie).toContain("SameSite=Lax");
    expect(cookiePath(csrfCookie)).toBe("/");
    expect(csrfCookie).not.toContain("HttpOnly");
    for (const cookie of [accessCookie, csrfCookie]) {
      expect(cookie).not.toContain("Secure");
    }

    const logout = await request(app)
      .post("/api/v1/auth/logout")
      .set(sessionHeaders(login));

    expect(logout.status).toBe(204);
    const logoutCookies = logout.headers["set-cookie"];
    expect(logoutCookies).toHaveLength(2);
    const clearedAccessCookie = logoutCookies.find((cookie) =>
      cookie.startsWith("devtrack.access="),
    );
    const clearedCsrfCookie = logoutCookies.find((cookie) =>
      cookie.startsWith("devtrack.csrf="),
    );
    expect(cookiePath(clearedAccessCookie)).toBe("/api/v1");
    expect(cookiePath(clearedCsrfCookie)).toBe("/");
    for (const cookie of [clearedAccessCookie, clearedCsrfCookie]) {
      expect(cookie).not.toContain("Secure");
      expect(cookie).toMatch(/Max-Age=0|Expires=Thu, 01 Jan 1970/);
    }
  });

  it("enforces CORS allowlist/denylist and sets Helmet security headers", async () => {
    const allowedOrigin = TEST_AUTH_CONFIG.FRONTEND_ORIGINS[0];

    const allowedResponse = await request(app)
      .get("/api/health")
      .set("Origin", allowedOrigin);
    const deniedResponse = await request(app)
      .get("/api/health")
      .set("Origin", "https://evil.example");

    expect(allowedResponse.status).toBe(200);
    expect(allowedResponse.headers["access-control-allow-origin"]).toBe(
      allowedOrigin,
    );
    expect(allowedResponse.headers["access-control-allow-credentials"]).toBe(
      "true",
    );
    expect(allowedResponse.headers["x-content-type-options"]).toBe("nosniff");
    expect(allowedResponse.headers["x-frame-options"]).toBe("SAMEORIGIN");

    expect(deniedResponse.status).toBe(200);
    expect(
      deniedResponse.headers["access-control-allow-origin"],
    ).toBeUndefined();
    expect(
      deniedResponse.headers["access-control-allow-credentials"],
    ).toBeUndefined();
  });

  it("surfaces logout database failures without clearing cookies", async () => {
    const user = await seedIntegrationUser();
    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: INTEGRATION_TEST_PASSWORD });
    const headers = sessionHeaders(login);

    const updateOneSpy = vi
      .spyOn(AuthSession, "updateOne")
      .mockResolvedValueOnce({ matchedCount: 1 })
      .mockRejectedValueOnce(new Error("Simulated session revocation failure"));

    try {
      const response = await request(app)
        .post("/api/v1/auth/logout")
        .set(headers);

      expect(response.status).toBe(500);
      expect(response.body.error.code).toBe("INTERNAL_SERVER_ERROR");
      expect(response.headers["set-cookie"]).toBeUndefined();
    } finally {
      updateOneSpy.mockRestore();
    }

    const session = await AuthSession.findOne({ userId: user._id });
    expect(session.revokedAt).toBeNull();
  });

  it("validates unexpected query or body parameters on /me and /logout", async () => {
    const user = await seedIntegrationUser();
    const login = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: INTEGRATION_TEST_PASSWORD });
    const headers = sessionHeaders(login);

    const meUnexpectedQuery = await request(app)
      .get("/api/v1/auth/me?unexpected=1")
      .set(headers);
    const logoutUnexpectedBody = await request(app)
      .post("/api/v1/auth/logout")
      .set(headers)
      .send({ unexpected: true });

    expect(meUnexpectedQuery.status).toBe(400);
    expect(meUnexpectedQuery.body.error.code).toBe("VALIDATION_ERROR");
    expect(logoutUnexpectedBody.status).toBe(400);
    expect(logoutUnexpectedBody.body.error.code).toBe("VALIDATION_ERROR");
  });
});

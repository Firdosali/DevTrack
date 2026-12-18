const request = require("supertest");
const app = require("../../app");
const { AuthSession, User } = require("../../models");
const {
  authenticateIntegrationUser,
  clearIntegrationDatabase,
  seedIntegrationUser,
  startIntegrationDatabase,
  stopIntegrationDatabase,
} = require("../../test/integration-database");

describe("User profile API integration", () => {
  let user;
  let headers;

  beforeAll(async () => {
    await startIntegrationDatabase();
  }, 120000);

  beforeEach(async () => {
    await clearIntegrationDatabase();
    user = await seedIntegrationUser({
      name: "Profile User",
      avatarUrl: null,
    });
    headers = await authenticateIntegrationUser(user);
  });

  afterAll(async () => {
    await stopIntegrationDatabase();
  });

  it("retrieves the authenticated user's public profile without sensitive fields", async () => {
    const response = await request(app).get("/api/v1/users/me").set(headers);

    expect(response.status).toBe(200);
    expect(Object.keys(response.body.data).sort()).toEqual([
      "avatarUrl",
      "createdAt",
      "email",
      "id",
      "name",
      "status",
      "updatedAt",
    ]);
    expect(response.body.data).toMatchObject({
      id: user._id.toString(),
      email: user.email,
      name: "Profile User",
      avatarUrl: null,
      status: "active",
    });
    expect(JSON.stringify(response.body)).not.toContain("passwordHash");
    expect(JSON.stringify(response.body)).not.toContain("csrfTokenHash");
    expect(JSON.stringify(response.body)).not.toContain("devtrack.access");
    expect(JSON.stringify(response.body)).not.toContain("devtrack.csrf");
    expect(response.body.data).not.toHaveProperty("__v");
    expect(response.body.data).not.toHaveProperty("sessionId");
  });

  it("updates the user's name and trims whitespace", async () => {
    const response = await request(app)
      .patch("/api/v1/users/me")
      .set(headers)
      .send({ name: "  Updated Profile Name  " });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: user._id.toString(),
      email: user.email,
      name: "Updated Profile Name",
      avatarUrl: null,
      status: "active",
    });
    expect(response.body.data).not.toHaveProperty("passwordHash");
    await expect(User.findById(user._id).lean()).resolves.toMatchObject({
      name: "Updated Profile Name",
    });
  });

  it("updates and clears the user's avatarUrl", async () => {
    const httpsAvatar = await request(app)
      .patch("/api/v1/users/me")
      .set(headers)
      .send({ avatarUrl: " https://cdn.example.test/avatars/user.png " });

    expect(httpsAvatar.status).toBe(200);
    expect(httpsAvatar.body.data.avatarUrl).toBe(
      "https://cdn.example.test/avatars/user.png",
    );
    await expect(User.findById(user._id).lean()).resolves.toMatchObject({
      avatarUrl: "https://cdn.example.test/avatars/user.png",
    });

    const clearedAvatar = await request(app)
      .patch("/api/v1/users/me")
      .set(headers)
      .send({ avatarUrl: null });

    expect(clearedAvatar.status).toBe(200);
    expect(clearedAvatar.body.data.avatarUrl).toBeNull();
    await expect(User.findById(user._id).lean()).resolves.toMatchObject({
      avatarUrl: null,
    });
  });

  it("rejects unauthenticated access and missing CSRF tokens", async () => {
    const unauthenticatedGet = await request(app).get("/api/v1/users/me");
    const unauthenticatedPatch = await request(app)
      .patch("/api/v1/users/me")
      .send({ name: "No Auth" });
    const devHeaderFallback = await request(app)
      .get("/api/v1/users/me")
      .set("X-DevTrack-User-ID", user._id.toString());
    const missingCsrf = await request(app)
      .patch("/api/v1/users/me")
      .set("Cookie", headers.Cookie)
      .send({ name: "Missing CSRF" });

    expect(unauthenticatedGet.status).toBe(401);
    expect(unauthenticatedGet.body.error.code).toBe("AUTHENTICATION_REQUIRED");
    expect(unauthenticatedPatch.status).toBe(401);
    expect(unauthenticatedPatch.body.error.code).toBe(
      "AUTHENTICATION_REQUIRED",
    );
    expect(devHeaderFallback.status).toBe(401);
    expect(devHeaderFallback.body.error.code).toBe("AUTHENTICATION_REQUIRED");
    expect(missingCsrf.status).toBe(403);
    expect(missingCsrf.body.error.code).toBe("CSRF_VALIDATION_FAILED");
  });

  it("rejects invalid avatar URLs", async () => {
    const invalidUrls = [
      "not-a-url",
      "javascript:alert(1)",
      "data:text/plain,avatar",
      "ftp://example.test/avatar.png",
      "",
      12345,
    ];

    for (const avatarUrl of invalidUrls) {
      const response = await request(app)
        .patch("/api/v1/users/me")
        .set(headers)
        .send({ avatarUrl });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
    }

    await expect(User.findById(user._id).lean()).resolves.toMatchObject({
      avatarUrl: null,
    });
  });

  it("rejects empty or whitespace-only profile updates", async () => {
    const emptyBody = await request(app)
      .patch("/api/v1/users/me")
      .set(headers)
      .send({});
    const missingBody = await request(app)
      .patch("/api/v1/users/me")
      .set(headers);
    const blankName = await request(app)
      .patch("/api/v1/users/me")
      .set(headers)
      .send({ name: "   " });

    expect(emptyBody.status).toBe(400);
    expect(emptyBody.body.error.code).toBe("VALIDATION_ERROR");
    expect(missingBody.status).toBe(400);
    expect(missingBody.body.error.code).toBe("VALIDATION_ERROR");
    expect(blankName.status).toBe(400);
    expect(blankName.body.error.code).toBe("VALIDATION_ERROR");
    await expect(User.findById(user._id).lean()).resolves.toMatchObject({
      name: "Profile User",
    });
  });

  it("rejects unexpected fields and unexpected query parameters", async () => {
    const unexpectedQuery = await request(app)
      .get("/api/v1/users/me?unexpected=1")
      .set(headers);
    const unexpectedBody = await request(app)
      .patch("/api/v1/users/me")
      .set(headers)
      .send({ name: "Still Rejected", extraField: "not-allowed" });

    expect(unexpectedQuery.status).toBe(400);
    expect(unexpectedQuery.body.error.code).toBe("VALIDATION_ERROR");
    expect(unexpectedBody.status).toBe(400);
    expect(unexpectedBody.body.error.code).toBe("VALIDATION_ERROR");
    await expect(User.findById(user._id).lean()).resolves.toMatchObject({
      name: "Profile User",
    });
  });

  it("rejects attempts to modify email, passwordHash, status, or role", async () => {
    const originalUser = await User.findById(user._id)
      .select("+passwordHash")
      .lean();

    for (const payload of [
      { email: "new-email@example.test" },
      { passwordHash: "tampered-hash" },
      { status: "disabled" },
      { role: "admin" },
      { name: "Valid Name", status: "disabled" },
    ]) {
      const response = await request(app)
        .patch("/api/v1/users/me")
        .set(headers)
        .send(payload);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
    }

    const unchangedUser = await User.findById(user._id)
      .select("+passwordHash")
      .lean();
    expect(unchangedUser.email).toBe(originalUser.email);
    expect(unchangedUser.passwordHash).toBe(originalUser.passwordHash);
    expect(unchangedUser.status).toBe("active");
    expect(unchangedUser.name).toBe("Profile User");
    expect(unchangedUser).not.toHaveProperty("role");
  });

  it("rejects deleted or disabled user accounts and revoked sessions", async () => {
    await User.deleteOne({ _id: user._id });

    const deletedGet = await request(app).get("/api/v1/users/me").set(headers);
    const deletedPatch = await request(app)
      .patch("/api/v1/users/me")
      .set(headers)
      .send({ name: "Ghost" });

    expect(deletedGet.status).toBe(401);
    expect(deletedGet.body.error.code).toBe("AUTHENTICATION_REQUIRED");
    expect(deletedPatch.status).toBe(401);
    expect(deletedPatch.body.error.code).toBe("AUTHENTICATION_REQUIRED");

    const anotherUser = await seedIntegrationUser();
    const anotherHeaders = await authenticateIntegrationUser(anotherUser);
    await AuthSession.updateMany(
      { userId: anotherUser._id },
      { $set: { revokedAt: new Date() } },
    );

    const revokedGet = await request(app)
      .get("/api/v1/users/me")
      .set(anotherHeaders);
    expect(revokedGet.status).toBe(401);
    expect(revokedGet.body.error.code).toBe("AUTHENTICATION_REQUIRED");
  });
});

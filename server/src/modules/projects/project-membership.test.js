const mongoose = require("mongoose");
const request = require("supertest");
const express = require("express");
const { errorHandler } = require("../../middleware/error-handler");
const createDevelopmentActorHeaderMiddleware = require("../../middleware/development-actor-header");
const { ProjectMember, User } = require("../../models");
const { requireProjectPermission } = require("./project-membership.service");
const { PROJECT_PERMISSION_ROLES, PROJECT_ROLES } = require("./project.roles");

describe("development actor header", () => {
  function createApp(nodeEnv) {
    const app = express();
    app.get(
      "/test",
      createDevelopmentActorHeaderMiddleware({ nodeEnv }),
      (req, res) =>
        res.json({ developmentActorUserId: req.developmentActorUserId }),
    );
    app.use(errorHandler);
    return app;
  }

  it.each(["development", "test"])(
    "accepts a valid user id only in %s",
    async (nodeEnv) => {
      const userId = new mongoose.Types.ObjectId().toString();
      const response = await request(createApp(nodeEnv))
        .get("/test")
        .set("X-DevTrack-User-ID", userId);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ developmentActorUserId: userId });
    },
  );

  it.each(["production", "staging", null])(
    "rejects the header when the environment is %s",
    async (nodeEnv) => {
      const response = await request(createApp(nodeEnv))
        .get("/test")
        .set("X-DevTrack-User-ID", new mongoose.Types.ObjectId().toString());

      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe("DEVELOPMENT_ACTOR_DISABLED");
    },
  );

  it("rejects missing and malformed identifiers in development", async () => {
    const app = createApp("development");
    const missing = await request(app).get("/test");
    const malformed = await request(app)
      .get("/test")
      .set("X-DevTrack-User-ID", "invalid");

    expect(missing.status).toBe(400);
    expect(missing.body.error.code).toBe("DEVELOPMENT_ACTOR_REQUIRED");
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe("INVALID_DEVELOPMENT_ACTOR");
  });
});

describe("project role permissions", () => {
  it("defines the approved role-to-permission matrix", () => {
    expect(PROJECT_PERMISSION_ROLES).toEqual({
      read: ["owner", "admin", "member", "viewer"],
      createIssue: ["owner", "admin", "member"],
      updateIssue: ["owner", "admin", "member"],
      deleteIssue: ["owner", "admin"],
      createComment: ["owner", "admin", "member"],
      update: ["owner", "admin"],
      manageMembers: ["owner", "admin"],
      archive: ["owner"],
      delete: ["owner"],
    });
    expect(Object.values(PROJECT_ROLES)).toEqual([
      "owner",
      "admin",
      "member",
      "viewer",
    ]);
  });

  it("returns membership for permitted active users", async () => {
    const projectId = new mongoose.Types.ObjectId().toString();
    const userId = new mongoose.Types.ObjectId().toString();
    const membership = { projectId, userId, role: "member" };
    const findOne = vi
      .spyOn(ProjectMember, "findOne")
      .mockResolvedValue(membership);
    const exists = vi.spyOn(User, "exists").mockResolvedValue({ _id: userId });

    await expect(
      requireProjectPermission({ projectId, userId, permission: "read" }),
    ).resolves.toBe(membership);

    expect(findOne).toHaveBeenCalledWith({ projectId, userId });
    expect(exists).toHaveBeenCalledWith({ _id: userId, status: "active" });

    findOne.mockRestore();
    exists.mockRestore();
  });

  it("denies missing membership, inactive users, and roles without permission", async () => {
    const projectId = new mongoose.Types.ObjectId().toString();
    const userId = new mongoose.Types.ObjectId().toString();
    const findOne = vi.spyOn(ProjectMember, "findOne");
    const exists = vi.spyOn(User, "exists");

    findOne.mockResolvedValueOnce(null);
    await expect(
      requireProjectPermission({ projectId, userId, permission: "read" }),
    ).rejects.toMatchObject({ code: "PROJECT_ACCESS_DENIED" });

    findOne.mockResolvedValueOnce({ role: "viewer" });
    exists.mockResolvedValueOnce(null);
    await expect(
      requireProjectPermission({ projectId, userId, permission: "read" }),
    ).rejects.toMatchObject({ code: "PROJECT_ACCESS_DENIED" });

    findOne.mockResolvedValueOnce({ role: "member" });
    exists.mockResolvedValueOnce({ _id: userId });
    await expect(
      requireProjectPermission({ projectId, userId, permission: "update" }),
    ).rejects.toMatchObject({ code: "PROJECT_PERMISSION_DENIED" });

    findOne.mockRestore();
    exists.mockRestore();
  });

  it("rejects invalid IDs and permission names", async () => {
    await expect(
      requireProjectPermission({
        projectId: "bad",
        userId: "bad",
        permission: "read",
      }),
    ).rejects.toMatchObject({ code: "INVALID_IDENTIFIER" });

    await expect(
      requireProjectPermission({
        projectId: new mongoose.Types.ObjectId().toString(),
        userId: new mongoose.Types.ObjectId().toString(),
        permission: "unknown",
      }),
    ).rejects.toThrow("Unknown project permission");
  });
});

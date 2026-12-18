const { createHash } = require("node:crypto");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const request = require("supertest");
const app = require("../../app");
const { AuthSession, User } = require("../../models");
const projectService = require("./project.service");

const actorUserId = new mongoose.Types.ObjectId().toString();
const projectId = new mongoose.Types.ObjectId().toString();
const sessionId = new mongoose.Types.ObjectId().toString();
const csrfToken = "a".repeat(64);
const TEST_CONFIG = {
  NODE_ENV: "test",
  JWT_SECRET: "project-route-test-secret-with-at-least-32-characters",
  JWT_ISSUER: "devtrack-route-test",
  JWT_AUDIENCE: "devtrack-route-test-client",
  JWT_ACCESS_TOKEN_TTL: 900,
  FRONTEND_ORIGINS: ["http://localhost:5173"],
};
const accessToken = jwt.sign({ sid: sessionId }, TEST_CONFIG.JWT_SECRET, {
  algorithm: "HS256",
  audience: TEST_CONFIG.JWT_AUDIENCE,
  expiresIn: TEST_CONFIG.JWT_ACCESS_TOKEN_TTL,
  issuer: TEST_CONFIG.JWT_ISSUER,
  subject: actorUserId,
});

function withAuth(requestBuilder, includeCsrf = false) {
  requestBuilder.set(
    "Cookie",
    `devtrack.access=${accessToken}; devtrack.csrf=${csrfToken}`,
  );
  if (includeCsrf) {
    requestBuilder.set("X-CSRF-Token", csrfToken);
  }
  return requestBuilder;
}

describe("Project routes", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    app.locals.config = TEST_CONFIG;
    vi.spyOn(AuthSession, "findOne").mockImplementation(() => ({
      select: vi.fn().mockResolvedValue({
        csrfTokenHash: createHash("sha256").update(csrfToken).digest("hex"),
      }),
    }));
    vi.spyOn(AuthSession, "updateOne").mockResolvedValue({ matchedCount: 1 });
    vi.spyOn(User, "exists").mockResolvedValue({ _id: actorUserId });
  });

  it("creates a project with validated fields", async () => {
    const project = { _id: projectId, key: "DEV" };
    const createProject = vi
      .spyOn(projectService, "createProject")
      .mockResolvedValue(project);

    const response = await withAuth(
      request(app).post("/api/v1/projects"),
      true,
    ).send({ name: "DevTrack", key: "dev", ignored: "discarded" });

    expect(response.status).toBe(400);
    expect(createProject).not.toHaveBeenCalled();
  });

  it("creates projects with normalized validated payloads", async () => {
    const project = { _id: projectId, key: "DEV" };
    const createProject = vi
      .spyOn(projectService, "createProject")
      .mockResolvedValue(project);

    const response = await withAuth(
      request(app).post("/api/v1/projects"),
      true,
    ).send({ name: "DevTrack", key: " dev " });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ data: project });
    expect(createProject).toHaveBeenCalledWith({
      actorUserId,
      input: { name: "DevTrack", key: "DEV" },
    });
  });

  it("lists projects with validated pagination and sorting", async () => {
    const result = {
      data: [{ _id: projectId }],
      pagination: { page: 2, limit: 5, total: 6, totalPages: 2 },
    };
    const listProjects = vi
      .spyOn(projectService, "listProjects")
      .mockResolvedValue(result);

    const response = await withAuth(
      request(app).get(
        "/api/v1/projects?page=2&limit=5&sortBy=name&sortOrder=asc",
      ),
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual(result);
    expect(listProjects).toHaveBeenCalledWith({
      actorUserId,
      query: { page: 2, limit: 5, sortBy: "name", sortOrder: "asc" },
    });
  });

  it("retrieves, updates, archives, and deletes projects", async () => {
    const getProject = vi
      .spyOn(projectService, "getProject")
      .mockResolvedValue({ _id: projectId });
    const updateProject = vi
      .spyOn(projectService, "updateProject")
      .mockResolvedValue({ _id: projectId, name: "Updated" });
    const archiveProject = vi
      .spyOn(projectService, "archiveProject")
      .mockResolvedValue({ _id: projectId, status: "archived" });
    const deleteProject = vi
      .spyOn(projectService, "deleteProject")
      .mockResolvedValue(undefined);

    const detailResponse = await withAuth(
      request(app).get(`/api/v1/projects/${projectId}`),
    );
    const updateResponse = await withAuth(
      request(app).patch(`/api/v1/projects/${projectId}`),
      true,
    ).send({ name: "Updated" });
    const archiveResponse = await withAuth(
      request(app).post(`/api/v1/projects/${projectId}/archive`),
      true,
    );
    const deleteResponse = await withAuth(
      request(app).delete(`/api/v1/projects/${projectId}`),
      true,
    );

    expect(detailResponse.status).toBe(200);
    expect(updateResponse.status).toBe(200);
    expect(archiveResponse.status).toBe(200);
    expect(deleteResponse.status).toBe(204);
    expect(getProject).toHaveBeenCalledWith({ actorUserId, projectId });
    expect(updateProject).toHaveBeenCalledWith({
      actorUserId,
      projectId,
      input: { name: "Updated" },
    });
    expect(archiveProject).toHaveBeenCalledWith({ actorUserId, projectId });
    expect(deleteProject).toHaveBeenCalledWith({ actorUserId, projectId });
  });

  it("rejects malformed ids and query operators before service calls", async () => {
    const getProject = vi.spyOn(projectService, "getProject");
    const listProjects = vi.spyOn(projectService, "listProjects");

    const idResponse = await withAuth(
      request(app).get("/api/v1/projects/not-an-id"),
    );
    const queryResponse = await withAuth(
      request(app).get("/api/v1/projects?filter[$ne]=null"),
    );

    expect(idResponse.status).toBe(400);
    expect(idResponse.body.error.code).toBe("VALIDATION_ERROR");
    expect(queryResponse.status).toBe(400);
    expect(queryResponse.body.error.code).toBe("VALIDATION_ERROR");
    expect(getProject).not.toHaveBeenCalled();
    expect(listProjects).not.toHaveBeenCalled();
  });

  it("does not accept the development actor header as authentication", async () => {
    const response = await request(app)
      .get("/api/v1/projects")
      .set("X-DevTrack-User-ID", actorUserId);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("AUTHENTICATION_REQUIRED");
  });
});

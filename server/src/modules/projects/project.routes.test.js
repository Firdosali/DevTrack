const mongoose = require("mongoose");
const request = require("supertest");
const app = require("../../app");
const projectService = require("./project.service");

const actorUserId = new mongoose.Types.ObjectId().toString();
const projectId = new mongoose.Types.ObjectId().toString();

describe("Project routes", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("creates a project with validated fields", async () => {
    const project = { _id: projectId, key: "DEV" };
    const createProject = vi
      .spyOn(projectService, "createProject")
      .mockResolvedValue(project);

    const response = await request(app)
      .post("/api/v1/projects")
      .set("X-DevTrack-User-ID", actorUserId)
      .send({ name: "DevTrack", key: "dev", ignored: "discarded" });

    expect(response.status).toBe(400);
    expect(createProject).not.toHaveBeenCalled();
  });

  it("creates projects with normalized validated payloads", async () => {
    const project = { _id: projectId, key: "DEV" };
    const createProject = vi
      .spyOn(projectService, "createProject")
      .mockResolvedValue(project);

    const response = await request(app)
      .post("/api/v1/projects")
      .set("X-DevTrack-User-ID", actorUserId)
      .send({ name: "DevTrack", key: " dev " });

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

    const response = await request(app)
      .get("/api/v1/projects?page=2&limit=5&sortBy=name&sortOrder=asc")
      .set("X-DevTrack-User-ID", actorUserId);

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

    const detailResponse = await request(app)
      .get(`/api/v1/projects/${projectId}`)
      .set("X-DevTrack-User-ID", actorUserId);
    const updateResponse = await request(app)
      .patch(`/api/v1/projects/${projectId}`)
      .set("X-DevTrack-User-ID", actorUserId)
      .send({ name: "Updated" });
    const archiveResponse = await request(app)
      .post(`/api/v1/projects/${projectId}/archive`)
      .set("X-DevTrack-User-ID", actorUserId);
    const deleteResponse = await request(app)
      .delete(`/api/v1/projects/${projectId}`)
      .set("X-DevTrack-User-ID", actorUserId);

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

    const idResponse = await request(app)
      .get("/api/v1/projects/not-an-id")
      .set("X-DevTrack-User-ID", actorUserId);
    const queryResponse = await request(app)
      .get("/api/v1/projects?filter[$ne]=null")
      .set("X-DevTrack-User-ID", actorUserId);

    expect(idResponse.status).toBe(400);
    expect(idResponse.body.error.code).toBe("VALIDATION_ERROR");
    expect(queryResponse.status).toBe(400);
    expect(queryResponse.body.error.code).toBe("VALIDATION_ERROR");
    expect(getProject).not.toHaveBeenCalled();
    expect(listProjects).not.toHaveBeenCalled();
  });

  it("requires the development actor header", async () => {
    const response = await request(app).get("/api/v1/projects");

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("DEVELOPMENT_ACTOR_REQUIRED");
  });
});

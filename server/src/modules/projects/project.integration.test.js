const crypto = require("node:crypto");
const mongoose = require("mongoose");
const request = require("supertest");
const app = require("../../app");
const { checkDatabaseHealth } = require("../../config/database");
const {
  ActivityEvent,
  Issue,
  IssueComment,
  Project,
  ProjectCounter,
  ProjectMember,
} = require("../../models");
const {
  authenticateIntegrationUser,
  clearIntegrationDatabase,
  seedIntegrationUser,
  startIntegrationDatabase,
  stopIntegrationDatabase,
  TEST_AUTH_CONFIG,
} = require("../../test/integration-database");

let owner;
const actorHeaders = new WeakMap();

function asActor(user) {
  return actorHeaders.get(user);
}

async function authorize(user) {
  actorHeaders.set(user, await authenticateIntegrationUser(user));
}

describe("Project API integration", () => {
  beforeAll(async () => {
    await startIntegrationDatabase();
  }, 120000);

  beforeEach(async () => {
    await clearIntegrationDatabase();
    app.locals.config = TEST_AUTH_CONFIG;
    owner = await seedIntegrationUser();
    await authorize(owner);
  });

  afterAll(async () => {
    await stopIntegrationDatabase();
  });

  it("reports a healthy database connection", async () => {
    await expect(checkDatabaseHealth()).resolves.toBe(true);

    const response = await request(app).get("/api/health/db");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: "ok",
      service: "devtrack-api",
      database: "connected",
    });
  });

  it("creates a project and its unique owner membership", async () => {
    const response = await request(app)
      .post("/api/v1/projects")
      .set(asActor(owner))
      .send({ name: "DevTrack", key: "dev", description: "Project tracking" });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      name: "DevTrack",
      key: "DEV",
      description: "Project tracking",
      owner: owner._id.toString(),
      status: "active",
    });

    const project = await Project.findById(response.body.data._id);
    const membership = await ProjectMember.findOne({
      projectId: project._id,
      userId: owner._id,
    });
    expect(membership.role).toBe("owner");

    await expect(
      ProjectMember.create({
        projectId: project._id,
        userId: owner._id,
        role: "admin",
      }),
    ).rejects.toMatchObject({ code: 11000 });
  });

  it("lists only the actor's projects with bounded pagination", async () => {
    await request(app)
      .post("/api/v1/projects")
      .set(asActor(owner))
      .send({ name: "First", key: "FIRST" })
      .expect(201);
    await request(app)
      .post("/api/v1/projects")
      .set(asActor(owner))
      .send({ name: "Second", key: "SECOND" })
      .expect(201);

    const response = await request(app)
      .get("/api/v1/projects?page=2&limit=1&sortBy=name&sortOrder=asc")
      .set(asActor(owner));

    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].name).toBe("Second");
    expect(response.body.pagination).toEqual({
      page: 2,
      limit: 1,
      total: 2,
      totalPages: 2,
    });
  });

  it("retrieves and updates project details for permitted members", async () => {
    const project = await Project.create({
      name: "Initial",
      key: "INITIAL",
      owner: owner._id,
    });
    await ProjectMember.create({
      projectId: project._id,
      userId: owner._id,
      role: "owner",
    });

    const detail = await request(app)
      .get(`/api/v1/projects/${project._id}`)
      .set(asActor(owner));
    const updated = await request(app)
      .patch(`/api/v1/projects/${project._id}`)
      .set(asActor(owner))
      .send({ name: "Updated" });

    expect(detail.status).toBe(200);
    expect(detail.body.data.name).toBe("Initial");
    expect(updated.status).toBe(200);
    expect(updated.body.data.name).toBe("Updated");
  });

  it("returns not-found for a missing project when the actor has a stale membership", async () => {
    const projectId = new mongoose.Types.ObjectId();
    await ProjectMember.create({
      projectId,
      userId: owner._id,
      role: "owner",
    });

    const missing = await request(app)
      .get(`/api/v1/projects/${projectId}`)
      .set(asActor(owner));

    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("PROJECT_NOT_FOUND");
  });

  it("returns 409 for duplicate project keys", async () => {
    await request(app)
      .post("/api/v1/projects")
      .set(asActor(owner))
      .send({ name: "One", key: "DUP" })
      .expect(201);
    const duplicate = await request(app)
      .post("/api/v1/projects")
      .set(asActor(owner))
      .send({ name: "Two", key: "DUP" });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("DUPLICATE_RESOURCE");
  });

  it("prevents viewers from updating projects", async () => {
    const viewer = await seedIntegrationUser({
      email: `viewer-${crypto.randomUUID()}@example.test`,
    });
    await authorize(viewer);
    const project = await Project.create({
      name: "Read Only",
      key: "READ",
      owner: owner._id,
    });
    await ProjectMember.create([
      { projectId: project._id, userId: owner._id, role: "owner" },
      { projectId: project._id, userId: viewer._id, role: "viewer" },
    ]);

    const response = await request(app)
      .patch(`/api/v1/projects/${project._id}`)
      .set(asActor(viewer))
      .send({ name: "Not Allowed" });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("PROJECT_PERMISSION_DENIED");
    await expect(Project.findById(project._id).lean()).resolves.toMatchObject({
      name: "Read Only",
    });
  });

  it("archives projects for owners and denies non-members access", async () => {
    const project = await Project.create({
      name: "Archive",
      key: "ARC",
      owner: owner._id,
    });
    await ProjectMember.create({
      projectId: project._id,
      userId: owner._id,
      role: "owner",
    });
    const outsider = await seedIntegrationUser();
    await authorize(outsider);

    const denied = await request(app)
      .get(`/api/v1/projects/${project._id}`)
      .set(asActor(outsider));
    const archived = await request(app)
      .post(`/api/v1/projects/${project._id}/archive`)
      .set(asActor(owner));

    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe("PROJECT_ACCESS_DENIED");
    expect(archived.status).toBe(200);
    expect(archived.body.data.status).toBe("archived");
  });

  it("permanently deletes a project and its memberships, issues, comments, activities, and counters transactionally", async () => {
    const project = await Project.create({
      name: "Delete",
      key: "DEL",
      owner: owner._id,
    });
    await ProjectMember.create({
      projectId: project._id,
      userId: owner._id,
      role: "owner",
    });

    const createdIssue = await request(app)
      .post(`/api/v1/projects/${project._id}/issues`)
      .set(asActor(owner))
      .send({ title: "Orphan check issue" })
      .expect(201);
    await request(app)
      .post(
        `/api/v1/projects/${project._id}/issues/${createdIssue.body.data.id}/comments`,
      )
      .set(asActor(owner))
      .send({ body: "Comment to clean up" })
      .expect(201);

    const otherProject = await request(app)
      .post("/api/v1/projects")
      .set(asActor(owner))
      .send({ name: "Keep", key: "KEEP" })
      .expect(201);
    await request(app)
      .post(`/api/v1/projects/${otherProject.body.data._id}/issues`)
      .set(asActor(owner))
      .send({ title: "Unrelated issue" })
      .expect(201);

    const response = await request(app)
      .delete(`/api/v1/projects/${project._id}`)
      .set(asActor(owner));

    expect(response.status).toBe(204);
    await expect(Project.exists({ _id: project._id })).resolves.toBeNull();
    await expect(
      ProjectMember.countDocuments({ projectId: project._id }),
    ).resolves.toBe(0);
    await expect(
      Issue.countDocuments({ projectId: project._id }),
    ).resolves.toBe(0);
    await expect(
      IssueComment.countDocuments({ projectId: project._id }),
    ).resolves.toBe(0);
    await expect(
      ActivityEvent.countDocuments({ projectId: project._id }),
    ).resolves.toBe(0);
    await expect(
      ProjectCounter.countDocuments({ projectId: project._id }),
    ).resolves.toBe(0);

    await expect(
      Issue.countDocuments({ projectId: otherProject.body.data._id }),
    ).resolves.toBe(1);
    await expect(
      ProjectCounter.countDocuments({ projectId: otherProject.body.data._id }),
    ).resolves.toBe(1);
  });

  it("rejects malformed identifiers and unsafe query parameters", async () => {
    const malformedId = await request(app)
      .get("/api/v1/projects/not-an-object-id")
      .set(asActor(owner));
    const unsafeQuery = await request(app)
      .get("/api/v1/projects?filter[$ne]=null")
      .set(asActor(owner));

    expect(malformedId.status).toBe(400);
    expect(malformedId.body.error.code).toBe("VALIDATION_ERROR");
    expect(unsafeQuery.status).toBe(400);
    expect(unsafeQuery.body.error.code).toBe("VALIDATION_ERROR");
  });
});

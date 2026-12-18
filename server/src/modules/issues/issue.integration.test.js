const mongoose = require("mongoose");
const request = require("supertest");
const app = require("../../app");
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
} = require("../../test/integration-database");

describe("Issue, comment, and activity API integration", () => {
  let owner;
  let admin;
  let member;
  let viewer;
  let outsider;
  let project;
  const actorHeaders = new WeakMap();

  function asActor(user) {
    return actorHeaders.get(user);
  }

  async function authorize(user) {
    actorHeaders.set(user, await authenticateIntegrationUser(user));
  }

  beforeAll(async () => {
    await startIntegrationDatabase();
  }, 120000);

  beforeEach(async () => {
    await clearIntegrationDatabase();
    owner = await seedIntegrationUser({ name: "Owner" });
    admin = await seedIntegrationUser({ name: "Admin" });
    member = await seedIntegrationUser({ name: "Member" });
    viewer = await seedIntegrationUser({ name: "Viewer" });
    outsider = await seedIntegrationUser({ name: "Outsider" });

    await Promise.all([
      authorize(owner),
      authorize(admin),
      authorize(member),
      authorize(viewer),
      authorize(outsider),
    ]);

    project = await Project.create({
      name: "Issue Tracker Project",
      key: "ISS",
      owner: owner._id,
    });
    await ProjectMember.create([
      { projectId: project._id, userId: owner._id, role: "owner" },
      { projectId: project._id, userId: admin._id, role: "admin" },
      { projectId: project._id, userId: member._id, role: "member" },
      { projectId: project._id, userId: viewer._id, role: "viewer" },
    ]);
  });

  afterAll(async () => {
    await stopIntegrationDatabase();
  });

  it("supports full issue CRUD, forces reporter to authenticated actor, and deletes related comments/activity", async () => {
    const dueDate = "2026-12-31T12:00:00.000Z";
    const created = await request(app)
      .post(`/api/v1/projects/${project._id}/issues`)
      .set(asActor(member))
      .send({
        title: "  Implement issue workflow  ",
        description: "  Track issues end-to-end  ",
        priority: "high",
        assignee: admin._id.toString(),
        labels: [" backend ", "phase3", "backend"],
        dueDate,
      });

    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      projectId: project._id.toString(),
      number: 1,
      title: "Implement issue workflow",
      description: "Track issues end-to-end",
      status: "open",
      priority: "high",
      labels: ["backend", "phase3"],
      dueDate,
      reporter: {
        id: member._id.toString(),
        email: member.email,
        name: "Member",
      },
      assignee: {
        id: admin._id.toString(),
        email: admin.email,
        name: "Admin",
      },
    });
    expect(JSON.stringify(created.body)).not.toContain("passwordHash");

    const issueId = created.body.data.id;

    const detail = await request(app)
      .get(`/api/v1/projects/${project._id}/issues/${issueId}`)
      .set(asActor(viewer));
    expect(detail.status).toBe(200);
    expect(detail.body.data.number).toBe(1);

    const updated = await request(app)
      .patch(`/api/v1/projects/${project._id}/issues/${issueId}`)
      .set(asActor(member))
      .send({
        status: "in_progress",
        priority: "urgent",
        assignee: null,
      });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({
      status: "in_progress",
      priority: "urgent",
      assignee: null,
    });

    await request(app)
      .post(`/api/v1/projects/${project._id}/issues/${issueId}/comments`)
      .set(asActor(member))
      .send({ body: "Working on this now" })
      .expect(201);

    // Member cannot delete issues
    const memberDelete = await request(app)
      .delete(`/api/v1/projects/${project._id}/issues/${issueId}`)
      .set(asActor(member));
    expect(memberDelete.status).toBe(403);
    expect(memberDelete.body.error.code).toBe("PROJECT_PERMISSION_DENIED");

    // Admin can delete issue and cleanup is transactional
    await request(app)
      .delete(`/api/v1/projects/${project._id}/issues/${issueId}`)
      .set(asActor(admin))
      .expect(204);

    await expect(Issue.exists({ _id: issueId })).resolves.toBeNull();
    await expect(IssueComment.countDocuments({ issueId })).resolves.toBe(0);
    await expect(ActivityEvent.countDocuments({ issueId })).resolves.toBe(0);
  });

  it("allocates unique sequential numbers per project under concurrent creation", async () => {
    const secondProject = await Project.create({
      name: "Second Project",
      key: "SEC",
      owner: owner._id,
    });
    await ProjectMember.create({
      projectId: secondProject._id,
      userId: owner._id,
      role: "owner",
    });

    const responses = await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        request(app)
          .post(`/api/v1/projects/${project._id}/issues`)
          .set(asActor(owner))
          .send({ title: `Concurrent issue ${index + 1}` }),
      ),
    );

    for (const response of responses) {
      expect(response.status).toBe(201);
    }

    const numbers = responses
      .map((response) => response.body.data.number)
      .sort((a, b) => a - b);
    expect(numbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);

    const secondProjectIssue = await request(app)
      .post(`/api/v1/projects/${secondProject._id}/issues`)
      .set(asActor(owner))
      .send({ title: "Independent counter" })
      .expect(201);
    expect(secondProjectIssue.body.data.number).toBe(1);

    await expect(
      ProjectCounter.findOne({ projectId: project._id }).lean(),
    ).resolves.toMatchObject({ seq: 8 });
  });

  it("rolls back issue creation and number allocation when activity persistence fails", async () => {
    const createActivity = vi
      .spyOn(ActivityEvent, "create")
      .mockRejectedValueOnce(new Error("activity persistence failed"));

    const response = await request(app)
      .post(`/api/v1/projects/${project._id}/issues`)
      .set(asActor(owner))
      .send({ title: "Must roll back" });

    createActivity.mockRestore();
    expect(response.status).toBe(500);
    await expect(
      Issue.countDocuments({ projectId: project._id }),
    ).resolves.toBe(0);
    await expect(
      ProjectCounter.findOne({ projectId: project._id }).lean(),
    ).resolves.toBeNull();
    await expect(
      ActivityEvent.countDocuments({ projectId: project._id }),
    ).resolves.toBe(0);
  });

  it("rolls back a meaningful issue update when activity persistence fails", async () => {
    const created = await request(app)
      .post(`/api/v1/projects/${project._id}/issues`)
      .set(asActor(owner))
      .send({ title: "Keep original" })
      .expect(201);
    const issueId = created.body.data.id;
    const createActivity = vi
      .spyOn(ActivityEvent, "create")
      .mockRejectedValueOnce(new Error("activity persistence failed"));

    const response = await request(app)
      .patch(`/api/v1/projects/${project._id}/issues/${issueId}`)
      .set(asActor(owner))
      .send({ status: "resolved", title: "Do not persist" });

    createActivity.mockRestore();
    expect(response.status).toBe(500);
    await expect(Issue.findById(issueId).lean()).resolves.toMatchObject({
      title: "Keep original",
      status: "open",
    });
    await expect(
      ActivityEvent.countDocuments({ projectId: project._id, issueId }),
    ).resolves.toBe(1);
  });

  it("rolls back comment creation when activity persistence fails", async () => {
    const created = await request(app)
      .post(`/api/v1/projects/${project._id}/issues`)
      .set(asActor(owner))
      .send({ title: "Comment rollback" })
      .expect(201);
    const issueId = created.body.data.id;
    const createActivity = vi
      .spyOn(ActivityEvent, "create")
      .mockRejectedValueOnce(new Error("activity persistence failed"));

    const response = await request(app)
      .post(`/api/v1/projects/${project._id}/issues/${issueId}/comments`)
      .set(asActor(owner))
      .send({ body: "Must roll back" });

    createActivity.mockRestore();
    expect(response.status).toBe(500);
    await expect(
      IssueComment.countDocuments({ projectId: project._id, issueId }),
    ).resolves.toBe(0);
    await expect(
      ActivityEvent.countDocuments({ projectId: project._id, issueId }),
    ).resolves.toBe(1);
  });

  it("enforces role permissions across viewer, member, admin, owner, and outsider", async () => {
    const created = await request(app)
      .post(`/api/v1/projects/${project._id}/issues`)
      .set(asActor(owner))
      .send({ title: "Role test issue" })
      .expect(201);
    const issueId = created.body.data.id;

    // Viewer can read issues, comments, and activity
    await request(app)
      .get(`/api/v1/projects/${project._id}/issues`)
      .set(asActor(viewer))
      .expect(200);
    await request(app)
      .get(`/api/v1/projects/${project._id}/issues/${issueId}/comments`)
      .set(asActor(viewer))
      .expect(200);
    await request(app)
      .get(`/api/v1/projects/${project._id}/issues/${issueId}/activity`)
      .set(asActor(viewer))
      .expect(200);

    // Viewer cannot create, update, delete, or comment
    const viewerCreate = await request(app)
      .post(`/api/v1/projects/${project._id}/issues`)
      .set(asActor(viewer))
      .send({ title: "Blocked" });
    const viewerUpdate = await request(app)
      .patch(`/api/v1/projects/${project._id}/issues/${issueId}`)
      .set(asActor(viewer))
      .send({ title: "Blocked" });
    const viewerDelete = await request(app)
      .delete(`/api/v1/projects/${project._id}/issues/${issueId}`)
      .set(asActor(viewer));
    const viewerComment = await request(app)
      .post(`/api/v1/projects/${project._id}/issues/${issueId}/comments`)
      .set(asActor(viewer))
      .send({ body: "Blocked" });

    expect(viewerCreate.status).toBe(403);
    expect(viewerCreate.body.error.code).toBe("PROJECT_PERMISSION_DENIED");
    expect(viewerUpdate.status).toBe(403);
    expect(viewerUpdate.body.error.code).toBe("PROJECT_PERMISSION_DENIED");
    expect(viewerDelete.status).toBe(403);
    expect(viewerDelete.body.error.code).toBe("PROJECT_PERMISSION_DENIED");
    expect(viewerComment.status).toBe(403);
    expect(viewerComment.body.error.code).toBe("PROJECT_PERMISSION_DENIED");

    // Outsider cannot read or mutate
    const outsiderRead = await request(app)
      .get(`/api/v1/projects/${project._id}/issues`)
      .set(asActor(outsider));
    expect(outsiderRead.status).toBe(403);
    expect(outsiderRead.body.error.code).toBe("PROJECT_ACCESS_DENIED");
  });

  it("rejects invalid assignees (outsiders, viewers, disabled, and missing users)", async () => {
    const disabledMember = await seedIntegrationUser({ status: "disabled" });
    await ProjectMember.create({
      projectId: project._id,
      userId: disabledMember._id,
      role: "member",
    });

    const missingUserId = new mongoose.Types.ObjectId().toString();
    for (const invalidAssignee of [
      outsider._id.toString(),
      viewer._id.toString(),
      disabledMember._id.toString(),
      missingUserId,
    ]) {
      const response = await request(app)
        .post(`/api/v1/projects/${project._id}/issues`)
        .set(asActor(owner))
        .send({ title: "Bad assignee", assignee: invalidAssignee });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("INVALID_ASSIGNEE");
    }

    const validIssue = await request(app)
      .post(`/api/v1/projects/${project._id}/issues`)
      .set(asActor(owner))
      .send({ title: "Update assignee check" })
      .expect(201);

    const invalidPatchAssignee = await request(app)
      .patch(
        `/api/v1/projects/${project._id}/issues/${validIssue.body.data.id}`,
      )
      .set(asActor(owner))
      .send({ assignee: viewer._id.toString() });

    expect(invalidPatchAssignee.status).toBe(400);
    expect(invalidPatchAssignee.body.error.code).toBe("INVALID_ASSIGNEE");
  });

  it("enforces strict cross-project isolation for issues, comments, and activity", async () => {
    const otherProject = await Project.create({
      name: "Isolated Project",
      key: "ISO",
      owner: outsider._id,
    });
    await ProjectMember.create([
      { projectId: otherProject._id, userId: outsider._id, role: "owner" },
      { projectId: otherProject._id, userId: owner._id, role: "owner" },
    ]);

    const otherIssue = await request(app)
      .post(`/api/v1/projects/${otherProject._id}/issues`)
      .set(asActor(outsider))
      .send({ title: "Other project issue" })
      .expect(201);
    const otherIssueId = otherIssue.body.data.id;

    const getCross = await request(app)
      .get(`/api/v1/projects/${project._id}/issues/${otherIssueId}`)
      .set(asActor(owner));
    const patchCross = await request(app)
      .patch(`/api/v1/projects/${project._id}/issues/${otherIssueId}`)
      .set(asActor(owner))
      .send({ status: "closed" });
    const deleteCross = await request(app)
      .delete(`/api/v1/projects/${project._id}/issues/${otherIssueId}`)
      .set(asActor(owner));
    const commentCross = await request(app)
      .post(`/api/v1/projects/${project._id}/issues/${otherIssueId}/comments`)
      .set(asActor(owner))
      .send({ body: "Cross project" });
    const activityCross = await request(app)
      .get(`/api/v1/projects/${project._id}/issues/${otherIssueId}/activity`)
      .set(asActor(owner));

    expect(getCross.status).toBe(404);
    expect(getCross.body.error.code).toBe("ISSUE_NOT_FOUND");
    expect(patchCross.status).toBe(404);
    expect(patchCross.body.error.code).toBe("ISSUE_NOT_FOUND");
    expect(deleteCross.status).toBe(404);
    expect(deleteCross.body.error.code).toBe("ISSUE_NOT_FOUND");
    expect(commentCross.status).toBe(404);
    expect(commentCross.body.error.code).toBe("ISSUE_NOT_FOUND");
    expect(activityCross.status).toBe(404);
    expect(activityCross.body.error.code).toBe("ISSUE_NOT_FOUND");
  });

  it("records append-only chronological activity for creation, updates, and comments", async () => {
    const initialDue = "2026-12-25T00:00:00.000Z";
    const nextDue = "2027-01-10T00:00:00.000Z";

    const created = await request(app)
      .post(`/api/v1/projects/${project._id}/issues`)
      .set(asActor(member))
      .send({
        title: "Activity tracked issue",
        status: "open",
        priority: "low",
        assignee: member._id.toString(),
        labels: ["triage"],
        dueDate: initialDue,
      })
      .expect(201);
    const issueId = created.body.data.id;

    await request(app)
      .patch(`/api/v1/projects/${project._id}/issues/${issueId}`)
      .set(asActor(admin))
      .send({
        status: "resolved",
        priority: "urgent",
        assignee: admin._id.toString(),
        labels: ["triage", "verified"],
        dueDate: nextDue,
      })
      .expect(200);

    // No-op update should not create an extra activity event
    await request(app)
      .patch(`/api/v1/projects/${project._id}/issues/${issueId}`)
      .set(asActor(admin))
      .send({ status: "resolved", labels: ["triage", "verified"] })
      .expect(200);

    const commentOne = await request(app)
      .post(`/api/v1/projects/${project._id}/issues/${issueId}/comments`)
      .set(asActor(member))
      .send({ body: "First comment" })
      .expect(201);
    const commentTwo = await request(app)
      .post(`/api/v1/projects/${project._id}/issues/${issueId}/comments`)
      .set(asActor(owner))
      .send({ body: "Second comment" })
      .expect(201);

    const comments = await request(app)
      .get(`/api/v1/projects/${project._id}/issues/${issueId}/comments`)
      .set(asActor(viewer))
      .expect(200);
    expect(comments.body.data.map((item) => item.body)).toEqual([
      "First comment",
      "Second comment",
    ]);
    expect(comments.body.data[0].id).toBe(commentOne.body.data.id);
    expect(comments.body.data[1].id).toBe(commentTwo.body.data.id);

    const activity = await request(app)
      .get(`/api/v1/projects/${project._id}/issues/${issueId}/activity`)
      .set(asActor(viewer))
      .expect(200);

    expect(activity.body.data).toHaveLength(4);
    expect(activity.body.data.map((event) => event.type)).toEqual([
      "issue_created",
      "issue_updated",
      "comment_added",
      "comment_added",
    ]);
    expect(activity.body.data[0].actor.id).toBe(member._id.toString());
    expect(activity.body.data[1].actor.id).toBe(admin._id.toString());
    expect(activity.body.data[1].changes).toEqual([
      { field: "status", before: "open", after: "resolved" },
      { field: "priority", before: "low", after: "urgent" },
      {
        field: "assignee",
        before: member._id.toString(),
        after: admin._id.toString(),
      },
      { field: "labels", before: ["triage"], after: ["triage", "verified"] },
      { field: "dueDate", before: initialDue, after: nextDue },
    ]);
    expect(activity.body.data[2].changes).toEqual([
      { field: "comment", before: null, after: commentOne.body.data.id },
    ]);
    expect(JSON.stringify(activity.body)).not.toContain("passwordHash");
  });

  it("supports filtering, sorting, pagination, validation, and CSRF checks on issue routes", async () => {
    await request(app)
      .post(`/api/v1/projects/${project._id}/issues`)
      .set(asActor(owner))
      .send({
        title: "Alpha",
        status: "open",
        priority: "low",
        assignee: member._id.toString(),
      })
      .expect(201);
    await request(app)
      .post(`/api/v1/projects/${project._id}/issues`)
      .set(asActor(owner))
      .send({
        title: "Beta",
        status: "in_progress",
        priority: "high",
        assignee: admin._id.toString(),
      })
      .expect(201);
    await request(app)
      .post(`/api/v1/projects/${project._id}/issues`)
      .set(asActor(owner))
      .send({
        title: "Gamma",
        status: "in_progress",
        priority: "high",
      })
      .expect(201);

    const filtered = await request(app)
      .get(
        `/api/v1/projects/${project._id}/issues?status=in_progress&priority=high&sortBy=number&sortOrder=asc&page=1&limit=1`,
      )
      .set(asActor(viewer));

    expect(filtered.status).toBe(200);
    expect(filtered.body.data).toHaveLength(1);
    expect(filtered.body.data[0].title).toBe("Beta");
    expect(filtered.body.pagination).toEqual({
      page: 1,
      limit: 1,
      total: 2,
      totalPages: 2,
    });

    const unassigned = await request(app)
      .get(`/api/v1/projects/${project._id}/issues?assignee=unassigned`)
      .set(asActor(viewer));
    expect(unassigned.status).toBe(200);
    expect(unassigned.body.data).toHaveLength(1);
    expect(unassigned.body.data[0].title).toBe("Gamma");

    const invalidSort = await request(app)
      .get(`/api/v1/projects/${project._id}/issues?sortBy=reporter`)
      .set(asActor(viewer));
    const injectedReporter = await request(app)
      .post(`/api/v1/projects/${project._id}/issues`)
      .set(asActor(owner))
      .send({ title: "Blocked", reporter: member._id.toString() });
    const emptyUpdate = await request(app)
      .patch(
        `/api/v1/projects/${project._id}/issues/${unassigned.body.data[0].id}`,
      )
      .set(asActor(owner))
      .send({});
    const missingCsrf = await request(app)
      .post(`/api/v1/projects/${project._id}/issues`)
      .set("Cookie", asActor(owner).Cookie)
      .send({ title: "Blocked by CSRF" });

    expect(invalidSort.status).toBe(400);
    expect(invalidSort.body.error.code).toBe("VALIDATION_ERROR");
    expect(injectedReporter.status).toBe(400);
    expect(injectedReporter.body.error.code).toBe("VALIDATION_ERROR");
    expect(emptyUpdate.status).toBe(400);
    expect(emptyUpdate.body.error.code).toBe("VALIDATION_ERROR");
    expect(missingCsrf.status).toBe(403);
    expect(missingCsrf.body.error.code).toBe("CSRF_VALIDATION_FAILED");
  });
});

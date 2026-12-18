const mongoose = require("mongoose");
const request = require("supertest");
const app = require("../../app");
const { Project, ProjectMember, User } = require("../../models");
const {
  authenticateIntegrationUser,
  clearIntegrationDatabase,
  seedIntegrationUser,
  startIntegrationDatabase,
  stopIntegrationDatabase,
} = require("../../test/integration-database");

describe("Project member management API integration", () => {
  let owner;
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
    owner = await seedIntegrationUser({ name: "Owner User" });
    await authorize(owner);

    project = await Project.create({
      name: "Member Managed Project",
      key: "MEM",
      owner: owner._id,
    });
    await ProjectMember.create({
      projectId: project._id,
      userId: owner._id,
      role: "owner",
    });
  });

  afterAll(async () => {
    await stopIntegrationDatabase();
  });

  it("lists project members with pagination, role filter, and safe user projections for any project role", async () => {
    const admin = await seedIntegrationUser({ name: "Admin User" });
    const viewer = await seedIntegrationUser({ name: "Viewer User" });
    await authorize(viewer);
    await ProjectMember.create([
      { projectId: project._id, userId: admin._id, role: "admin" },
      { projectId: project._id, userId: viewer._id, role: "viewer" },
    ]);

    const listAll = await request(app)
      .get(`/api/v1/projects/${project._id}/members?page=1&limit=2`)
      .set(asActor(viewer));

    expect(listAll.status).toBe(200);
    expect(listAll.body.data).toHaveLength(2);
    expect(listAll.body.pagination).toEqual({
      page: 1,
      limit: 2,
      total: 3,
      totalPages: 2,
    });
    expect(JSON.stringify(listAll.body)).not.toContain("passwordHash");
    expect(JSON.stringify(listAll.body)).not.toContain("csrfTokenHash");

    const filterRole = await request(app)
      .get(`/api/v1/projects/${project._id}/members?role=admin`)
      .set(asActor(viewer));

    expect(filterRole.status).toBe(200);
    expect(filterRole.body.data).toHaveLength(1);
    expect(filterRole.body.data[0]).toMatchObject({
      projectId: project._id.toString(),
      userId: admin._id.toString(),
      role: "admin",
      user: {
        id: admin._id.toString(),
        email: admin.email,
        name: "Admin User",
        status: "active",
      },
    });
  });

  it("denies member listing to non-members and returns 404 for stale memberships", async () => {
    const outsider = await seedIntegrationUser();
    await authorize(outsider);

    const denied = await request(app)
      .get(`/api/v1/projects/${project._id}/members`)
      .set(asActor(outsider));
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe("PROJECT_ACCESS_DENIED");

    const missingProjectId = new mongoose.Types.ObjectId();
    await ProjectMember.create({
      projectId: missingProjectId,
      userId: owner._id,
      role: "owner",
    });

    const stale = await request(app)
      .get(`/api/v1/projects/${missingProjectId}/members`)
      .set(asActor(owner));
    expect(stale.status).toBe(404);
    expect(stale.body.error.code).toBe("PROJECT_NOT_FOUND");
  });

  it("adds existing active users by normalized email and rejects duplicates, missing, or disabled users", async () => {
    const candidate = await seedIntegrationUser({
      email: "member.one@example.test",
      name: "Member One",
    });
    const disabledUser = await seedIntegrationUser({
      email: "disabled@example.test",
      status: "disabled",
    });

    const added = await request(app)
      .post(`/api/v1/projects/${project._id}/members`)
      .set(asActor(owner))
      .send({ email: "  MEMBER.ONE@Example.Test ", role: "member" });

    expect(added.status).toBe(201);
    expect(added.body.data).toMatchObject({
      projectId: project._id.toString(),
      userId: candidate._id.toString(),
      role: "member",
      user: {
        id: candidate._id.toString(),
        email: "member.one@example.test",
        name: "Member One",
      },
    });

    const duplicate = await request(app)
      .post(`/api/v1/projects/${project._id}/members`)
      .set(asActor(owner))
      .send({ email: "member.one@example.test", role: "viewer" });
    const missingUser = await request(app)
      .post(`/api/v1/projects/${project._id}/members`)
      .set(asActor(owner))
      .send({ email: "nobody@example.test", role: "member" });
    const inactiveUser = await request(app)
      .post(`/api/v1/projects/${project._id}/members`)
      .set(asActor(owner))
      .send({ email: disabledUser.email, role: "member" });

    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("DUPLICATE_RESOURCE");
    expect(missingUser.status).toBe(404);
    expect(missingUser.body.error.code).toBe("USER_NOT_FOUND");
    expect(inactiveUser.status).toBe(404);
    expect(inactiveUser.body.error.code).toBe("USER_NOT_FOUND");
  });

  it("enforces owner vs admin vs member/viewer permission boundaries on member management", async () => {
    const admin = await seedIntegrationUser({ email: "admin@example.test" });
    const member = await seedIntegrationUser({ email: "member@example.test" });
    const viewer = await seedIntegrationUser({ email: "viewer@example.test" });
    const extraUser = await seedIntegrationUser({
      email: "extra@example.test",
    });

    await authorize(admin);
    await authorize(member);
    await authorize(viewer);

    await ProjectMember.create([
      { projectId: project._id, userId: admin._id, role: "admin" },
      { projectId: project._id, userId: member._id, role: "member" },
      { projectId: project._id, userId: viewer._id, role: "viewer" },
    ]);

    // Member and viewer cannot add, update, or remove members
    for (const lowPrivilegeActor of [member, viewer]) {
      const addDenied = await request(app)
        .post(`/api/v1/projects/${project._id}/members`)
        .set(asActor(lowPrivilegeActor))
        .send({ email: extraUser.email, role: "viewer" });
      const patchDenied = await request(app)
        .patch(`/api/v1/projects/${project._id}/members/${viewer._id}`)
        .set(asActor(lowPrivilegeActor))
        .send({ role: "member" });
      const deleteDenied = await request(app)
        .delete(`/api/v1/projects/${project._id}/members/${viewer._id}`)
        .set(asActor(lowPrivilegeActor));

      expect(addDenied.status).toBe(403);
      expect(addDenied.body.error.code).toBe("PROJECT_PERMISSION_DENIED");
      expect(patchDenied.status).toBe(403);
      expect(patchDenied.body.error.code).toBe("PROJECT_PERMISSION_DENIED");
      expect(deleteDenied.status).toBe(403);
      expect(deleteDenied.body.error.code).toBe("PROJECT_PERMISSION_DENIED");
    }

    // Admin can add/update/remove non-owner members
    await request(app)
      .post(`/api/v1/projects/${project._id}/members`)
      .set(asActor(admin))
      .send({ email: extraUser.email, role: "viewer" })
      .expect(201);
    const promoted = await request(app)
      .patch(`/api/v1/projects/${project._id}/members/${extraUser._id}`)
      .set(asActor(admin))
      .send({ role: "member" });
    expect(promoted.status).toBe(200);
    expect(promoted.body.data.role).toBe("member");

    // Admin cannot add an owner, promote to owner, demote an owner, or remove an owner
    const anotherUser = await seedIntegrationUser({
      email: "owner-candidate@example.test",
    });
    const adminAddOwner = await request(app)
      .post(`/api/v1/projects/${project._id}/members`)
      .set(asActor(admin))
      .send({ email: anotherUser.email, role: "owner" });
    const adminPromoteOwner = await request(app)
      .patch(`/api/v1/projects/${project._id}/members/${member._id}`)
      .set(asActor(admin))
      .send({ role: "owner" });
    const adminDemoteOwner = await request(app)
      .patch(`/api/v1/projects/${project._id}/members/${owner._id}`)
      .set(asActor(admin))
      .send({ role: "admin" });
    const adminRemoveOwner = await request(app)
      .delete(`/api/v1/projects/${project._id}/members/${owner._id}`)
      .set(asActor(admin));

    expect(adminAddOwner.status).toBe(403);
    expect(adminAddOwner.body.error.code).toBe("PROJECT_PERMISSION_DENIED");
    expect(adminPromoteOwner.status).toBe(403);
    expect(adminPromoteOwner.body.error.code).toBe("PROJECT_PERMISSION_DENIED");
    expect(adminDemoteOwner.status).toBe(403);
    expect(adminDemoteOwner.body.error.code).toBe("PROJECT_PERMISSION_DENIED");
    expect(adminRemoveOwner.status).toBe(403);
    expect(adminRemoveOwner.body.error.code).toBe("PROJECT_PERMISSION_DENIED");

    // Admin can remove non-owner members
    await request(app)
      .delete(`/api/v1/projects/${project._id}/members/${extraUser._id}`)
      .set(asActor(admin))
      .expect(204);
    await expect(
      ProjectMember.exists({ projectId: project._id, userId: extraUser._id }),
    ).resolves.toBeNull();
  });

  it("prevents demoting or removing the final owner and supports ownership transfer", async () => {
    const demoteSoleOwner = await request(app)
      .patch(`/api/v1/projects/${project._id}/members/${owner._id}`)
      .set(asActor(owner))
      .send({ role: "admin" });
    const removeSoleOwner = await request(app)
      .delete(`/api/v1/projects/${project._id}/members/${owner._id}`)
      .set(asActor(owner));

    expect(demoteSoleOwner.status).toBe(409);
    expect(demoteSoleOwner.body.error.code).toBe("FINAL_OWNER_REQUIRED");
    expect(removeSoleOwner.status).toBe(409);
    expect(removeSoleOwner.body.error.code).toBe("FINAL_OWNER_REQUIRED");

    // Owner promotes a second owner, then can safely demote or remove themselves
    const coOwner = await seedIntegrationUser({
      email: "coowner@example.test",
    });
    await authorize(coOwner);
    await request(app)
      .post(`/api/v1/projects/${project._id}/members`)
      .set(asActor(owner))
      .send({ email: coOwner.email, role: "owner" })
      .expect(201);

    const demotedOriginal = await request(app)
      .patch(`/api/v1/projects/${project._id}/members/${owner._id}`)
      .set(asActor(owner))
      .send({ role: "admin" });
    expect(demotedOriginal.status).toBe(200);
    expect(demotedOriginal.body.data.role).toBe("admin");
    await expect(Project.findById(project._id).lean()).resolves.toMatchObject({
      owner: coOwner._id,
    });

    // Co-owner cannot now demote themselves because they are the final owner
    const demoteLastOwner = await request(app)
      .patch(`/api/v1/projects/${project._id}/members/${coOwner._id}`)
      .set(asActor(coOwner))
      .send({ role: "member" });
    expect(demoteLastOwner.status).toBe(409);
    expect(demoteLastOwner.body.error.code).toBe("FINAL_OWNER_REQUIRED");

    // Co-owner promotes original back to owner, then co-owner can remove themselves
    await request(app)
      .patch(`/api/v1/projects/${project._id}/members/${owner._id}`)
      .set(asActor(coOwner))
      .send({ role: "owner" })
      .expect(200);
    await request(app)
      .delete(`/api/v1/projects/${project._id}/members/${coOwner._id}`)
      .set(asActor(coOwner))
      .expect(204);
    await expect(Project.findById(project._id).lean()).resolves.toMatchObject({
      owner: owner._id,
    });
  });

  it("serializes concurrent owner demotions and retains one primary owner", async () => {
    const coOwner = await seedIntegrationUser({
      email: "concurrent-coowner@example.test",
    });
    await authorize(coOwner);
    await ProjectMember.create({
      projectId: project._id,
      userId: coOwner._id,
      role: "owner",
    });

    const responses = await Promise.all([
      request(app)
        .patch(`/api/v1/projects/${project._id}/members/${coOwner._id}`)
        .set(asActor(owner))
        .send({ role: "admin" }),
      request(app)
        .patch(`/api/v1/projects/${project._id}/members/${owner._id}`)
        .set(asActor(coOwner))
        .send({ role: "admin" }),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([
      200, 403,
    ]);

    const remainingOwners = await ProjectMember.find({
      projectId: project._id,
      role: "owner",
    }).lean();
    const updatedProject = await Project.findById(project._id).lean();

    expect(remainingOwners).toHaveLength(1);
    expect(updatedProject.owner.toString()).toBe(
      remainingOwners[0].userId.toString(),
    );
  });

  it("serializes concurrent owner removals and retains one primary owner", async () => {
    const coOwner = await seedIntegrationUser({
      email: "concurrent-removal-coowner@example.test",
    });
    await authorize(coOwner);
    await ProjectMember.create({
      projectId: project._id,
      userId: coOwner._id,
      role: "owner",
    });

    const responses = await Promise.all([
      request(app)
        .delete(`/api/v1/projects/${project._id}/members/${owner._id}`)
        .set(asActor(owner)),
      request(app)
        .delete(`/api/v1/projects/${project._id}/members/${coOwner._id}`)
        .set(asActor(coOwner)),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([
      204, 409,
    ]);

    const remainingOwners = await ProjectMember.find({
      projectId: project._id,
      role: "owner",
    }).lean();
    const updatedProject = await Project.findById(project._id).lean();

    expect(remainingOwners).toHaveLength(1);
    expect(updatedProject.owner.toString()).toBe(
      remainingOwners[0].userId.toString(),
    );
  });

  it("enforces validation, CSRF, and cross-project isolation on member endpoints", async () => {
    const otherUser = await seedIntegrationUser();
    const otherProject = await Project.create({
      name: "Other Project",
      key: "OTH",
      owner: otherUser._id,
    });
    await ProjectMember.create({
      projectId: otherProject._id,
      userId: otherUser._id,
      role: "owner",
    });

    const invalidUserId = await request(app)
      .patch(`/api/v1/projects/${project._id}/members/not-an-id`)
      .set(asActor(owner))
      .send({ role: "member" });
    const invalidRole = await request(app)
      .post(`/api/v1/projects/${project._id}/members`)
      .set(asActor(owner))
      .send({ email: otherUser.email, role: "superuser" });
    const extraField = await request(app)
      .patch(`/api/v1/projects/${project._id}/members/${owner._id}`)
      .set(asActor(owner))
      .send({ role: "owner", extra: true });
    const crossProjectMember = await request(app)
      .patch(`/api/v1/projects/${project._id}/members/${otherUser._id}`)
      .set(asActor(owner))
      .send({ role: "viewer" });
    const crossProjectDelete = await request(app)
      .delete(`/api/v1/projects/${project._id}/members/${otherUser._id}`)
      .set(asActor(owner));
    const missingCsrf = await request(app)
      .post(`/api/v1/projects/${project._id}/members`)
      .set("Cookie", asActor(owner).Cookie)
      .send({ email: otherUser.email, role: "viewer" });

    expect(invalidUserId.status).toBe(400);
    expect(invalidUserId.body.error.code).toBe("VALIDATION_ERROR");
    expect(invalidRole.status).toBe(400);
    expect(invalidRole.body.error.code).toBe("VALIDATION_ERROR");
    expect(extraField.status).toBe(400);
    expect(extraField.body.error.code).toBe("VALIDATION_ERROR");
    expect(crossProjectMember.status).toBe(404);
    expect(crossProjectMember.body.error.code).toBe("PROJECT_MEMBER_NOT_FOUND");
    expect(crossProjectDelete.status).toBe(404);
    expect(crossProjectDelete.body.error.code).toBe("PROJECT_MEMBER_NOT_FOUND");
    expect(missingCsrf.status).toBe(403);
    expect(missingCsrf.body.error.code).toBe("CSRF_VALIDATION_FAILED");

    await expect(User.countDocuments()).resolves.toBe(2);
  });
});

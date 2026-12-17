const mongoose = require("mongoose");
const { Project, ProjectMember, User } = require("./index");

describe("User model", () => {
  it("normalizes email and applies default status with timestamps enabled", () => {
    const user = new User({
      email: "  Dev@example.com ",
      name: " Dev User ",
    });

    expect(user.email).toBe("dev@example.com");
    expect(user.name).toBe("Dev User");
    expect(user.status).toBe("active");
    expect(User.schema.options.timestamps).toBe(true);
  });

  it("requires a valid email and a non-empty name", async () => {
    const user = new User({ email: "invalid", name: " " });

    await expect(user.validate()).rejects.toMatchObject({
      name: "ValidationError",
      errors: {
        email: expect.any(Object),
        name: expect.any(Object),
      },
    });
  });

  it("declares email uniqueness", () => {
    expect(User.schema.indexes()).toContainEqual([
      { email: 1 },
      expect.objectContaining({ unique: true }),
    ]);
  });
});

describe("Project model", () => {
  it("normalizes the key, references its owner, and applies defaults with timestamps", () => {
    const ownerId = new mongoose.Types.ObjectId();
    const project = new Project({
      name: " DevTrack ",
      key: " dev1 ",
      owner: ownerId,
    });

    expect(project.name).toBe("DevTrack");
    expect(project.key).toBe("DEV1");
    expect(project.owner).toEqual(ownerId);
    expect(project.status).toBe("active");
    expect(project.description).toBe("");
    expect(Project.schema.options.timestamps).toBe(true);
  });

  it("requires a valid project key and owner reference", async () => {
    const project = new Project({ name: "Project", key: "bad key" });

    await expect(project.validate()).rejects.toMatchObject({
      name: "ValidationError",
      errors: {
        key: expect.any(Object),
        owner: expect.any(Object),
      },
    });
  });

  it("declares project key uniqueness and query indexes", () => {
    const indexes = Project.schema.indexes();

    expect(indexes).toContainEqual([
      { key: 1 },
      expect.objectContaining({ unique: true }),
    ]);
    expect(indexes).toContainEqual([{ status: 1, updatedAt: -1 }, {}]);
    expect(indexes).toContainEqual([{ owner: 1 }, {}]);
  });
});

describe("ProjectMember model", () => {
  it("accepts each supported role and enables timestamps", async () => {
    const projectId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();

    for (const role of ["owner", "admin", "member", "viewer"]) {
      const membership = new ProjectMember({ projectId, userId, role });

      await expect(membership.validate()).resolves.toBeUndefined();
    }

    expect(ProjectMember.schema.options.timestamps).toBe(true);
  });

  it("rejects unsupported roles and missing references", async () => {
    const membership = new ProjectMember({ role: "superuser" });

    await expect(membership.validate()).rejects.toMatchObject({
      name: "ValidationError",
      errors: {
        projectId: expect.any(Object),
        userId: expect.any(Object),
        role: expect.any(Object),
      },
    });
  });

  it("declares a unique project/user index to prevent duplicate memberships", () => {
    expect(ProjectMember.schema.indexes()).toContainEqual([
      { projectId: 1, userId: 1 },
      expect.objectContaining({ unique: true }),
    ]);
  });
});

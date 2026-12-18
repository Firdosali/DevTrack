const mongoose = require("mongoose");
const {
  ActivityEvent,
  AuthSession,
  Issue,
  IssueComment,
  Project,
  ProjectCounter,
  ProjectMember,
  User,
} = require("./index");

describe("User model", () => {
  it("normalizes email and applies default status with timestamps enabled", () => {
    const user = new User({
      email: "  Dev@example.com ",
      name: " Dev User ",
      passwordHash: "private-hash",
    });

    expect(user.email).toBe("dev@example.com");
    expect(user.name).toBe("Dev User");
    expect(user.status).toBe("active");
    expect(User.schema.options.timestamps).toBe(true);
    expect(User.schema.path("passwordHash").options.select).toBe(false);
  });

  it("requires a valid email and a non-empty name", async () => {
    const user = new User({
      email: "invalid",
      name: " ",
      passwordHash: "private-hash",
    });

    await expect(user.validate()).rejects.toMatchObject({
      name: "ValidationError",
      errors: {
        email: expect.any(Object),
        name: expect.any(Object),
      },
    });
  });

  it("requires a password hash", async () => {
    const user = new User({
      email: "dev@example.com",
      name: "Dev User",
    });

    await expect(user.validate()).rejects.toMatchObject({
      name: "ValidationError",
      errors: {
        passwordHash: expect.any(Object),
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

describe("AuthSession model", () => {
  it("references a user, supports revocation/expiry, and expires via TTL index", () => {
    const userId = new mongoose.Types.ObjectId();
    const session = new AuthSession({
      userId,
      expiresAt: new Date(Date.now() + 60_000),
      csrfTokenHash: "a".repeat(64),
    });

    expect(session.userId).toEqual(userId);
    expect(AuthSession.schema.path("userId").options.ref).toBe("User");
    expect(AuthSession.schema.options.timestamps).toBe(true);
    expect(AuthSession.schema.indexes()).toContainEqual([
      { expiresAt: 1 },
      expect.objectContaining({ expireAfterSeconds: 0 }),
    ]);
  });

  it("requires user reference and expiry", async () => {
    const session = new AuthSession();

    await expect(session.validate()).rejects.toMatchObject({
      name: "ValidationError",
      errors: {
        userId: expect.any(Object),
        expiresAt: expect.any(Object),
        csrfTokenHash: expect.any(Object),
      },
    });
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

describe("Issue, ProjectCounter, IssueComment, and ActivityEvent models", () => {
  it("declares Issue defaults, bounds, and unique project/number and query indexes", async () => {
    const projectId = new mongoose.Types.ObjectId();
    const reporter = new mongoose.Types.ObjectId();
    const issue = new Issue({
      projectId,
      number: 1,
      title: " Fix login timing ",
      reporter,
      labels: [" security ", "auth"],
    });

    await expect(issue.validate()).resolves.toBeUndefined();
    expect(issue.title).toBe("Fix login timing");
    expect(issue.status).toBe("open");
    expect(issue.priority).toBe("medium");
    expect(issue.description).toBe("");
    expect(issue.assignee).toBeNull();
    expect(issue.dueDate).toBeNull();
    expect(issue.labels).toEqual(["security", "auth"]);

    const indexes = Issue.schema.indexes();
    expect(indexes).toContainEqual([
      { projectId: 1, number: 1 },
      expect.objectContaining({ unique: true }),
    ]);
    expect(indexes).toContainEqual([
      { projectId: 1, status: 1, priority: 1, updatedAt: -1 },
      {},
    ]);
    expect(indexes).toContainEqual([
      { projectId: 1, assignee: 1, status: 1 },
      {},
    ]);
    expect(indexes).toContainEqual([{ projectId: 1, createdAt: -1 }, {}]);
  });

  it("declares unique project counter index and chronological comment/activity indexes", () => {
    expect(ProjectCounter.schema.indexes()).toContainEqual([
      { projectId: 1 },
      expect.objectContaining({ unique: true }),
    ]);
    expect(IssueComment.schema.indexes()).toContainEqual([
      { projectId: 1, issueId: 1, createdAt: 1 },
      {},
    ]);
    expect(ActivityEvent.schema.indexes()).toContainEqual([
      { projectId: 1, issueId: 1, createdAt: 1 },
      {},
    ]);
    expect(ActivityEvent.schema.path("type").options.immutable).toBe(true);
    expect(ActivityEvent.schema.path("changes").options.immutable).toBe(true);
  });
});

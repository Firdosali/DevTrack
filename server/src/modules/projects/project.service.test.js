const mongoose = require("mongoose");
const AppError = require("../../errors/app-error");
const {
  ActivityEvent,
  Issue,
  IssueComment,
  Project,
  ProjectCounter,
  ProjectMember,
  User,
} = require("../../models");
const projectService = require("./project.service");

const projectId = new mongoose.Types.ObjectId();
const actorUserId = new mongoose.Types.ObjectId();

describe("project service", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("creates a project and owner membership for an active user", async () => {
    const project = { _id: projectId, owner: actorUserId };
    const activeUser = vi.spyOn(User, "exists").mockResolvedValue({
      _id: actorUserId,
    });
    const createProject = vi
      .spyOn(Project, "create")
      .mockResolvedValue(project);
    const createMembership = vi
      .spyOn(ProjectMember, "create")
      .mockResolvedValue({});

    await expect(
      projectService.createProject({
        actorUserId,
        input: { name: "DevTrack", key: "DEV", description: "" },
      }),
    ).resolves.toBe(project);

    expect(activeUser).toHaveBeenCalledWith({
      _id: actorUserId,
      status: "active",
    });
    expect(createProject).toHaveBeenCalledWith({
      name: "DevTrack",
      key: "DEV",
      description: "",
      owner: actorUserId,
    });
    expect(createMembership).toHaveBeenCalledWith({
      projectId,
      userId: actorUserId,
      role: "owner",
    });
  });

  it("rolls back project creation if owner membership creation fails", async () => {
    vi.spyOn(User, "exists").mockResolvedValue({ _id: actorUserId });
    vi.spyOn(Project, "create").mockResolvedValue({ _id: projectId });
    const membershipError = new Error("membership creation failed");
    const createMembership = vi
      .spyOn(ProjectMember, "create")
      .mockRejectedValue(membershipError);
    const rollback = vi
      .spyOn(Project, "deleteOne")
      .mockResolvedValue({ deletedCount: 1 });

    await expect(
      projectService.createProject({
        actorUserId,
        input: { name: "DevTrack", key: "DEV" },
      }),
    ).rejects.toBe(membershipError);

    expect(createMembership).toHaveBeenCalledOnce();
    expect(rollback).toHaveBeenCalledWith({ _id: projectId });
  });

  it("returns only projects associated with the actor's memberships", async () => {
    const memberships = [{ projectId }];
    const projects = [{ _id: projectId }];
    const memberQuery = {
      select: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue(memberships),
    };
    const projectQuery = {
      select: vi.fn().mockReturnThis(),
      sort: vi.fn().mockReturnThis(),
      skip: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue(projects),
    };
    const findMembers = vi
      .spyOn(ProjectMember, "find")
      .mockReturnValue(memberQuery);
    const activeUser = vi.spyOn(User, "exists").mockResolvedValue({
      _id: actorUserId,
    });
    const findProjects = vi
      .spyOn(Project, "find")
      .mockReturnValue(projectQuery);
    const count = vi.spyOn(Project, "countDocuments").mockResolvedValue(1);

    const result = await projectService.listProjects({
      actorUserId,
      query: { page: 1, limit: 10, sortBy: "updatedAt", sortOrder: "desc" },
    });

    expect(findMembers).toHaveBeenCalledWith({ userId: actorUserId });
    expect(activeUser).toHaveBeenCalledWith({
      _id: actorUserId,
      status: "active",
    });
    expect(findProjects).toHaveBeenCalledWith({
      _id: { $in: [projectId] },
    });
    expect(projectQuery.sort).toHaveBeenCalledWith({
      updatedAt: -1,
      _id: -1,
    });
    expect(count).toHaveBeenCalledWith({ _id: { $in: [projectId] } });
    expect(result).toEqual({
      data: projects,
      pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
    });
  });

  it("denies inactive actors before listing project memberships", async () => {
    const activeUser = vi.spyOn(User, "exists").mockResolvedValue(null);
    const findMembers = vi.spyOn(ProjectMember, "find");

    await expect(
      projectService.listProjects({
        actorUserId,
        query: { page: 1, limit: 10, sortBy: "updatedAt", sortOrder: "desc" },
      }),
    ).rejects.toMatchObject({
      name: "AppError",
      statusCode: 403,
      code: "PROJECT_ACCESS_DENIED",
      message: "An active user is required to access projects.",
    });

    expect(activeUser).toHaveBeenCalledWith({
      _id: actorUserId,
      status: "active",
    });
    expect(findMembers).not.toHaveBeenCalled();
  });

  it("requires authorized membership before updating a project", async () => {
    vi.spyOn(ProjectMember, "findOne").mockResolvedValue({ role: "viewer" });
    vi.spyOn(User, "exists").mockResolvedValue({ _id: actorUserId });
    const update = vi.spyOn(Project, "findByIdAndUpdate");

    await expect(
      projectService.updateProject({
        actorUserId,
        projectId,
        input: { name: "No access" },
      }),
    ).rejects.toMatchObject({
      name: "AppError",
      code: "PROJECT_PERMISSION_DENIED",
    });

    expect(update).not.toHaveBeenCalled();
  });

  it("returns not found when an authorized project no longer exists", async () => {
    vi.spyOn(ProjectMember, "findOne").mockResolvedValue({ role: "owner" });
    vi.spyOn(User, "exists").mockResolvedValue({ _id: actorUserId });
    const updateQuery = {
      select: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue(null),
    };
    vi.spyOn(Project, "findByIdAndUpdate").mockReturnValue(updateQuery);

    await expect(
      projectService.archiveProject({ actorUserId, projectId }),
    ).rejects.toMatchObject({
      name: "AppError",
      statusCode: 404,
      code: "PROJECT_NOT_FOUND",
    });
  });

  it("allows owners but not admins to archive projects", async () => {
    const membership = vi.spyOn(ProjectMember, "findOne");
    const activeUser = vi.spyOn(User, "exists").mockResolvedValue({
      _id: actorUserId,
    });
    const update = vi.spyOn(Project, "findByIdAndUpdate");
    const updateQuery = {
      select: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue({ _id: projectId, status: "archived" }),
    };

    membership.mockResolvedValueOnce({ role: "owner" });
    update.mockReturnValueOnce(updateQuery);
    await expect(
      projectService.archiveProject({ actorUserId, projectId }),
    ).resolves.toEqual({ _id: projectId, status: "archived" });

    membership.mockResolvedValueOnce({ role: "admin" });
    await expect(
      projectService.archiveProject({ actorUserId, projectId }),
    ).rejects.toMatchObject({
      name: "AppError",
      statusCode: 403,
      code: "PROJECT_PERMISSION_DENIED",
    });

    expect(activeUser).toHaveBeenCalledTimes(2);
    expect(update).toHaveBeenCalledOnce();
  });

  it("keeps permanent project deletion owner-only", async () => {
    vi.spyOn(ProjectMember, "findOne").mockResolvedValue({ role: "admin" });
    vi.spyOn(User, "exists").mockResolvedValue({ _id: actorUserId });
    const startSession = vi.spyOn(mongoose, "startSession");

    await expect(
      projectService.deleteProject({ actorUserId, projectId }),
    ).rejects.toMatchObject({
      name: "AppError",
      statusCode: 403,
      code: "PROJECT_PERMISSION_DENIED",
    });

    expect(startSession).not.toHaveBeenCalled();
  });

  it("deletes projects and memberships in a MongoDB transaction when supported", async () => {
    vi.spyOn(ProjectMember, "findOne").mockResolvedValue({ role: "owner" });
    vi.spyOn(User, "exists").mockResolvedValue({ _id: actorUserId });
    const deletedProject = { _id: projectId };
    const deleteProject = vi
      .spyOn(Project, "deleteOne")
      .mockResolvedValue({ deletedCount: 1 });
    const deleteMemberships = vi
      .spyOn(ProjectMember, "deleteMany")
      .mockResolvedValue({ deletedCount: 1 });
    const deleteIssues = vi
      .spyOn(Issue, "deleteMany")
      .mockResolvedValue({ deletedCount: 0 });
    const deleteComments = vi
      .spyOn(IssueComment, "deleteMany")
      .mockResolvedValue({ deletedCount: 0 });
    const deleteActivities = vi
      .spyOn(ActivityEvent, "deleteMany")
      .mockResolvedValue({ deletedCount: 0 });
    const deleteCounters = vi
      .spyOn(ProjectCounter, "deleteMany")
      .mockResolvedValue({ deletedCount: 0 });
    const projectQuery = {
      session: vi.fn().mockResolvedValue(deletedProject),
    };
    const findProject = vi
      .spyOn(Project, "findById")
      .mockReturnValue(projectQuery);
    const session = {
      withTransaction: vi.fn(async (callback) => callback()),
      endSession: vi.fn().mockResolvedValue(undefined),
    };
    const startSession = vi
      .spyOn(mongoose, "startSession")
      .mockResolvedValue(session);

    await expect(
      projectService.deleteProject({ actorUserId, projectId }),
    ).resolves.toBe(deletedProject);

    expect(startSession).toHaveBeenCalledOnce();
    expect(findProject).toHaveBeenCalledWith(projectId);
    expect(projectQuery.session).toHaveBeenCalledWith(session);
    expect(deleteProject).toHaveBeenCalledWith({ _id: projectId }, { session });
    expect(deleteMemberships).toHaveBeenCalledWith({ projectId }, { session });
    expect(deleteIssues).toHaveBeenCalledWith({ projectId }, { session });
    expect(deleteComments).toHaveBeenCalledWith({ projectId }, { session });
    expect(deleteActivities).toHaveBeenCalledWith({ projectId }, { session });
    expect(deleteCounters).toHaveBeenCalledWith({ projectId }, { session });
    expect(session.endSession).toHaveBeenCalledOnce();
  });

  it("fails closed without mutating data when transactions are unsupported", async () => {
    vi.spyOn(ProjectMember, "findOne").mockResolvedValue({ role: "owner" });
    vi.spyOn(User, "exists").mockResolvedValue({ _id: actorUserId });
    const unsupportedError = Object.assign(
      new Error(
        "Transaction numbers are only allowed on a replica set member or mongos",
      ),
      { code: 20 },
    );
    const session = {
      withTransaction: vi.fn().mockRejectedValue(unsupportedError),
      endSession: vi.fn().mockResolvedValue(undefined),
    };
    vi.spyOn(mongoose, "startSession").mockResolvedValue(session);
    const deleteMemberships = vi
      .spyOn(ProjectMember, "deleteMany")
      .mockResolvedValue({ deletedCount: 1 });
    const deleteProject = vi
      .spyOn(Project, "deleteOne")
      .mockResolvedValue({ deletedCount: 1 });

    await expect(
      projectService.deleteProject({ actorUserId, projectId }),
    ).rejects.toMatchObject({
      name: "AppError",
      statusCode: 503,
      code: "TRANSACTIONS_REQUIRED",
      message:
        "Project deletion requires a MongoDB deployment that supports transactions.",
    });

    expect(session.endSession).toHaveBeenCalledOnce();
    expect(deleteMemberships).not.toHaveBeenCalled();
    expect(deleteProject).not.toHaveBeenCalled();
  });

  it("does not fall back when membership deletion fails inside a supported transaction", async () => {
    vi.spyOn(ProjectMember, "findOne").mockResolvedValue({ role: "owner" });
    vi.spyOn(User, "exists").mockResolvedValue({ _id: actorUserId });
    const transactionError = new Error("transaction operation failed");
    const session = {
      withTransaction: vi.fn(async (callback) => callback()),
      endSession: vi.fn().mockResolvedValue(undefined),
    };
    vi.spyOn(mongoose, "startSession").mockResolvedValue(session);
    const projectQuery = {
      session: vi.fn().mockResolvedValue({ _id: projectId }),
    };
    vi.spyOn(Project, "findById").mockReturnValue(projectQuery);
    const deleteProject = vi
      .spyOn(Project, "deleteOne")
      .mockResolvedValue({ deletedCount: 1 });
    const deleteMemberships = vi
      .spyOn(ProjectMember, "deleteMany")
      .mockRejectedValue(transactionError);
    vi.spyOn(Issue, "deleteMany").mockResolvedValue({ deletedCount: 0 });
    vi.spyOn(IssueComment, "deleteMany").mockResolvedValue({ deletedCount: 0 });
    vi.spyOn(ActivityEvent, "deleteMany").mockResolvedValue({
      deletedCount: 0,
    });
    vi.spyOn(ProjectCounter, "deleteMany").mockResolvedValue({
      deletedCount: 0,
    });

    await expect(
      projectService.deleteProject({ actorUserId, projectId }),
    ).rejects.toBe(transactionError);

    expect(session.withTransaction).toHaveBeenCalledOnce();
    expect(deleteProject).toHaveBeenCalledOnce();
    expect(deleteMemberships).toHaveBeenCalledOnce();
  });

  it("denies project creation for an inactive actor", async () => {
    vi.spyOn(User, "exists").mockResolvedValue(null);
    const create = vi.spyOn(Project, "create");

    await expect(
      projectService.createProject({
        actorUserId,
        input: { name: "DevTrack", key: "DEV" },
      }),
    ).rejects.toBeInstanceOf(AppError);

    expect(create).not.toHaveBeenCalled();
  });
});

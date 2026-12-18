const mongoose = require("mongoose");
const {
  ActivityEvent,
  Issue,
  IssueComment,
  Project,
  ProjectCounter,
  ProjectMember,
  User,
} = require("../../models");
const issueService = require("./issue.service");

const projectId = new mongoose.Types.ObjectId();
const issueId = new mongoose.Types.ObjectId();
const actorUserId = new mongoose.Types.ObjectId();

function mockTransaction() {
  const session = {
    withTransaction: vi.fn((operation) => operation()),
    endSession: vi.fn().mockResolvedValue(undefined),
  };
  vi.spyOn(mongoose, "startSession").mockResolvedValue(session);
  return session;
}

describe("issue service", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("retries initial counter upsert duplicate key conflict when creating an issue", async () => {
    mockTransaction();
    vi.spyOn(ProjectMember, "findOne").mockResolvedValue({ role: "member" });
    vi.spyOn(User, "exists").mockResolvedValue({ _id: actorUserId });
    vi.spyOn(Project, "exists").mockResolvedValue({ _id: projectId });

    const duplicateError = Object.assign(new Error("duplicate counter"), {
      code: 11000,
    });
    const counterFindOneAndUpdate = vi
      .spyOn(ProjectCounter, "findOneAndUpdate")
      .mockReturnValueOnce({
        lean: vi.fn().mockRejectedValueOnce(duplicateError),
      })
      .mockReturnValueOnce({
        lean: vi.fn().mockResolvedValueOnce({ projectId, seq: 1 }),
      });

    const createdIssue = {
      _id: issueId,
      projectId,
      number: 1,
      title: "Recovered Number",
      description: "",
      status: "open",
      priority: "medium",
      reporter: actorUserId,
      assignee: null,
      labels: [],
      dueDate: null,
    };
    vi.spyOn(Issue, "create").mockResolvedValue([createdIssue]);
    vi.spyOn(ActivityEvent, "create").mockResolvedValue({});
    vi.spyOn(Issue, "findOne").mockReturnValue({
      populate: vi.fn().mockReturnValue({
        populate: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue({
            ...createdIssue,
            reporter: {
              _id: actorUserId,
              email: "actor@example.test",
              name: "Actor",
              avatarUrl: null,
              status: "active",
            },
            assignee: null,
          }),
        }),
      }),
    });

    const issue = await issueService.createIssue({
      actorUserId,
      projectId,
      input: { title: "Recovered Number" },
    });

    expect(counterFindOneAndUpdate).toHaveBeenCalledTimes(2);
    expect(issue.number).toBe(1);
  });

  it("does not append an ActivityEvent when an update introduces no effective change", async () => {
    mockTransaction();
    vi.spyOn(ProjectMember, "findOne").mockResolvedValue({ role: "member" });
    vi.spyOn(User, "exists").mockResolvedValue({ _id: actorUserId });
    vi.spyOn(Project, "exists").mockResolvedValue({ _id: projectId });

    const existingIssue = {
      _id: issueId,
      projectId,
      number: 1,
      title: "Same Title",
      description: "Same Description",
      status: "open",
      priority: "medium",
      reporter: actorUserId,
      assignee: null,
      labels: ["bug"],
      dueDate: null,
    };
    vi.spyOn(Issue, "findOne")
      .mockResolvedValueOnce(existingIssue)
      .mockReturnValueOnce({
        populate: vi.fn().mockReturnValue({
          populate: vi.fn().mockReturnValue({
            lean: vi.fn().mockResolvedValue({
              ...existingIssue,
              reporter: {
                _id: actorUserId,
                email: "actor@example.test",
                name: "Actor",
                avatarUrl: null,
                status: "active",
              },
            }),
          }),
        }),
      });
    vi.spyOn(Issue, "findOneAndUpdate").mockResolvedValue(existingIssue);
    const activityCreate = vi.spyOn(ActivityEvent, "create");

    await issueService.updateIssue({
      actorUserId,
      projectId,
      issueId,
      input: { status: "open", labels: ["bug"] },
    });

    expect(activityCreate).not.toHaveBeenCalled();
  });

  it("fails closed when issue deletion is attempted without transaction support", async () => {
    vi.spyOn(ProjectMember, "findOne").mockResolvedValue({ role: "admin" });
    vi.spyOn(User, "exists").mockResolvedValue({ _id: actorUserId });
    vi.spyOn(Project, "exists").mockResolvedValue({ _id: projectId });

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
    const deleteComments = vi.spyOn(IssueComment, "deleteMany");
    const deleteEvents = vi.spyOn(ActivityEvent, "deleteMany");

    await expect(
      issueService.deleteIssue({ actorUserId, projectId, issueId }),
    ).rejects.toMatchObject({
      name: "AppError",
      statusCode: 503,
      code: "TRANSACTIONS_REQUIRED",
    });

    expect(session.endSession).toHaveBeenCalledOnce();
    expect(deleteComments).not.toHaveBeenCalled();
    expect(deleteEvents).not.toHaveBeenCalled();
  });
});

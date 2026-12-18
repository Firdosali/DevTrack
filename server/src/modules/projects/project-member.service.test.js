const mongoose = require("mongoose");
const { Project, ProjectMember, User } = require("../../models");
const projectMemberService = require("./project-member.service");

const projectId = new mongoose.Types.ObjectId();
const actorUserId = new mongoose.Types.ObjectId();
const targetUserId = new mongoose.Types.ObjectId();

function mockTransaction() {
  const session = {
    withTransaction: vi.fn((operation) => operation()),
    endSession: vi.fn().mockResolvedValue(undefined),
  };
  vi.spyOn(mongoose, "startSession").mockResolvedValue(session);
  vi.spyOn(Project, "updateOne").mockResolvedValue({ matchedCount: 1 });
  return session;
}

describe("project member service", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("denies admins from assigning the owner role when adding members", async () => {
    mockTransaction();
    vi.spyOn(ProjectMember, "findOne").mockResolvedValue({ role: "admin" });
    vi.spyOn(User, "exists").mockResolvedValue({ _id: actorUserId });
    const findTargetUser = vi.spyOn(User, "findOne");

    await expect(
      projectMemberService.addProjectMember({
        actorUserId,
        projectId,
        input: { email: "new@example.test", role: "owner" },
      }),
    ).rejects.toMatchObject({
      name: "AppError",
      statusCode: 403,
      code: "PROJECT_PERMISSION_DENIED",
    });

    expect(findTargetUser).not.toHaveBeenCalled();
  });

  it("blocks demoting the final owner", async () => {
    mockTransaction();
    const memberFindOne = vi.spyOn(ProjectMember, "findOne");
    memberFindOne
      .mockResolvedValueOnce({ role: "owner" })
      .mockReturnValueOnce({
        lean: vi.fn().mockResolvedValue({
          _id: new mongoose.Types.ObjectId(),
          projectId,
          userId: targetUserId,
          role: "owner",
        }),
      })
      .mockReturnValueOnce({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue(null),
        }),
      });
    vi.spyOn(User, "exists").mockResolvedValue({ _id: actorUserId });
    vi.spyOn(Project, "findById").mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi
          .fn()
          .mockResolvedValue({ _id: projectId, owner: targetUserId }),
      }),
    });
    const updateMember = vi.spyOn(ProjectMember, "findOneAndUpdate");

    await expect(
      projectMemberService.updateProjectMemberRole({
        actorUserId,
        projectId,
        targetUserId,
        input: { role: "admin" },
      }),
    ).rejects.toMatchObject({
      name: "AppError",
      statusCode: 409,
      code: "FINAL_OWNER_REQUIRED",
    });

    expect(updateMember).not.toHaveBeenCalled();
  });

  it("blocks removing the final owner", async () => {
    mockTransaction();
    const memberFindOne = vi.spyOn(ProjectMember, "findOne");
    memberFindOne
      .mockResolvedValueOnce({ role: "owner" })
      .mockReturnValueOnce({
        lean: vi.fn().mockResolvedValue({
          _id: new mongoose.Types.ObjectId(),
          projectId,
          userId: targetUserId,
          role: "owner",
        }),
      })
      .mockReturnValueOnce({
        select: vi.fn().mockReturnValue({
          lean: vi.fn().mockResolvedValue(null),
        }),
      });
    vi.spyOn(User, "exists").mockResolvedValue({ _id: actorUserId });
    vi.spyOn(Project, "findById").mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi
          .fn()
          .mockResolvedValue({ _id: projectId, owner: targetUserId }),
      }),
    });
    const deleteMember = vi.spyOn(ProjectMember, "deleteOne");

    await expect(
      projectMemberService.removeProjectMember({
        actorUserId,
        projectId,
        targetUserId,
      }),
    ).rejects.toMatchObject({
      name: "AppError",
      statusCode: 409,
      code: "FINAL_OWNER_REQUIRED",
    });

    expect(deleteMember).not.toHaveBeenCalled();
  });
});

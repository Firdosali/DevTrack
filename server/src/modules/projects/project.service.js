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
const { requireProjectPermission } = require("./project-membership.service");

const PROJECT_FIELDS = "name key description owner status createdAt updatedAt";
const ACTIVE_ACTOR_ERROR = {
  statusCode: 403,
  code: "PROJECT_ACCESS_DENIED",
};

async function requireActiveActor(
  actorUserId,
  message = "An active user is required to access projects.",
) {
  const activeUser = await User.exists({
    _id: actorUserId,
    status: "active",
  });

  if (!activeUser) {
    throw new AppError(
      ACTIVE_ACTOR_ERROR.statusCode,
      ACTIVE_ACTOR_ERROR.code,
      message,
    );
  }
}

function isTransactionUnsupported(error) {
  return (
    error?.code === 20 &&
    /Transaction numbers are only allowed on a replica set member or mongos/i.test(
      error.message,
    )
  );
}

async function createProject({ actorUserId, input }) {
  await requireActiveActor(
    actorUserId,
    "An active user is required to create a project.",
  );

  const project = await Project.create({
    name: input.name,
    key: input.key,
    description: input.description ?? "",
    owner: actorUserId,
  });

  try {
    await ProjectMember.create({
      projectId: project._id,
      userId: actorUserId,
      role: "owner",
    });
  } catch (membershipError) {
    try {
      await Project.deleteOne({ _id: project._id });
    } catch (rollbackError) {
      throw new AggregateError(
        [membershipError, rollbackError],
        "Project owner membership creation and project rollback both failed.",
      );
    }

    throw membershipError;
  }

  return project;
}

async function listProjects({ actorUserId, query }) {
  await requireActiveActor(actorUserId);

  const page = query.page;
  const limit = query.limit;
  const sortDirection = query.sortOrder === "asc" ? 1 : -1;
  const sort = {
    [query.sortBy]: sortDirection,
    _id: sortDirection,
  };
  const memberships = await ProjectMember.find({ userId: actorUserId })
    .select("projectId")
    .lean();
  const projectIds = memberships.map((membership) => membership.projectId);
  const [projects, total] = await Promise.all([
    Project.find({ _id: { $in: projectIds } })
      .select(PROJECT_FIELDS)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Project.countDocuments({ _id: { $in: projectIds } }),
  ]);

  return {
    data: projects,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

async function getProject({ actorUserId, projectId }) {
  await requireProjectPermission({
    projectId,
    userId: actorUserId,
    permission: "read",
  });

  const project = await Project.findById(projectId)
    .select(PROJECT_FIELDS)
    .lean();

  if (!project) {
    throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
  }

  return project;
}

async function updateProject({ actorUserId, projectId, input }) {
  await requireProjectPermission({
    projectId,
    userId: actorUserId,
    permission: "update",
  });

  const project = await Project.findByIdAndUpdate(
    projectId,
    { $set: input },
    { new: true, runValidators: true },
  )
    .select(PROJECT_FIELDS)
    .lean();

  if (!project) {
    throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
  }

  return project;
}

async function archiveProject({ actorUserId, projectId }) {
  await requireProjectPermission({
    projectId,
    userId: actorUserId,
    permission: "archive",
  });

  const project = await Project.findByIdAndUpdate(
    projectId,
    { $set: { status: "archived" } },
    { new: true, runValidators: true },
  )
    .select(PROJECT_FIELDS)
    .lean();

  if (!project) {
    throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
  }

  return project;
}

async function deleteProject({ actorUserId, projectId }) {
  await requireProjectPermission({
    projectId,
    userId: actorUserId,
    permission: "delete",
  });

  let session;
  let deletedProject;
  let transactionUnsupported = false;

  try {
    session = await mongoose.startSession();

    await session.withTransaction(async () => {
      const project = await Project.findById(projectId).session(session);

      if (!project) {
        throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
      }

      const deletion = await Project.deleteOne({ _id: projectId }, { session });

      if (deletion.deletedCount !== 1) {
        throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
      }

      await Promise.all([
        ProjectMember.deleteMany({ projectId }, { session }),
        Issue.deleteMany({ projectId }, { session }),
        IssueComment.deleteMany({ projectId }, { session }),
        ActivityEvent.deleteMany({ projectId }, { session }),
        ProjectCounter.deleteMany({ projectId }, { session }),
      ]);
      deletedProject = project;
    });

    return deletedProject;
  } catch (error) {
    if (!isTransactionUnsupported(error)) {
      throw error;
    }
    transactionUnsupported = true;
  } finally {
    if (session) {
      await session.endSession();
    }
  }

  if (transactionUnsupported) {
    // Fail closed rather than risk leaving project/member references inconsistent.
    throw new AppError(
      503,
      "TRANSACTIONS_REQUIRED",
      "Project deletion requires a MongoDB deployment that supports transactions.",
    );
  }

  return deletedProject;
}

module.exports = {
  archiveProject,
  createProject,
  deleteProject,
  getProject,
  listProjects,
  updateProject,
};

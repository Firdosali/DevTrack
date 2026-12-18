const mongoose = require("mongoose");
const AppError = require("../../errors/app-error");
const { Project, ProjectMember, User } = require("../../models");
const { requireProjectPermission } = require("./project-membership.service");
const { PROJECT_ROLES } = require("./project.roles");

const MEMBER_USER_FIELDS = "email name avatarUrl status";
const TRANSACTION_UNSUPPORTED_MESSAGE =
  "Project ownership changes require MongoDB transaction support.";

function isTransactionUnsupported(error) {
  return (
    error?.code === 20 &&
    /Transaction numbers are only allowed on a replica set member or mongos/i.test(
      error.message,
    )
  );
}

function attachSession(query, session) {
  return session && typeof query.session === "function"
    ? query.session(session)
    : query;
}

async function withProjectOwnershipTransaction(projectId, operation) {
  let session;
  let result;

  try {
    session = await mongoose.startSession();
    await session.withTransaction(async () => {
      const lock = await Project.updateOne(
        { _id: projectId },
        { $inc: { ownerRevision: 1 } },
        { session, timestamps: false },
      );

      if (lock.matchedCount !== 1) {
        throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
      }

      result = await operation(session);
    });

    return result;
  } catch (error) {
    if (isTransactionUnsupported(error)) {
      throw new AppError(
        503,
        "TRANSACTIONS_REQUIRED",
        TRANSACTION_UNSUPPORTED_MESSAGE,
      );
    }

    throw error;
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}

function formatProjectMember(membership, user) {
  return {
    id: membership._id.toString(),
    projectId: membership.projectId.toString(),
    userId: membership.userId.toString(),
    role: membership.role,
    user: user
      ? {
          id: user._id.toString(),
          email: user.email,
          name: user.name,
          avatarUrl: user.avatarUrl,
          status: user.status,
        }
      : null,
    createdAt: membership.createdAt,
    updatedAt: membership.updatedAt,
  };
}

async function requireExistingProject(projectId) {
  const project = await Project.findById(projectId).select("owner").lean();

  if (!project) {
    throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
  }

  return project;
}

async function loadProject(projectId, session) {
  const project = await attachSession(
    Project.findById(projectId).select("owner"),
    session,
  ).lean();

  if (!project) {
    throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
  }

  return project;
}

async function ensureNotFinalOwner({
  project,
  projectId,
  targetUserId,
  session,
}) {
  const remainingOwner = await attachSession(
    ProjectMember.findOne({
      projectId,
      role: PROJECT_ROLES.OWNER,
      userId: { $ne: targetUserId },
    }).select("userId"),
    session,
  ).lean();

  if (!remainingOwner) {
    throw new AppError(
      409,
      "FINAL_OWNER_REQUIRED",
      "A project must retain at least one owner.",
    );
  }

  if (project.owner.toString() === targetUserId.toString()) {
    const updatedProject = await Project.updateOne(
      { _id: projectId, owner: targetUserId },
      { $set: { owner: remainingOwner.userId } },
      { session },
    );

    if (updatedProject.matchedCount !== 1) {
      throw new AppError(
        409,
        "FINAL_OWNER_REQUIRED",
        "A project must retain at least one owner.",
      );
    }
  }
}

async function loadTargetUser(targetUserId, session) {
  return attachSession(
    User.findById(targetUserId).select(MEMBER_USER_FIELDS),
    session,
  ).lean();
}

async function addOwnerProjectMember({ actorUserId, projectId, input }) {
  let addedMembership;
  let targetUser;

  await withProjectOwnershipTransaction(projectId, async (session) => {
    const actorMembership = await requireProjectPermission({
      projectId,
      userId: actorUserId,
      permission: "manageMembers",
      session,
    });

    if (actorMembership.role !== PROJECT_ROLES.OWNER) {
      throw new AppError(
        403,
        "PROJECT_PERMISSION_DENIED",
        "Only a project owner can assign the owner role.",
      );
    }

    targetUser = await attachSession(
      User.findOne({ email: input.email, status: "active" }).select(
        MEMBER_USER_FIELDS,
      ),
      session,
    ).lean();

    if (!targetUser) {
      throw new AppError(
        404,
        "USER_NOT_FOUND",
        "No active user was found with that email.",
      );
    }

    const existingMembership = await attachSession(
      ProjectMember.exists({ projectId, userId: targetUser._id }),
      session,
    );

    if (existingMembership) {
      throw new AppError(
        409,
        "DUPLICATE_RESOURCE",
        "This user is already a member of the project.",
      );
    }

    [addedMembership] = await ProjectMember.create(
      [
        {
          projectId,
          userId: targetUser._id,
          role: PROJECT_ROLES.OWNER,
        },
      ],
      { session },
    );
  });

  return formatProjectMember(addedMembership, targetUser);
}

async function listProjectMembers({ actorUserId, projectId, query }) {
  await requireProjectPermission({
    projectId,
    userId: actorUserId,
    permission: "read",
  });
  await requireExistingProject(projectId);

  const filter = { projectId };
  if (query.role) {
    filter.role = query.role;
  }

  const page = query.page;
  const limit = query.limit;
  const sortDirection = query.sortOrder === "asc" ? 1 : -1;
  const sort = {
    [query.sortBy]: sortDirection,
    _id: sortDirection,
  };

  const [memberships, total] = await Promise.all([
    ProjectMember.find(filter)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("userId", MEMBER_USER_FIELDS)
      .lean(),
    ProjectMember.countDocuments(filter),
  ]);

  const data = memberships.map((membership) => {
    const populatedUser =
      membership.userId &&
      typeof membership.userId === "object" &&
      membership.userId._id
        ? membership.userId
        : null;
    const normalizedMembership = {
      ...membership,
      userId: populatedUser ? populatedUser._id : membership.userId,
    };

    return formatProjectMember(normalizedMembership, populatedUser);
  });

  return {
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

async function addProjectMember({ actorUserId, projectId, input }) {
  if (input.role === PROJECT_ROLES.OWNER) {
    return addOwnerProjectMember({ actorUserId, projectId, input });
  }

  await requireProjectPermission({
    projectId,
    userId: actorUserId,
    permission: "manageMembers",
  });
  await requireExistingProject(projectId);

  const targetUser = await User.findOne({
    email: input.email,
    status: "active",
  })
    .select(MEMBER_USER_FIELDS)
    .lean();

  if (!targetUser) {
    throw new AppError(
      404,
      "USER_NOT_FOUND",
      "No active user was found with that email.",
    );
  }

  const existingMembership = await ProjectMember.exists({
    projectId,
    userId: targetUser._id,
  });

  if (existingMembership) {
    throw new AppError(
      409,
      "DUPLICATE_RESOURCE",
      "This user is already a member of the project.",
    );
  }

  const membership = await ProjectMember.create({
    projectId,
    userId: targetUser._id,
    role: input.role,
  });

  return formatProjectMember(membership, targetUser);
}

async function updateProjectMemberRole({
  actorUserId,
  projectId,
  targetUserId,
  input,
}) {
  return withProjectOwnershipTransaction(projectId, async (session) => {
    const actorMembership = await requireProjectPermission({
      projectId,
      userId: actorUserId,
      permission: "manageMembers",
      session,
    });
    const targetMembership = await attachSession(
      ProjectMember.findOne({ projectId, userId: targetUserId }),
      session,
    ).lean();

    if (!targetMembership) {
      throw new AppError(
        404,
        "PROJECT_MEMBER_NOT_FOUND",
        "Project member not found.",
      );
    }

    const touchesOwnerRole =
      targetMembership.role === PROJECT_ROLES.OWNER ||
      input.role === PROJECT_ROLES.OWNER;

    if (touchesOwnerRole && actorMembership.role !== PROJECT_ROLES.OWNER) {
      throw new AppError(
        403,
        "PROJECT_PERMISSION_DENIED",
        "Only a project owner can modify owner memberships.",
      );
    }

    const project = await loadProject(projectId, session);

    if (
      targetMembership.role === PROJECT_ROLES.OWNER &&
      input.role !== PROJECT_ROLES.OWNER
    ) {
      await ensureNotFinalOwner({
        project,
        projectId,
        targetUserId,
        session,
      });
    }

    const updatedMembership = await attachSession(
      ProjectMember.findOneAndUpdate(
        { _id: targetMembership._id, projectId },
        { $set: { role: input.role } },
        { returnDocument: "after", runValidators: true, session },
      ),
      session,
    ).lean();

    if (!updatedMembership) {
      throw new AppError(
        404,
        "PROJECT_MEMBER_NOT_FOUND",
        "Project member not found.",
      );
    }

    const targetUser = await loadTargetUser(targetUserId, session);
    return formatProjectMember(updatedMembership, targetUser);
  });
}

async function removeProjectMember({ actorUserId, projectId, targetUserId }) {
  await withProjectOwnershipTransaction(projectId, async (session) => {
    const actorMembership = await requireProjectPermission({
      projectId,
      userId: actorUserId,
      permission: "manageMembers",
      session,
    });
    const targetMembership = await attachSession(
      ProjectMember.findOne({ projectId, userId: targetUserId }),
      session,
    ).lean();

    if (!targetMembership) {
      throw new AppError(
        404,
        "PROJECT_MEMBER_NOT_FOUND",
        "Project member not found.",
      );
    }

    if (
      targetMembership.role === PROJECT_ROLES.OWNER &&
      actorMembership.role !== PROJECT_ROLES.OWNER
    ) {
      throw new AppError(
        403,
        "PROJECT_PERMISSION_DENIED",
        "Only a project owner can remove a project owner.",
      );
    }

    if (targetMembership.role === PROJECT_ROLES.OWNER) {
      const project = await loadProject(projectId, session);
      await ensureNotFinalOwner({
        project,
        projectId,
        targetUserId,
        session,
      });
    }

    const deletion = await ProjectMember.deleteOne(
      { _id: targetMembership._id, projectId },
      { session },
    );

    if (deletion.deletedCount !== 1) {
      throw new AppError(
        404,
        "PROJECT_MEMBER_NOT_FOUND",
        "Project member not found.",
      );
    }
  });
}

module.exports = {
  addProjectMember,
  listProjectMembers,
  removeProjectMember,
  updateProjectMemberRole,
};

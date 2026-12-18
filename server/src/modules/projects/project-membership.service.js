const mongoose = require("mongoose");
const AppError = require("../../errors/app-error");
const { ProjectMember, User } = require("../../models");
const { PROJECT_PERMISSION_ROLES } = require("./project.roles");

async function requireProjectPermission({
  projectId,
  userId,
  permission,
  session,
}) {
  const allowedRoles = PROJECT_PERMISSION_ROLES[permission];

  if (!allowedRoles) {
    throw new Error(`Unknown project permission: ${permission}`);
  }

  if (
    !mongoose.isValidObjectId(projectId) ||
    !mongoose.isValidObjectId(userId)
  ) {
    throw new AppError(
      400,
      "INVALID_IDENTIFIER",
      "A supplied identifier is invalid.",
    );
  }

  let membershipQuery = ProjectMember.findOne({ projectId, userId });
  if (session && typeof membershipQuery.session === "function") {
    membershipQuery = membershipQuery.session(session);
  }
  const membership = await membershipQuery;

  let activeUserQuery = User.exists({ _id: userId, status: "active" });
  if (session && typeof activeUserQuery.session === "function") {
    activeUserQuery = activeUserQuery.session(session);
  }

  if (!membership || !(await activeUserQuery)) {
    throw new AppError(
      403,
      "PROJECT_ACCESS_DENIED",
      "You do not have access to this project.",
    );
  }

  if (!allowedRoles.includes(membership.role)) {
    throw new AppError(
      403,
      "PROJECT_PERMISSION_DENIED",
      "Your project role does not allow this action.",
    );
  }

  return membership;
}

module.exports = {
  requireProjectPermission,
};

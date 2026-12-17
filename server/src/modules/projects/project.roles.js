const PROJECT_ROLES = Object.freeze({
  OWNER: "owner",
  ADMIN: "admin",
  MEMBER: "member",
  VIEWER: "viewer",
});

const PROJECT_PERMISSION_ROLES = Object.freeze({
  read: [
    PROJECT_ROLES.OWNER,
    PROJECT_ROLES.ADMIN,
    PROJECT_ROLES.MEMBER,
    PROJECT_ROLES.VIEWER,
  ],
  update: [PROJECT_ROLES.OWNER, PROJECT_ROLES.ADMIN],
  manageMembers: [PROJECT_ROLES.OWNER, PROJECT_ROLES.ADMIN],
  archive: [PROJECT_ROLES.OWNER],
  delete: [PROJECT_ROLES.OWNER],
});

module.exports = {
  PROJECT_PERMISSION_ROLES,
  PROJECT_ROLES,
};

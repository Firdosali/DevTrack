const projectMemberService = require("./project-member.service");

async function listProjectMembers(request, response) {
  const result = await projectMemberService.listProjectMembers({
    actorUserId: request.auth.userId,
    projectId: request.validated.params.projectId,
    query: request.validated.query,
  });

  return response.status(200).json(result);
}

async function addProjectMember(request, response) {
  const member = await projectMemberService.addProjectMember({
    actorUserId: request.auth.userId,
    projectId: request.validated.params.projectId,
    input: request.validated.body,
  });

  return response.status(201).json({ data: member });
}

async function updateProjectMemberRole(request, response) {
  const member = await projectMemberService.updateProjectMemberRole({
    actorUserId: request.auth.userId,
    projectId: request.validated.params.projectId,
    targetUserId: request.validated.params.userId,
    input: request.validated.body,
  });

  return response.status(200).json({ data: member });
}

async function removeProjectMember(request, response) {
  await projectMemberService.removeProjectMember({
    actorUserId: request.auth.userId,
    projectId: request.validated.params.projectId,
    targetUserId: request.validated.params.userId,
  });

  return response.status(204).end();
}

module.exports = {
  addProjectMember,
  listProjectMembers,
  removeProjectMember,
  updateProjectMemberRole,
};

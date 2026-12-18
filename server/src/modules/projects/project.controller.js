const projectService = require("./project.service");

async function createProject(request, response) {
  const project = await projectService.createProject({
    actorUserId: request.auth.userId,
    input: request.validated.body,
  });

  return response.status(201).json({ data: project });
}

async function listProjects(request, response) {
  const result = await projectService.listProjects({
    actorUserId: request.auth.userId,
    query: request.validated.query,
  });

  return response.status(200).json(result);
}

async function getProject(request, response) {
  const project = await projectService.getProject({
    actorUserId: request.auth.userId,
    projectId: request.validated.params.projectId,
  });

  return response.status(200).json({ data: project });
}

async function updateProject(request, response) {
  const project = await projectService.updateProject({
    actorUserId: request.auth.userId,
    projectId: request.validated.params.projectId,
    input: request.validated.body,
  });

  return response.status(200).json({ data: project });
}

async function archiveProject(request, response) {
  const project = await projectService.archiveProject({
    actorUserId: request.auth.userId,
    projectId: request.validated.params.projectId,
  });

  return response.status(200).json({ data: project });
}

async function deleteProject(request, response) {
  await projectService.deleteProject({
    actorUserId: request.auth.userId,
    projectId: request.validated.params.projectId,
  });

  return response.status(204).end();
}

module.exports = {
  archiveProject,
  createProject,
  deleteProject,
  getProject,
  listProjects,
  updateProject,
};

const issueService = require("./issue.service");

async function createIssue(request, response) {
  const issue = await issueService.createIssue({
    actorUserId: request.auth.userId,
    projectId: request.validated.params.projectId,
    input: request.validated.body,
  });

  return response.status(201).json({ data: issue });
}

async function listIssues(request, response) {
  const result = await issueService.listIssues({
    actorUserId: request.auth.userId,
    projectId: request.validated.params.projectId,
    query: request.validated.query,
  });

  return response.status(200).json(result);
}

async function getIssue(request, response) {
  const issue = await issueService.getIssue({
    actorUserId: request.auth.userId,
    projectId: request.validated.params.projectId,
    issueId: request.validated.params.issueId,
  });

  return response.status(200).json({ data: issue });
}

async function updateIssue(request, response) {
  const issue = await issueService.updateIssue({
    actorUserId: request.auth.userId,
    projectId: request.validated.params.projectId,
    issueId: request.validated.params.issueId,
    input: request.validated.body,
  });

  return response.status(200).json({ data: issue });
}

async function deleteIssue(request, response) {
  await issueService.deleteIssue({
    actorUserId: request.auth.userId,
    projectId: request.validated.params.projectId,
    issueId: request.validated.params.issueId,
  });

  return response.status(204).end();
}

async function createComment(request, response) {
  const comment = await issueService.createComment({
    actorUserId: request.auth.userId,
    projectId: request.validated.params.projectId,
    issueId: request.validated.params.issueId,
    input: request.validated.body,
  });

  return response.status(201).json({ data: comment });
}

async function listComments(request, response) {
  const result = await issueService.listComments({
    actorUserId: request.auth.userId,
    projectId: request.validated.params.projectId,
    issueId: request.validated.params.issueId,
    query: request.validated.query,
  });

  return response.status(200).json(result);
}

async function listActivity(request, response) {
  const result = await issueService.listActivity({
    actorUserId: request.auth.userId,
    projectId: request.validated.params.projectId,
    issueId: request.validated.params.issueId,
    query: request.validated.query,
  });

  return response.status(200).json(result);
}

module.exports = {
  createComment,
  createIssue,
  deleteIssue,
  getIssue,
  listActivity,
  listComments,
  listIssues,
  updateIssue,
};

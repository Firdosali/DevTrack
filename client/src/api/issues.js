import { apiRequest, withQuery } from "./client";

const issuesPath = (projectId) =>
  `/projects/${encodeURIComponent(projectId)}/issues`;
const issuePath = (projectId, issueId) =>
  `${issuesPath(projectId)}/${encodeURIComponent(issueId)}`;

export const listIssues = (projectId, query) =>
  apiRequest(withQuery(issuesPath(projectId), query));

export const getIssue = (projectId, issueId) =>
  apiRequest(issuePath(projectId, issueId));

export const createIssue = (projectId, input) =>
  apiRequest(issuesPath(projectId), { body: input, method: "POST" });

export const updateIssue = (projectId, issueId, input) =>
  apiRequest(issuePath(projectId, issueId), {
    body: input,
    method: "PATCH",
  });

export const deleteIssue = (projectId, issueId) =>
  apiRequest(issuePath(projectId, issueId), { method: "DELETE" });

export const listComments = (projectId, issueId, query) =>
  apiRequest(withQuery(`${issuePath(projectId, issueId)}/comments`, query));

export const createComment = (projectId, issueId, input) =>
  apiRequest(`${issuePath(projectId, issueId)}/comments`, {
    body: input,
    method: "POST",
  });

export const listActivity = (projectId, issueId, query) =>
  apiRequest(withQuery(`${issuePath(projectId, issueId)}/activity`, query));

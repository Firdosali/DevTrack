import { apiRequest, withQuery } from "./client";

const membersPath = (projectId) =>
  `/projects/${encodeURIComponent(projectId)}/members`;
const memberPath = (projectId, userId) =>
  `${membersPath(projectId)}/${encodeURIComponent(userId)}`;

export const listProjectMembers = (projectId, query) =>
  apiRequest(withQuery(membersPath(projectId), query));

export const addProjectMember = (projectId, input) =>
  apiRequest(membersPath(projectId), { body: input, method: "POST" });

export const updateProjectMember = (projectId, userId, input) =>
  apiRequest(memberPath(projectId, userId), {
    body: input,
    method: "PATCH",
  });

export const removeProjectMember = (projectId, userId) =>
  apiRequest(memberPath(projectId, userId), { method: "DELETE" });

import { apiRequest, withQuery } from "./client";

export const listProjects = (query) =>
  apiRequest(withQuery("/projects", query));

export const getProject = (projectId) =>
  apiRequest(`/projects/${encodeURIComponent(projectId)}`);

export const createProject = (input) =>
  apiRequest("/projects", { body: input, method: "POST" });

export const updateProject = (projectId, input) =>
  apiRequest(`/projects/${encodeURIComponent(projectId)}`, {
    body: input,
    method: "PATCH",
  });

export const archiveProject = (projectId) =>
  apiRequest(`/projects/${encodeURIComponent(projectId)}/archive`, {
    method: "POST",
  });

export const deleteProject = (projectId) =>
  apiRequest(`/projects/${encodeURIComponent(projectId)}`, {
    method: "DELETE",
  });

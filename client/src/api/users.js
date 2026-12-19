import { apiRequest } from "./client";

export const getProfile = () => apiRequest("/users/me");

export const updateProfile = (input) =>
  apiRequest("/users/me", { body: input, method: "PATCH" });

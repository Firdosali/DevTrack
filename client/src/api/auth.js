import { apiRequest } from "./client";

export const register = (input) =>
  apiRequest("/auth/register", { body: input, method: "POST" });

export const login = (input) =>
  apiRequest("/auth/login", { body: input, method: "POST" });

export const getCurrentUser = () => apiRequest("/auth/me");

export const logout = () => apiRequest("/auth/logout", { method: "POST" });

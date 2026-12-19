const API_BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:3001/api/v1"
).replace(/\/+$/, "");
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export class ApiError extends Error {
  constructor({
    code = "API_ERROR",
    details,
    message = "The request could not be completed.",
    requestId,
    status,
  }) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.details = details;
    this.requestId = requestId;
    this.status = status;
  }
}

function getCsrfToken() {
  const csrfCookie = document.cookie
    .split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith("devtrack.csrf="));

  return csrfCookie?.slice("devtrack.csrf=".length);
}

async function readResponseBody(response) {
  if (response.status === 204) {
    return null;
  }

  const text = await response.text();
  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError({
      code: "INVALID_API_RESPONSE",
      message: "The server returned a response DevTrack could not read.",
      requestId: response.headers.get("X-Request-ID") ?? undefined,
      status: response.status,
    });
  }
}

export async function apiRequest(
  path,
  { body, headers, method = "GET", signal } = {},
) {
  const normalizedMethod = method.toUpperCase();
  const requestHeaders = new Headers(headers);
  requestHeaders.set("Accept", "application/json");

  let requestBody;
  if (body !== undefined) {
    requestHeaders.set("Content-Type", "application/json");
    requestBody = JSON.stringify(body);
  }

  if (MUTATING_METHODS.has(normalizedMethod)) {
    const csrfToken = getCsrfToken();
    if (csrfToken) {
      requestHeaders.set("X-CSRF-Token", csrfToken);
    }
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    body: requestBody,
    credentials: "include",
    headers: requestHeaders,
    method: normalizedMethod,
    signal,
  });
  const payload = await readResponseBody(response);

  if (!response.ok) {
    const error = payload?.error;
    throw new ApiError({
      code: error?.code,
      details: error?.details,
      message: error?.message,
      requestId:
        error?.requestId ?? response.headers.get("X-Request-ID") ?? undefined,
      status: response.status,
    });
  }

  return payload;
}

export function withQuery(path, query = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") {
      search.set(key, String(value));
    }
  }

  const queryString = search.toString();
  return queryString ? `${path}?${queryString}` : path;
}

const LOCALHOST_HOSTNAMES = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
]);

function isLoopbackHostname(hostname) {
  return (
    LOCALHOST_HOSTNAMES.has(hostname) ||
    hostname.startsWith("127.") ||
    hostname === "::1"
  );
}

function resolveApiBaseUrl(env = import.meta.env) {
  const apiUrl = env.VITE_API_URL;
  if (apiUrl) {
    if (
      apiUrl.startsWith("/") &&
      !apiUrl.startsWith("//") &&
      !apiUrl.includes("\\")
    ) {
      return apiUrl.replace(/\/+$/, "");
    }
    if (apiUrl.startsWith("//") || apiUrl.includes("\\")) {
      throw new Error(
        `Invalid VITE_API_URL: "${apiUrl}". Use a same-origin path such as /api/v1 or an absolute http(s) URL.`,
      );
    }

    let parsed;
    try {
      parsed = new URL(apiUrl);
    } catch {
      throw new Error(
        `Invalid VITE_API_URL: "${apiUrl}". Must be a valid HTTP(S) URL.`,
      );
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error(
        `Invalid VITE_API_URL: "${apiUrl}". Only http:// and https:// URLs are supported.`,
      );
    }

    if (env.PROD) {
      if (parsed.protocol !== "https:") {
        throw new Error(
          `Invalid VITE_API_URL: "${apiUrl}". Production requires https://.`,
        );
      }
      if (isLoopbackHostname(parsed.hostname)) {
        throw new Error(
          `Invalid VITE_API_URL: "${apiUrl}". Production cannot use a loopback/localhost API host.`,
        );
      }
    }

    return apiUrl.replace(/\/+$/, "");
  }

  if (env.PROD) {
    throw new Error(
      "VITE_API_URL is required in production. Set it to your backend base URL, e.g. https://api.example.com/api/v1",
    );
  }

  return "http://localhost:3001/api/v1";
}

const API_BASE_URL = resolveApiBaseUrl();
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export { resolveApiBaseUrl };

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

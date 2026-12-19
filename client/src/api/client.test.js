import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiRequest, resolveApiBaseUrl, withQuery } from "./client";

function jsonResponse(status, payload, headers = {}) {
  return {
    headers: new Headers(headers),
    ok: status >= 200 && status < 300,
    status,
    text: async () => (payload === null ? "" : JSON.stringify(payload)),
  };
}

describe("API client", () => {
  afterEach(() => {
    document.cookie = "devtrack.csrf=; Max-Age=0; Path=/";
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("uses credentialed requests and reads successful JSON responses", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { data: { id: "user-1" } }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiRequest("/auth/me")).resolves.toEqual({
      data: { id: "user-1" },
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:3001/api/v1/auth/me",
      expect.objectContaining({
        credentials: "include",
        method: "GET",
      }),
    );
  });

  it("sends a readable CSRF cookie with authenticated mutations", async () => {
    document.cookie = "devtrack.csrf=csrf-token-value; Path=/";
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { data: { id: "project-1" } }));
    vi.stubGlobal("fetch", fetchMock);

    await apiRequest("/projects", {
      body: { key: "WEB", name: "Website" },
      method: "POST",
    });

    const [, options] = fetchMock.mock.calls[0];
    expect(options.headers.get("X-CSRF-Token")).toBe("csrf-token-value");
    expect(options.headers.get("Content-Type")).toBe("application/json");
    expect(options.body).toBe(JSON.stringify({ key: "WEB", name: "Website" }));
    expect(options.credentials).toBe("include");
  });

  it("does not invent a CSRF token when the readable cookie is absent", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(204, null));
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiRequest("/auth/logout", { method: "POST" })).resolves.toBe(
      null,
    );
    expect(fetchMock.mock.calls[0][1].headers.has("X-CSRF-Token")).toBe(false);
  });

  it("exposes the backend error contract as a typed API error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(
          403,
          {
            error: {
              code: "CSRF_VALIDATION_FAILED",
              details: [{ path: "header", message: "Token mismatch." }],
              message: "CSRF validation failed.",
              requestId: "request-123",
            },
          },
          { "X-Request-ID": "request-123" },
        ),
      ),
    );

    await expect(
      apiRequest("/auth/logout", { method: "POST" }),
    ).rejects.toMatchObject({
      name: "ApiError",
      code: "CSRF_VALIDATION_FAILED",
      details: [{ path: "header", message: "Token mismatch." }],
      message: "CSRF validation failed.",
      requestId: "request-123",
      status: 403,
    });
  });

  it("surfaces invalid JSON instead of treating it as a successful response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        headers: new Headers(),
        ok: true,
        status: 200,
        text: async () => "{",
      }),
    );

    await expect(apiRequest("/projects")).rejects.toBeInstanceOf(ApiError);
    await expect(apiRequest("/projects")).rejects.toMatchObject({
      code: "INVALID_API_RESPONSE",
      status: 200,
    });
  });

  it("serializes only meaningful query parameters", () => {
    expect(
      withQuery("/projects", {
        limit: 20,
        page: 2,
        role: undefined,
        search: "",
        sortOrder: "desc",
      }),
    ).toBe("/projects?limit=20&page=2&sortOrder=desc");
    expect(withQuery("/projects")).toBe("/projects");
  });

  describe("resolveApiBaseUrl", () => {
    it("uses VITE_API_URL when set and strips trailing slashes", () => {
      expect(
        resolveApiBaseUrl({
          VITE_API_URL: "https://api.example.com/api/v1///",
          PROD: false,
        }),
      ).toBe("https://api.example.com/api/v1");
      expect(
        resolveApiBaseUrl({
          VITE_API_URL: "http://localhost:3001/api/v1/",
          PROD: false,
        }),
      ).toBe("http://localhost:3001/api/v1");
    });

    it("rejects an invalid VITE_API_URL", () => {
      expect(() =>
        resolveApiBaseUrl({ VITE_API_URL: "not-a-url", PROD: false }),
      ).toThrow(/Invalid VITE_API_URL/);
      expect(() =>
        resolveApiBaseUrl({ VITE_API_URL: "ht tp://example.com", PROD: false }),
      ).toThrow(/Invalid VITE_API_URL/);
    });

    it("throws in production when VITE_API_URL is missing", () => {
      expect(() =>
        resolveApiBaseUrl({ VITE_API_URL: undefined, PROD: true }),
      ).toThrow(/VITE_API_URL is required in production/);
    });

    it("falls back to localhost in non-production when VITE_API_URL is missing", () => {
      expect(resolveApiBaseUrl({ VITE_API_URL: undefined, PROD: false })).toBe(
        "http://localhost:3001/api/v1",
      );
      expect(resolveApiBaseUrl({ VITE_API_URL: "", PROD: false })).toBe(
        "http://localhost:3001/api/v1",
      );
    });

    it("accepts a valid production HTTPS URL", () => {
      expect(
        resolveApiBaseUrl({
          VITE_API_URL: "https://api.example.com/api/v1",
          PROD: true,
        }),
      ).toBe("https://api.example.com/api/v1");
    });

    it("rejects an HTTP URL in production", () => {
      expect(() =>
        resolveApiBaseUrl({
          VITE_API_URL: "http://api.example.com/api/v1",
          PROD: true,
        }),
      ).toThrow(/Production requires https/);
    });

    it("rejects an FTP URL in production", () => {
      expect(() =>
        resolveApiBaseUrl({
          VITE_API_URL: "ftp://api.example.com/api/v1",
          PROD: true,
        }),
      ).toThrow(/Only http:\/\/ and https:\/\/ URLs are supported/);
    });

    it("rejects an FTP URL in development", () => {
      expect(() =>
        resolveApiBaseUrl({
          VITE_API_URL: "ftp://api.example.com/api/v1",
          PROD: false,
        }),
      ).toThrow(/Only http:\/\/ and https:\/\/ URLs are supported/);
    });

    it("rejects a localhost API host in production", () => {
      expect(() =>
        resolveApiBaseUrl({
          VITE_API_URL: "https://localhost:3001/api/v1",
          PROD: true,
        }),
      ).toThrow(/Production cannot use a loopback\/localhost API host/);
    });

    it("accepts a same-origin relative API base path in production", () => {
      expect(resolveApiBaseUrl({ VITE_API_URL: "/api/v1", PROD: true })).toBe(
        "/api/v1",
      );
      expect(resolveApiBaseUrl({ VITE_API_URL: "/api/v1/", PROD: true })).toBe(
        "/api/v1",
      );
    });

    it("accepts a same-origin relative API base path in development", () => {
      expect(resolveApiBaseUrl({ VITE_API_URL: "/api/v1", PROD: false })).toBe(
        "/api/v1",
      );
    });

    it("rejects a protocol-relative URL in production", () => {
      expect(() =>
        resolveApiBaseUrl({
          VITE_API_URL: "//evil.example.com/api/v1",
          PROD: true,
        }),
      ).toThrow(/Invalid VITE_API_URL/);
    });

    it("rejects invalid VITE_API_URL values in production", () => {
      expect(() =>
        resolveApiBaseUrl({ VITE_API_URL: "not-a-url", PROD: true }),
      ).toThrow(/Invalid VITE_API_URL/);
      expect(() =>
        resolveApiBaseUrl({
          VITE_API_URL: "ht tp://example.com/api/v1",
          PROD: true,
        }),
      ).toThrow(/Invalid VITE_API_URL/);
    });
  });
});

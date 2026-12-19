import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi, afterEach } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../contexts/auth-context";
import ProjectsList from "./ProjectsList";

function jsonResponse(status, payload) {
  return {
    headers: new Headers(),
    ok: status >= 200 && status < 300,
    status,
    text: async () => (payload === null ? "" : JSON.stringify(payload)),
  };
}

function mockFetch(handlers) {
  const fetchMock = vi.fn().mockImplementation(async (url) => {
    const path = String(url).replace("http://localhost:3001/api/v1", "");
    const handler = handlers.find((h) => h.path === path);
    if (!handler) {
      throw new Error(`No mock handler for ${path}`);
    }
    return handler.response();
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderWithAuth(ui, handlers) {
  mockFetch(handlers);
  return render(
    <MemoryRouter>
      <AuthProvider>{ui}</AuthProvider>
    </MemoryRouter>,
  );
}

describe("ProjectsList", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("shows loading state then projects", async () => {
    const handlers = [
      {
        path: "/auth/me",
        response: () =>
          jsonResponse(200, {
            data: {
              id: "u1",
              email: "me@test.test",
              name: "Me",
              avatarUrl: null,
            },
          }),
      },
      {
        path: "/projects",
        response: () =>
          jsonResponse(200, {
            data: [
              {
                _id: "p1",
                name: "Alpha",
                key: "ALP",
                description: "First project",
                status: "active",
                createdAt: "2026-01-01T00:00:00Z",
                updatedAt: "2026-01-02T00:00:00Z",
              },
              {
                _id: "p2",
                name: "Beta",
                key: "BET",
                description: null,
                status: "active",
                createdAt: "2026-01-01T00:00:00Z",
                updatedAt: "2026-01-03T00:00:00Z",
              },
            ],
            pagination: { page: 1, limit: 20, total: 2, totalPages: 1 },
          }),
      },
    ];

    renderWithAuth(<ProjectsList />, handlers);

    expect(
      screen.getByRole("status", { name: /Loading your projects/i }),
    ).toBeInTheDocument();
    await screen.findByText("Alpha");
    await screen.findByText("Beta");
    expect(screen.getByText("ALP")).toBeInTheDocument();
    expect(screen.getByText("BET")).toBeInTheDocument();
  });

  it("shows empty state when no projects", async () => {
    const handlers = [
      {
        path: "/auth/me",
        response: () =>
          jsonResponse(200, {
            data: {
              id: "u1",
              email: "me@test.test",
              name: "Me",
              avatarUrl: null,
            },
          }),
      },
      {
        path: "/projects",
        response: () =>
          jsonResponse(200, {
            data: [],
            pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
          }),
      },
    ];

    renderWithAuth(<ProjectsList />, handlers);

    await screen.findByText("No projects yet");
    expect(
      screen.getByRole("button", { name: /Create project/i }),
    ).toBeInTheDocument();
  });

  it("fetches projects on load", async () => {
    const handlers = [
      {
        path: "/auth/me",
        response: () =>
          jsonResponse(200, {
            data: {
              id: "u1",
              email: "me@test.test",
              name: "Me",
              avatarUrl: null,
            },
          }),
      },
      {
        path: "/projects",
        response: () =>
          jsonResponse(200, {
            data: [],
            pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
          }),
      },
    ];

    renderWithAuth(<ProjectsList />, handlers);

    await screen.findByText("No projects yet");
    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:3001/api/v1/projects",
      expect.objectContaining({ method: "GET", credentials: "include" }),
    );
  });

  it("shows error state on load failure", async () => {
    const handlers = [
      {
        path: "/auth/me",
        response: () =>
          jsonResponse(200, {
            data: {
              id: "u1",
              email: "me@test.test",
              name: "Me",
              avatarUrl: null,
            },
          }),
      },
      {
        path: "/projects",
        response: () =>
          jsonResponse(500, {
            error: {
              code: "SERVER_ERROR",
              message: "Something went wrong",
              requestId: "r1",
            },
          }),
      },
    ];

    renderWithAuth(<ProjectsList />, handlers);

    await screen.findByText("Something went wrong");
    expect(
      screen.getByRole("button", { name: /Try again/i }),
    ).toBeInTheDocument();
  });
});

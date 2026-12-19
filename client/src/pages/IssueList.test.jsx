import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, afterEach } from "vitest";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "../contexts/auth-context";
import IssueList from "./IssueList";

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
    const path = String(url)
      .replace("http://localhost:3001/api/v1", "")
      .split("?")[0];
    const handler = handlers.find((h) => h.path === path);
    if (!handler) {
      throw new Error(`No mock handler for ${path}`);
    }
    return handler.response();
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderWithAuth(handlers) {
  mockFetch(handlers);
  return render(
    <MemoryRouter initialEntries={["/projects/p1/issues"]}>
      <AuthProvider>
        <Routes>
          <Route path="/projects/:projectId/issues" element={<IssueList />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

const meHandler = {
  path: "/auth/me",
  response: () =>
    jsonResponse(200, {
      data: { id: "u1", email: "me@test.test", name: "Me", avatarUrl: null },
    }),
};

const issuesHandler = {
  path: "/projects/p1/issues",
  response: () =>
    jsonResponse(200, {
      data: [
        {
          id: "issue-1",
          projectId: "p1",
          number: 1,
          title: "Fix login",
          description: "Login is broken",
          status: "open",
          priority: "high",
          reporter: {
            id: "u1",
            email: "me@test.test",
            name: "Me",
            avatarUrl: null,
            status: "active",
          },
          assignee: null,
          labels: ["bug"],
          dueDate: null,
          createdAt: "2026-01-01T00:00:00Z",
          updatedAt: "2026-01-01T00:00:00Z",
        },
        {
          id: "issue-2",
          projectId: "p1",
          number: 2,
          title: "Update docs",
          description: "Update documentation",
          status: "resolved",
          priority: "low",
          reporter: {
            id: "u2",
            email: "dev@test.test",
            name: "Dev",
            avatarUrl: null,
            status: "active",
          },
          assignee: {
            id: "u2",
            email: "dev@test.test",
            name: "Dev",
            avatarUrl: null,
            status: "active",
          },
          labels: [],
          dueDate: null,
          createdAt: "2026-01-02T00:00:00Z",
          updatedAt: "2026-01-03T00:00:00Z",
        },
      ],
      pagination: { page: 1, limit: 20, total: 2, totalPages: 1 },
    }),
};

const membersHandler = {
  path: "/projects/p1/members",
  response: () =>
    jsonResponse(200, {
      data: [
        {
          id: "m1",
          projectId: "p1",
          userId: "u1",
          role: "owner",
          user: {
            id: "u1",
            email: "me@test.test",
            name: "Me",
            avatarUrl: null,
            status: "active",
          },
          createdAt: "2026-01-01T00:00:00Z",
          updatedAt: "2026-01-01T00:00:00Z",
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    }),
};

describe("IssueList", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("loads and displays issues", async () => {
    renderWithAuth([meHandler, issuesHandler, membersHandler]);

    await screen.findByText("Fix login");
    expect(screen.getByText("Update docs")).toBeInTheDocument();
    expect(screen.getByText("#1")).toBeInTheDocument();
    expect(screen.getByText("#2")).toBeInTheDocument();
  });

  it("shows create issue button for owner", async () => {
    renderWithAuth([meHandler, issuesHandler, membersHandler]);

    await screen.findByText("Fix login");
    expect(
      screen.getByRole("button", { name: /Create issue/i }),
    ).toBeInTheDocument();
  });

  it("filters issues by status", async () => {
    renderWithAuth([meHandler, issuesHandler, membersHandler]);

    await screen.findByText("Fix login");
    await userEvent
      .setup()
      .selectOptions(screen.getByLabelText(/Status/i), "open");

    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:3001/api/v1/projects/p1/issues?page=1&limit=20&status=open",
      expect.anything(),
    );
  });

  it("filters issues by assignee", async () => {
    renderWithAuth([meHandler, issuesHandler, membersHandler]);

    await screen.findByText("Fix login");
    await userEvent
      .setup()
      .selectOptions(screen.getByLabelText(/Assignee/i), "u1");

    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:3001/api/v1/projects/p1/issues?page=1&limit=20&assignee=u1",
      expect.anything(),
    );
  });

  it("links to issue detail from card", async () => {
    renderWithAuth([meHandler, issuesHandler, membersHandler]);

    await screen.findByText("Fix login");
    const link = screen.getByRole("link", { name: /Open issue 1: Fix login/i });
    expect(link).toHaveAttribute("href", "/projects/p1/issues/issue-1");
  });
});

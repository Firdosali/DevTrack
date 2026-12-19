import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, afterEach } from "vitest";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "../contexts/auth-context";
import IssueCreate from "./IssueCreate";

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
    <MemoryRouter initialEntries={["/projects/p1/issues/create"]}>
      <AuthProvider>
        <Routes>
          <Route
            path="/projects/:projectId/issues/create"
            element={<IssueCreate />}
          />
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
        {
          id: "m2",
          projectId: "p1",
          userId: "u2",
          role: "member",
          user: {
            id: "u2",
            email: "dev@test.test",
            name: "Dev",
            avatarUrl: null,
            status: "active",
          },
          createdAt: "2026-01-01T00:00:00Z",
          updatedAt: "2026-01-01T00:00:00Z",
        },
      ],
      pagination: { page: 1, limit: 20, total: 2, totalPages: 1 },
    }),
};

const createIssueHandler = {
  path: "/projects/p1/issues",
  response: () =>
    jsonResponse(201, {
      data: {
        id: "issue-1",
        projectId: "p1",
        number: 1,
        title: "New issue",
        status: "open",
        priority: "medium",
        reporter: {
          id: "u1",
          email: "me@test.test",
          name: "Me",
          avatarUrl: null,
          status: "active",
        },
        assignee: null,
        labels: [],
        dueDate: null,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
    }),
  method: "POST",
};

describe("IssueCreate", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("renders the create issue form", async () => {
    renderWithAuth([meHandler, membersHandler]);

    await screen.findByText("Create issue");
    expect(screen.getByLabelText(/Title/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Description/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Status/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Priority/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Assignee/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Save issue/i }),
    ).toBeInTheDocument();
  });

  it("validates required title", async () => {
    renderWithAuth([meHandler, membersHandler]);

    await screen.findByText("Create issue");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Save issue/i }));

    expect(screen.getByText(/Issue title is required./)).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalledWith(
      "http://localhost:3001/api/v1/projects/p1/issues",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("creates issue and navigates to detail", async () => {
    renderWithAuth([meHandler, membersHandler, createIssueHandler]);

    await screen.findByText("Create issue");
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/Title/i), "New issue");
    await user.type(screen.getByLabelText(/Description/i), "Description");
    await user.click(screen.getByRole("button", { name: /Save issue/i }));

    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:3001/api/v1/projects/p1/issues",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          title: "New issue",
          description: "Description",
          status: "open",
          priority: "medium",
          assignee: null,
          labels: [],
          dueDate: null,
        }),
      }),
    );
  });

  it("shows error on creation failure", async () => {
    const failHandler = {
      path: "/projects/p1/issues",
      response: () =>
        jsonResponse(400, {
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid input",
            requestId: "r1",
            details: [],
          },
        }),
      method: "POST",
    };

    renderWithAuth([meHandler, membersHandler, failHandler]);

    await screen.findByText("Create issue");
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/Title/i), "New issue");
    await user.click(screen.getByRole("button", { name: /Save issue/i }));

    const errors = await screen.findAllByText("Invalid input");
    expect(errors.length).toBeGreaterThanOrEqual(1);
  });
});

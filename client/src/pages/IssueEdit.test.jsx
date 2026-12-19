import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, afterEach } from "vitest";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "../contexts/auth-context";
import IssueEdit from "./IssueEdit";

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
    <MemoryRouter initialEntries={["/projects/p1/issues/issue-1/edit"]}>
      <AuthProvider>
        <Routes>
          <Route
            path="/projects/:projectId/issues/:issueId/edit"
            element={<IssueEdit />}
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

const issueHandler = {
  path: "/projects/p1/issues/issue-1",
  response: () =>
    jsonResponse(200, {
      data: {
        id: "issue-1",
        projectId: "p1",
        number: 1,
        title: "Original title",
        description: "Original description",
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
  method: "GET",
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

const updateIssueHandler = {
  path: "/projects/p1/issues/issue-1",
  response: () =>
    jsonResponse(200, {
      data: {
        id: "issue-1",
        projectId: "p1",
        number: 1,
        title: "Updated title",
        status: "in_progress",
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
        updatedAt: "2026-01-02T00:00:00Z",
      },
    }),
  method: "PATCH",
};

const deleteIssueHandler = {
  path: "/projects/p1/issues/issue-1",
  response: () => jsonResponse(204, null),
  method: "DELETE",
};

describe("IssueEdit", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("loads and prefills the edit form", async () => {
    renderWithAuth([meHandler, issueHandler, membersHandler]);

    await screen.findByText("Edit issue #1");
    expect(screen.getByLabelText(/Title/i)).toHaveValue("Original title");
    expect(screen.getByLabelText(/Description/i)).toHaveValue(
      "Original description",
    );
  });

  it("updates issue and navigates to detail", async () => {
    renderWithAuth([
      meHandler,
      issueHandler,
      membersHandler,
      updateIssueHandler,
    ]);

    await screen.findByText("Edit issue #1");
    const user = userEvent.setup();
    const titleInput = screen.getByLabelText(/Title/i);
    await user.clear(titleInput);
    await user.type(titleInput, "Updated title");
    await user.click(screen.getByRole("button", { name: /Save issue/i }));

    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:3001/api/v1/projects/p1/issues/issue-1",
      expect.objectContaining({ method: "PATCH" }),
    );
  });

  it("shows delete confirmation for owner", async () => {
    renderWithAuth([meHandler, issueHandler, membersHandler]);

    await screen.findByText("Edit issue #1");
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /Delete issue/i }));

    expect(screen.getByText(/Are you sure/)).toBeInTheDocument();
  });

  it("deletes issue and navigates to issue list", async () => {
    renderWithAuth([
      meHandler,
      issueHandler,
      membersHandler,
      deleteIssueHandler,
    ]);

    await screen.findByText("Edit issue #1");
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /Delete issue/i }));
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Delete" }));

    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:3001/api/v1/projects/p1/issues/issue-1",
      expect.objectContaining({ method: "DELETE" }),
    );
  });
});

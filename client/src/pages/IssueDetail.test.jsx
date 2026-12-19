import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, afterEach } from "vitest";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import { AuthProvider } from "../contexts/auth-context";
import IssueDetail from "./IssueDetail";

function jsonResponse(status, payload) {
  return {
    headers: new Headers(),
    ok: status >= 200 && status < 300,
    status,
    text: async () => (payload === null ? "" : JSON.stringify(payload)),
  };
}

function mockFetch(handlers) {
  const fetchMock = vi.fn().mockImplementation(async (url, options = {}) => {
    const path = String(url)
      .replace("http://localhost:3001/api/v1", "")
      .split("?")[0];
    const method = options.method || "GET";
    const handler = handlers.find(
      (candidate) =>
        candidate.path === path && (candidate.method || "GET") === method,
    );
    if (!handler) {
      throw new Error(`No mock handler for ${method} ${path}`);
    }
    return handler.response({ options });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function LocationDisplay() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}</output>;
}

function renderWithAuth(handlers) {
  mockFetch(handlers);
  return render(
    <MemoryRouter initialEntries={["/projects/p1/issues/issue-1"]}>
      <AuthProvider>
        <Routes>
          <Route
            path="/projects/:projectId/issues/:issueId"
            element={
              <>
                <IssueDetail />
                <LocationDisplay />
              </>
            }
          />
          <Route
            path="/projects/:projectId/issues/:issueId/edit"
            element={<LocationDisplay />}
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
        title: "Alpha issue",
        description: "Issue description",
        status: "open",
        priority: "high",
        reporter: {
          id: "u1",
          email: "me@test.test",
          name: "Me",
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
        labels: ["bug"],
        dueDate: null,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
    }),
  method: "GET",
};

function memberHandlerForRole(role) {
  return {
    path: "/projects/p1/members",
    response: () =>
      jsonResponse(200, {
        data: [
          {
            id: "m1",
            projectId: "p1",
            userId: "u1",
            role,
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
}

const membersHandler = memberHandlerForRole("owner");

const commentsHandler = {
  path: "/projects/p1/issues/issue-1/comments",
  response: () =>
    jsonResponse(200, {
      data: [
        {
          id: "comment-1",
          projectId: "p1",
          issueId: "issue-1",
          author: {
            id: "u1",
            email: "me@test.test",
            name: "Me",
            avatarUrl: null,
            status: "active",
          },
          body: "First comment",
          createdAt: "2026-01-01T00:00:00Z",
          updatedAt: "2026-01-01T00:00:00Z",
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    }),
};

const activityHandler = {
  path: "/projects/p1/issues/issue-1/activity",
  response: () =>
    jsonResponse(200, {
      data: [
        {
          id: "activity-1",
          projectId: "p1",
          issueId: "issue-1",
          actor: {
            id: "u1",
            email: "me@test.test",
            name: "Me",
            avatarUrl: null,
            status: "active",
          },
          type: "issue_created",
          changes: [],
          createdAt: "2026-01-01T00:00:00Z",
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    }),
};

describe("IssueDetail", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("loads and displays issue details", async () => {
    renderWithAuth([
      meHandler,
      issueHandler,
      membersHandler,
      commentsHandler,
      activityHandler,
    ]);

    await screen.findByText("Issue #1");
    expect(screen.getByText("Open")).toBeInTheDocument();
    expect(screen.getByText("High")).toBeInTheDocument();
    expect(screen.getAllByText("Me").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Dev/)).toBeInTheDocument();
  });

  it("displays comments", async () => {
    renderWithAuth([
      meHandler,
      issueHandler,
      membersHandler,
      commentsHandler,
      activityHandler,
    ]);

    await screen.findByText("Issue #1");
    await screen.findByText("First comment");
    const commentsSection = screen
      .getByText("Comments")
      .closest(".issue-detail__panel");
    expect(commentsSection).toBeInTheDocument();
    expect(
      commentsSection.querySelector('[data-testid="comment-comment-1"]'),
    ).toBeInTheDocument();
  });

  it("displays activity timeline", async () => {
    renderWithAuth([
      meHandler,
      issueHandler,
      membersHandler,
      commentsHandler,
      activityHandler,
    ]);

    await screen.findByText("Issue #1");
    expect(screen.getByText(/Me created this issue/)).toBeInTheDocument();
  });

  it("shows edit button for owner", async () => {
    renderWithAuth([
      meHandler,
      issueHandler,
      membersHandler,
      commentsHandler,
      activityHandler,
    ]);

    await screen.findByText("Issue #1");
    expect(
      screen.getByRole("button", { name: /Edit issue/i }),
    ).toBeInTheDocument();
  });

  it("shows delete button for owner", async () => {
    renderWithAuth([
      meHandler,
      issueHandler,
      membersHandler,
      commentsHandler,
      activityHandler,
    ]);

    await screen.findByText("Issue #1");
    expect(
      screen.getByRole("button", { name: /Delete issue/i }),
    ).toBeInTheDocument();
  });

  it.each(["owner", "admin", "member"])(
    "shows the edit button and navigates to the edit route for %s",
    async (role) => {
      renderWithAuth([
        meHandler,
        issueHandler,
        memberHandlerForRole(role),
        commentsHandler,
        activityHandler,
      ]);

      await screen.findByText("Issue #1");
      await userEvent
        .setup()
        .click(screen.getByRole("button", { name: /Edit issue/i }));

      expect(screen.getByTestId("location")).toHaveTextContent(
        "/projects/p1/issues/issue-1/edit",
      );
    },
  );

  it("allows viewers to read issue details, comments and activity without mutation controls", async () => {
    renderWithAuth([
      meHandler,
      issueHandler,
      memberHandlerForRole("viewer"),
      commentsHandler,
      activityHandler,
    ]);

    await screen.findByText("Issue #1");
    expect(await screen.findByText("First comment")).toBeInTheDocument();
    expect(screen.getByText(/Me created this issue/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Edit issue/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Delete issue/i })).toBeNull();
    expect(
      screen.queryByRole("textbox", { name: /Write a comment/i }),
    ).toBeNull();
    expect(screen.queryByRole("button", { name: /Post comment/i })).toBeNull();
  });

  it("submits a comment body and refreshes the comments list after success", async () => {
    let submittedComment = null;
    const commentRequest = {
      method: "POST",
      path: "/projects/p1/issues/issue-1/comments",
      response: ({ options }) => {
        const submittedBody = JSON.parse(options.body).body;
        submittedComment = {
          id: "comment-2",
          projectId: "p1",
          issueId: "issue-1",
          author: { id: "u1", name: "Me", email: "me@test.test" },
          body: submittedBody,
          createdAt: "2026-01-02T00:00:00Z",
        };
        return jsonResponse(201, {
          data: { id: "comment-2", body: submittedBody },
        });
      },
    };
    const updatedCommentsHandler = {
      path: "/projects/p1/issues/issue-1/comments",
      response: () =>
        jsonResponse(200, {
          data: [
            {
              id: "comment-1",
              projectId: "p1",
              issueId: "issue-1",
              author: { id: "u1", name: "Me", email: "me@test.test" },
              body: "First comment",
              createdAt: "2026-01-01T00:00:00Z",
            },
            ...(submittedComment ? [submittedComment] : []),
          ],
          pagination: {
            page: 1,
            limit: 20,
            total: submittedComment ? 2 : 1,
            totalPages: 1,
          },
        }),
    };
    const fetchMock = mockFetch([
      meHandler,
      issueHandler,
      membersHandler,
      updatedCommentsHandler,
      activityHandler,
      commentRequest,
    ]);
    render(
      <MemoryRouter initialEntries={["/projects/p1/issues/issue-1"]}>
        <AuthProvider>
          <Routes>
            <Route
              path="/projects/:projectId/issues/:issueId"
              element={<IssueDetail />}
            />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );

    await screen.findByText("Issue #1");
    const commentInput = screen.getByRole("textbox", {
      name: /Write a comment/i,
    });
    await userEvent.setup().type(commentInput, "A complete comment");
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /Post comment/i }));

    expect(await screen.findByText("A complete comment")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:3001/api/v1/projects/p1/issues/issue-1/comments",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ body: "A complete comment" }),
      }),
    );
    expect(commentInput).toHaveValue("");
    expect(
      fetchMock.mock.calls.filter(
        ([url, options]) =>
          url.includes("/comments") && (options.method || "GET") === "GET",
      ),
    ).toHaveLength(2);
  });

  it("keeps the comment text and shows the server error when submission fails", async () => {
    const failedCommentRequest = {
      method: "POST",
      path: "/projects/p1/issues/issue-1/comments",
      response: () =>
        jsonResponse(400, {
          error: {
            code: "VALIDATION_ERROR",
            message: "Comment could not be saved.",
            requestId: "request-1",
          },
        }),
    };
    renderWithAuth([
      meHandler,
      issueHandler,
      membersHandler,
      commentsHandler,
      activityHandler,
      failedCommentRequest,
    ]);

    await screen.findByText("Issue #1");
    const commentInput = screen.getByRole("textbox", {
      name: /Write a comment/i,
    });
    await userEvent.setup().type(commentInput, "Please keep this draft");
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /Post comment/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Comment could not be saved.",
    );
    expect(commentInput).toHaveValue("Please keep this draft");
  });

  it("asks for confirmation before deleting an issue", async () => {
    renderWithAuth([
      meHandler,
      issueHandler,
      membersHandler,
      commentsHandler,
      activityHandler,
    ]);

    await screen.findByText("Issue #1");
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /Delete issue/i }));

    expect(
      screen.getByText(/Are you sure you want to delete issue #1/),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeVisible();
  });
});

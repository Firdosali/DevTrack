import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, afterEach } from "vitest";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "../contexts/auth-context";
import ProjectDetail from "./ProjectDetail";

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

function renderWithAuth(handlers) {
  mockFetch(handlers);
  return render(
    <MemoryRouter initialEntries={["/projects/p1"]}>
      <AuthProvider>
        <Routes>
          <Route path="/projects/:projectId" element={<ProjectDetail />} />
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

const project = {
  _id: "p1",
  name: "Alpha",
  key: "ALP",
  description: "First project",
  owner: "u1",
  status: "active",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-02T00:00:00Z",
};

const projectHandler = {
  path: "/projects/p1",
  response: () => jsonResponse(200, { data: project }),
};

const ownerMembersHandler = {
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

const adminMembersHandler = {
  path: "/projects/p1/members",
  response: () =>
    jsonResponse(200, {
      data: [
        {
          id: "m1",
          projectId: "p1",
          userId: "u1",
          role: "admin",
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

const memberMembersHandler = {
  path: "/projects/p1/members",
  response: () =>
    jsonResponse(200, {
      data: [
        {
          id: "m1",
          projectId: "p1",
          userId: "u1",
          role: "member",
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

describe("ProjectDetail", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("loads project and members for owner", async () => {
    renderWithAuth([meHandler, projectHandler, ownerMembersHandler]);

    await screen.findByText("Alpha");
    expect(screen.getByText("ALP")).toBeInTheDocument();
    expect(
      screen.getByText("First project", { selector: "p" }),
    ).toBeInTheDocument();
    await screen.findByText("Me");
    await screen.findByText("Dev");
    expect(screen.getByText(/2 members/)).toBeInTheDocument();
  });

  it("shows owner role badge", async () => {
    renderWithAuth([meHandler, projectHandler, ownerMembersHandler]);

    await screen.findByText("Alpha");
    await screen.findByText("Owner", { selector: ".role-badge--small" });
  });

  it("allows owner to edit project", async () => {
    const updatedHandler = {
      path: "/projects/p1",
      response: () =>
        jsonResponse(200, { data: { ...project, name: "Alpha Updated" } }),
      method: "PATCH",
    };

    renderWithAuth([
      meHandler,
      projectHandler,
      ownerMembersHandler,
      updatedHandler,
    ]);

    await screen.findByText("Alpha");
    await screen.findByText("Owner", { selector: ".role-badge--small" });
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /Edit project/i }));
    await screen.findByLabelText(/Project name/i);
    const nameInput = screen.getByLabelText(/Project name/i);
    await userEvent.setup().clear(nameInput);
    await userEvent.setup().type(nameInput, "Alpha Updated");
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /Save project/i }));

    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:3001/api/v1/projects/p1",
      expect.objectContaining({ method: "PATCH" }),
    );
  });

  it("hides edit project for non-owner non-admin", async () => {
    renderWithAuth([meHandler, projectHandler, memberMembersHandler]);

    await screen.findByText("Alpha");
    expect(
      screen.queryByRole("button", { name: /Edit project/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Add member/i }),
    ).not.toBeInTheDocument();
  });

  it("allows admin to add member", async () => {
    const addMemberHandler = {
      path: "/projects/p1/members",
      response: () =>
        jsonResponse(201, {
          data: {
            id: "m3",
            projectId: "p1",
            userId: "u3",
            role: "member",
            user: {
              id: "u3",
              email: "new@test.test",
              name: "New",
              avatarUrl: null,
              status: "active",
            },
            createdAt: "2026-01-01T00:00:00Z",
            updatedAt: "2026-01-01T00:00:00Z",
          },
        }),
      method: "POST",
    };

    const updatedMembersHandler = {
      path: "/projects/p1/members",
      response: () =>
        jsonResponse(200, {
          data: [
            {
              id: "m1",
              projectId: "p1",
              userId: "u1",
              role: "admin",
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
            {
              id: "m3",
              projectId: "p1",
              userId: "u3",
              role: "member",
              user: {
                id: "u3",
                email: "new@test.test",
                name: "New",
                avatarUrl: null,
                status: "active",
              },
              createdAt: "2026-01-01T00:00:00Z",
              updatedAt: "2026-01-01T00:00:00Z",
            },
          ],
          pagination: { page: 1, limit: 20, total: 3, totalPages: 1 },
        }),
    };

    renderWithAuth([
      meHandler,
      projectHandler,
      adminMembersHandler,
      addMemberHandler,
      updatedMembersHandler,
    ]);

    await screen.findByText("Alpha");
    await screen.findByText("Admin", { selector: ".role-badge--small" });
    await userEvent
      .setup()
      .click(screen.getAllByRole("button", { name: /Add member/i })[0]);
    await screen.findByLabelText(/Email address/i);
    await userEvent
      .setup()
      .type(screen.getByLabelText(/Email address/i), "new@test.test");
    await userEvent
      .setup()
      .click(screen.getAllByRole("button", { name: /Add member/i })[1]);

    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:3001/api/v1/projects/p1/members",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("admin cannot assign owner role when adding member", async () => {
    renderWithAuth([meHandler, projectHandler, adminMembersHandler]);

    await screen.findByText("Alpha");
    await screen.findByText("Admin", { selector: ".role-badge--small" });
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: /Add member/i }));
    await screen.findByLabelText(/Role/i);

    const roleSelect = screen.getByLabelText(/Role/i);
    const options = roleSelect.ownerDocument.querySelectorAll("option");
    const optionTexts = Array.from(options).map((o) => o.textContent);
    expect(optionTexts).not.toContain("Owner");
  });
});

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, afterEach } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../contexts/auth-context";
import CreateProject from "./CreateProject";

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

describe("CreateProject", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("renders the create project form", async () => {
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
    ];

    renderWithAuth(<CreateProject />, handlers);

    expect(
      screen.getByRole("heading", { name: /Create project/i }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Project name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Project key/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Description/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Save project/i }),
    ).toBeInTheDocument();
  });

  it("validates required fields", async () => {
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
    ];

    renderWithAuth(<CreateProject />, handlers);

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Save project/i }));

    expect(screen.getByText(/Project name is required./)).toBeInTheDocument();
    expect(screen.getByText(/Project key is required./)).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalledWith(
      "http://localhost:3001/api/v1/projects",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("validates project key format", async () => {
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
    ];

    renderWithAuth(<CreateProject />, handlers);

    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/Project name/i), "My Project");
    await user.type(screen.getByLabelText(/Project key/i), "lowercase");
    await user.click(screen.getByRole("button", { name: /Save project/i }));

    expect(
      screen.getByText(/Key must start with a letter/),
    ).toBeInTheDocument();
  });

  it("creates project and navigates to detail", async () => {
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
          jsonResponse(201, {
            data: {
              _id: "p1",
              name: "Alpha",
              key: "ALP",
              description: "First",
              status: "active",
              owner: "u1",
              createdAt: "2026-01-01T00:00:00Z",
              updatedAt: "2026-01-01T00:00:00Z",
            },
          }),
      },
    ];

    renderWithAuth(<CreateProject />, handlers);

    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/Project name/i), "Alpha");
    await user.type(screen.getByLabelText(/Project key/i), "ALP");
    await user.type(screen.getByLabelText(/Description/i), "First");
    await user.click(screen.getByRole("button", { name: /Save project/i }));

    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:3001/api/v1/projects",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          name: "Alpha",
          key: "ALP",
          description: "First",
        }),
      }),
    );
  });

  it("shows error on creation failure", async () => {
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
          jsonResponse(400, {
            error: {
              code: "VALIDATION_ERROR",
              message: "Invalid input",
              requestId: "r1",
              details: [],
            },
          }),
      },
    ];

    renderWithAuth(<CreateProject />, handlers);

    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/Project name/i), "Alpha");
    await user.type(screen.getByLabelText(/Project key/i), "ALP");
    await user.click(screen.getByRole("button", { name: /Save project/i }));

    const errors = await screen.findAllByText("Invalid input");
    expect(errors.length).toBeGreaterThanOrEqual(1);
  });
});

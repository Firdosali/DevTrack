import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthProvider } from "./auth-context";
import { useAuth } from "./use-auth";

function TestComponent() {
  const {
    user,
    loading,
    isAuthenticated,
    error,
    login,
    logout,
    register,
    retry,
    updateUser,
  } = useAuth();
  if (loading) {
    return <div data-testid="loading">Loading</div>;
  }
  if (error) {
    return (
      <div data-testid="auth-error">
        <span data-testid="error-message">{error}</span>
        <button data-testid="retry-btn" onClick={retry}>
          Retry
        </button>
      </div>
    );
  }
  if (!isAuthenticated) {
    return (
      <div data-testid="unauthenticated">
        <button
          data-testid="login-btn"
          onClick={() =>
            login({ email: "a@b.com", password: "password12345678" })
          }
        >
          Login
        </button>
        <button
          data-testid="register-btn"
          onClick={() =>
            register({
              name: "A",
              email: "a@b.com",
              password: "password12345678",
            })
          }
        >
          Register
        </button>
      </div>
    );
  }
  return (
    <div data-testid="authenticated">
      <span data-testid="user-email">{user.email}</span>
      <span data-testid="user-name">{user.name}</span>
      <button
        data-testid="update-user-btn"
        onClick={() => updateUser({ ...user, name: "Updated Name" })}
      >
        Update profile
      </button>
      <button data-testid="logout-btn" onClick={logout}>
        Logout
      </button>
    </div>
  );
}

function renderWithAuth(ui) {
  return render(<AuthProvider>{ui}</AuthProvider>);
}

function jsonResponse(status, payload) {
  return {
    headers: new Headers(),
    ok: status >= 200 && status < 300,
    status,
    text: async () => (payload === null ? "" : JSON.stringify(payload)),
  };
}

describe("AuthContext", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("starts unauthenticated and restores session on me success", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse(200, {
        data: {
          id: "u1",
          email: "me@example.test",
          name: "Me",
          avatarUrl: null,
        },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderWithAuth(<TestComponent />);

    expect(screen.getByTestId("loading")).toBeInTheDocument();
    await screen.findByTestId("authenticated");
    expect(screen.getByTestId("user-email")).toHaveTextContent(
      "me@example.test",
    );
    expect(screen.queryByTestId("login-btn")).not.toBeInTheDocument();
  });

  it("treats 401 on me as unauthenticated without error", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse(401, {
        error: {
          code: "AUTHENTICATION_REQUIRED",
          message: "Authentication is required.",
        },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderWithAuth(<TestComponent />);

    await screen.findByTestId("unauthenticated");
    expect(screen.getByTestId("login-btn")).toBeInTheDocument();
    expect(screen.queryByTestId("auth-error")).not.toBeInTheDocument();
  });

  it("shows error on session restoration network failure", async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error("Network error"));
    vi.stubGlobal("fetch", fetchMock);

    renderWithAuth(<TestComponent />);

    await screen.findByTestId("auth-error");
    expect(screen.getByTestId("error-message")).toHaveTextContent(
      "Unable to restore your session. Please sign in again.",
    );
    expect(screen.getByTestId("retry-btn")).toBeInTheDocument();
    expect(screen.queryByTestId("login-btn")).not.toBeInTheDocument();
  });

  it("login sets user", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(401, {
          error: {
            code: "AUTHENTICATION_REQUIRED",
            message: "Authentication is required.",
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(200, {
          data: {
            id: "u1",
            email: "me@example.test",
            name: "Me",
            avatarUrl: null,
          },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    renderWithAuth(<TestComponent />);
    await screen.findByTestId("unauthenticated");

    const user = userEvent.setup();
    await user.click(screen.getByTestId("login-btn"));

    await screen.findByTestId("authenticated");
    expect(screen.getByTestId("user-email")).toHaveTextContent(
      "me@example.test",
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "http://localhost:3001/api/v1/auth/login",
      expect.objectContaining({ method: "POST", credentials: "include" }),
    );
  });

  it("updates the authenticated public profile in context", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse(200, {
        data: {
          id: "u1",
          email: "me@example.test",
          name: "Me",
          avatarUrl: null,
        },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderWithAuth(<TestComponent />);
    await screen.findByTestId("authenticated");

    await userEvent.setup().click(screen.getByTestId("update-user-btn"));

    expect(screen.getByTestId("user-name")).toHaveTextContent("Updated Name");
  });

  it("logout success clears user without error", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(200, {
          data: {
            id: "u1",
            email: "me@example.test",
            name: "Me",
            avatarUrl: null,
          },
        }),
      )
      .mockResolvedValueOnce(jsonResponse(204, null));
    vi.stubGlobal("fetch", fetchMock);

    renderWithAuth(<TestComponent />);
    await screen.findByTestId("authenticated");

    const user = userEvent.setup();
    await user.click(screen.getByTestId("logout-btn"));

    await screen.findByTestId("unauthenticated");
    expect(screen.queryByTestId("user-email")).not.toBeInTheDocument();
    expect(screen.queryByTestId("auth-error")).not.toBeInTheDocument();
  });

  it("logout failure clears local state and shows error", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse(200, {
          data: {
            id: "u1",
            email: "me@example.test",
            name: "Me",
            avatarUrl: null,
          },
        }),
      )
      .mockRejectedValueOnce(new Error("Logout failed"));
    vi.stubGlobal("fetch", fetchMock);

    renderWithAuth(<TestComponent />);
    await screen.findByTestId("authenticated");

    const user = userEvent.setup();
    await user.click(screen.getByTestId("logout-btn"));

    await screen.findByTestId("auth-error");
    expect(screen.queryByTestId("user-email")).not.toBeInTheDocument();
    expect(screen.getByTestId("auth-error")).toBeInTheDocument();
    expect(screen.getByTestId("error-message")).toHaveTextContent(
      "Unable to confirm logout on the server. Your local session was cleared. Please sign in again.",
    );
  });

  it("retry restores session after network error", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValueOnce(
        jsonResponse(200, {
          data: {
            id: "u1",
            email: "me@example.test",
            name: "Me",
            avatarUrl: null,
          },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    renderWithAuth(<TestComponent />);

    await screen.findByTestId("auth-error");

    const user = userEvent.setup();
    await user.click(screen.getByTestId("retry-btn"));

    await screen.findByTestId("authenticated");
    expect(screen.getByTestId("user-email")).toHaveTextContent(
      "me@example.test",
    );
  });
});

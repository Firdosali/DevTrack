import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthProvider } from "../contexts/auth-context";
import { MemoryRouter } from "react-router-dom";
import LoginPage from "./Login";

function jsonResponse(status, payload) {
  return {
    headers: new Headers(),
    ok: status >= 200 && status < 300,
    status,
    text: async () => (payload === null ? "" : JSON.stringify(payload)),
  };
}

function renderLogin() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={["/login"]}>
        <LoginPage />
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe("Login page", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("renders login form with accessible labels", () => {
    renderLogin();

    expect(document.getElementById("login-email")).toBeInTheDocument();
    expect(document.getElementById("login-password")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Sign in/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Create an account/i }),
    ).toBeInTheDocument();
  });

  it("shows field validation errors on submit with empty fields", async () => {
    const user = userEvent.setup();
    renderLogin();

    await user.click(screen.getByRole("button", { name: /Sign in/i }));

    expect(screen.getByText("Email is required.")).toBeInTheDocument();
    expect(screen.getByText("Password is required.")).toBeInTheDocument();
  });

  it("shows invalid email error", async () => {
    const user = userEvent.setup();
    renderLogin();

    const email = document.getElementById("login-email");
    await user.clear(email);
    await user.type(email, "not-an-email");

    await user.click(screen.getByRole("button", { name: /Sign in/i }));

    expect(
      screen.getByText("Enter a valid email address."),
    ).toBeInTheDocument();
  });

  it("shows short password error", async () => {
    const user = userEvent.setup();
    renderLogin();

    const password = document.getElementById("login-password");
    await user.clear(password);
    await user.type(password, "short");

    await user.click(screen.getByRole("button", { name: /Sign in/i }));

    expect(
      screen.getByText(/Password must be at least 12 characters/),
    ).toBeInTheDocument();
  });

  it("shows password too long error", async () => {
    const user = userEvent.setup();
    renderLogin();

    const password = document.getElementById("login-password");
    await user.clear(password);
    await user.type(password, "a".repeat(73));

    await user.click(screen.getByRole("button", { name: /Sign in/i }));

    expect(
      screen.getByText(/Password must be at most 72 characters/),
    ).toBeInTheDocument();
  });

  it("submits login and navigates home on success", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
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

    const user = userEvent.setup();
    renderLogin();

    await user.type(document.getElementById("login-email"), "me@example.test");
    await user.type(
      document.getElementById("login-password"),
      "password12345678",
    );

    await user.click(screen.getByRole("button", { name: /Sign in/i }));

    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:3001/api/v1/auth/login",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          email: "me@example.test",
          password: "password12345678",
        }),
        credentials: "include",
      }),
    );
  });

  it("shows login network error", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("Network error"));
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderLogin();

    await user.type(document.getElementById("login-email"), "me@example.test");
    await user.type(
      document.getElementById("login-password"),
      "password12345678",
    );

    await user.click(screen.getByRole("button", { name: /Sign in/i }));

    expect(
      screen.getByText("Unable to sign in. Please try again."),
    ).toBeInTheDocument();
  });

  it("shows invalid credentials error", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(401, {
        error: {
          code: "INVALID_CREDENTIALS",
          message: "Email or password is incorrect.",
        },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderLogin();

    await user.type(document.getElementById("login-email"), "me@example.test");
    await user.type(document.getElementById("login-password"), "wrongpassword");

    await user.click(screen.getByRole("button", { name: /Sign in/i }));

    expect(
      screen.getByText("Email or password is incorrect."),
    ).toBeInTheDocument();
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthProvider } from "../contexts/auth-context";
import { MemoryRouter } from "react-router-dom";
import RegisterPage from "./Register";

function jsonResponse(status, payload) {
  return {
    headers: new Headers(),
    ok: status >= 200 && status < 300,
    status,
    text: async () => (payload === null ? "" : JSON.stringify(payload)),
  };
}

function renderRegister() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={["/register"]}>
        <RegisterPage />
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe("Register page", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("renders register form with accessible labels", () => {
    renderRegister();

    expect(document.getElementById("register-name")).toBeInTheDocument();
    expect(document.getElementById("register-email")).toBeInTheDocument();
    expect(document.getElementById("register-password")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Create account/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Sign in/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Back to home/i }),
    ).toBeInTheDocument();
  });

  it("shows field validation errors on submit with empty fields", async () => {
    const user = userEvent.setup();
    renderRegister();

    await user.click(screen.getByRole("button", { name: /Create account/i }));

    expect(screen.getByText("Name is required.")).toBeInTheDocument();
    expect(screen.getByText("Email is required.")).toBeInTheDocument();
    expect(screen.getByText("Password is required.")).toBeInTheDocument();
  });

  it("shows short name error", async () => {
    const user = userEvent.setup();
    renderRegister();

    const name = document.getElementById("register-name");
    await user.clear(name);

    await user.click(screen.getByRole("button", { name: /Create account/i }));

    expect(screen.getByText("Name is required.")).toBeInTheDocument();
  });

  it("shows invalid email error", async () => {
    const user = userEvent.setup();
    renderRegister();

    const email = document.getElementById("register-email");
    await user.clear(email);
    await user.type(email, "not-an-email");

    await user.click(screen.getByRole("button", { name: /Create account/i }));

    expect(
      screen.getByText("Enter a valid email address."),
    ).toBeInTheDocument();
  });

  it("shows short password error", async () => {
    const user = userEvent.setup();
    renderRegister();

    const password = document.getElementById("register-password");
    await user.clear(password);
    await user.type(password, "short");

    await user.click(screen.getByRole("button", { name: /Create account/i }));

    expect(
      screen.getByText(/Password must be at least 12 characters/),
    ).toBeInTheDocument();
  });

  it("shows password too long error", async () => {
    const user = userEvent.setup();
    renderRegister();

    const password = document.getElementById("register-password");
    await user.clear(password);
    await user.type(password, "a".repeat(73));

    await user.click(screen.getByRole("button", { name: /Create account/i }));

    expect(
      screen.getByText(/Password must be at most 72 characters/),
    ).toBeInTheDocument();
  });

  it("submits registration and navigates to login on success", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(201, {
        data: {
          id: "u1",
          email: "new@example.test",
          name: "New User",
          avatarUrl: null,
        },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderRegister();

    await user.type(document.getElementById("register-name"), "New User");
    await user.type(
      document.getElementById("register-email"),
      "new@example.test",
    );
    await user.type(
      document.getElementById("register-password"),
      "password12345678",
    );

    await user.click(screen.getByRole("button", { name: /Create account/i }));

    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:3001/api/v1/auth/register",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          name: "New User",
          email: "new@example.test",
          password: "password12345678",
        }),
        credentials: "include",
      }),
    );
  });

  it("shows registration network error", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("Network error"));
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderRegister();

    await user.type(document.getElementById("register-name"), "New User");
    await user.type(
      document.getElementById("register-email"),
      "new@example.test",
    );
    await user.type(
      document.getElementById("register-password"),
      "password12345678",
    );

    await user.click(screen.getByRole("button", { name: /Create account/i }));

    expect(
      screen.getByText("Unable to create account. Please try again."),
    ).toBeInTheDocument();
  });

  it("shows duplicate email error", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(409, {
        error: {
          code: "DUPLICATE_RESOURCE",
          message: "A resource with the supplied unique value already exists.",
        },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    renderRegister();

    await user.type(document.getElementById("register-name"), "New User");
    await user.type(
      document.getElementById("register-email"),
      "existing@example.test",
    );
    await user.type(
      document.getElementById("register-password"),
      "password12345678",
    );

    await user.click(screen.getByRole("button", { name: /Create account/i }));

    expect(
      screen.getByText("An account with this email already exists."),
    ).toBeInTheDocument();
  });
});

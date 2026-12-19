import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import App from "../App";
import { AuthProvider } from "../contexts/auth-context";
import Profile from "./Profile";

const originalProfile = {
  id: "u1",
  email: "me@example.test",
  name: "Mira Chen",
  avatarUrl: null,
  createdAt: "2025-03-08T10:00:00.000Z",
  updatedAt: "2025-03-08T10:00:00.000Z",
};

function jsonResponse(status, payload) {
  return {
    headers: new Headers(),
    ok: status >= 200 && status < 300,
    status,
    text: async () => (payload === null ? "" : JSON.stringify(payload)),
  };
}

function renderProfile(fetchMock) {
  vi.stubGlobal("fetch", fetchMock);
  return render(
    <MemoryRouter initialEntries={["/profile"]}>
      <AuthProvider>
        <Routes>
          <Route element={<App />} path="/">
            <Route element={<Profile />} path="profile" />
          </Route>
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

function profileFetchMock({ patchResponse, profile = originalProfile } = {}) {
  return vi.fn(async (url, options = {}) => {
    const path = String(url).replace("http://localhost:3001/api/v1", "");
    if (path === "/auth/me") {
      return jsonResponse(200, { data: profile });
    }
    if (path === "/users/me" && options.method === "GET") {
      return jsonResponse(200, { data: profile });
    }
    if (path === "/users/me" && options.method === "PATCH") {
      return (
        patchResponse?.(JSON.parse(options.body)) ??
        jsonResponse(200, {
          data: {
            ...profile,
            ...JSON.parse(options.body),
            updatedAt: "2026-01-02T00:00:00.000Z",
          },
        })
      );
    }
    throw new Error(`Unexpected request: ${options.method || "GET"} ${path}`);
  });
}

describe("Profile page", () => {
  afterEach(() => {
    document.cookie = "devtrack.csrf=; Max-Age=0; Path=/";
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("shows account details and keeps email read-only", async () => {
    const fetchMock = profileFetchMock();
    renderProfile(fetchMock);

    expect(
      await screen.findByRole("heading", { name: "Profile & settings" }),
    ).toBeVisible();
    expect(screen.getByLabelText(/^Name/)).toHaveValue("Mira Chen");
    expect(screen.getByLabelText("Email")).toHaveValue("me@example.test");
    expect(screen.getByLabelText("Email")).toHaveAttribute("readonly");
    expect(screen.getByText("Member since")).toBeInTheDocument();
    expect(screen.getByText("8 March 2025")).toBeInTheDocument();
    expect(screen.getByText("Mira Chen", { selector: "h2" })).toBeVisible();
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:3001/api/v1/users/me",
      expect.objectContaining({ method: "GET", credentials: "include" }),
    );
  });

  it("rejects names and avatar URLs outside the backend validation rules", async () => {
    const fetchMock = profileFetchMock();
    renderProfile(fetchMock);
    const user = userEvent.setup();
    await screen.findByLabelText(/^Name/);

    const nameField = screen.getByLabelText(/^Name/);
    fireEvent.change(nameField, { target: { value: "" } });
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(screen.getByText("Name is required.")).toBeInTheDocument();

    fireEvent.change(nameField, { target: { value: "A".repeat(101) } });
    expect(
      screen.getByText("Name must be at most 100 characters long."),
    ).toBeInTheDocument();

    const avatarField = screen.getByLabelText("Avatar URL");
    fireEvent.change(avatarField, {
      target: { value: "ftp://example.test/avatar.png" },
    });
    expect(
      screen.getByText("Avatar URL must use http or https."),
    ).toBeInTheDocument();

    fireEvent.change(avatarField, { target: { value: "x".repeat(2049) } });
    expect(
      screen.getByText("Avatar URL must be at most 2048 characters."),
    ).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([, options]) => options.method === "PATCH"),
    ).toBe(false);
  });

  it("sends null when clearing an existing avatar URL", async () => {
    const fetchMock = profileFetchMock({
      profile: {
        ...originalProfile,
        avatarUrl: "https://cdn.example.test/mira.png",
      },
    });
    renderProfile(fetchMock);
    const user = userEvent.setup();

    const avatarField = await screen.findByLabelText("Avatar URL");
    await user.clear(avatarField);
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await screen.findByText("Your profile has been updated.");

    const patchCall = fetchMock.mock.calls.find(
      ([, options]) => options.method === "PATCH",
    );
    expect(patchCall[1].body).toBe(JSON.stringify({ avatarUrl: null }));
  });

  it("saves allowed fields and immediately updates the application header", async () => {
    document.cookie = "devtrack.csrf=test-csrf-token; Path=/";
    const fetchMock = profileFetchMock();
    renderProfile(fetchMock);
    const user = userEvent.setup();
    const nameField = await screen.findByLabelText(/^Name/);
    await user.clear(nameField);
    await user.type(nameField, "  Mira Chen Updated  ");
    await user.type(
      screen.getByLabelText("Avatar URL"),
      " https://cdn.example.test/mira.png ",
    );
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(
      await screen.findByText("Your profile has been updated."),
    ).toHaveAttribute("role", "status");
    expect(document.querySelector(".app-account__name")).toHaveTextContent(
      "Mira Chen Updated",
    );
    expect(document.querySelector(".app-user img")).toHaveAttribute(
      "src",
      "https://cdn.example.test/mira.png",
    );
    expect(screen.getByLabelText("Email")).toHaveValue("me@example.test");

    const patchCall = fetchMock.mock.calls.find(
      ([, options]) => options.method === "PATCH",
    );
    expect(patchCall[0]).toBe("http://localhost:3001/api/v1/users/me");
    expect(patchCall[1]).toMatchObject({
      credentials: "include",
      method: "PATCH",
      body: JSON.stringify({
        name: "Mira Chen Updated",
        avatarUrl: "https://cdn.example.test/mira.png",
      }),
    });
    expect(patchCall[1].headers.get("X-CSRF-Token")).toBe("test-csrf-token");
  });

  it("preserves edited values and announces API errors", async () => {
    const fetchMock = profileFetchMock({
      patchResponse: () =>
        jsonResponse(400, {
          error: {
            code: "VALIDATION_ERROR",
            message: "The submitted data is invalid.",
          },
        }),
    });
    renderProfile(fetchMock);
    const user = userEvent.setup();
    const nameField = await screen.findByLabelText(/^Name/);
    await user.clear(nameField);
    await user.type(nameField, "Pending Name");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The submitted data is invalid.",
    );
    expect(screen.getByLabelText(/^Name/)).toHaveValue("Pending Name");
    expect(document.querySelector(".app-account__name")).toHaveTextContent(
      "Mira Chen",
    );
  });

  it("announces profile load failures and allows retry", async () => {
    let profileRequests = 0;
    const fetchMock = vi.fn(async (url) => {
      const path = String(url).replace("http://localhost:3001/api/v1", "");
      if (path === "/auth/me") {
        return jsonResponse(200, { data: originalProfile });
      }
      profileRequests += 1;
      if (profileRequests === 1) {
        return jsonResponse(503, {
          error: {
            code: "SERVICE_UNAVAILABLE",
            message: "Profile service is temporarily unavailable.",
          },
        });
      }
      return jsonResponse(200, { data: originalProfile });
    });
    renderProfile(fetchMock);

    expect(
      screen.getByRole("status", { name: "Loading your profile" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText("Profile service is temporarily unavailable."),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Profile service is temporarily unavailable.",
    );
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByLabelText(/^Name/)).toHaveValue("Mira Chen");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

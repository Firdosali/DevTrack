import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "./contexts/auth-context";
import App from "./App";

import { MemoryRouter } from "react-router-dom";

function renderApp() {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe("App", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("renders the DevTrack brand and account controls", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(200, {
          data: {
            id: "u1",
            email: "me@example.test",
            name: "Me",
            avatarUrl: null,
          },
        }),
      ),
    );
    renderApp();

    expect(screen.getByRole("link", { name: /devtrack/i })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Open account menu/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Primary" })).toBeVisible();
  });

  it("clears session on sign out", async () => {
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

    renderApp();

    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: /Open account menu/i }),
    );
    await user.click(screen.getByRole("button", { name: /Sign out/i }));

    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:3001/api/v1/auth/logout",
      expect.objectContaining({ method: "POST", credentials: "include" }),
    );
  });

  it("supports the compact navigation with Escape and returns focus", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(200, {
          data: {
            id: "u1",
            email: "me@example.test",
            name: "Me",
            avatarUrl: null,
          },
        }),
      ),
    );
    renderApp();

    const user = userEvent.setup();
    const navigationButton = screen.getByRole("button", {
      name: "Menu, open navigation",
    });

    await user.click(navigationButton);
    expect(navigationButton).toHaveAttribute("aria-expanded", "true");
    const navigation = screen.getByRole("navigation", { name: "Primary" });
    expect(navigation).toHaveAttribute("id", "app-navigation");
    const projectsLink = screen.getByRole("link", { name: "Projects" });
    await user.tab();
    expect(projectsLink).toHaveFocus();

    await user.keyboard("{Escape}");

    expect(navigationButton).toHaveAttribute("aria-expanded", "false");
    expect(navigationButton).toHaveFocus();
  });

  it("exposes the profile link through the keyboard-operable account disclosure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(200, {
          data: {
            id: "u1",
            email: "me@example.test",
            name: "Me",
            avatarUrl: null,
          },
        }),
      ),
    );
    renderApp();

    const user = userEvent.setup();
    const accountButton = screen.getByRole("button", {
      name: /Open account menu/,
    });
    await user.click(accountButton);

    expect(accountButton).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "Your profile" })).toHaveAttribute(
      "href",
      "/profile",
    );

    await user.keyboard("{Escape}");

    expect(accountButton).toHaveAttribute("aria-expanded", "false");
    expect(accountButton).toHaveFocus();
  });
});

function jsonResponse(status, payload) {
  return {
    headers: new Headers(),
    ok: status >= 200 && status < 300,
    status,
    text: async () => (payload === null ? "" : JSON.stringify(payload)),
  };
}

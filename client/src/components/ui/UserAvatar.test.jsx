import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { UserAvatar } from "./UserAvatar";

describe("UserAvatar", () => {
  it("uses the account name as a decorative fallback", () => {
    render(<UserAvatar user={{ name: "Mira Chen", avatarUrl: null }} />);

    expect(screen.getByText("M")).toHaveAttribute("aria-hidden", "true");
  });

  it("renders a supplied avatar URL without exposing a referrer", () => {
    render(
      <UserAvatar
        user={{
          name: "Mira Chen",
          avatarUrl: "https://cdn.example.test/mira.png",
        }}
      />,
    );

    expect(document.querySelector(".user-avatar img")).toHaveAttribute(
      "src",
      "https://cdn.example.test/mira.png",
    );
    expect(document.querySelector(".user-avatar img")).toHaveAttribute(
      "referrerpolicy",
      "no-referrer",
    );
  });
});

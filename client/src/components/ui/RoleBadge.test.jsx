import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RoleBadge } from "./RoleBadge";

describe("RoleBadge", () => {
  it("renders owner badge", () => {
    render(<RoleBadge role="owner" />);
    expect(screen.getByText("Owner", { selector: ".role-badge" })).toHaveClass(
      "role-badge--owner",
    );
  });

  it("renders admin badge", () => {
    render(<RoleBadge role="admin" />);
    expect(screen.getByText("Admin", { selector: ".role-badge" })).toHaveClass(
      "role-badge--admin",
    );
  });

  it("renders member badge", () => {
    render(<RoleBadge role="member" />);
    expect(screen.getByText("Member", { selector: ".role-badge" })).toHaveClass(
      "role-badge--member",
    );
  });

  it("renders viewer badge", () => {
    render(<RoleBadge role="viewer" />);
    expect(screen.getByText("Viewer", { selector: ".role-badge" })).toHaveClass(
      "role-badge--viewer",
    );
  });

  it("supports small size", () => {
    render(<RoleBadge role="owner" size="small" />);
    expect(screen.getByText("Owner", { selector: ".role-badge" })).toHaveClass(
      "role-badge--small",
    );
  });
});

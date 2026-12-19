import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, afterEach } from "vitest";
import { MemberList } from "./MemberList";

const members = [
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
];

describe("MemberList", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("renders members with roles and self indicator", () => {
    render(
      <MemberList
        members={members}
        currentUserId="u1"
        currentUserRole="owner"
      />,
    );

    expect(
      screen.getByRole("region", { name: "Scrollable project members" }),
    ).toHaveAttribute("tabindex", "0");
    expect(
      screen.getByRole("table", { name: "Project members" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Me")).toBeInTheDocument();
    expect(screen.getByText("(You)")).toBeInTheDocument();
    expect(screen.getByText("Dev")).toBeInTheDocument();
    expect(
      screen.getByText("Owner", { selector: ".role-badge" }),
    ).toBeInTheDocument();
  });

  it("shows edit and remove for owner on non-owner members", () => {
    render(
      <MemberList
        members={members}
        currentUserId="u1"
        currentUserRole="owner"
        onUpdateRole={vi.fn()}
        onRemove={vi.fn()}
      />,
    );

    expect(screen.getByText("Dev")).toBeInTheDocument();
    expect(screen.getByTestId("member-edit-btn-m2")).toBeInTheDocument();
    expect(screen.getByTestId("member-remove-btn-m2")).toBeInTheDocument();
  });

  it("allows an owner to select and save another member's role", async () => {
    const onUpdateRole = vi.fn();
    const user = userEvent.setup();
    render(
      <MemberList
        members={members}
        currentUserId="u1"
        currentUserRole="owner"
        onUpdateRole={onUpdateRole}
      />,
    );

    await user.click(screen.getByTestId("member-edit-btn-m2"));
    const roleSelect = screen.getByRole("combobox", {
      name: "Change role for Dev",
    });
    expect(roleSelect).toHaveValue("member");

    await user.selectOptions(roleSelect, "admin");
    await user.click(screen.getByTestId("member-save-btn-m2"));

    expect(onUpdateRole).toHaveBeenCalledWith("u2", "admin");
  });

  it("does not show remove for the owner themselves", () => {
    render(
      <MemberList
        members={members}
        currentUserId="u1"
        currentUserRole="owner"
        onUpdateRole={vi.fn()}
        onRemove={vi.fn()}
      />,
    );

    expect(
      screen.queryByTestId("member-remove-btn-m1"),
    ).not.toBeInTheDocument();
  });

  it("hides management actions for member role", () => {
    render(
      <MemberList
        members={members}
        currentUserId="u1"
        currentUserRole="member"
      />,
    );

    expect(screen.queryByTestId("member-edit-btn-m2")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("member-remove-btn-m2"),
    ).not.toBeInTheDocument();
  });

  it("admin cannot edit owner role", () => {
    const adminMembers = [
      { ...members[0], role: "owner", userId: "u2" },
      { ...members[1], role: "admin", userId: "u3" },
    ];
    render(
      <MemberList
        members={adminMembers}
        currentUserId="u1"
        currentUserRole="admin"
        onUpdateRole={vi.fn()}
        onRemove={vi.fn()}
      />,
    );

    expect(screen.getByTestId("member-remove-btn-m2")).toBeInTheDocument();
  });

  it("shows empty state when no members", () => {
    render(
      <MemberList members={[]} currentUserId="u1" currentUserRole="owner" />,
    );

    expect(screen.getByText("No members yet.")).toBeInTheDocument();
  });
});

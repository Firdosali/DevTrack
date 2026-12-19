import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./Button";
import { EmptyState } from "./EmptyState";
import { LoadingState } from "./LoadingState";
import { TextField } from "./TextField";

describe("shared UI primitives", () => {
  it("exposes button state and interaction accessibly", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <Button onClick={onClick} size="large">
        Save changes
      </Button>,
    );

    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("connects field errors to the input", () => {
    render(
      <TextField
        error="Enter a valid email address."
        id="email"
        label="Email"
        name="email"
        type="email"
      />,
    );

    expect(screen.getByLabelText("Email")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByText("Enter a valid email address.")).toHaveAttribute(
      "id",
      "email-description",
    );
  });

  it("announces loading and provides an empty state action", () => {
    render(
      <>
        <LoadingState label="Loading projects" />
        <EmptyState
          action={<Button>Create project</Button>}
          description="Start with a small, clear goal."
          title="No projects yet"
        />
      </>,
    );

    expect(
      screen.getByRole("status", { name: "Loading projects" }),
    ).toBeVisible();
    expect(
      screen.getByRole("heading", { name: "No projects yet" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Create project" }),
    ).toBeVisible();
  });
});

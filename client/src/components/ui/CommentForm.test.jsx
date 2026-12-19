import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, afterEach } from "vitest";
import { CommentForm } from "./CommentForm";

describe("CommentForm", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("renders comment textarea and submit button", () => {
    render(<CommentForm onSubmit={vi.fn()} submitting={false} />);

    expect(screen.getByLabelText(/Write a comment/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Post comment/i }),
    ).toBeInTheDocument();
  });

  it("validates required comment", async () => {
    const onSubmit = vi.fn();
    render(<CommentForm onSubmit={onSubmit} submitting={false} />);

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Post comment/i }));

    expect(screen.getByText(/Comment is required./)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits comment body", async () => {
    const onSubmit = vi.fn().mockResolvedValue({});
    render(<CommentForm onSubmit={onSubmit} submitting={false} />);

    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/Write a comment/i), "Looks good");
    await user.click(screen.getByRole("button", { name: /Post comment/i }));

    expect(onSubmit).toHaveBeenCalledWith({ body: "Looks good" });
  });
});

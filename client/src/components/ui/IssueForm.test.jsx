import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, afterEach } from "vitest";
import { IssueForm } from "./IssueForm";

const assignees = [
  { id: "u2", name: "Dev", email: "dev@test.test", role: "member" },
  { id: "u3", name: "Admin", email: "admin@test.test", role: "admin" },
];

describe("IssueForm", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("renders all form fields", () => {
    render(
      <IssueForm assignees={assignees} onSubmit={vi.fn()} submitting={false} />,
    );

    expect(screen.getByLabelText(/Title/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Description/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Status/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Priority/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Assignee/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Labels/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Due date/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Save issue/i }),
    ).toBeInTheDocument();
  });

  it("validates required title", async () => {
    const onSubmit = vi.fn();
    render(
      <IssueForm
        assignees={assignees}
        onSubmit={onSubmit}
        submitting={false}
      />,
    );

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Save issue/i }));

    expect(screen.getByText(/Issue title is required./)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits issue data", async () => {
    const onSubmit = vi.fn().mockResolvedValue({});
    render(
      <IssueForm
        assignees={assignees}
        onSubmit={onSubmit}
        submitting={false}
      />,
    );

    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/Title/i), "New issue");
    await user.type(screen.getByLabelText(/Description/i), "Issue description");
    await user.click(screen.getByRole("button", { name: /Save issue/i }));

    expect(onSubmit).toHaveBeenCalledWith({
      title: "New issue",
      description: "Issue description",
      status: "open",
      priority: "medium",
      assignee: null,
      labels: [],
      dueDate: null,
    });
  });

  it("parses comma-separated labels", async () => {
    const onSubmit = vi.fn().mockResolvedValue({});
    render(
      <IssueForm
        assignees={assignees}
        onSubmit={onSubmit}
        submitting={false}
      />,
    );

    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/Title/i), "New issue");
    await user.type(screen.getByLabelText(/Labels/i), "bug, frontend, urgent");
    await user.click(screen.getByRole("button", { name: /Save issue/i }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ labels: ["bug", "frontend", "urgent"] }),
    );
  });

  it("selects assignee from project members", async () => {
    const onSubmit = vi.fn().mockResolvedValue({});
    render(
      <IssueForm
        assignees={assignees}
        onSubmit={onSubmit}
        submitting={false}
      />,
    );

    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/Title/i), "New issue");
    await user.selectOptions(screen.getByLabelText(/Assignee/i), "u2");
    await user.click(screen.getByRole("button", { name: /Save issue/i }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ assignee: "u2" }),
    );
  });
});

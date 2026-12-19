import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi, afterEach } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { IssueCard } from "./IssueCard";

describe("IssueCard", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders issue number, title, status and priority", () => {
    const issue = {
      id: "issue-1",
      number: 42,
      title: "Fix login bug",
      status: "open",
      priority: "high",
      description: "Users cannot log in",
    };

    render(
      <MemoryRouter>
        <IssueCard projectId="proj-1" issue={issue} />
      </MemoryRouter>,
    );

    expect(screen.getByText("#42")).toBeInTheDocument();
    expect(screen.getByText("Fix login bug")).toBeInTheDocument();
    expect(screen.getByText("open")).toBeInTheDocument();
    expect(screen.getByText("high")).toBeInTheDocument();
  });

  it("links to the issue detail page", () => {
    const issue = {
      id: "issue-1",
      number: 1,
      title: "Test issue",
      status: "open",
      priority: "medium",
    };

    render(
      <MemoryRouter>
        <IssueCard projectId="proj-1" issue={issue} />
      </MemoryRouter>,
    );

    const link = screen.getByRole("link", {
      name: /Open issue 1: Test issue/i,
    });
    expect(link).toHaveAttribute("href", "/projects/proj-1/issues/issue-1");
  });
});

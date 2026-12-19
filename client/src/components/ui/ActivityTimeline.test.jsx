import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi, afterEach } from "vitest";
import { ActivityTimeline } from "./ActivityTimeline";

describe("ActivityTimeline", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders empty state when no events", () => {
    render(<ActivityTimeline events={[]} />);

    expect(screen.getByText(/No activity yet./)).toBeInTheDocument();
  });

  it("renders issue created event", () => {
    const events = [
      {
        id: "evt-1",
        actor: { id: "u1", name: "Me", email: "me@test.test" },
        type: "issue_created",
        changes: [],
        createdAt: "2026-01-01T00:00:00Z",
      },
    ];

    render(<ActivityTimeline events={events} />);

    expect(screen.getByText(/Me created this issue/)).toBeInTheDocument();
  });

  it("renders issue updated event with changes", () => {
    const events = [
      {
        id: "evt-2",
        actor: { id: "u1", name: "Me", email: "me@test.test" },
        type: "issue_updated",
        changes: [
          { field: "status", before: "open", after: "in_progress" },
          { field: "priority", before: "medium", after: "high" },
        ],
        createdAt: "2026-01-02T00:00:00Z",
      },
    ];

    render(<ActivityTimeline events={events} />);

    expect(screen.getByText(/Me updated/)).toBeInTheDocument();
    expect(
      screen.getByText(/status changed from open to in_progress/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/priority changed from medium to high/),
    ).toBeInTheDocument();
  });

  it("renders comment added event", () => {
    const events = [
      {
        id: "evt-3",
        actor: { id: "u2", name: "Dev", email: "dev@test.test" },
        type: "comment_added",
        changes: [{ field: "comment", before: null, after: "comment-1" }],
        createdAt: "2026-01-03T00:00:00Z",
      },
    ];

    render(<ActivityTimeline events={events} />);

    expect(screen.getByText(/Dev added a comment/)).toBeInTheDocument();
  });
});

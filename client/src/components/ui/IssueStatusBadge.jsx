const STATUS_COLORS = {
  open: "issue-status-badge--open",
  in_progress: "issue-status-badge--in-progress",
  resolved: "issue-status-badge--resolved",
  closed: "issue-status-badge--closed",
};

const STATUS_LABELS = {
  open: "Open",
  in_progress: "In Progress",
  resolved: "Resolved",
  closed: "Closed",
};

export function IssueStatusBadge({ status, size = "medium" }) {
  return (
    <span
      className={`issue-status-badge ${STATUS_COLORS[status]} issue-status-badge--${size}`}
    >
      {STATUS_LABELS[status] || status}
    </span>
  );
}

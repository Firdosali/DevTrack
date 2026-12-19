const PRIORITY_COLORS = {
  low: "issue-priority-badge--low",
  medium: "issue-priority-badge--medium",
  high: "issue-priority-badge--high",
  urgent: "issue-priority-badge--urgent",
};

const PRIORITY_LABELS = {
  low: "Low",
  medium: "Medium",
  high: "High",
  urgent: "Urgent",
};

export function IssuePriorityBadge({ priority, size = "medium" }) {
  return (
    <span
      className={`issue-priority-badge ${PRIORITY_COLORS[priority]} issue-priority-badge--${size}`}
    >
      {PRIORITY_LABELS[priority] || priority}
    </span>
  );
}

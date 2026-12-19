function formatChangeValue(field, value) {
  if (value === null || value === undefined || value === "") {
    return "none";
  }
  if (field === "dueDate") {
    return new Date(value).toLocaleDateString();
  }
  if (field === "assignee") {
    return value;
  }
  if (field === "labels") {
    return Array.isArray(value) && value.length ? value.join(", ") : "none";
  }
  return String(value);
}

function activityDescription(event) {
  const { type, changes, actor } = event;
  const actorName = actor?.name || actor?.email || "Someone";

  if (type === "issue_created") {
    return `${actorName} created this issue`;
  }

  if (type === "comment_added") {
    return `${actorName} added a comment`;
  }

  if (type === "issue_updated" && changes.length) {
    const changeDescriptions = changes.map(
      (change) =>
        `${change.field} changed from ${formatChangeValue(
          change.field,
          change.before,
        )} to ${formatChangeValue(change.field, change.after)}`,
    );
    return `${actorName} updated ${changeDescriptions.join(", ")}`;
  }

  return `${actorName} made changes`;
}

export function ActivityEvent({ event }) {
  const actorName = event.actor?.name || event.actor?.email || "Unknown";
  return (
    <article className="activity-event" data-testid={`activity-${event.id}`}>
      <div className="activity-event__header">
        <span className="activity-event__actor">{actorName}</span>
        <time className="activity-event__time">
          {new Date(event.createdAt).toLocaleString()}
        </time>
      </div>
      <div className="activity-event__type">{activityDescription(event)}</div>
      {event.changes && event.changes.length > 0 && (
        <ul className="activity-event__changes">
          {event.changes.map((change, index) => (
            <li key={index} className="activity-event__change">
              <span className="activity-event__change-field">
                {change.field}
              </span>
              <span className="activity-event__change-arrow">&rarr;</span>
              <span className="activity-event__change-value">
                {formatChangeValue(change.field, change.after)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

export function ActivityTimeline({ events = [] }) {
  if (events.length === 0) {
    return (
      <div className="activity-timeline__empty">
        <p className="activity-timeline__empty-text">No activity yet.</p>
      </div>
    );
  }

  return (
    <div className="activity-timeline">
      {events.map((event) => (
        <ActivityEvent key={event.id} event={event} />
      ))}
    </div>
  );
}

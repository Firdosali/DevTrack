import { Link } from "react-router-dom";

export function IssueCard({ projectId, issue }) {
  return (
    <Link
      to={`/projects/${projectId}/issues/${issue.id}`}
      className="issue-card"
      aria-label={`Open issue ${issue.number}: ${issue.title}`}
    >
      <div className="issue-card__top">
        <span className="issue-card__key">#{issue.number}</span>
        <span className="issue-card__status">{issue.status}</span>
      </div>
      <h3 className="issue-card__title">{issue.title}</h3>
      {issue.description && (
        <p className="issue-card__desc">{issue.description}</p>
      )}
      <footer className="issue-card__footer">
        <span className="issue-card__priority">{issue.priority}</span>
        <span aria-hidden="true" className="issue-card__arrow">
          &rarr;
        </span>
      </footer>
    </Link>
  );
}

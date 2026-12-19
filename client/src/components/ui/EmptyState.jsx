export function EmptyState({ action, description, title }) {
  return (
    <section className="empty-state">
      <span aria-hidden="true" className="empty-state__mark">
        +
      </span>
      <h2 className="empty-state__title">{title}</h2>
      <p className="empty-state__description">{description}</p>
      {action}
    </section>
  );
}

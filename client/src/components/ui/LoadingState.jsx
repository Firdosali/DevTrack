export function LoadingState({ label = "Loading", lines = 3 }) {
  return (
    <div aria-label={label} className="loading-state" role="status">
      <span className="loading-state__spinner" />
      <span className="loading-state__label">{label}</span>
      <span className="loading-state__skeletons">
        {Array.from({ length: lines }, (_, index) => (
          <span
            aria-hidden="true"
            className="skeleton-line"
            key={index}
            style={{ "--skeleton-index": index }}
          />
        ))}
      </span>
    </div>
  );
}

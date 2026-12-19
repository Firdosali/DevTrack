export function CommentList({ comments = [] }) {
  if (comments.length === 0) {
    return (
      <div className="comment-list__empty">
        <p className="comment-list__empty-text">No comments yet.</p>
      </div>
    );
  }

  return (
    <div className="comment-list">
      {comments.map((comment) => (
        <article
          className="comment"
          key={comment.id}
          data-testid={`comment-${comment.id}`}
        >
          <div className="comment__header">
            <span className="comment__author">
              {comment.author?.name || comment.author?.email || "Unknown"}
            </span>
            <time className="comment__time">
              {new Date(comment.createdAt).toLocaleString()}
            </time>
          </div>
          <div className="comment__body">{comment.body}</div>
        </article>
      ))}
    </div>
  );
}

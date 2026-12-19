import { useState } from "react";
import { Button } from "./Button";

export function CommentForm({ onSubmit, submitting = false, error = null }) {
  const [body, setBody] = useState("");
  const [bodyError, setBodyError] = useState(null);

  function validate() {
    let nextBodyError = null;
    if (!body.trim()) {
      nextBodyError = "Comment is required.";
    } else if (body.trim().length > 5000) {
      nextBodyError = "Comment must be at most 5000 characters.";
    }
    setBodyError(nextBodyError);
    return !nextBodyError;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!validate()) {
      return;
    }
    const submitted = await onSubmit({ body: body.trim() });
    if (submitted !== false) {
      setBody("");
    }
  }

  return (
    <form className="comment-form" noValidate onSubmit={handleSubmit}>
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
      <div className="field field--full">
        <label className="field__label" htmlFor="comment-body">
          Write a comment
        </label>
        <textarea
          aria-invalid={Boolean(bodyError)}
          className="field__input"
          id="comment-body"
          value={body}
          onChange={(event) => {
            setBody(event.target.value);
            setBodyError(null);
          }}
          maxLength="5000"
          rows="4"
        />
        {bodyError && (
          <p className="field__message field__message--error">{bodyError}</p>
        )}
      </div>
      <div className="comment-form__actions">
        <Button
          type="submit"
          disabled={submitting}
          size="small"
          variant="primary"
        >
          {submitting ? "Posting…" : "Post comment"}
        </Button>
      </div>
    </form>
  );
}

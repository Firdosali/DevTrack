export function TextField({
  error,
  hint,
  id,
  label,
  name,
  required = false,
  ...props
}) {
  const descriptionId = `${id}-description`;
  const message = error || hint;

  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
        {required && (
          <span aria-hidden="true" className="field__required">
            *
          </span>
        )}
      </label>
      <input
        aria-describedby={message ? descriptionId : undefined}
        aria-invalid={Boolean(error)}
        className="field__input"
        id={id}
        name={name}
        required={required}
        {...props}
      />
      {message && (
        <p
          className={
            error ? "field__message field__message--error" : "field__message"
          }
          id={descriptionId}
        >
          {message}
        </p>
      )}
    </div>
  );
}

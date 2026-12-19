import { useState } from "react";
import { Button } from "./Button";

export function MemberForm({
  onSubmit,
  submitting = false,
  error = null,
  availableRoles = ["member", "viewer"],
  initialEmail = "",
  initialRole = "member",
}) {
  const [email, setEmail] = useState(initialEmail);
  const [role, setRole] = useState(initialRole);
  const [emailError, setEmailError] = useState(null);

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function validate() {
    let nextEmailError = null;
    if (!email) {
      nextEmailError = "Email is required.";
    } else if (!emailPattern.test(email)) {
      nextEmailError = "Enter a valid email address.";
    }
    setEmailError(nextEmailError);
    return !nextEmailError;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!validate()) {
      return;
    }
    await onSubmit({ email, role });
  }

  return (
    <form className="member-form" noValidate onSubmit={handleSubmit}>
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
      <div className="member-form__grid">
        <div className="field">
          <label className="field__label" htmlFor="member-email">
            Email address
            <span className="field__required">*</span>
          </label>
          <input
            aria-invalid={Boolean(emailError)}
            className="field__input"
            id="member-email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setEmailError(null);
            }}
            type="email"
            autoComplete="email"
          />
          {emailError && (
            <p className="field__message field__message--error">{emailError}</p>
          )}
        </div>
        <div className="field">
          <label className="field__label" htmlFor="member-role">
            Role
          </label>
          <select
            className="field__input field__input--select"
            id="member-role"
            value={role}
            onChange={(event) => setRole(event.target.value)}
          >
            {availableRoles.map((option) => (
              <option key={option} value={option}>
                {option.charAt(0).toUpperCase() + option.slice(1)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="member-form__actions">
        <Button
          type="submit"
          disabled={submitting}
          size="small"
          variant="primary"
        >
          {submitting ? "Adding…" : "Add member"}
        </Button>
      </div>
    </form>
  );
}

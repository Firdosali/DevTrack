import { useState } from "react";
import { Button } from "./Button";

export function ProjectForm({
  initialValues = {},
  onSubmit,
  submitting = false,
  error = null,
}) {
  const [name, setName] = useState(initialValues.name || "");
  const [key, setKey] = useState(initialValues.key || "");
  const [description, setDescription] = useState(
    initialValues.description || "",
  );
  const [nameError, setNameError] = useState(null);
  const [keyError, setKeyError] = useState(null);

  function validate() {
    let nextNameError = null;
    let nextKeyError = null;

    if (!name.trim()) {
      nextNameError = "Project name is required.";
    } else if (name.trim().length > 120) {
      nextNameError = "Project name must be at most 120 characters.";
    }

    if (!key.trim()) {
      nextKeyError = "Project key is required.";
    } else {
      const keyPattern = /^[A-Z][A-Z0-9]{1,9}$/;
      if (!keyPattern.test(key.trim())) {
        nextKeyError =
          "Key must start with a letter and contain up to 10 uppercase letters or digits.";
      }
    }

    setNameError(nextNameError);
    setKeyError(nextKeyError);
    return !nextNameError && !nextKeyError;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!validate()) {
      return;
    }
    await onSubmit({
      name: name.trim(),
      key: key.trim().toUpperCase(),
      description: description.trim(),
    });
  }

  return (
    <form className="project-form" noValidate onSubmit={handleSubmit}>
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
      <div className="project-form__grid">
        <div className="field">
          <label className="field__label" htmlFor="project-name">
            Project name
            <span className="field__required">*</span>
          </label>
          <input
            aria-invalid={Boolean(nameError)}
            className="field__input"
            id="project-name"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setNameError(null);
            }}
            maxLength="120"
          />
          {nameError && (
            <p className="field__message field__message--error">{nameError}</p>
          )}
        </div>
        <div className="field">
          <label className="field__label" htmlFor="project-key">
            Project key
            <span className="field__required">*</span>
          </label>
          <input
            aria-invalid={Boolean(keyError)}
            className="field__input"
            id="project-key"
            value={key}
            onChange={(event) => {
              setKey(event.target.value);
              setKeyError(null);
            }}
            maxLength="10"
          />
          <p className="field__message">
            Short uppercase identifier, e.g. PROJ
          </p>
          {keyError && (
            <p className="field__message field__message--error">{keyError}</p>
          )}
        </div>
        <div className="field field--full">
          <label className="field__label" htmlFor="project-description">
            Description
          </label>
          <textarea
            className="field__input"
            id="project-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength="2000"
            rows="3"
          />
          <p className="field__message">Up to 2000 characters</p>
        </div>
      </div>
      <div className="project-form__actions">
        <Button
          type="submit"
          disabled={submitting}
          size="large"
          variant="primary"
        >
          {submitting ? "Saving…" : "Save project"}
        </Button>
      </div>
    </form>
  );
}

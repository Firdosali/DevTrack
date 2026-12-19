import { useState } from "react";
import { Button } from "./Button";

const STATUSES = ["open", "in_progress", "resolved", "closed"];
const PRIORITIES = ["low", "medium", "high", "urgent"];

const capitalize = (value) =>
  value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, " ");

export function IssueForm({
  initialValues = {},
  assignees = [],
  onSubmit,
  submitting = false,
  error = null,
}) {
  const [title, setTitle] = useState(initialValues.title || "");
  const [description, setDescription] = useState(
    initialValues.description || "",
  );
  const [status, setStatus] = useState(initialValues.status || "open");
  const [priority, setPriority] = useState(initialValues.priority || "medium");
  const [assignee, setAssignee] = useState(initialValues.assignee || "");
  const [labels, setLabels] = useState(
    Array.isArray(initialValues.labels) ? initialValues.labels.join(", ") : "",
  );
  const [dueDate, setDueDate] = useState(initialValues.dueDate || "");
  const [titleError, setTitleError] = useState(null);

  function validate() {
    let nextTitleError = null;
    if (!title.trim()) {
      nextTitleError = "Issue title is required.";
    } else if (title.trim().length > 200) {
      nextTitleError = "Issue title must be at most 200 characters.";
    }
    setTitleError(nextTitleError);
    return !nextTitleError;
  }

  function parseLabels(value) {
    return value
      .split(",")
      .map((label) => label.trim())
      .filter(Boolean)
      .slice(0, 20);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!validate()) {
      return;
    }
    await onSubmit({
      title: title.trim(),
      description: description.trim(),
      status,
      priority,
      assignee: assignee || null,
      labels: parseLabels(labels),
      dueDate: dueDate || null,
    });
  }

  return (
    <form className="issue-form" noValidate onSubmit={handleSubmit}>
      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
      <div className="issue-form__grid">
        <div className="field field--full">
          <label className="field__label" htmlFor="issue-title">
            Title
            <span className="field__required">*</span>
          </label>
          <input
            aria-invalid={Boolean(titleError)}
            className="field__input"
            id="issue-title"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              setTitleError(null);
            }}
            maxLength="200"
          />
          {titleError && (
            <p className="field__message field__message--error">{titleError}</p>
          )}
        </div>
        <div className="field field--full">
          <label className="field__label" htmlFor="issue-description">
            Description
          </label>
          <textarea
            className="field__input"
            id="issue-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength="10000"
            rows="4"
          />
          <p className="field__message">Up to 10000 characters</p>
        </div>
        <div className="field">
          <label className="field__label" htmlFor="issue-status">
            Status
          </label>
          <select
            className="field__input field__input--select"
            id="issue-status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            {STATUSES.map((option) => (
              <option key={option} value={option}>
                {capitalize(option)}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="field__label" htmlFor="issue-priority">
            Priority
          </label>
          <select
            className="field__input field__input--select"
            id="issue-priority"
            value={priority}
            onChange={(event) => setPriority(event.target.value)}
          >
            {PRIORITIES.map((option) => (
              <option key={option} value={option}>
                {capitalize(option)}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="field__label" htmlFor="issue-assignee">
            Assignee
          </label>
          <select
            className="field__input field__input--select"
            id="issue-assignee"
            value={assignee}
            onChange={(event) => setAssignee(event.target.value)}
          >
            <option value="">Unassigned</option>
            {assignees.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name || member.email}
              </option>
            ))}
          </select>
        </div>
        <div className="field field--full">
          <label className="field__label" htmlFor="issue-labels">
            Labels
          </label>
          <input
            className="field__input"
            id="issue-labels"
            value={labels}
            onChange={(event) => setLabels(event.target.value)}
            placeholder="bug, frontend, urgent"
          />
          <p className="field__message">
            Comma-separated labels. Up to 20 labels, 50 characters each.
          </p>
        </div>
        <div className="field">
          <label className="field__label" htmlFor="issue-due-date">
            Due date
          </label>
          <input
            className="field__input"
            id="issue-due-date"
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
          />
        </div>
      </div>
      <div className="issue-form__actions">
        <Button
          type="submit"
          disabled={submitting}
          size="large"
          variant="primary"
        >
          {submitting ? "Saving…" : "Save issue"}
        </Button>
      </div>
    </form>
  );
}

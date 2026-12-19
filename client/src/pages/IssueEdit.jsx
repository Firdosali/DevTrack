import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../contexts/use-auth";
import { getIssue, updateIssue, deleteIssue } from "../api/issues";
import { listProjectMembers } from "../api/projectMembers";
import { Button } from "../components/ui/Button";
import { IssueForm } from "../components/ui/IssueForm";
import { LoadingState } from "../components/ui/LoadingState";
import { Surface } from "../components/ui/Surface";

export default function IssueEdit() {
  const { projectId, issueId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [issue, setIssue] = useState(null);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [issueData, membersData] = await Promise.all([
        getIssue(projectId, issueId),
        listProjectMembers(projectId),
      ]);
      setIssue(issueData && issueData.data);
      setMembers(Array.isArray(membersData?.data) ? membersData.data : []);
    } catch (err) {
      setError(err.message || "Unable to load issue.");
    } finally {
      setLoading(false);
    }
  }, [projectId, issueId]);

  useEffect(() => {
    async function init() {
      await load();
    }
    init();
  }, [load]);

  const assignees = members
    .filter((m) => m.role !== "viewer")
    .map((m) => ({
      id: m.userId,
      name: m.user?.name || m.user?.email,
      email: m.user?.email,
      role: m.role,
    }));

  const currentUserRole = (() => {
    if (!user || !members.length) {
      return null;
    }
    const membership = members.find((m) => m.userId === user.id);
    return membership ? membership.role : null;
  })();

  const canEditIssue =
    currentUserRole === "owner" ||
    currentUserRole === "admin" ||
    currentUserRole === "member";
  const canDeleteIssue =
    currentUserRole === "owner" || currentUserRole === "admin";

  const handleBackToIssue = () => {
    navigate(`/projects/${projectId}/issues/${issueId}`);
  };

  async function handleSubmit(input) {
    setFormError(null);
    setSubmitting(true);
    try {
      const data = await updateIssue(projectId, issueId, input);
      const updated = data && data.data;
      if (updated && updated.id) {
        navigate(`/projects/${projectId}/issues/${updated.id}`);
      }
    } catch (err) {
      setSubmitting(false);
      setFormError(err.message || "Unable to update issue. Please try again.");
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await deleteIssue(projectId, issueId);
      navigate(`/projects/${projectId}/issues`);
    } catch (err) {
      setDeleting(false);
      setFormError(err.message || "Unable to delete issue. Please try again.");
    }
  }

  if (loading) {
    return (
      <Surface padding="regular">
        <LoadingState label="Loading issue" lines={3} />
      </Surface>
    );
  }

  if (error || !issue) {
    return (
      <Surface padding="regular">
        <h1 className="issue-edit__title">
          {error ? "Unable to load issue" : "Issue not found"}
        </h1>
        <p className="issue-edit__description">
          {error || `Issue #${issueId} was not found.`}
        </p>
        <Button onClick={handleBackToIssue} variant="primary" size="large">
          Back to issue
        </Button>
      </Surface>
    );
  }

  if (!canEditIssue) {
    return (
      <Surface padding="regular">
        <h1 className="issue-edit__title">Access denied</h1>
        <p className="issue-edit__description">
          You do not have permission to edit issues in this project.
        </p>
        <Button onClick={handleBackToIssue} variant="primary" size="large">
          Back to issue
        </Button>
      </Surface>
    );
  }

  return (
    <div className="issue-edit">
      <div className="issue-edit__header">
        <Button onClick={handleBackToIssue} size="small" variant="quiet">
          &larr; Back to issue
        </Button>
        <h1 className="issue-edit__title">Edit issue #{issue.number}</h1>
      </div>
      <Surface className="issue-edit__card" padding="regular">
        {formError && (
          <p className="auth-error" role="alert">
            {formError}
          </p>
        )}
        {submitting ? (
          <div className="issue-edit__loading">
            <LoadingState label="Saving changes" lines={2} />
          </div>
        ) : (
          <IssueForm
            initialValues={{
              title: issue.title,
              description: issue.description || "",
              status: issue.status,
              priority: issue.priority,
              assignee: issue.assignee?.id || "",
              labels: issue.labels?.join(", ") || "",
              dueDate: issue.dueDate
                ? new Date(issue.dueDate).toISOString().split("T")[0]
                : "",
            }}
            assignees={assignees}
            onSubmit={handleSubmit}
            submitting={submitting}
            error={formError}
          />
        )}
      </Surface>
      {canDeleteIssue && (
        <div className="issue-edit__actions">
          <Button
            onClick={() => setShowDeleteConfirm(true)}
            size="small"
            variant="danger"
          >
            Delete issue
          </Button>
          {showDeleteConfirm && (
            <div className="issue-edit__delete-confirm">
              <p>
                Are you sure you want to delete issue #{issue.number}? This
                action cannot be undone.
              </p>
              <Button
                onClick={handleDelete}
                disabled={deleting}
                size="small"
                variant="danger"
              >
                {deleting ? "Deleting…" : "Delete"}
              </Button>
              <Button
                onClick={() => setShowDeleteConfirm(false)}
                size="small"
                variant="quiet"
              >
                Cancel
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

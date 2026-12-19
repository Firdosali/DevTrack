import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../contexts/use-auth";
import { createIssue } from "../api/issues";
import { listProjectMembers } from "../api/projectMembers";
import { Button } from "../components/ui/Button";
import { IssueForm } from "../components/ui/IssueForm";
import { LoadingState } from "../components/ui/LoadingState";
import { Surface } from "../components/ui/Surface";

export default function IssueCreate() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listProjectMembers(projectId);
      setMembers(Array.isArray(data?.data) ? data.data : []);
    } catch (err) {
      setError(err.message || "Unable to load project members.");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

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

  const canCreateIssue =
    user &&
    members.some(
      (m) =>
        m.userId === user.id &&
        (m.role === "owner" || m.role === "admin" || m.role === "member"),
    );

  const handleBackToProject = () => {
    navigate(`/projects/${projectId}`);
  };

  async function handleSubmit(input) {
    setFormError(null);
    setSubmitting(true);
    try {
      const data = await createIssue(projectId, input);
      const issue = data && data.data;
      if (issue && issue.id) {
        navigate(`/projects/${projectId}/issues/${issue.id}`);
      }
    } catch (err) {
      setSubmitting(false);
      setFormError(err.message || "Unable to create issue. Please try again.");
    }
  }

  if (loading) {
    return (
      <Surface padding="regular">
        <LoadingState label="Loading project members" lines={3} />
      </Surface>
    );
  }

  if (error || !canCreateIssue) {
    return (
      <Surface padding="regular">
        <h1 className="issue-create__title">
          {error ? "Unable to create issue" : "Create issue"}
        </h1>
        <p className="issue-create__description">
          {error ||
            "You do not have permission to create issues in this project."}
        </p>
        <Button onClick={handleBackToProject} variant="primary" size="large">
          Back to project
        </Button>
      </Surface>
    );
  }

  return (
    <div className="issue-create">
      <div className="issue-create__header">
        <Button onClick={handleBackToProject} size="small" variant="quiet">
          &larr; Back to project
        </Button>
        <h1 className="issue-create__title">Create issue</h1>
      </div>
      <Surface className="issue-create__card" padding="regular">
        {formError && (
          <p className="auth-error" role="alert">
            {formError}
          </p>
        )}
        {submitting ? (
          <div className="issue-create__loading">
            <LoadingState label="Creating your issue" lines={2} />
          </div>
        ) : (
          <IssueForm
            assignees={assignees}
            onSubmit={handleSubmit}
            submitting={submitting}
            error={formError}
          />
        )}
      </Surface>
    </div>
  );
}

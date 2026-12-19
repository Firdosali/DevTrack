import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { createProject } from "../api/projects";
import { Button } from "../components/ui/Button";
import { LoadingState } from "../components/ui/LoadingState";
import { ProjectForm } from "../components/ui/ProjectForm";
import { Surface } from "../components/ui/Surface";

export default function CreateProject() {
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(input) {
    setError(null);
    setSubmitting(true);
    try {
      const data = await createProject(input);
      const project = data && data.data;
      if (project && project._id) {
        navigate(`/projects/${project._id}`);
      }
    } catch (err) {
      setSubmitting(false);
      setError(err.message || "Unable to create project. Please try again.");
    }
  }

  return (
    <div className="create-project">
      <div className="create-project__header">
        <Button onClick={() => navigate("/")} size="small" variant="quiet">
          &larr; Back to projects
        </Button>
        <h1 className="create-project__title">Create project</h1>
      </div>
      <Surface className="create-project__card" padding="regular">
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        {submitting ? (
          <div className="create-project__loading">
            <LoadingState label="Creating your project" lines={2} />
          </div>
        ) : (
          <ProjectForm
            onSubmit={handleSubmit}
            submitting={submitting}
            error={error}
          />
        )}
      </Surface>
    </div>
  );
}

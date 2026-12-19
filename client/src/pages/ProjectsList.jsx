import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { listProjects } from "../api/projects";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { LoadingState } from "../components/ui/LoadingState";
import { ProjectCard } from "../components/ui/ProjectCard";
import { Surface } from "../components/ui/Surface";

export default function ProjectsList() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listProjects();
      setProjects(Array.isArray(data?.data) ? data.data : []);
    } catch (err) {
      setError(err.message || "Unable to load projects.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    async function init() {
      await load();
    }

    init();
  }, [load]);

  function handleCreate() {
    navigate("/projects/create");
  }

  if (loading) {
    return (
      <Surface padding="regular">
        <LoadingState label="Loading your projects" lines={3} />
      </Surface>
    );
  }

  if (error) {
    return (
      <Surface padding="regular">
        <EmptyState
          title="Unable to load projects"
          description={error}
          action={
            <Button onClick={load} variant="primary" size="large">
              Try again
            </Button>
          }
        />
      </Surface>
    );
  }

  if (projects.length === 0) {
    return (
      <Surface padding="regular">
        <EmptyState
          title="No projects yet"
          description="Start by creating your first project. Your team can collaborate, track issues, and ship work together."
          action={
            <Button onClick={handleCreate} variant="primary" size="large">
              Create project
            </Button>
          }
        />
      </Surface>
    );
  }

  return (
    <div className="projects-list">
      <div className="projects-list__header">
        <div className="projects-list__actions">
          <Button onClick={handleCreate} variant="primary" size="medium">
            New project
          </Button>
        </div>
      </div>
      <div className="projects-list__grid" role="grid" aria-label="Projects">
        {projects.map((project) => (
          <ProjectCard key={project._id} project={project} />
        ))}
      </div>
    </div>
  );
}

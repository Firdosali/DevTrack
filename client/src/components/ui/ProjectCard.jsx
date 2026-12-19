import { Link } from "react-router-dom";

export function ProjectCard({ project }) {
  return (
    <Link
      to={`/projects/${project._id}`}
      className="project-card"
      aria-label={`Open project ${project.name}`}
    >
      <div className="project-card__top">
        <span className="project-card__key">{project.key}</span>
        <span className="project-card__status">{project.status}</span>
      </div>
      <h3 className="project-card__name">{project.name}</h3>
      {project.description && (
        <p className="project-card__desc">{project.description}</p>
      )}
      <footer className="project-card__footer">
        <span className="project-card__updated">
          Updated {new Date(project.updatedAt).toLocaleDateString()}
        </span>
        <span aria-hidden="true" className="project-card__arrow">
          &rarr;
        </span>
      </footer>
    </Link>
  );
}

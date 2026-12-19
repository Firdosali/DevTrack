import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../contexts/use-auth";
import { getProject, updateProject } from "../api/projects";
import {
  addProjectMember,
  listProjectMembers,
  removeProjectMember,
  updateProjectMember,
} from "../api/projectMembers";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { LoadingState } from "../components/ui/LoadingState";
import { MemberForm } from "../components/ui/MemberForm";
import { MemberList } from "../components/ui/MemberList";
import { ProjectForm } from "../components/ui/ProjectForm";
import { RoleBadge } from "../components/ui/RoleBadge";
import { Surface } from "../components/ui/Surface";

export default function ProjectDetail() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [project, setProject] = useState(null);
  const [members, setMembers] = useState([]);
  const [editingProject, setEditingProject] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);
  const [addMemberError, setAddMemberError] = useState(null);
  const [updateError, setUpdateError] = useState(null);

  const currentUserRole = useMemo(() => {
    if (!user || !members.length) {
      return null;
    }
    const membership = members.find((m) => m.userId === user.id);
    return membership ? membership.role : null;
  }, [user, members]);

  const canEditProject =
    currentUserRole === "owner" || currentUserRole === "admin";
  const canManageMembers =
    currentUserRole === "owner" || currentUserRole === "admin";
  const isOwner = currentUserRole === "owner";

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [projectData, membersData] = await Promise.all([
        getProject(projectId),
        listProjectMembers(projectId),
      ]);

      const fetchedProject = projectData && projectData.data;
      setProject(fetchedProject);

      const fetchedMembers = Array.isArray(membersData?.data)
        ? membersData.data
        : [];
      setMembers(fetchedMembers);
    } catch (err) {
      setError(err.message || "Unable to load project.");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    async function init() {
      await load();
    }

    init();
  }, [load, user]);

  async function handleUpdateProject(input) {
    setUpdateError(null);
    setSubmitting(true);
    try {
      const data = await updateProject(projectId, input);
      setProject(data && data.data);
      setEditingProject(false);
    } catch (err) {
      setUpdateError(err.message || "Unable to update project.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAddMember(input) {
    setAddMemberError(null);
    setSubmitting(true);
    try {
      await addProjectMember(projectId, input);
      setShowAddMember(false);
      await load();
    } catch (err) {
      setAddMemberError(err.message || "Unable to add member.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateRole(userId, role) {
    setSubmitting(true);
    try {
      await updateProjectMember(projectId, userId, { role });
      await load();
    } catch (err) {
      setError(err.message || "Unable to update member role.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemoveMember(userId) {
    setSubmitting(true);
    try {
      await removeProjectMember(projectId, userId);
      await load();
    } catch (err) {
      setError(err.message || "Unable to remove member.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <Surface padding="regular">
        <LoadingState label="Loading project" lines={3} />
      </Surface>
    );
  }

  if (error || !project) {
    return (
      <Surface padding="regular">
        <EmptyState
          title="Unable to load project"
          description={error || "Project not found."}
          action={
            <Button
              onClick={() => navigate("/")}
              variant="primary"
              size="large"
            >
              Back to projects
            </Button>
          }
        />
      </Surface>
    );
  }

  return (
    <div className="project-detail">
      <div className="project-detail__header">
        <Button onClick={() => navigate("/")} size="small" variant="quiet">
          &larr; Back to projects
        </Button>
        <div className="project-detail__title-group">
          <span className="project-detail__key">{project.key}</span>
          <h1 className="project-detail__title">{project.name}</h1>
          {currentUserRole && (
            <span className="project-detail__role-badge">
              <RoleBadge role={currentUserRole} size="small" />
            </span>
          )}
        </div>
        <div className="project-detail__actions">
          {canManageMembers && (
            <Button
              onClick={() => setShowAddMember(true)}
              size="small"
              variant="primary"
            >
              Add member
            </Button>
          )}
          {canEditProject && (
            <Button
              onClick={() => setEditingProject(true)}
              size="small"
              variant="quiet"
            >
              Edit project
            </Button>
          )}
          <Button
            onClick={() => navigate(`/projects/${projectId}/issues`)}
            size="small"
            variant="quiet"
          >
            Issues
          </Button>
        </div>
      </div>

      {project.description && (
        <p className="project-detail__description">{project.description}</p>
      )}

      <div className="project-detail__grid">
        <Surface className="project-detail__panel" padding="regular">
          <h2 className="section-title">Members</h2>
          <p className="section-subtitle">
            {members.length} member{members.length !== 1 ? "s" : ""}
          </p>
          {showAddMember && (
            <div className="add-member-form">
              <MemberForm
                onSubmit={handleAddMember}
                submitting={submitting}
                error={addMemberError}
                availableRoles={
                  isOwner
                    ? ["owner", "admin", "member", "viewer"]
                    : ["admin", "member", "viewer"]
                }
              />
            </div>
          )}
          <MemberList
            members={members}
            currentUserId={user?.id}
            currentUserRole={currentUserRole}
            onUpdateRole={handleUpdateRole}
            onRemove={handleRemoveMember}
          />
        </Surface>

        {canEditProject && editingProject && (
          <Surface className="project-detail__panel" padding="regular">
            <h2 className="section-title">Edit project</h2>
            <ProjectForm
              initialValues={{
                name: project.name,
                key: project.key,
                description: project.description || "",
              }}
              onSubmit={handleUpdateProject}
              submitting={submitting}
              error={updateError}
            />
          </Surface>
        )}
      </div>

      {submitting && (
        <div className="project-detail__submitting">
          <LoadingState label="Saving changes" lines={2} />
        </div>
      )}
    </div>
  );
}

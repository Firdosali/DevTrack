import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../contexts/use-auth";
import { listIssues } from "../api/issues";
import { listProjectMembers } from "../api/projectMembers";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { IssueCard } from "../components/ui/IssueCard";
import { LoadingState } from "../components/ui/LoadingState";
import { Surface } from "../components/ui/Surface";

const STATUSES = ["open", "in_progress", "resolved", "closed"];
const PRIORITIES = ["low", "medium", "high", "urgent"];

const capitalize = (value) =>
  value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, " ");

export default function IssueList() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [issues, setIssues] = useState([]);
  const [members, setMembers] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });
  const [filters, setFilters] = useState({
    status: "",
    priority: "",
    assignee: "",
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const currentUserRole = useMemo(() => {
    if (!user || !members.length) {
      return null;
    }
    const membership = members.find((m) => m.userId === user.id);
    return membership ? membership.role : null;
  }, [user, members]);

  const canCreateIssue =
    currentUserRole === "owner" ||
    currentUserRole === "admin" ||
    currentUserRole === "member";

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [issuesData, membersData] = await Promise.all([
        listIssues(projectId, {
          page: pagination.page,
          limit: pagination.limit,
          status: filters.status || undefined,
          priority: filters.priority || undefined,
          assignee: filters.assignee || undefined,
        }),
        listProjectMembers(projectId),
      ]);

      setIssues(Array.isArray(issuesData?.data) ? issuesData.data : []);
      setPagination({
        page: issuesData.pagination?.page ?? 1,
        limit: issuesData.pagination?.limit ?? 20,
        total: issuesData.pagination?.total ?? 0,
        totalPages: issuesData.pagination?.totalPages ?? 1,
      });
      setMembers(Array.isArray(membersData?.data) ? membersData.data : []);
    } catch (err) {
      setError(err.message || "Unable to load issues.");
    } finally {
      setLoading(false);
    }
  }, [projectId, pagination.page, pagination.limit, filters]);

  useEffect(() => {
    async function init() {
      await load();
    }
    init();
  }, [load]);

  const handlePageChange = (page) => {
    setPagination((prev) => ({ ...prev, page }));
  };

  const handleFilterChange = (field, value) => {
    setFilters((prev) => ({ ...prev, [field]: value }));
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  const handleCreate = () => {
    navigate(`/projects/${projectId}/issues/create`);
  };

  const handleBackToProject = () => {
    navigate(`/projects/${projectId}`);
  };

  if (loading) {
    return (
      <Surface padding="regular">
        <LoadingState label="Loading issues" lines={3} />
      </Surface>
    );
  }

  if (error) {
    return (
      <Surface padding="regular">
        <EmptyState
          title="Unable to load issues"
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

  return (
    <div className="issue-list">
      <div className="issue-list__header">
        <div className="issue-list__actions">
          <Button onClick={handleBackToProject} size="small" variant="quiet">
            &larr; Back to project
          </Button>
          {canCreateIssue && (
            <Button onClick={handleCreate} size="small" variant="primary">
              Create issue
            </Button>
          )}
        </div>
        <h1 className="issue-list__title">Issues</h1>
      </div>

      <div className="issue-list__filters">
        <div className="field">
          <label className="field__label" htmlFor="issue-list-filter-status">
            Status
          </label>
          <select
            className="field__input field__input--select"
            id="issue-list-filter-status"
            value={filters.status}
            onChange={(event) =>
              handleFilterChange("status", event.target.value)
            }
          >
            <option value="">All statuses</option>
            {STATUSES.map((option) => (
              <option key={option} value={option}>
                {capitalize(option)}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="field__label" htmlFor="issue-list-filter-priority">
            Priority
          </label>
          <select
            className="field__input field__input--select"
            id="issue-list-filter-priority"
            value={filters.priority}
            onChange={(event) =>
              handleFilterChange("priority", event.target.value)
            }
          >
            <option value="">All priorities</option>
            {PRIORITIES.map((option) => (
              <option key={option} value={option}>
                {capitalize(option)}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="field__label" htmlFor="issue-list-filter-assignee">
            Assignee
          </label>
          <select
            className="field__input field__input--select"
            id="issue-list-filter-assignee"
            value={filters.assignee}
            onChange={(event) =>
              handleFilterChange("assignee", event.target.value)
            }
          >
            <option value="">All assignees</option>
            <option value="unassigned">Unassigned</option>
            {members.map((member) => (
              <option key={member.userId} value={member.userId}>
                {member.user?.name || member.user?.email}
              </option>
            ))}
          </select>
        </div>
      </div>

      {issues.length === 0 ? (
        <Surface padding="regular">
          <EmptyState
            title="No issues found"
            description={
              filters.status || filters.priority || filters.assignee
                ? "Try adjusting your filters."
                : "Start by creating your first issue."
            }
            action={
              canCreateIssue ? (
                <Button onClick={handleCreate} variant="primary" size="large">
                  Create issue
                </Button>
              ) : null
            }
          />
        </Surface>
      ) : (
        <div className="issue-list__grid" role="grid" aria-label="Issues">
          {issues.map((issue) => (
            <IssueCard key={issue.id} projectId={projectId} issue={issue} />
          ))}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div className="issue-list__pagination">
          <span className="issue-list__pagination-info">
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <div className="issue-list__pagination-controls">
            <Button
              disabled={pagination.page <= 1}
              onClick={() => handlePageChange(pagination.page - 1)}
              size="small"
              variant="quiet"
            >
              Prev
            </Button>
            <Button
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => handlePageChange(pagination.page + 1)}
              size="small"
              variant="quiet"
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../contexts/use-auth";
import {
  getIssue,
  deleteIssue,
  listComments,
  createComment,
  listActivity,
} from "../api/issues";
import { listProjectMembers } from "../api/projectMembers";
import { Button } from "../components/ui/Button";
import { IssueStatusBadge } from "../components/ui/IssueStatusBadge";
import { IssuePriorityBadge } from "../components/ui/IssuePriorityBadge";
import { CommentForm } from "../components/ui/CommentForm";
import { CommentList } from "../components/ui/CommentList";
import { ActivityTimeline } from "../components/ui/ActivityTimeline";
import { LoadingState } from "../components/ui/LoadingState";
import { Surface } from "../components/ui/Surface";

export default function IssueDetail() {
  const { projectId, issueId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [issue, setIssue] = useState(null);
  const [members, setMembers] = useState([]);
  const [comments, setComments] = useState([]);
  const [commentPagination, setCommentPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });
  const [activity, setActivity] = useState([]);
  const [activityPagination, setActivityPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [commentError, setCommentError] = useState(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [issueData, membersData, commentsData, activityData] =
        await Promise.all([
          getIssue(projectId, issueId),
          listProjectMembers(projectId),
          listComments(projectId, issueId, {
            page: commentPagination.page,
            limit: commentPagination.limit,
          }),
          listActivity(projectId, issueId, {
            page: activityPagination.page,
            limit: activityPagination.limit,
          }),
        ]);
      setIssue(issueData && issueData.data);
      setMembers(Array.isArray(membersData?.data) ? membersData.data : []);
      setComments(Array.isArray(commentsData?.data) ? commentsData.data : []);
      setCommentPagination({
        page: commentsData.pagination?.page ?? 1,
        limit: commentsData.pagination?.limit ?? 20,
        total: commentsData.pagination?.total ?? 0,
        totalPages: commentsData.pagination?.totalPages ?? 1,
      });
      setActivity(Array.isArray(activityData?.data) ? activityData.data : []);
      setActivityPagination({
        page: activityData.pagination?.page ?? 1,
        limit: activityData.pagination?.limit ?? 20,
        total: activityData.pagination?.total ?? 0,
        totalPages: activityData.pagination?.totalPages ?? 1,
      });
    } catch (err) {
      setError(err.message || "Unable to load issue.");
    } finally {
      setLoading(false);
    }
  }, [
    projectId,
    issueId,
    commentPagination.page,
    commentPagination.limit,
    activityPagination.page,
    activityPagination.limit,
  ]);

  const refreshComments = useCallback(async () => {
    const commentsData = await listComments(projectId, issueId, {
      page: commentPagination.page,
      limit: commentPagination.limit,
    });
    setComments(Array.isArray(commentsData?.data) ? commentsData.data : []);
    setCommentPagination({
      page: commentsData.pagination?.page ?? 1,
      limit: commentsData.pagination?.limit ?? 20,
      total: commentsData.pagination?.total ?? 0,
      totalPages: commentsData.pagination?.totalPages ?? 1,
    });
  }, [projectId, issueId, commentPagination.page, commentPagination.limit]);

  useEffect(() => {
    async function init() {
      await load();
    }
    init();
  }, [load]);

  const currentUserRole = useMemo(() => {
    if (!user || !members.length) {
      return null;
    }
    const membership = members.find((m) => m.userId === user.id);
    return membership ? membership.role : null;
  }, [user, members]);

  const canEditIssue =
    currentUserRole === "owner" ||
    currentUserRole === "admin" ||
    currentUserRole === "member";
  const canDeleteIssue =
    currentUserRole === "owner" || currentUserRole === "admin";
  const canComment =
    currentUserRole === "owner" ||
    currentUserRole === "admin" ||
    currentUserRole === "member";

  const handleBackToIssues = () => {
    navigate(`/projects/${projectId}/issues`);
  };

  const handleEdit = () => {
    navigate(`/projects/${projectId}/issues/${issueId}/edit`);
  };

  async function handleDelete() {
    setDeleting(true);
    try {
      await deleteIssue(projectId, issueId);
      navigate(`/projects/${projectId}/issues`);
    } catch (err) {
      setDeleting(false);
      setError(err.message || "Unable to delete issue. Please try again.");
    }
  }

  async function handleAddComment({ body }) {
    setCommentError(null);
    setSubmitting(true);
    try {
      await createComment(projectId, issueId, { body });
    } catch (err) {
      setCommentError(
        err.message || "Unable to add comment. Please try again.",
      );
      setSubmitting(false);
      return false;
    }

    try {
      await refreshComments();
    } catch (err) {
      setCommentError(
        `Comment posted, but the comments could not be refreshed: ${err.message}`,
      );
    } finally {
      setSubmitting(false);
    }

    return true;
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
        <h1 className="issue-detail__title">
          {error ? "Unable to load issue" : "Issue not found"}
        </h1>
        <p className="issue-detail__description">
          {error || `Issue #${issueId} was not found.`}
        </p>
        <Button onClick={handleBackToIssues} variant="primary" size="large">
          Back to issues
        </Button>
      </Surface>
    );
  }

  return (
    <div className="issue-detail">
      <div className="issue-detail__header">
        <div className="issue-detail__actions">
          <Button onClick={handleBackToIssues} size="small" variant="quiet">
            &larr; Back to issues
          </Button>
          {canEditIssue && (
            <Button onClick={handleEdit} size="small" variant="quiet">
              Edit issue
            </Button>
          )}
          {canDeleteIssue && (
            <Button
              onClick={() => setShowDeleteConfirm(true)}
              size="small"
              variant="danger"
            >
              Delete issue
            </Button>
          )}
        </div>
        <h1 className="issue-detail__title">Issue #{issue.number}</h1>
        <div className="issue-detail__meta">
          <IssueStatusBadge status={issue.status} size="small" />
          <IssuePriorityBadge priority={issue.priority} size="small" />
          {issue.reporter && (
            <span className="issue-detail__reporter">
              Reported by {issue.reporter.name || issue.reporter.email}
            </span>
          )}
          {issue.assignee && (
            <span className="issue-detail__assignee">
              Assignee: {issue.assignee.name || issue.assignee.email}
            </span>
          )}
          {issue.dueDate && (
            <span className="issue-detail__due-date">
              Due: {new Date(issue.dueDate).toLocaleDateString()}
            </span>
          )}
        </div>
      </div>

      {issue.description && (
        <div className="issue-detail__description">
          <p>{issue.description}</p>
        </div>
      )}

      <div className="issue-detail__grid">
        <Surface className="issue-detail__panel" padding="regular">
          <div className="issue-detail__section">
            <h2 className="section-title">Comments</h2>
            <CommentList comments={comments} />
            {canComment && (
              <div className="issue-detail__comment-form">
                <CommentForm
                  onSubmit={handleAddComment}
                  submitting={submitting}
                  error={commentError}
                />
              </div>
            )}
          </div>
        </Surface>

        <Surface className="issue-detail__panel" padding="regular">
          <div className="issue-detail__section">
            <h2 className="section-title">Activity</h2>
            <ActivityTimeline events={activity} />
          </div>
        </Surface>
      </div>

      {showDeleteConfirm && (
        <div className="issue-detail__delete-confirm">
          <p>
            Are you sure you want to delete issue #{issue.number}? This action
            cannot be undone.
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
  );
}

const express = require("express");
const validateRequest = require("../../middleware/validate-request");
const issueController = require("./issue.controller");
const {
  createCommentRequestSchema,
  createIssueRequestSchema,
  deleteIssueRequestSchema,
  getIssueRequestSchema,
  listIssueHistoryRequestSchema,
  listIssuesRequestSchema,
  updateIssueRequestSchema,
} = require("./issue.schemas");

const router = express.Router({ mergeParams: true });

router
  .route("/")
  .post(validateRequest(createIssueRequestSchema), issueController.createIssue)
  .get(validateRequest(listIssuesRequestSchema), issueController.listIssues);

router
  .route("/:issueId")
  .get(validateRequest(getIssueRequestSchema), issueController.getIssue)
  .patch(validateRequest(updateIssueRequestSchema), issueController.updateIssue)
  .delete(
    validateRequest(deleteIssueRequestSchema),
    issueController.deleteIssue,
  );

router
  .route("/:issueId/comments")
  .post(
    validateRequest(createCommentRequestSchema),
    issueController.createComment,
  )
  .get(
    validateRequest(listIssueHistoryRequestSchema),
    issueController.listComments,
  );

router.get(
  "/:issueId/activity",
  validateRequest(listIssueHistoryRequestSchema),
  issueController.listActivity,
);

module.exports = router;

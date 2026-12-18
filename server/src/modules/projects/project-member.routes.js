const express = require("express");
const validateRequest = require("../../middleware/validate-request");
const projectMemberController = require("./project-member.controller");
const {
  addProjectMemberRequestSchema,
  listProjectMembersRequestSchema,
  removeProjectMemberRequestSchema,
  updateProjectMemberRequestSchema,
} = require("./project-member.schemas");

const router = express.Router({ mergeParams: true });

router
  .route("/")
  .get(
    validateRequest(listProjectMembersRequestSchema),
    projectMemberController.listProjectMembers,
  )
  .post(
    validateRequest(addProjectMemberRequestSchema),
    projectMemberController.addProjectMember,
  );

router
  .route("/:userId")
  .patch(
    validateRequest(updateProjectMemberRequestSchema),
    projectMemberController.updateProjectMemberRole,
  )
  .delete(
    validateRequest(removeProjectMemberRequestSchema),
    projectMemberController.removeProjectMember,
  );

module.exports = router;

const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validate-request");
const issueRoutes = require("../issues/issue.routes");
const projectMemberRoutes = require("./project-member.routes");
const projectController = require("./project.controller");
const {
  createProjectRequestSchema,
  getProjectRequestSchema,
  listProjectsRequestSchema,
  projectActionRequestSchema,
  updateProjectRequestSchema,
} = require("./project.schemas");

const router = express.Router();

router.use(authenticate);

router
  .route("/")
  .post(
    validateRequest(createProjectRequestSchema),
    projectController.createProject,
  )
  .get(
    validateRequest(listProjectsRequestSchema),
    projectController.listProjects,
  );

router
  .route("/:projectId")
  .get(validateRequest(getProjectRequestSchema), projectController.getProject)
  .patch(
    validateRequest(updateProjectRequestSchema),
    projectController.updateProject,
  )
  .delete(
    validateRequest(projectActionRequestSchema),
    projectController.deleteProject,
  );

router.post(
  "/:projectId/archive",
  validateRequest(projectActionRequestSchema),
  projectController.archiveProject,
);

router.use("/:projectId/members", projectMemberRoutes);
router.use("/:projectId/issues", issueRoutes);

module.exports = router;

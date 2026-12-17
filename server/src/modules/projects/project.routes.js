const express = require("express");
const createDevelopmentActorHeaderMiddleware = require("../../middleware/development-actor-header");
const validateRequest = require("../../middleware/validate-request");
const projectController = require("./project.controller");
const {
  createProjectRequestSchema,
  getProjectRequestSchema,
  listProjectsRequestSchema,
  projectActionRequestSchema,
  updateProjectRequestSchema,
} = require("./project.schemas");

const router = express.Router();

router.use(createDevelopmentActorHeaderMiddleware());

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
  .get(
    validateRequest(getProjectRequestSchema),
    projectController.getProject,
  )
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

module.exports = router;

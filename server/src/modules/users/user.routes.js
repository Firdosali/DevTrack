const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validate-request");
const userController = require("./user.controller");
const {
  getUserProfileRequestSchema,
  updateUserProfileRequestSchema,
} = require("./user.schemas");

const router = express.Router();

router.use(authenticate);

router
  .route("/me")
  .get(
    validateRequest(getUserProfileRequestSchema),
    userController.getMyProfile,
  )
  .patch(
    validateRequest(updateUserProfileRequestSchema),
    userController.updateMyProfile,
  );

module.exports = router;

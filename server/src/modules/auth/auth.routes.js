const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validate-request");
const authController = require("./auth.controller");
const {
  authSessionActionRequestSchema,
  loginRequestSchema,
  registerRequestSchema,
} = require("./auth.schemas");

const router = express.Router();

router.post(
  "/register",
  validateRequest(registerRequestSchema),
  authController.registerUser,
);
router.post(
  "/login",
  validateRequest(loginRequestSchema),
  authController.loginUser,
);
router.get(
  "/me",
  authenticate,
  validateRequest(authSessionActionRequestSchema),
  authController.currentUser,
);
router.post(
  "/logout",
  authenticate,
  validateRequest(authSessionActionRequestSchema),
  authController.logoutUser,
);

module.exports = router;

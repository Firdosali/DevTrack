const mongoose = require("mongoose");
const AppError = require("../errors/app-error");

const DEVELOPMENT_ENVIRONMENTS = new Set(["development", "test"]);

function createDevelopmentActorHeaderMiddleware({
  nodeEnv = process.env.NODE_ENV,
} = {}) {
  return (request, _response, next) => {
    if (!DEVELOPMENT_ENVIRONMENTS.has(nodeEnv)) {
      return next(
        new AppError(
          403,
          "DEVELOPMENT_ACTOR_DISABLED",
          "The development actor header is disabled in this environment.",
        ),
      );
    }

    const userId = request.get("X-DevTrack-User-ID");

    if (!userId) {
      return next(
        new AppError(
          400,
          "DEVELOPMENT_ACTOR_REQUIRED",
          "The development actor header is required for this request.",
        ),
      );
    }

    if (!/^[\da-f]{24}$/i.test(userId) || !mongoose.isValidObjectId(userId)) {
      return next(
        new AppError(
          400,
          "INVALID_DEVELOPMENT_ACTOR",
          "The development actor header must contain a valid user identifier.",
        ),
      );
    }

    // This development/test-only identifier is not an authenticated user.
    request.developmentActorUserId = userId;
    return next();
  };
}

module.exports = createDevelopmentActorHeaderMiddleware;

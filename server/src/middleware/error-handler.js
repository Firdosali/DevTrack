const { randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const { ZodError } = require("zod");
const AppError = require("../errors/app-error");

function formatZodIssues(error) {
  return error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
}

function normalizeError(error) {
  if (error instanceof AppError) {
    return {
      statusCode: error.statusCode,
      code: error.code,
      message: error.message,
      details: error.details,
    };
  }

  if (error instanceof ZodError) {
    return {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      message: "Request validation failed.",
      details: formatZodIssues(error),
    };
  }

  if (error instanceof mongoose.Error.ValidationError) {
    return {
      statusCode: 400,
      code: "VALIDATION_ERROR",
      message: "The submitted data is invalid.",
      details: Object.values(error.errors).map((fieldError) => ({
        path: fieldError.path,
        message: fieldError.message,
      })),
    };
  }

  if (error instanceof mongoose.Error.CastError) {
    return {
      statusCode: 400,
      code: "INVALID_IDENTIFIER",
      message: "A supplied identifier is invalid.",
    };
  }

  if (error && error.code === 11000) {
    return {
      statusCode: 409,
      code: "DUPLICATE_RESOURCE",
      message: "A resource with the supplied unique value already exists.",
    };
  }

  return {
    statusCode: 500,
    code: "INTERNAL_SERVER_ERROR",
    message: "An unexpected error occurred.",
  };
}

function errorHandler(error, request, response, next) {
  void next;
  const requestId = request.requestId || randomUUID();
  const normalizedError = normalizeError(error);
  const body = {
    error: {
      code: normalizedError.code,
      message: normalizedError.message,
      requestId,
    },
  };

  if (normalizedError.details) {
    body.error.details = normalizedError.details;
  }

  if (normalizedError.statusCode === 500) {
    console.error(`Request ${requestId} failed unexpectedly.`);
  }

  return response.status(normalizedError.statusCode).json(body);
}

module.exports = {
  errorHandler,
  normalizeError,
};

const express = require("express");
const { randomUUID } = require("node:crypto");
const { checkDatabaseHealth } = require("./config/database");
const AppError = require("./errors/app-error");
const { errorHandler } = require("./middleware/error-handler");
const projectRoutes = require("./modules/projects/project.routes");

const app = express();

app.use(express.json({ limit: "16kb" }));

app.use((request, response, next) => {
  const requestId = randomUUID();
  request.requestId = requestId;
  response.setHeader("X-Request-ID", requestId);
  next();
});

app.get("/api/health", (_request, response) => {
  response.status(200).json({
    status: "ok",
    service: "devtrack-api",
  });
});

app.get("/api/health/db", async (_request, response) => {
  const isDatabaseHealthy = await checkDatabaseHealth();

  response.status(isDatabaseHealthy ? 200 : 503).json({
    status: isDatabaseHealthy ? "ok" : "unavailable",
    service: "devtrack-api",
    database: isDatabaseHealthy ? "connected" : "disconnected",
  });
});

app.use("/api/v1/projects", projectRoutes);

app.use((_request, _response, next) => {
  next(new AppError(404, "NOT_FOUND", "The requested resource was not found."));
});
app.use(errorHandler);

module.exports = app;

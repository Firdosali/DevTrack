const express = require("express");
const { checkDatabaseHealth } = require("./config/database");

const app = express();

app.use(express.json({ limit: "16kb" }));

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

module.exports = app;

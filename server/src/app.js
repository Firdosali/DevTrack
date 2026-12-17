const express = require("express");

const app = express();

app.use(express.json({ limit: "16kb" }));

app.get("/api/health", (_request, response) => {
  response.status(200).json({
    status: "ok",
    service: "devtrack-api",
  });
});

module.exports = app;

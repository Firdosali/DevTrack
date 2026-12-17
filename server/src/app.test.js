const request = require("supertest");
const app = require("./app");

describe("GET /api/health", () => {
  it("reports that the API is available", async () => {
    const response = await request(app).get("/api/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: "ok",
      service: "devtrack-api",
    });
  });
});

describe("GET /api/health/db", () => {
  it("reports the database as unavailable when disconnected", async () => {
    const response = await request(app).get("/api/health/db");

    expect(response.status).toBe(503);
    expect(response.body).toEqual({
      status: "unavailable",
      service: "devtrack-api",
      database: "disconnected",
    });
  });
});

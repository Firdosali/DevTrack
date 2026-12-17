const express = require("express");
const request = require("supertest");
const { z } = require("zod");
const { errorHandler } = require("./error-handler");
const validateRequest = require("./validate-request");

function createValidationApp(schema) {
  const app = express();
  app.use(express.json());
  app.get(
    "/items/:itemId",
    validateRequest(schema),
    (req, res) => res.json(req.validated),
  );
  app.use(errorHandler);
  return app;
}

describe("validateRequest", () => {
  it("provides parsed and allowlisted request values", async () => {
    const app = createValidationApp(
      z.object({
        params: z.object({ itemId: z.string().regex(/^\d+$/) }),
        query: z.object({ limit: z.coerce.number().int().max(20).default(10) }),
        headers: z.object({}),
      }),
    );

    const response = await request(app).get("/items/42?limit=5&ignored=true");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      params: { itemId: "42" },
      query: { limit: 5 },
      headers: {},
    });
  });

  it("returns a stable validation error response", async () => {
    const app = createValidationApp(
      z.object({
        params: z.object({ itemId: z.string().regex(/^\d+$/) }),
      }),
    );

    const response = await request(app).get("/items/nope");

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: "VALIDATION_ERROR",
      message: "Request validation failed.",
    });
    expect(response.body.error.requestId).toBeTruthy();
    expect(response.body.error.details).toEqual([
      { path: "params.itemId", message: expect.any(String) },
    ]);
  });
});

describe("errorHandler", () => {
  it("maps duplicate keys without exposing database error details", async () => {
    const app = express();
    app.get("/duplicate", (_req, _res, next) => {
      const error = new Error("duplicate value secret");
      error.code = 11000;
      error.keyValue = { email: "private@example.com" };
      next(error);
    });
    app.use(errorHandler);

    const response = await request(app).get("/duplicate");

    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({
      code: "DUPLICATE_RESOURCE",
      message: "A resource with the supplied unique value already exists.",
    });
    expect(JSON.stringify(response.body)).not.toContain("private@example.com");
    expect(JSON.stringify(response.body)).not.toContain("secret");
  });

  it("uses a generic response and logs no error message for unexpected failures", async () => {
    const app = express();
    app.get("/failure", (_req, _res, next) => {
      next(new Error("sensitive connection string"));
    });
    app.use(errorHandler);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const response = await request(app).get("/failure");

      expect(response.status).toBe(500);
      expect(response.body.error).toMatchObject({
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected error occurred.",
      });
      expect(JSON.stringify(response.body)).not.toContain(
        "sensitive connection string",
      );
      expect(consoleError).toHaveBeenCalledOnce();
      expect(consoleError.mock.calls[0][0]).not.toContain(
        "sensitive connection string",
      );
    } finally {
      consoleError.mockRestore();
    }
  });
});

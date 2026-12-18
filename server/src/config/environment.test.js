const { ZodError } = require("zod");
const { parseEnvironment } = require("./environment");

describe("parseEnvironment", () => {
  const validEnvironment = {
    MONGODB_URI: "mongodb://localhost:27017/devtrack",
    JWT_SECRET: "a-test-secret-with-at-least-thirty-two-characters",
    JWT_ISSUER: "devtrack-api",
    JWT_AUDIENCE: "devtrack-client",
    FRONTEND_ORIGINS: "http://localhost:5173",
  };

  it("parses valid server configuration and applies defaults", () => {
    expect(parseEnvironment(validEnvironment)).toEqual({
      NODE_ENV: "development",
      PORT: 3001,
      MONGODB_URI: "mongodb://localhost:27017/devtrack",
      JWT_SECRET: validEnvironment.JWT_SECRET,
      JWT_ISSUER: "devtrack-api",
      JWT_AUDIENCE: "devtrack-client",
      JWT_ACCESS_TOKEN_TTL: 900,
      FRONTEND_ORIGINS: ["http://localhost:5173"],
    });
  });

  it("rejects missing database URI, invalid ports, and unsupported environments", () => {
    expect(() => parseEnvironment({})).toThrow(ZodError);
    expect(() =>
      parseEnvironment({
        ...validEnvironment,
        PORT: "70000",
      }),
    ).toThrow(ZodError);
    expect(() =>
      parseEnvironment({
        ...validEnvironment,
        NODE_ENV: "staging",
      }),
    ).toThrow(ZodError);
  });

  it("requires a sufficiently long secret and HTTP(S) origins without paths", () => {
    expect(() =>
      parseEnvironment({
        ...validEnvironment,
        JWT_SECRET: "too-short",
      }),
    ).toThrow(ZodError);
    expect(() =>
      parseEnvironment({
        ...validEnvironment,
        FRONTEND_ORIGINS: "http://localhost:5173/app",
      }),
    ).toThrow(ZodError);
  });

  it("parses a comma-separated origin allowlist and bounds token lifetime", () => {
    expect(
      parseEnvironment({
        ...validEnvironment,
        FRONTEND_ORIGINS: "https://app.example.test,http://localhost:5173",
        JWT_ACCESS_TOKEN_TTL: "3600",
      }),
    ).toMatchObject({
      FRONTEND_ORIGINS: [
        "https://app.example.test",
        "http://localhost:5173",
      ],
      JWT_ACCESS_TOKEN_TTL: 3600,
    });

    expect(() =>
      parseEnvironment({
        ...validEnvironment,
        JWT_ACCESS_TOKEN_TTL: "86400",
      }),
    ).toThrow(ZodError);
  });
});

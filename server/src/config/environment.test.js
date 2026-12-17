const { ZodError } = require("zod");
const { parseEnvironment } = require("./environment");

describe("parseEnvironment", () => {
  it("parses valid server configuration and applies defaults", () => {
    expect(
      parseEnvironment({
        MONGODB_URI: "mongodb://localhost:27017/devtrack",
      }),
    ).toEqual({
      NODE_ENV: "development",
      PORT: 3001,
      MONGODB_URI: "mongodb://localhost:27017/devtrack",
    });
  });

  it("rejects missing database URI, invalid ports, and unsupported environments", () => {
    expect(() => parseEnvironment({})).toThrow(ZodError);
    expect(() =>
      parseEnvironment({
        MONGODB_URI: "mongodb://localhost/devtrack",
        PORT: "70000",
      }),
    ).toThrow(ZodError);
    expect(() =>
      parseEnvironment({
        MONGODB_URI: "mongodb://localhost/devtrack",
        NODE_ENV: "staging",
      }),
    ).toThrow(ZodError);
  });
});

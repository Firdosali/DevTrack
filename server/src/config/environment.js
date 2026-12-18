const path = require("node:path");
const dotenv = require("dotenv");
const { z } = require("zod");

const environmentSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z
    .string()
    .regex(/^\d+$/, "PORT must be an integer")
    .default("3001")
    .transform(Number)
    .pipe(z.number().int().min(1).max(65535)),
  MONGODB_URI: z
    .string()
    .min(1, "MONGODB_URI is required")
    .refine(
      (uri) => uri.startsWith("mongodb://") || uri.startsWith("mongodb+srv://"),
      "MONGODB_URI must use the mongodb or mongodb+srv protocol",
    ),
  JWT_SECRET: z
    .string()
    .min(32, "JWT_SECRET must be at least 32 characters long"),
  JWT_ISSUER: z.string().trim().min(1),
  JWT_AUDIENCE: z.string().trim().min(1),
  JWT_ACCESS_TOKEN_TTL: z
    .string()
    .regex(/^\d+$/, "JWT_ACCESS_TOKEN_TTL must be a positive number of seconds")
    .default("900")
    .transform(Number)
    .pipe(z.number().int().min(60).max(3600)),
  FRONTEND_ORIGINS: z
    .string()
    .min(1, "FRONTEND_ORIGINS must contain at least one origin")
    .transform((value) => value.split(",").map((origin) => origin.trim()))
    .pipe(z.array(z.string().url()).min(1))
    .refine(
      (origins) =>
        origins.every((origin) => {
          const parsed = new URL(origin);
          return (
            (parsed.protocol === "https:" || parsed.protocol === "http:") &&
            parsed.origin === origin
          );
        }),
      "FRONTEND_ORIGINS must contain comma-separated HTTP(S) origins without paths",
    ),
});

function parseEnvironment(environment) {
  return environmentSchema.parse(environment);
}

function loadEnvironment() {
  dotenv.config({
    path: path.resolve(__dirname, "../../.env"),
    quiet: true,
  });

  return parseEnvironment(process.env);
}

module.exports = {
  loadEnvironment,
  parseEnvironment,
};

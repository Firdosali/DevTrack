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

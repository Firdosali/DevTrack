const { z } = require("zod");

const emptyObject = z.object({}).strict();

const avatarUrlSchema = z
  .string()
  .trim()
  .url("Avatar URL must be a valid URL")
  .max(2048, "Avatar URL must be at most 2048 characters")
  .refine((value) => {
    try {
      const parsed = new URL(value);
      return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
      return false;
    }
  }, "Avatar URL must use http or https");

const getUserProfileRequestSchema = z.object({
  params: emptyObject,
  query: emptyObject,
  body: emptyObject.optional(),
});

const updateUserProfileRequestSchema = z.object({
  params: emptyObject,
  query: emptyObject,
  body: z
    .object({
      name: z.string().trim().min(1).max(100).optional(),
      avatarUrl: avatarUrlSchema.nullable().optional(),
    })
    .strict()
    .refine((body) => Object.keys(body).length > 0, {
      message: "At least one profile field must be provided.",
    }),
});

module.exports = {
  getUserProfileRequestSchema,
  updateUserProfileRequestSchema,
};

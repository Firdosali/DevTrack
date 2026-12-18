const { z } = require("zod");

const emptyObject = z.object({}).strict();

const passwordSchema = z
  .string()
  .min(12, "Password must be at least 12 characters long")
  .max(72, "Password must be at most 72 characters long")
  .refine(
    (password) => Buffer.byteLength(password, "utf8") <= 72,
    "Password must be at most 72 bytes",
  );

const registerRequestSchema = z.object({
  params: emptyObject,
  query: emptyObject,
  body: z
    .object({
      name: z.string().trim().min(1).max(100),
      email: z
        .string()
        .trim()
        .email()
        .max(254)
        .transform((email) => email.toLowerCase()),
      password: passwordSchema,
    })
    .strict(),
});

const loginRequestSchema = z.object({
  params: emptyObject,
  query: emptyObject,
  body: z
    .object({
      email: z
        .string()
        .trim()
        .email()
        .max(254)
        .transform((email) => email.toLowerCase()),
      password: z
        .string()
        .min(1)
        .max(72)
        .refine(
          (password) => Buffer.byteLength(password, "utf8") <= 72,
          "Password must be at most 72 bytes",
        ),
    })
    .strict(),
});

const authSessionActionRequestSchema = z.object({
  params: emptyObject,
  query: emptyObject,
  body: emptyObject.optional(),
});

module.exports = {
  authSessionActionRequestSchema,
  loginRequestSchema,
  registerRequestSchema,
};

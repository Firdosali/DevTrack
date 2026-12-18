const { z } = require("zod");

const OBJECT_ID_REGEX = /^[\da-f]{24}$/i;
const emptyObject = z.object({}).strict();
const roleEnum = z.enum(["owner", "admin", "member", "viewer"]);

const projectIdParams = z
  .object({
    projectId: z.string().regex(OBJECT_ID_REGEX, "Invalid project identifier"),
  })
  .strict();

const memberParams = z
  .object({
    projectId: z.string().regex(OBJECT_ID_REGEX, "Invalid project identifier"),
    userId: z.string().regex(OBJECT_ID_REGEX, "Invalid user identifier"),
  })
  .strict();

const listProjectMembersRequestSchema = z.object({
  params: projectIdParams,
  query: z
    .object({
      page: z.coerce.number().int().min(1).max(1000000).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
      role: roleEnum.optional(),
      sortBy: z.enum(["createdAt", "updatedAt", "role"]).default("createdAt"),
      sortOrder: z.enum(["asc", "desc"]).default("asc"),
    })
    .strict(),
});

const addProjectMemberRequestSchema = z.object({
  params: projectIdParams,
  query: emptyObject,
  body: z
    .object({
      email: z
        .string()
        .trim()
        .email()
        .max(254)
        .transform((email) => email.toLowerCase()),
      role: roleEnum.default("member"),
    })
    .strict(),
});

const updateProjectMemberRequestSchema = z.object({
  params: memberParams,
  query: emptyObject,
  body: z
    .object({
      role: roleEnum,
    })
    .strict(),
});

const removeProjectMemberRequestSchema = z.object({
  params: memberParams,
  query: emptyObject,
  body: emptyObject.optional(),
});

module.exports = {
  addProjectMemberRequestSchema,
  listProjectMembersRequestSchema,
  removeProjectMemberRequestSchema,
  updateProjectMemberRequestSchema,
};

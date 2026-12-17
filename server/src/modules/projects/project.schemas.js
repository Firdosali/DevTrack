const { z } = require("zod");

const emptyObject = z.object({}).strict();
const projectIdParams = z.object({
  projectId: z.string().regex(/^[\da-f]{24}$/i, "Invalid project identifier"),
});
const projectFields = {
  name: z.string().trim().min(1).max(120),
  key: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9]{1,9}$/, "Project key is invalid"),
  description: z.string().trim().max(2000),
};

const createProjectRequestSchema = z.object({
  params: emptyObject,
  query: emptyObject,
  body: z
    .object({
      name: projectFields.name,
      key: projectFields.key,
      description: projectFields.description.optional(),
    })
    .strict(),
});

const listProjectsRequestSchema = z.object({
  params: emptyObject,
  query: z
    .object({
      page: z.coerce.number().int().min(1).max(1000000).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
      sortBy: z.enum(["updatedAt", "createdAt", "name"]).default("updatedAt"),
      sortOrder: z.enum(["asc", "desc"]).default("desc"),
    })
    .strict(),
});

const getProjectRequestSchema = z.object({
  params: projectIdParams,
  query: emptyObject,
});

const updateProjectRequestSchema = z.object({
  params: projectIdParams,
  query: emptyObject,
  body: z
    .object({
      name: projectFields.name.optional(),
      key: projectFields.key.optional(),
      description: projectFields.description.optional(),
    })
    .strict()
    .refine((body) => Object.keys(body).length > 0, {
      message: "At least one project field must be provided.",
    }),
});

const projectActionRequestSchema = z.object({
  params: projectIdParams,
  query: emptyObject,
  body: emptyObject.optional(),
});

module.exports = {
  createProjectRequestSchema,
  getProjectRequestSchema,
  listProjectsRequestSchema,
  projectActionRequestSchema,
  updateProjectRequestSchema,
};

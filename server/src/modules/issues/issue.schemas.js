const { z } = require("zod");
const {
  ISSUE_PRIORITIES,
  ISSUE_STATUSES,
} = require("../../models/issue.model");

const OBJECT_ID_REGEX = /^[\da-f]{24}$/i;
const ISO_DATE_REGEX =
  /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2}))?$/;

const emptyObject = z.object({}).strict();
const objectIdString = (label) =>
  z.string().regex(OBJECT_ID_REGEX, `Invalid ${label} identifier`);

const projectIdParams = z
  .object({
    projectId: objectIdString("project"),
  })
  .strict();

const issueParams = z
  .object({
    projectId: objectIdString("project"),
    issueId: objectIdString("issue"),
  })
  .strict();

const statusEnum = z.enum(ISSUE_STATUSES);
const priorityEnum = z.enum(ISSUE_PRIORITIES);

const labelsSchema = z
  .array(z.string().trim().min(1).max(50))
  .max(20)
  .transform((labels) => [...new Set(labels)]);

const dueDateSchema = z
  .string()
  .trim()
  .refine(
    (value) => ISO_DATE_REGEX.test(value) && !Number.isNaN(Date.parse(value)),
    "Due date must be a valid ISO-8601 date or datetime",
  )
  .transform((value) => new Date(value));

const createIssueRequestSchema = z.object({
  params: projectIdParams,
  query: emptyObject,
  body: z
    .object({
      title: z.string().trim().min(1).max(200),
      description: z.string().trim().max(10000).optional(),
      status: statusEnum.optional(),
      priority: priorityEnum.optional(),
      assignee: objectIdString("assignee").nullable().optional(),
      labels: labelsSchema.optional(),
      dueDate: dueDateSchema.nullable().optional(),
    })
    .strict(),
});

const listIssuesRequestSchema = z.object({
  params: projectIdParams,
  query: z
    .object({
      page: z.coerce.number().int().min(1).max(1000000).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
      status: statusEnum.optional(),
      priority: priorityEnum.optional(),
      assignee: z
        .union([objectIdString("assignee"), z.literal("unassigned")])
        .optional(),
      sortBy: z
        .enum([
          "number",
          "createdAt",
          "updatedAt",
          "priority",
          "dueDate",
          "status",
        ])
        .default("updatedAt"),
      sortOrder: z.enum(["asc", "desc"]).default("desc"),
    })
    .strict(),
});

const getIssueRequestSchema = z.object({
  params: issueParams,
  query: emptyObject,
});

const updateIssueRequestSchema = z.object({
  params: issueParams,
  query: emptyObject,
  body: z
    .object({
      title: z.string().trim().min(1).max(200).optional(),
      description: z.string().trim().max(10000).optional(),
      status: statusEnum.optional(),
      priority: priorityEnum.optional(),
      assignee: objectIdString("assignee").nullable().optional(),
      labels: labelsSchema.optional(),
      dueDate: dueDateSchema.nullable().optional(),
    })
    .strict()
    .refine((body) => Object.keys(body).length > 0, {
      message: "At least one issue field must be provided.",
    }),
});

const deleteIssueRequestSchema = z.object({
  params: issueParams,
  query: emptyObject,
  body: emptyObject.optional(),
});

const createCommentRequestSchema = z.object({
  params: issueParams,
  query: emptyObject,
  body: z
    .object({
      body: z.string().trim().min(1).max(5000),
    })
    .strict(),
});

const listIssueHistoryRequestSchema = z.object({
  params: issueParams,
  query: z
    .object({
      page: z.coerce.number().int().min(1).max(1000000).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
    })
    .strict(),
});

module.exports = {
  createCommentRequestSchema,
  createIssueRequestSchema,
  deleteIssueRequestSchema,
  getIssueRequestSchema,
  listIssueHistoryRequestSchema,
  listIssuesRequestSchema,
  updateIssueRequestSchema,
};

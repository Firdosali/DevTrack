const mongoose = require("mongoose");
const AppError = require("../../errors/app-error");
const {
  ActivityEvent,
  Issue,
  IssueComment,
  Project,
  ProjectCounter,
  ProjectMember,
  User,
} = require("../../models");
const {
  requireProjectPermission,
} = require("../projects/project-membership.service");
const { PROJECT_ROLES } = require("../projects/project.roles");

const ISSUE_USER_FIELDS = "email name avatarUrl status";
const TRACKED_ACTIVITY_FIELDS = [
  "title",
  "description",
  "status",
  "priority",
  "assignee",
  "labels",
  "dueDate",
];
const CREATION_ACTIVITY_FIELDS = [
  "status",
  "priority",
  "assignee",
  "labels",
  "dueDate",
];

function isTransactionUnsupported(error) {
  return (
    error?.code === 20 &&
    /Transaction numbers are only allowed on a replica set member or mongos/i.test(
      error.message,
    )
  );
}

function formatUserRef(user) {
  if (!user || typeof user !== "object" || !user._id) {
    return null;
  }

  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl,
    status: user.status,
  };
}

function formatIssue(issue) {
  return {
    id: issue._id.toString(),
    projectId: issue.projectId.toString(),
    number: issue.number,
    title: issue.title,
    description: issue.description,
    status: issue.status,
    priority: issue.priority,
    reporter: formatUserRef(issue.reporter),
    assignee: formatUserRef(issue.assignee),
    labels: issue.labels,
    dueDate: issue.dueDate,
    createdAt: issue.createdAt,
    updatedAt: issue.updatedAt,
  };
}

function formatComment(comment) {
  return {
    id: comment._id.toString(),
    projectId: comment.projectId.toString(),
    issueId: comment.issueId.toString(),
    author: formatUserRef(comment.author),
    body: comment.body,
    createdAt: comment.createdAt,
    updatedAt: comment.updatedAt,
  };
}

function formatActivityEvent(event) {
  return {
    id: event._id.toString(),
    projectId: event.projectId.toString(),
    issueId: event.issueId.toString(),
    actor: formatUserRef(event.actor),
    type: event.type,
    changes: event.changes,
    createdAt: event.createdAt,
  };
}

function serializeActivityValue(field, value) {
  if (field === "assignee") {
    if (!value) {
      return null;
    }
    if (typeof value === "object" && value._id) {
      return value._id.toString();
    }
    return value.toString();
  }

  if (field === "dueDate") {
    if (!value) {
      return null;
    }
    return value instanceof Date
      ? value.toISOString()
      : new Date(value).toISOString();
  }

  if (field === "labels") {
    return Array.isArray(value) ? [...value] : [];
  }

  return value ?? null;
}

function activityValuesEqual(left, right) {
  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length &&
      left.every((item, index) => item === right[index])
    );
  }
  return left === right;
}

async function requireExistingProject(projectId) {
  const exists = await Project.exists({ _id: projectId });
  if (!exists) {
    throw new AppError(404, "PROJECT_NOT_FOUND", "Project not found.");
  }
}

function attachSession(query, session) {
  return session && typeof query.session === "function"
    ? query.session(session)
    : query;
}

async function withIssueTransaction(operation) {
  let session;

  try {
    session = await mongoose.startSession();
    const result = await session.withTransaction(() => operation(session));
    return result;
  } catch (error) {
    if (isTransactionUnsupported(error)) {
      throw new AppError(
        503,
        "TRANSACTIONS_REQUIRED",
        "Issue and activity changes require MongoDB transaction support.",
      );
    }

    throw error;
  } finally {
    if (session) {
      await session.endSession();
    }
  }
}

async function withIssueCreationTransaction(operation) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await withIssueTransaction(operation);
    } catch (error) {
      if (error?.code === 11000 && attempt < 2) {
        continue;
      }
      throw error;
    }
  }

  throw new AppError(
    500,
    "ISSUE_NUMBER_ALLOCATION_FAILED",
    "Unable to allocate an issue number.",
  );
}

async function requireExistingIssue({ projectId, issueId, session }) {
  const issue = await attachSession(
    Issue.findOne({ _id: issueId, projectId }),
    session,
  );
  if (!issue) {
    throw new AppError(404, "ISSUE_NOT_FOUND", "Issue not found.");
  }
  return issue;
}

async function validateProjectAssignee({ projectId, assigneeId, session }) {
  if (assigneeId === undefined || assigneeId === null) {
    return null;
  }

  const [activeUser, membership] = await Promise.all([
    attachSession(User.exists({ _id: assigneeId, status: "active" }), session),
    attachSession(
      ProjectMember.findOne({ projectId, userId: assigneeId }).select("role"),
      session,
    ).lean(),
  ]);

  if (!activeUser || !membership || membership.role === PROJECT_ROLES.VIEWER) {
    throw new AppError(
      400,
      "INVALID_ASSIGNEE",
      "Assignee must be an active, non-viewer member of the project.",
    );
  }

  return assigneeId;
}

async function allocateNextIssueNumber(projectId, session) {
  const counter = await ProjectCounter.findOneAndUpdate(
    { projectId },
    { $inc: { seq: 1 } },
    {
      upsert: true,
      returnDocument: "after",
      setDefaultsOnInsert: true,
      session,
    },
  ).lean();

  return counter.seq;
}

async function loadFormattedIssue({ projectId, issueId }) {
  const issue = await Issue.findOne({ _id: issueId, projectId })
    .populate("reporter", ISSUE_USER_FIELDS)
    .populate("assignee", ISSUE_USER_FIELDS)
    .lean();

  if (!issue) {
    throw new AppError(404, "ISSUE_NOT_FOUND", "Issue not found.");
  }

  return formatIssue(issue);
}

async function createIssue({ actorUserId, projectId, input }) {
  await requireProjectPermission({
    projectId,
    userId: actorUserId,
    permission: "createIssue",
  });
  await requireExistingProject(projectId);

  const assignee = await validateProjectAssignee({
    projectId,
    assigneeId: input.assignee,
  });

  const issue = await withIssueCreationTransaction(async (session) => {
    const number = await allocateNextIssueNumber(projectId, session);
    const [createdIssue] = await Issue.create(
      [
        {
          projectId,
          number,
          title: input.title,
          description: input.description ?? "",
          status: input.status ?? "open",
          priority: input.priority ?? "medium",
          reporter: actorUserId,
          assignee,
          labels: input.labels ?? [],
          dueDate: input.dueDate ?? null,
        },
      ],
      { session },
    );

    const changes = CREATION_ACTIVITY_FIELDS.map((field) => ({
      field,
      before: null,
      after: serializeActivityValue(field, createdIssue[field]),
    }));

    await ActivityEvent.create(
      [
        {
          projectId,
          issueId: createdIssue._id,
          actor: actorUserId,
          type: "issue_created",
          changes,
        },
      ],
      { session },
    );

    return createdIssue;
  });

  return loadFormattedIssue({ projectId, issueId: issue._id });
}

async function listIssues({ actorUserId, projectId, query }) {
  await requireProjectPermission({
    projectId,
    userId: actorUserId,
    permission: "read",
  });
  await requireExistingProject(projectId);

  const filter = { projectId };
  if (query.status) {
    filter.status = query.status;
  }
  if (query.priority) {
    filter.priority = query.priority;
  }
  if (query.assignee === "unassigned") {
    filter.assignee = null;
  } else if (query.assignee) {
    filter.assignee = query.assignee;
  }

  const page = query.page;
  const limit = query.limit;
  const sortDirection = query.sortOrder === "asc" ? 1 : -1;
  const sort = {
    [query.sortBy]: sortDirection,
    _id: sortDirection,
  };

  const [issues, total] = await Promise.all([
    Issue.find(filter)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("reporter", ISSUE_USER_FIELDS)
      .populate("assignee", ISSUE_USER_FIELDS)
      .lean(),
    Issue.countDocuments(filter),
  ]);

  return {
    data: issues.map(formatIssue),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

async function getIssue({ actorUserId, projectId, issueId }) {
  await requireProjectPermission({
    projectId,
    userId: actorUserId,
    permission: "read",
  });
  await requireExistingProject(projectId);

  return loadFormattedIssue({ projectId, issueId });
}

async function updateIssue({ actorUserId, projectId, issueId, input }) {
  await requireProjectPermission({
    projectId,
    userId: actorUserId,
    permission: "updateIssue",
  });
  await requireExistingProject(projectId);

  const updates = {};

  if (Object.hasOwn(input, "assignee")) {
    updates.assignee = input.assignee;
  }

  for (const field of [
    "title",
    "description",
    "status",
    "priority",
    "labels",
    "dueDate",
  ]) {
    if (Object.hasOwn(input, field)) {
      updates[field] = input[field];
    }
  }

  await withIssueTransaction(async (session) => {
    const existingIssue = await requireExistingIssue({
      projectId,
      issueId,
      session,
    });

    if (Object.hasOwn(input, "assignee")) {
      updates.assignee = await validateProjectAssignee({
        projectId,
        assigneeId: input.assignee,
        session,
      });
    }

    const transactionChanges = [];
    for (const field of TRACKED_ACTIVITY_FIELDS) {
      if (!Object.hasOwn(updates, field)) {
        continue;
      }
      const before = serializeActivityValue(field, existingIssue[field]);
      const after = serializeActivityValue(field, updates[field]);
      if (!activityValuesEqual(before, after)) {
        transactionChanges.push({ field, before, after });
      }
    }

    const updatedIssue = await attachSession(
      Issue.findOneAndUpdate(
        { _id: issueId, projectId },
        { $set: updates },
        { returnDocument: "after", runValidators: true, session },
      ),
      session,
    );

    if (!updatedIssue) {
      throw new AppError(404, "ISSUE_NOT_FOUND", "Issue not found.");
    }

    if (transactionChanges.length > 0) {
      await ActivityEvent.create(
        [
          {
            projectId,
            issueId,
            actor: actorUserId,
            type: "issue_updated",
            changes: transactionChanges,
          },
        ],
        { session },
      );
    }
  });

  return loadFormattedIssue({ projectId, issueId });
}

async function deleteIssue({ actorUserId, projectId, issueId }) {
  await requireProjectPermission({
    projectId,
    userId: actorUserId,
    permission: "deleteIssue",
  });
  await requireExistingProject(projectId);

  let session;
  let transactionUnsupported = false;

  try {
    session = await mongoose.startSession();

    await session.withTransaction(async () => {
      const deletion = await Issue.deleteOne(
        { _id: issueId, projectId },
        { session },
      );

      if (deletion.deletedCount !== 1) {
        throw new AppError(404, "ISSUE_NOT_FOUND", "Issue not found.");
      }

      await Promise.all([
        IssueComment.deleteMany({ projectId, issueId }, { session }),
        ActivityEvent.deleteMany({ projectId, issueId }, { session }),
      ]);
    });
  } catch (error) {
    if (!isTransactionUnsupported(error)) {
      throw error;
    }
    transactionUnsupported = true;
  } finally {
    if (session) {
      await session.endSession();
    }
  }

  if (transactionUnsupported) {
    throw new AppError(
      503,
      "TRANSACTIONS_REQUIRED",
      "Issue deletion requires a MongoDB deployment that supports transactions.",
    );
  }
}

async function createComment({ actorUserId, projectId, issueId, input }) {
  await requireProjectPermission({
    projectId,
    userId: actorUserId,
    permission: "createComment",
  });
  await requireExistingProject(projectId);

  const comment = await withIssueTransaction(async (session) => {
    await requireExistingIssue({ projectId, issueId, session });

    const [createdComment] = await IssueComment.create(
      [
        {
          projectId,
          issueId,
          author: actorUserId,
          body: input.body,
        },
      ],
      { session },
    );

    await ActivityEvent.create(
      [
        {
          projectId,
          issueId,
          actor: actorUserId,
          type: "comment_added",
          changes: [
            {
              field: "comment",
              before: null,
              after: createdComment._id.toString(),
            },
          ],
        },
      ],
      { session },
    );

    return createdComment;
  });

  const populatedComment = await IssueComment.findById(comment._id)
    .populate("author", ISSUE_USER_FIELDS)
    .lean();

  return formatComment(populatedComment);
}

async function listComments({ actorUserId, projectId, issueId, query }) {
  await requireProjectPermission({
    projectId,
    userId: actorUserId,
    permission: "read",
  });
  await requireExistingProject(projectId);
  await requireExistingIssue({ projectId, issueId });

  const filter = { projectId, issueId };
  const page = query.page;
  const limit = query.limit;

  const [comments, total] = await Promise.all([
    IssueComment.find(filter)
      .sort({ createdAt: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("author", ISSUE_USER_FIELDS)
      .lean(),
    IssueComment.countDocuments(filter),
  ]);

  return {
    data: comments.map(formatComment),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

async function listActivity({ actorUserId, projectId, issueId, query }) {
  await requireProjectPermission({
    projectId,
    userId: actorUserId,
    permission: "read",
  });
  await requireExistingProject(projectId);
  await requireExistingIssue({ projectId, issueId });

  const filter = { projectId, issueId };
  const page = query.page;
  const limit = query.limit;

  const [events, total] = await Promise.all([
    ActivityEvent.find(filter)
      .sort({ createdAt: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("actor", ISSUE_USER_FIELDS)
      .lean(),
    ActivityEvent.countDocuments(filter),
  ]);

  return {
    data: events.map(formatActivityEvent),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

module.exports = {
  createComment,
  createIssue,
  deleteIssue,
  getIssue,
  listActivity,
  listComments,
  listIssues,
  updateIssue,
};

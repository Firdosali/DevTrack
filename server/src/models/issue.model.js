const mongoose = require("mongoose");

const ISSUE_STATUSES = Object.freeze([
  "open",
  "in_progress",
  "resolved",
  "closed",
]);
const ISSUE_PRIORITIES = Object.freeze(["low", "medium", "high", "urgent"]);

const issueSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: true,
    },
    number: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "Issue number must be an integer.",
      },
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 200,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 10000,
      default: "",
    },
    status: {
      type: String,
      enum: ISSUE_STATUSES,
      default: "open",
      required: true,
    },
    priority: {
      type: String,
      enum: ISSUE_PRIORITIES,
      default: "medium",
      required: true,
    },
    reporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    assignee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    labels: {
      type: [
        {
          type: String,
          trim: true,
          minlength: 1,
          maxlength: 50,
        },
      ],
      default: [],
      validate: {
        validator: (labels) => Array.isArray(labels) && labels.length <= 20,
        message: "An issue may have at most 20 labels.",
      },
    },
    dueDate: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

issueSchema.index({ projectId: 1, number: 1 }, { unique: true });
issueSchema.index({ projectId: 1, status: 1, priority: 1, updatedAt: -1 });
issueSchema.index({ projectId: 1, assignee: 1, status: 1 });
issueSchema.index({ projectId: 1, createdAt: -1 });

const Issue = mongoose.model("Issue", issueSchema);
Issue.ISSUE_STATUSES = ISSUE_STATUSES;
Issue.ISSUE_PRIORITIES = ISSUE_PRIORITIES;

module.exports = Issue;

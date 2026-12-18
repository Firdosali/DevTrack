const mongoose = require("mongoose");

const ACTIVITY_EVENT_TYPES = Object.freeze([
  "issue_created",
  "issue_updated",
  "comment_added",
]);

const activityChangeSchema = new mongoose.Schema(
  {
    field: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 64,
      immutable: true,
    },
    before: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
      immutable: true,
    },
    after: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
      immutable: true,
    },
  },
  { _id: false },
);

const activityEventSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: true,
      immutable: true,
    },
    issueId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Issue",
      required: true,
      immutable: true,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
    type: {
      type: String,
      enum: ACTIVITY_EVENT_TYPES,
      required: true,
      immutable: true,
    },
    changes: {
      type: [activityChangeSchema],
      default: [],
      immutable: true,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      required: true,
      immutable: true,
    },
  },
  {
    timestamps: false,
  },
);

activityEventSchema.index({ projectId: 1, issueId: 1, createdAt: 1 });

const ActivityEvent = mongoose.model("ActivityEvent", activityEventSchema);
ActivityEvent.ACTIVITY_EVENT_TYPES = ACTIVITY_EVENT_TYPES;

module.exports = ActivityEvent;

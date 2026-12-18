const mongoose = require("mongoose");

const projectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 120,
    },
    key: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      match: /^[A-Z][A-Z0-9]{1,9}$/,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: "",
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    // Serializes owner changes without exposing a revision in project responses.
    ownerRevision: {
      type: Number,
      default: 0,
      min: 0,
      validate: Number.isInteger,
      select: false,
    },
    status: {
      type: String,
      enum: ["active", "archived"],
      default: "active",
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

projectSchema.index({ key: 1 }, { unique: true });
projectSchema.index({ status: 1, updatedAt: -1 });
projectSchema.index({ owner: 1 });

module.exports = mongoose.model("Project", projectSchema);

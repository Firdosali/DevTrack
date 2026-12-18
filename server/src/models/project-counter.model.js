const mongoose = require("mongoose");

const projectCounterSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      required: true,
      unique: true,
    },
    seq: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "Counter sequence must be an integer.",
      },
    },
  },
  {
    timestamps: true,
  },
);

module.exports = mongoose.model("ProjectCounter", projectCounterSchema);

const mongoose = require("mongoose");

const subjectSchema = new mongoose.Schema(
  {
    // ─── Owner Reference ───────────────────────────────────────
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",                              // Links to User model
      required: [true, "User ID is required"],
    },

    // ─── Subject Info ──────────────────────────────────────────
    subjectName: {
      type: String,
      required: [true, "Subject name is required"],
      trim: true,
      minlength: [2, "Subject name must be at least 2 characters"],
      maxlength: [100, "Subject name cannot exceed 100 characters"],
    },

    totalTopics: {
      type: Number,
      required: [true, "Total topics count is required"],
      min: [1, "Total topics must be at least 1"],
      max: [500, "Total topics cannot exceed 500"],
    },

    completedTopics: {
      type: Number,
      default: 0,
      min: [0, "Completed topics cannot be negative"],
      validate: {
        validator: function (value) {
          // completedTopics must never exceed totalTopics
          return value <= this.totalTopics;
        },
        message: "Completed topics cannot exceed total topics",
      },
    },

    examDate: {
      type: Date,
      required: [true, "Exam date is required"],
      validate: {
        validator: function (value) {
          // Exam date must be in the future
          return value > new Date();
        },
        message: "Exam date must be a future date",
      },
    },

    // ─── Priority (used by AI scheduler) ──────────────────────
    priority: {
      type: String,
      enum: {
        values: ["low", "medium", "high"],
        message: "Priority must be low, medium, or high",
      },
      default: "medium",
    },

    // ─── Active flag (soft delete instead of hard delete) ─────
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true, // Adds createdAt and updatedAt
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// ─── Virtual: Completion Percentage ───────────────────────────
subjectSchema.virtual("completionPercentage").get(function () {
  if (this.totalTopics === 0) return 0;
  return Math.round((this.completedTopics / this.totalTopics) * 100);
});

// ─── Virtual: Days Until Exam ─────────────────────────────────
subjectSchema.virtual("daysUntilExam").get(function () {
  const today = new Date();
  const exam = new Date(this.examDate);
  const diffTime = exam - today;
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return diffDays > 0 ? diffDays : 0;
});

// ─── Virtual: Remaining Topics ────────────────────────────────
subjectSchema.virtual("remainingTopics").get(function () {
  return this.totalTopics - this.completedTopics;
});

// ─── Index: Fast lookup by userId ─────────────────────────────
subjectSchema.index({ userId: 1, examDate: 1 });

const Subject = mongoose.model("Subject", subjectSchema);

module.exports = Subject;

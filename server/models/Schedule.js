const mongoose = require("mongoose");

// ─────────────────────────────────────────────────────────────
// SUB-SCHEMA: Individual Task inside a Schedule
// ─────────────────────────────────────────────────────────────
const taskSchema = new mongoose.Schema(
  {
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subject",                         // Links to Subject model
      required: [true, "Subject ID is required for each task"],
    },

    subjectName: {
      type: String,
      trim: true,
      required: [true, "Subject name is required for each task"],
    },

    topic: {
      type: String,
      required: [true, "Topic is required"],
      trim: true,
      minlength: [2, "Topic must be at least 2 characters"],
      maxlength: [200, "Topic cannot exceed 200 characters"],
    },

    duration: {
      type: Number,
      required: [true, "Duration is required"],
      min: [10, "Duration must be at least 10 minutes"],
      max: [600, "Duration cannot exceed 600 minutes (10 hours)"],
    },

    status: {
      type: String,
      enum: {
        values: ["pending", "completed", "missed"],
        message: "Status must be pending, completed, or missed",
      },
      default: "pending",
    },

    // ─── For adaptive rescheduling ─────────────────────────────
    isRescheduled: {
      type: Boolean,
      default: false,                         // True if AI regenerated this task
    },

    completedAt: {
      type: Date,
      default: null,                          // Timestamp when user marks complete
    },
  },
  { _id: true }                               // Each task gets its own _id
);

// ─────────────────────────────────────────────────────────────
// MAIN SCHEMA: Daily Schedule
// ─────────────────────────────────────────────────────────────
const scheduleSchema = new mongoose.Schema(
  {
    // ─── Owner Reference ─────────────────────────────────────
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User ID is required"],
    },

    // ─── Schedule Date ────────────────────────────────────────
    date: {
      type: Date,
      required: [true, "Schedule date is required"],
      // Strip time — store date only (normalized to midnight UTC)
      set: (val) => {
        const d = new Date(val);
        d.setUTCHours(0, 0, 0, 0);
        return d;
      },
    },

    // ─── Tasks Array ──────────────────────────────────────────
    tasks: {
      type: [taskSchema],
      validate: {
        validator: function (tasks) {
          return tasks.length >= 1;            // At least one task per schedule
        },
        message: "A schedule must have at least one task",
      },
    },

    // ─── AI Generation Metadata ───────────────────────────────
    generatedByAI: {
      type: Boolean,
      default: true,
    },

    // ─── Track if this was an adaptive regeneration ───────────
    isRegenerated: {
      type: Boolean,
      default: false,                         // True if rebuilt due to missed tasks
    },

    // ─── Optional AI notes for the day ───────────────────────
    aiNotes: {
      type: String,
      trim: true,
      maxlength: [500, "AI notes cannot exceed 500 characters"],
      default: "",
    },

    // ─── Total planned study time for the day ─────────────────
    totalDuration: {
      type: Number,
      default: 0,                             // Computed before save (see hook)
      min: [0, "Total duration cannot be negative"],
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// ─────────────────────────────────────────────────────────────
// PRE-SAVE HOOK: Auto-compute totalDuration from tasks
// ─────────────────────────────────────────────────────────────
scheduleSchema.pre("save", async function () {
  if (this.tasks && this.tasks.length > 0) {
    this.totalDuration = this.tasks.reduce(
      (sum, task) => sum + (task.duration || 0),
      0
    );
  }
});

// ─────────────────────────────────────────────────────────────
// VIRTUAL: Count of completed tasks
// ─────────────────────────────────────────────────────────────
scheduleSchema.virtual("completedTasksCount").get(function () {
  return this.tasks.filter((t) => t.status === "completed").length;
});

// ─────────────────────────────────────────────────────────────
// VIRTUAL: Count of missed tasks
// ─────────────────────────────────────────────────────────────
scheduleSchema.virtual("missedTasksCount").get(function () {
  return this.tasks.filter((t) => t.status === "missed").length;
});

// ─────────────────────────────────────────────────────────────
// VIRTUAL: Daily completion percentage
// ─────────────────────────────────────────────────────────────
scheduleSchema.virtual("completionPercentage").get(function () {
  if (!this.tasks || this.tasks.length === 0) return 0;
  const completed = this.tasks.filter((t) => t.status === "completed").length;
  return Math.round((completed / this.tasks.length) * 100);
});

// ─────────────────────────────────────────────────────────────
// UNIQUE INDEX: One schedule per user per date
// Prevents duplicate schedules for the same day
// ─────────────────────────────────────────────────────────────
scheduleSchema.index({ userId: 1, date: 1 }, { unique: true });

const Schedule = mongoose.model("Schedule", scheduleSchema);

module.exports = Schedule;

const express = require("express");
const { body, param, query } = require("express-validator");
const {
  generateSchedule,
  getScheduleByDate,
  updateTaskStatus,
} = require("../controllers/scheduleController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

// All schedule routes are private
router.use(protect);

// ─── Validation Rules ─────────────────────────────────────────

const dateParamValidation = [
  param("date")
    .notEmpty().withMessage("Date is required")
    .matches(/^\d{4}-\d{2}-\d{2}$/).withMessage("Date must be in YYYY-MM-DD format")
    .custom((value) => {
      const date = new Date(value);
      if (isNaN(date.getTime())) {
        throw new Error("Invalid calendar date");
      }
      return true;
    }),
];

const taskStatusValidation = [
  param("id")
    .isMongoId().withMessage("Invalid schedule ID"),

  param("taskId")
    .isMongoId().withMessage("Invalid task ID"),

  body("status")
    .notEmpty().withMessage("Status is required")
    .isIn(["pending", "completed", "missed"])
    .withMessage("Status must be one of: pending, completed, missed"),
];

// ─── Routes ───────────────────────────────────────────────────

// POST /api/schedule/generate
router.post("/generate", generateSchedule);

// GET /api/schedule/:date
router.get("/:date", dateParamValidation, getScheduleByDate);

// PATCH /api/schedule/:id/task/:taskId
router.patch("/:id/task/:taskId", taskStatusValidation, updateTaskStatus);

module.exports = router;
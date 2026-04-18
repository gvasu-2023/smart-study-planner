const express = require("express");
const { body, param } = require("express-validator");
const {
  createSubject,
  getSubjects,
  updateSubject,
  deleteSubject,
} = require("../controllers/subjectController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

// All subject routes are protected — apply middleware globally here
router.use(protect);

// ─── Validation Rules ─────────────────────────────────────────

const createValidation = [
  body("subjectName")
    .trim()
    .notEmpty().withMessage("Subject name is required")
    .isLength({ min: 2, max: 100 }).withMessage("Subject name must be 2–100 characters"),

  body("totalTopics")
    .notEmpty().withMessage("Total topics is required")
    .isInt({ min: 1, max: 500 }).withMessage("Total topics must be between 1 and 500"),

  body("examDate")
    .notEmpty().withMessage("Exam date is required")
    .isISO8601().withMessage("Exam date must be a valid date (YYYY-MM-DD)")
    .custom((value) => {
      if (new Date(value) <= new Date()) {
        throw new Error("Exam date must be a future date");
      }
      return true;
    }),

  body("priority")
    .optional()
    .isIn(["low", "medium", "high"]).withMessage("Priority must be low, medium, or high"),
];

const updateValidation = [
  param("id")
    .isMongoId().withMessage("Invalid subject ID"),

  body("subjectName")
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 }).withMessage("Subject name must be 2–100 characters"),

  body("completedTopics")
    .optional()
    .isInt({ min: 0 }).withMessage("Completed topics must be a non-negative number"),

  body("examDate")
    .optional()
    .isISO8601().withMessage("Exam date must be a valid date (YYYY-MM-DD)")
    .custom((value) => {
      if (new Date(value) <= new Date()) {
        throw new Error("Exam date must be a future date");
      }
      return true;
    }),

  body("priority")
    .optional()
    .isIn(["low", "medium", "high"]).withMessage("Priority must be low, medium, or high"),
];

const idValidation = [
  param("id").isMongoId().withMessage("Invalid subject ID"),
];

// ─── Routes ───────────────────────────────────────────────────

router.post("/",     createValidation, createSubject);   // Create
router.get("/",                        getSubjects);      // Read all
router.put("/:id",   updateValidation, updateSubject);   // Update
router.delete("/:id", idValidation,   deleteSubject);    // Soft delete

module.exports = router;
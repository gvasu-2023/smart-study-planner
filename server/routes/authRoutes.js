const express = require("express");
const { body } = require("express-validator");
const { registerUser, loginUser, getMe } = require("../controllers/authController");
const { protect } = require("../middleware/authMiddleware");

const router = express.Router();

// ─── Validation Rules ─────────────────────────────────────────

const registerValidation = [
  body("name")
    .trim()
    .notEmpty().withMessage("Name is required")
    .isLength({ min: 2, max: 50 }).withMessage("Name must be 2–50 characters"),

  body("email")
    .trim()
    .notEmpty().withMessage("Email is required")
    .isEmail().withMessage("Please provide a valid email"),

  body("password")
    .notEmpty().withMessage("Password is required")
    .isLength({ min: 6 }).withMessage("Password must be at least 6 characters"),

  body("studyHoursPerDay")
    .optional()
    .isFloat({ min: 1, max: 16 }).withMessage("Study hours must be between 1 and 16"),
];

const loginValidation = [
  body("email")
    .trim()
    .notEmpty().withMessage("Email is required")
    .isEmail().withMessage("Please provide a valid email"),

  body("password")
    .notEmpty().withMessage("Password is required"),
];

// ─── Routes ───────────────────────────────────────────────────

// POST /api/auth/register  →  Public
router.post("/register", registerValidation, registerUser);

// POST /api/auth/login     →  Public
router.post("/login", loginValidation, loginUser);

// GET  /api/auth/me        →  Private
router.get("/me", protect, getMe);

module.exports = router;
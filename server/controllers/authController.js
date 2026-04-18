const { validationResult } = require("express-validator");
const jwt = require("jsonwebtoken");
const User = require("../models/User");

// ─────────────────────────────────────────────────────────────
// HELPER: Generate JWT Token
// ─────────────────────────────────────────────────────────────
const generateToken = (userId) => {
  return jwt.sign(
    { id: userId },                          // Payload: only store user ID
    process.env.JWT_SECRET,                  // Secret from .env
    { expiresIn: "7d" }                      // Token valid for 7 days
  );
};

// ─────────────────────────────────────────────────────────────
// @route   POST /api/auth/register
// @desc    Register a new user
// @access  Public
// ─────────────────────────────────────────────────────────────
const registerUser = async (req, res) => {
  // Step 1: Check for validation errors (from express-validator middleware)
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: errors.array().map((err) => ({
        field: err.path,
        message: err.msg,
      })),
    });
  }

  const { name, email, password, studyHoursPerDay } = req.body;

  try {
    // Step 2: Check if user already exists
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    // Step 3: Create new user
    // Password hashing is handled automatically by the pre-save hook in User model
    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password,
      studyHoursPerDay: studyHoursPerDay || 4,
    });

    // Step 4: Generate JWT token
    const token = generateToken(user._id);

    // Step 5: Return response (use toPublicJSON to exclude password)
    return res.status(201).json({
      success: true,
      message: "Account created successfully",
      token,
      user: user.toPublicJSON(),
    });

  } catch (error) {
    // Handle Mongoose duplicate key error (race condition fallback)
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    // Handle Mongoose validation errors
    if (error.name === "ValidationError") {
      const messages = Object.values(error.errors).map((e) => e.message);
      return res.status(400).json({
        success: false,
        message: messages[0], // Return first validation error
      });
    }

    console.error("❌ Register Error:", error);
    return res.status(500).json({
      success: false,
      message: "Server error during registration. Please try again.",
    });
  }
};

// ─────────────────────────────────────────────────────────────
// @route   POST /api/auth/login
// @desc    Authenticate user and return token
// @access  Public
// ─────────────────────────────────────────────────────────────
const loginUser = async (req, res) => {
  // Step 1: Check for validation errors
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: errors.array().map((err) => ({
        field: err.path,
        message: err.msg,
      })),
    });
  }

  const { email, password } = req.body;

  try {
    // Step 2: Find user by email
    // .select("+password") overrides the "select: false" on the password field
    const user = await User.findOne({ email: email.toLowerCase() }).select("+password");

    if (!user) {
      // Use a generic message — don't reveal whether email exists
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    // Step 3: Compare entered password with hashed password in DB
    const isPasswordMatch = await user.matchPassword(password);

    if (!isPasswordMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    // Step 4: Generate JWT token
    const token = generateToken(user._id);

    // Step 5: Return token + safe user data
    return res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: user.toPublicJSON(),
    });

  } catch (error) {
    console.error("❌ Login Error:", error);
    return res.status(500).json({
      success: false,
      message: "Server error during login. Please try again.",
    });
  }
};

// ─────────────────────────────────────────────────────────────
// @route   GET /api/auth/me
// @desc    Get current logged-in user's profile
// @access  Private (requires token — middleware added in next step)
// ─────────────────────────────────────────────────────────────
const getMe = async (req, res) => {
  try {
    // req.user is attached by the protect middleware (built in next step)
    const user = await User.findById(req.user.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    return res.status(200).json({
      success: true,
      user: user.toPublicJSON(),
    });

  } catch (error) {
    console.error("❌ GetMe Error:", error);
    return res.status(500).json({
      success: false,
      message: "Server error fetching profile",
    });
  }
};

module.exports = {
  registerUser,
  loginUser,
  getMe,
  generateToken, // exported for use in other controllers if needed
};

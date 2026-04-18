const { validationResult } = require("express-validator");
const Subject = require("../models/Subject");

// ─────────────────────────────────────────────────────────────
// @route   POST /api/subjects
// @desc    Create a new subject for logged-in user
// @access  Private
// ─────────────────────────────────────────────────────────────
const createSubject = async (req, res) => {
  // Step 1: Validate incoming request
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: errors.array().map((e) => ({ field: e.path, message: e.msg })),
    });
  }

  const { subjectName, totalTopics, examDate, priority } = req.body;

  try {
    // Step 2: Check for duplicate subject name for this user
    const existing = await Subject.findOne({
      userId: req.user._id,
      subjectName: { $regex: new RegExp(`^${subjectName.trim()}$`, "i") },
      isActive: true,
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        message: `Subject "${subjectName}" already exists`,
      });
    }

    // Step 3: Create subject — userId pulled from token (never from body)
    const subject = await Subject.create({
      userId: req.user._id,
      subjectName: subjectName.trim(),
      totalTopics,
      examDate,
      priority: priority || "medium",
    });

    return res.status(201).json({
      success: true,
      message: "Subject created successfully",
      subject,
    });

  } catch (error) {
    // Mongoose validation error (cross-field: completedTopics > totalTopics etc.)
    if (error.name === "ValidationError") {
      const messages = Object.values(error.errors).map((e) => e.message);
      return res.status(400).json({ success: false, message: messages[0] });
    }

    console.error("❌ Create Subject Error:", error);
    return res.status(500).json({
      success: false,
      message: "Server error while creating subject",
    });
  }
};

// ─────────────────────────────────────────────────────────────
// @route   GET /api/subjects
// @desc    Get all active subjects for logged-in user
// @access  Private
// ─────────────────────────────────────────────────────────────
const getSubjects = async (req, res) => {
  try {
    const subjects = await Subject.find({
      userId: req.user._id,
      isActive: true,
    }).sort({ examDate: 1 }); // Soonest exam first

    return res.status(200).json({
      success: true,
      count: subjects.length,
      subjects,
    });

  } catch (error) {
    console.error("❌ Get Subjects Error:", error);
    return res.status(500).json({
      success: false,
      message: "Server error while fetching subjects",
    });
  }
};

// ─────────────────────────────────────────────────────────────
// @route   PUT /api/subjects/:id
// @desc    Update a subject (only allowed fields)
// @access  Private
// ─────────────────────────────────────────────────────────────
const updateSubject = async (req, res) => {
  // Step 1: Validate
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: "Validation failed",
      errors: errors.array().map((e) => ({ field: e.path, message: e.msg })),
    });
  }

  try {
    // Step 2: Find subject — must belong to this user
    const subject = await Subject.findOne({
      _id: req.params.id,
      userId: req.user._id,
      isActive: true,
    });

    if (!subject) {
      return res.status(404).json({
        success: false,
        message: "Subject not found or access denied",
      });
    }

    // Step 3: Whitelist updatable fields (never allow userId or isActive here)
    const { subjectName, completedTopics, examDate, priority } = req.body;

    if (subjectName  !== undefined) subject.subjectName   = subjectName.trim();
    if (examDate     !== undefined) subject.examDate      = examDate;
    if (priority     !== undefined) subject.priority      = priority;

    // Extra guard: completedTopics cannot exceed totalTopics
    if (completedTopics !== undefined) {
      if (completedTopics > subject.totalTopics) {
        return res.status(400).json({
          success: false,
          message: `Completed topics (${completedTopics}) cannot exceed total topics (${subject.totalTopics})`,
        });
      }
      subject.completedTopics = completedTopics;
    }

    // Step 4: Save — triggers model validators and hooks
    const updated = await subject.save();

    return res.status(200).json({
      success: true,
      message: "Subject updated successfully",
      subject: updated,
    });

  } catch (error) {
    if (error.name === "ValidationError") {
      const messages = Object.values(error.errors).map((e) => e.message);
      return res.status(400).json({ success: false, message: messages[0] });
    }

    if (error.name === "CastError") {
      return res.status(400).json({
        success: false,
        message: "Invalid subject ID format",
      });
    }

    console.error("❌ Update Subject Error:", error);
    return res.status(500).json({
      success: false,
      message: "Server error while updating subject",
    });
  }
};

// ─────────────────────────────────────────────────────────────
// @route   DELETE /api/subjects/:id
// @desc    Soft delete — sets isActive to false
// @access  Private
// ─────────────────────────────────────────────────────────────
const deleteSubject = async (req, res) => {
  try {
    // Find subject belonging to this user only
    const subject = await Subject.findOne({
      _id: req.params.id,
      userId: req.user._id,
      isActive: true,
    });

    if (!subject) {
      return res.status(404).json({
        success: false,
        message: "Subject not found or already deleted",
      });
    }

    // Soft delete — preserve data for analytics history
    subject.isActive = false;
    await subject.save();

    return res.status(200).json({
      success: true,
      message: `Subject "${subject.subjectName}" deleted successfully`,
    });

  } catch (error) {
    if (error.name === "CastError") {
      return res.status(400).json({
        success: false,
        message: "Invalid subject ID format",
      });
    }

    console.error("❌ Delete Subject Error:", error);
    return res.status(500).json({
      success: false,
      message: "Server error while deleting subject",
    });
  }
};

module.exports = {
  createSubject,
  getSubjects,
  updateSubject,
  deleteSubject,
};
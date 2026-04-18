const Schedule  = require("../models/Schedule");
const Subject   = require("../models/Subject");
const { generateAISchedule } = require("../utils/aiPlanner");

// ─────────────────────────────────────────────────────────────
// FALLBACK: Rule-based schedule generator
// Used when AI is unavailable or fails
// ─────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────
// FALLBACK: Balanced round-robin schedule generator
// Distributes topics across multiple subjects per day
// ─────────────────────────────────────────────────────────────
const buildDailyPlans = (subjects, studyHoursPerDay) => {
  const studyMinutesPerDay = studyHoursPerDay * 60;
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  // ── Step 1: Build a queue of pending topics per subject ────
  // Each subject gets its own ordered list of topics to cover
  const priorityWeight = { high: 3, medium: 2, low: 1 };

  const subjectQueues = subjects
    .filter((s) => s.remainingTopics > 0)
    .map((s) => {
      const examDay = new Date(s.examDate);
      examDay.setUTCHours(0, 0, 0, 0);
      const daysLeft = Math.max(
        Math.ceil((examDay - today) / (1000 * 60 * 60 * 24)),
        1
      );

      // Build topic list for this subject
      const topics = [];
      for (let i = 0; i < s.remainingTopics; i++) {
        topics.push({
          subjectId:   s._id,
          subjectName: s.subjectName,
          topic:       `${s.subjectName} — Topic ${s.completedTopics + i + 1}`,
          duration:    45,                          // Default; adjusted per day below
          examDate:    examDay,
          daysLeft,
          weight:      priorityWeight[s.priority] || 2,
        });
      }

      return {
        subjectId: s._id,
        daysLeft,
        weight:    priorityWeight[s.priority] || 2,
        topics,                                     // FIFO queue — shift() to consume
      };
    });

  // ── Step 2: Sort queues — urgent + high priority first ─────
  // This controls which subjects get picked first in each rotation
  subjectQueues.sort((a, b) => {
    if (a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft;
    return b.weight - a.weight;
  });

  // ── Step 3: Find the latest exam date to bound scheduling ──
  const maxExamDate = subjectQueues.reduce((max, q) => {
    return q.topics[0]?.examDate > max ? q.topics[0].examDate : max;
  }, today);

  const dailyPlans = {};

  // ── Step 4: Day-by-day round-robin topic assignment ────────
  let currentDay = new Date(today);

  while (currentDay <= maxExamDate) {
    // Skip days where ALL remaining subjects have already had their exam
    const activeQueues = subjectQueues.filter(
      (q) => q.topics.length > 0 && currentDay < q.topics[0]?.examDate
    );

    if (activeQueues.length === 0) break;           // Nothing left to schedule

    const dateKey = currentDay.toISOString().split("T")[0];
    dailyPlans[dateKey] = [];

    let minutesUsed = 0;
    let rotationIndex = 0;

    // ── Round-robin: pick one topic per subject in rotation ──
    // Keep rotating until the day's time budget is exhausted
    while (minutesUsed < studyMinutesPerDay) {
      // Filter queues that still have topics AND exam hasn't passed
      const available = activeQueues.filter(
        (q) => q.topics.length > 0 && currentDay < q.topics[0]?.examDate
      );

      if (available.length === 0) break;            // No more topics for today

      // Pick subject in rotation order
      const queue = available[rotationIndex % available.length];
      rotationIndex++;

      const remainingMinutes = studyMinutesPerDay - minutesUsed;
      if (remainingMinutes < 30) break;             // Not enough time for a meaningful session

      // ── Weighted duration: urgent subjects get slightly more time ──
      // Base: 40 min | High priority: +15 | Medium: +5 | Low: +0
      const baseDuration   = 40;
      const bonusMinutes   = queue.weight === 3 ? 15 : queue.weight === 2 ? 5 : 0;
      const idealDuration  = baseDuration + bonusMinutes;

      // Clamp to remaining budget and allowed range (30–90 min)
      const duration = Math.min(
        Math.max(Math.min(idealDuration, remainingMinutes), 30),
        90
      );

      // Consume one topic from this subject's queue
      const topic = queue.topics.shift();
      dailyPlans[dateKey].push({ ...topic, duration });
      minutesUsed += duration;
    }

    // Remove queues that are now empty
    subjectQueues.forEach((q, idx) => {
      if (q.topics.length === 0) {
        subjectQueues.splice(idx, 1);
      }
    });

    // Advance to next day
    currentDay.setUTCDate(currentDay.getUTCDate() + 1);
  }

  // ── Step 5: Clean up — remove days with no tasks ──────────
  Object.keys(dailyPlans).forEach((key) => {
    if (dailyPlans[key].length === 0) delete dailyPlans[key];
  });

  return dailyPlans;
};

// ─────────────────────────────────────────────────────────────
// HELPER: Build a subjectName → subject lookup map
// Used to resolve subjectId from AI response (which has no IDs)
// ─────────────────────────────────────────────────────────────
const buildSubjectMap = (subjects) => {
  const map = {};
  subjects.forEach((s) => {
    // Normalize key to lowercase for case-insensitive matching
    map[s.subjectName.toLowerCase().trim()] = s;
  });
  return map;
};

// ─────────────────────────────────────────────────────────────
// HELPER: Convert AI response → formattedTasks for MongoDB
// AI returns { subjectName, topic, duration } — no subjectId
// We resolve subjectId using the subject map
// ─────────────────────────────────────────────────────────────
const mapAITasksToFormatted = (aiTasks, subjectMap) => {
  const formatted = [];

  for (const task of aiTasks) {
    const key     = (task.subjectName || "").toLowerCase().trim();
    const subject = subjectMap[key];

    if (!subject) {
      // AI hallucinated a subject name — skip it safely
      console.warn(`⚠️  AI returned unknown subject: "${task.subjectName}" — skipping`);
      continue;
    }

    formatted.push({
      subjectId:     subject._id,
      subjectName:   subject.subjectName,   // Use canonical DB name
      topic:         task.topic?.trim() || `${subject.subjectName} — Topic`,
      duration:      Math.min(Math.max(Number(task.duration) || 45, 30), 90),
      status:        "pending",
      isRescheduled: false,
    });
  }

  return formatted;
};

// ─────────────────────────────────────────────────────────────
// HELPER: Save daily plans to MongoDB (shared by AI + fallback)
// Accepts either AI dailyPlans or rule-based dailyPlans
// ─────────────────────────────────────────────────────────────
const saveDailyPlansToDatabase = async (dailyPlans, userId, isAI, subjectMap) => {
  const savedSchedules = [];

  for (const [dateStr, tasks] of Object.entries(dailyPlans)) {
    if (!tasks || tasks.length === 0) continue;

    const scheduleDate = new Date(dateStr);
    scheduleDate.setUTCHours(0, 0, 0, 0);

    // ── Map tasks based on source ──────────────────────────
    // AI tasks: { subjectName, topic, duration } → need ID resolution
    // Rule tasks: already have subjectId attached
    const formattedTasks = isAI
      ? mapAITasksToFormatted(tasks, subjectMap)
      : tasks.map((t) => ({
          subjectId:     t.subjectId,
          subjectName:   t.subjectName,
          topic:         t.topic,
          duration:      Math.min(Math.max(t.duration || 45, 30), 90),
          status:        "pending",
          isRescheduled: false,
        }));

    if (formattedTasks.length === 0) continue;   // All tasks were invalid — skip day

    const schedule = await Schedule.findOneAndUpdate(
      { userId, date: scheduleDate },
      {
        $set: {
          userId,
          date:          scheduleDate,
          tasks:         formattedTasks,
          generatedByAI: isAI,
          isRegenerated: false,
          aiNotes:       isAI
            ? "Schedule generated by Claude AI"
            : "Rule-based fallback schedule",
        },
      },
      { upsert: true, new: true, runValidators: true }
    );

    savedSchedules.push(schedule);
  }

  return savedSchedules;
};

// ─────────────────────────────────────────────────────────────
// @route   POST /api/schedule/generate
// @desc    Generate AI schedule with rule-based fallback
// @access  Private
// ─────────────────────────────────────────────────────────────
const generateSchedule = async (req, res) => {
  try {
    // ── Step 1: Fetch active subjects ──────────────────────
    const subjects = await Subject.find({
      userId:   req.user._id,
      isActive: true,
    }).sort({ examDate: 1 });

    if (subjects.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No active subjects found. Please add subjects first.",
      });
    }

    const hasIncomplete = subjects.some((s) => s.remainingTopics > 0);
    if (!hasIncomplete) {
      return res.status(400).json({
        success: false,
        message: "All subjects are already completed. Nothing to schedule.",
      });
    }

    const studyHours = req.user.studyHoursPerDay || 4;
    const subjectMap = buildSubjectMap(subjects);   // For AI ID resolution

    let dailyPlans;
    let usedAI      = false;
    let aiError     = null;

    // ── Step 2: Attempt AI schedule generation ─────────────
    if (!process.env.ANTHROPIC_API_KEY) {
      aiError = "ANTHROPIC_API_KEY not configured — using rule-based fallback";
      console.warn("⚠️ ", aiError);
    } else {
      try {
        console.log("🤖 Calling Claude AI for schedule generation...");
        dailyPlans = await generateAISchedule(subjects, studyHours);
        usedAI     = true;
        console.log("✅ AI schedule received");
      } catch (err) {
        aiError = err.message;
        console.warn("⚠️  AI generation failed:", aiError);
        console.warn("⚠️  Falling back to rule-based scheduler...");
      }
    }

    // ── Step 3: Fallback to rule-based if AI failed ────────
    if (!dailyPlans) {
      dailyPlans = buildDailyPlans(subjects, studyHours);
      usedAI     = false;
    }

    if (!dailyPlans || Object.keys(dailyPlans).length === 0) {
      return res.status(400).json({
        success: false,
        message: "Could not generate a schedule. Verify subject exam dates are in the future.",
      });
    }

    // ── Step 4: Save to MongoDB ────────────────────────────
    const savedSchedules = await saveDailyPlansToDatabase(
      dailyPlans,
      req.user._id,
      usedAI,
      subjectMap
    );

    if (savedSchedules.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Schedule could not be saved. Check that subject names match exactly.",
      });
    }

    // ── Step 5: Return response ────────────────────────────
    return res.status(201).json({
      success:     true,
      generatedBy: usedAI ? "Claude AI" : "Rule-based fallback",
      aiError:     aiError || null,         // Transparent: tell client if fallback was used
      message:     `Schedule generated for ${savedSchedules.length} day(s) using ${
        usedAI ? "Claude AI 🤖" : "rule-based logic 📋"
      }`,
      totalDays:   savedSchedules.length,
      schedules:   savedSchedules,
    });

  } catch (error) {
    console.error("❌ Generate Schedule Error:", error);
    return res.status(500).json({
      success: false,
      message: "Server error while generating schedule",
    });
  }
};

// ─────────────────────────────────────────────────────────────
// @route   GET /api/schedule/:date
// @desc    Get schedule for a specific date
// @access  Private
// ─────────────────────────────────────────────────────────────
const getScheduleByDate = async (req, res) => {
  try {
    const { date }   = req.params;
    const parsedDate = new Date(date);

    if (isNaN(parsedDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid date format. Use YYYY-MM-DD",
      });
    }

    parsedDate.setUTCHours(0, 0, 0, 0);

    const schedule = await Schedule.findOne({
      userId: req.user._id,
      date:   parsedDate,
    }).populate("tasks.subjectId", "subjectName examDate priority");

    if (!schedule) {
      return res.status(404).json({
        success: false,
        message: `No schedule found for ${date}. Try generating one first.`,
      });
    }

    return res.status(200).json({
      success: true,
      schedule,
    });

  } catch (error) {
    console.error("❌ Get Schedule Error:", error);
    return res.status(500).json({
      success: false,
      message: "Server error while fetching schedule",
    });
  }
};

// ─────────────────────────────────────────────────────────────
// @route   PATCH /api/schedule/:id/task/:taskId
// @desc    Mark a specific task as completed / missed / pending
// @access  Private
// ─────────────────────────────────────────────────────────────
const updateTaskStatus = async (req, res) => {
  const { id, taskId } = req.params;
  const { status }     = req.body;

  const allowedStatuses = ["completed", "missed", "pending"];
  if (!status || !allowedStatuses.includes(status)) {
    return res.status(400).json({
      success: false,
      message: `Status must be one of: ${allowedStatuses.join(", ")}`,
    });
  }

  try {
    const schedule = await Schedule.findOne({
      _id:    id,
      userId: req.user._id,
    });

    if (!schedule) {
      return res.status(404).json({
        success: false,
        message: "Schedule not found or access denied",
      });
    }

    const task = schedule.tasks.id(taskId);
    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found in this schedule",
      });
    }

    // Update task
    task.status      = status;
    task.completedAt = status === "completed" ? new Date() : null;

    // Sync completedTopics on Subject when task is completed
    if (status === "completed") {
      await Subject.findOneAndUpdate(
        { _id: task.subjectId, userId: req.user._id },
        { $inc: { completedTopics: 1 } }
      );
    }

    await schedule.save();

    return res.status(200).json({
      success:             true,
      message:             `Task marked as "${status}"`,
      task,
      scheduleCompletion:  `${schedule.completionPercentage}%`,
    });

  } catch (error) {
    if (error.name === "CastError") {
      return res.status(400).json({
        success: false,
        message: "Invalid schedule ID or task ID format",
      });
    }

    console.error("❌ Update Task Status Error:", error);
    return res.status(500).json({
      success: false,
      message: "Server error while updating task",
    });
  }
};

module.exports = {
  generateSchedule,
  getScheduleByDate,
  updateTaskStatus,
};

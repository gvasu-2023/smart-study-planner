import { useState, useEffect, useCallback } from "react";
import Navbar  from "../components/Navbar";
import Spinner from "../components/Spinner";
import { generateSchedule, getScheduleByDate, updateTaskStatus } from "../services/api";

// ── Assign a consistent color per subject name ─────────────────
// Hashes the name to pick from a palette — same subject always
// gets the same color regardless of order
const SUBJECT_COLORS = [
  { border: "#378ADD", bg: "#E6F1FB", badge: "#185FA5", text: "#0C447C" }, // blue
  { border: "#7F77DD", bg: "#EEEDFE", badge: "#534AB7", text: "#3C3489" }, // purple
  { border: "#1D9E75", bg: "#E1F5EE", badge: "#0F6E56", text: "#085041" }, // teal
  { border: "#D85A30", bg: "#FAECE7", badge: "#993C1D", text: "#712B13" }, // coral
  { border: "#D4537E", bg: "#FBEAF0", badge: "#993556", text: "#72243E" }, // pink
  { border: "#BA7517", bg: "#FAEEDA", badge: "#854F0B", text: "#633806" }, // amber
  { border: "#639922", bg: "#EAF3DE", badge: "#3B6D11", text: "#27500A" }, // green
  { border: "#888780", bg: "#F1EFE8", badge: "#5F5E5A", text: "#444441" }, // gray
];

const getSubjectColor = (name) => {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return SUBJECT_COLORS[Math.abs(hash) % SUBJECT_COLORS.length];
};

// ── Status config ──────────────────────────────────────────────
const STATUS = {
  completed: { label: "Completed", bg: "#EAF3DE", text: "#3B6D11", dot: "#639922" },
  missed:    { label: "Missed",    bg: "#FCEBEB", text: "#A32D2D", dot: "#E24B4A" },
  pending:   { label: "Pending",   bg: "#F1EFE8", text: "#5F5E5A", dot: "#888780" },
};

// ── Reusable badge ─────────────────────────────────────────────
const StatusBadge = ({ status }) => {
  const s = STATUS[status] || STATUS.pending;
  return (
    <span style={{
      display:       "inline-flex",
      alignItems:    "center",
      gap:           "5px",
      background:    s.bg,
      color:         s.text,
      fontSize:      "11px",
      fontWeight:    "500",
      padding:       "3px 8px",
      borderRadius:  "20px",
      letterSpacing: "0.02em",
    }}>
      <span style={{ width: 6, height: 6, borderRadius: "50%", background: s.dot, flexShrink: 0 }} />
      {s.label}
    </span>
  );
};

export default function Planner() {
  const today = new Date().toISOString().split("T")[0];

  const [selectedDate, setSelectedDate] = useState(today);
  const [schedule,     setSchedule]     = useState(null);
  const [loading,      setLoading]      = useState(false);
  const [generating,   setGenerating]   = useState(false);
  const [updatingTask, setUpdatingTask] = useState(null);
  const [message,      setMessage]      = useState({ type: "", text: "" });

  const flash = (type, text) => {
    setMessage({ type, text });
    setTimeout(() => setMessage({ type: "", text: "" }), 4000);
  };

  const fetchSchedule = useCallback(async (date) => {
    setLoading(true);
    setSchedule(null);
    try {
      const { data } = await getScheduleByDate(date);
      setSchedule(data.schedule);
    } catch (err) {
      if (err.response?.status !== 404) flash("error", "Failed to load schedule.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchSchedule(selectedDate); }, [selectedDate, fetchSchedule]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const { data } = await generateSchedule();
      flash("success", data.message);
      fetchSchedule(selectedDate);
    } catch (err) {
      flash("error", err.response?.data?.message || "Failed to generate schedule.");
    } finally {
      setGenerating(false);
    }
  };

  const handleTaskUpdate = async (taskId, status) => {
    if (!schedule?._id || !taskId) return;
    setUpdatingTask(taskId);
    try {
      await updateTaskStatus(schedule._id.toString(), taskId.toString(), status);
      setSchedule((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t._id?.toString() === taskId.toString()
            ? { ...t, status, completedAt: status === "completed" ? new Date().toISOString() : null }
            : t
        ),
      }));
    } catch (err) {
      flash("error", err.response?.data?.message || "Failed to update task.");
      fetchSchedule(selectedDate);
    } finally {
      setUpdatingTask(null);
    }
  };

  const completedCount = schedule?.tasks?.filter((t) => t.status === "completed").length || 0;
  const totalCount     = schedule?.tasks?.length || 0;
  const percentage     = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  // Build subject legend from today's tasks
  const subjectLegend = schedule
    ? [...new Map(schedule.tasks.map((t) => [t.subjectName, t.subjectName])).values()]
    : [];

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="max-w-3xl mx-auto px-4 py-8">

        {/* ── Page Header ─────────────────────────────────────── */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-800">Study Planner</h1>
            <p className="text-sm text-gray-500 mt-0.5">Your daily study schedule</p>
          </div>
          <button
            onClick={handleGenerate}
            disabled={generating}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors shadow-sm"
          >
            {generating ? (
              <><span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />Generating...</>
            ) : (
              <><span style={{ fontSize: 15 }}>⚡</span>Generate Schedule</>
            )}
          </button>
        </div>

        {/* ── Alert Banner ─────────────────────────────────────── */}
        {message.text && (
          <div className={`mb-5 px-4 py-3 rounded-xl text-sm font-medium ${
            message.type === "success"
              ? "bg-green-50 text-green-800 border border-green-200"
              : "bg-red-50 text-red-800 border border-red-200"
          }`}>
            {message.type === "success" ? "✓ " : "✕ "}{message.text}
          </div>
        )}

        {/* ── Date Selector ────────────────────────────────────── */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-5 py-4 mb-5 flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-3">
            <span className="text-gray-400 text-sm font-medium">Date</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-gray-50"
            />
          </div>
          <button
            onClick={() => setSelectedDate(today)}
            className="text-sm text-indigo-600 font-medium hover:text-indigo-800 transition-colors"
          >
            Jump to Today
          </button>
        </div>

        {/* ── Loading ──────────────────────────────────────────── */}
        {loading && <Spinner text="Loading schedule..." />}

        {/* ── Empty State ──────────────────────────────────────── */}
        {!loading && !schedule && (
          <div className="text-center py-20 bg-white rounded-2xl border border-gray-100 shadow-sm">
            <div style={{ fontSize: 48, lineHeight: 1, marginBottom: 16 }}>📭</div>
            <p className="font-semibold text-gray-700 text-lg mb-2">No schedule for this date</p>
            <p className="text-sm text-gray-400 mb-8 max-w-xs mx-auto">
              Generate your personalized study plan to see tasks here
            </p>
            <button
              onClick={handleGenerate}
              disabled={generating}
              className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white px-8 py-3 rounded-xl text-sm font-semibold transition-colors shadow-sm"
            >
              {generating ? "Generating..." : "Generate Schedule"}
            </button>
          </div>
        )}

        {/* ── Schedule View ────────────────────────────────────── */}
        {!loading && schedule && (
          <>
            {/* Progress Card */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 mb-5">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="text-sm font-semibold text-gray-700">Daily Progress</p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {completedCount} of {totalCount} tasks complete
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-3xl font-bold text-indigo-600">{percentage}%</span>
                </div>
              </div>

              {/* Progress bar */}
              <div className="w-full bg-gray-100 rounded-full h-2.5 mb-4">
                <div
                  className="h-2.5 rounded-full transition-all duration-700"
                  style={{
                    width: `${percentage}%`,
                    background: percentage === 100
                      ? "#639922"
                      : "linear-gradient(90deg, #6366f1, #818cf8)",
                  }}
                />
              </div>

              {/* Meta row */}
              <div className="flex items-center justify-between text-xs text-gray-400">
                <span>⏱ {schedule.totalDuration} min total</span>
                <span>{schedule.generatedByAI ? "🤖 AI schedule" : "📋 Auto-generated"}</span>
              </div>

              {/* Subject color legend */}
              {subjectLegend.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-gray-100">
                  {subjectLegend.map((name) => {
                    const c = getSubjectColor(name);
                    return (
                      <span
                        key={name}
                        style={{
                          display:      "inline-flex",
                          alignItems:   "center",
                          gap:          6,
                          background:   c.bg,
                          color:        c.text,
                          fontSize:     11,
                          fontWeight:   500,
                          padding:      "4px 10px",
                          borderRadius: 20,
                          border:       `1px solid ${c.border}22`,
                        }}
                      >
                        <span style={{ width: 8, height: 8, borderRadius: "50%", background: c.border, flexShrink: 0 }} />
                        {name}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Task Cards */}
            <div className="space-y-3">
              {schedule.tasks.map((task) => {
                const color      = getSubjectColor(task.subjectName);
                const isUpdating = updatingTask === task._id?.toString();
                const isDone     = task.status === "completed";

                return (
                  <div
                    key={task._id}
                    style={{
                      background:   isDone ? "#fafafa" : "white",
                      borderRadius: 16,
                      border:       "1px solid #f0f0f0",
                      borderLeft:   `4px solid ${isDone ? "#C0DD97" : color.border}`,
                      padding:      "16px 18px",
                      opacity:      isUpdating ? 0.65 : 1,
                      transition:   "all 0.2s ease",
                    }}
                    className="hover:shadow-md transition-shadow"
                  >
                    <div className="flex items-start justify-between gap-3">
                      {/* Left: topic info */}
                      <div className="flex-1 min-w-0">
                        {/* Subject pill */}
                        <div className="mb-2">
                          <span style={{
                            display:      "inline-flex",
                            alignItems:   "center",
                            gap:          5,
                            background:   color.bg,
                            color:        color.text,
                            fontSize:     11,
                            fontWeight:   500,
                            padding:      "3px 9px",
                            borderRadius: 20,
                          }}>
                            <span style={{ width: 6, height: 6, borderRadius: "50%", background: color.border }} />
                            {task.subjectName}
                          </span>
                        </div>

                        {/* Topic title */}
                        <p className={`font-semibold text-base leading-snug mb-2 ${
                          isDone ? "line-through text-gray-400" : "text-gray-800"
                        }`}>
                          {task.topic}
                        </p>

                        {/* Duration + status row */}
                        <div className="flex items-center gap-3">
                          <span className="text-xs text-gray-400 flex items-center gap-1">
                            <span style={{ fontSize: 12 }}>⏱</span>
                            {task.duration} min
                          </span>
                          <StatusBadge status={task.status} />
                        </div>
                      </div>

                      {/* Right: completion checkmark for done tasks */}
                      {isDone && (
                        <div style={{
                          width:        32,
                          height:       32,
                          borderRadius: "50%",
                          background:   "#EAF3DE",
                          display:      "flex",
                          alignItems:   "center",
                          justifyContent: "center",
                          flexShrink:   0,
                          fontSize:     16,
                        }}>
                          ✓
                        </div>
                      )}
                    </div>

                    {/* Action Buttons */}
                    {!isDone && (
                      <div className="flex gap-2 mt-4 pt-3 border-t border-gray-50">
                        {/* Mark Done */}
                        <button
                          disabled={isUpdating}
                          onClick={() => handleTaskUpdate(task._id, "completed")}
                          style={{
                            background:   "#639922",
                            color:        "white",
                            border:       "none",
                            borderRadius: 10,
                            padding:      "7px 16px",
                            fontSize:     12,
                            fontWeight:   600,
                            cursor:       isUpdating ? "not-allowed" : "pointer",
                            opacity:      isUpdating ? 0.6 : 1,
                            transition:   "background 0.15s",
                            display:      "flex",
                            alignItems:   "center",
                            gap:          6,
                          }}
                          onMouseEnter={(e) => { if (!isUpdating) e.target.style.background = "#3B6D11"; }}
                          onMouseLeave={(e) => { if (!isUpdating) e.target.style.background = "#639922"; }}
                        >
                          {isUpdating ? (
                            <><span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin inline-block" /> Saving...</>
                          ) : (
                            <><span>✓</span> Mark Done</>
                          )}
                        </button>

                        {/* Skip */}
                        {task.status === "pending" && (
                          <button
                            disabled={isUpdating}
                            onClick={() => handleTaskUpdate(task._id, "missed")}
                            style={{
                              background:   "transparent",
                              color:        "#888780",
                              border:       "1px solid #D3D1C7",
                              borderRadius: 10,
                              padding:      "7px 16px",
                              fontSize:     12,
                              fontWeight:   500,
                              cursor:       isUpdating ? "not-allowed" : "pointer",
                              transition:   "all 0.15s",
                            }}
                            onMouseEnter={(e) => {
                              e.target.style.background   = "#F1EFE8";
                              e.target.style.borderColor  = "#B4B2A9";
                            }}
                            onMouseLeave={(e) => {
                              e.target.style.background   = "transparent";
                              e.target.style.borderColor  = "#D3D1C7";
                            }}
                          >
                            Skip
                          </button>
                        )}

                        {/* Restore */}
                        {task.status === "missed" && (
                          <button
                            disabled={isUpdating}
                            onClick={() => handleTaskUpdate(task._id, "pending")}
                            style={{
                              background:   "transparent",
                              color:        "#185FA5",
                              border:       "1px solid #B5D4F4",
                              borderRadius: 10,
                              padding:      "7px 16px",
                              fontSize:     12,
                              fontWeight:   500,
                              cursor:       isUpdating ? "not-allowed" : "pointer",
                              transition:   "all 0.15s",
                            }}
                            onMouseEnter={(e) => {
                              e.target.style.background  = "#E6F1FB";
                            }}
                            onMouseLeave={(e) => {
                              e.target.style.background  = "transparent";
                            }}
                          >
                            Restore
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
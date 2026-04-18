import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import Navbar   from "../components/Navbar";
import Spinner  from "../components/Spinner";
import { getSubjects, getScheduleByDate } from "../services/api";

const StatCard = ({ icon, label, value, color }) => (
  <div className={`bg-white rounded-xl p-5 border-l-4 ${color} shadow-sm`}>
    <div className="flex items-center justify-between">
      <div>
        <p className="text-sm text-gray-500">{label}</p>
        <p className="text-2xl font-bold text-gray-800 mt-1">{value}</p>
      </div>
      <span className="text-3xl">{icon}</span>
    </div>
  </div>
);

export default function Dashboard() {
  const user      = JSON.parse(localStorage.getItem("user") || "{}");
  const today     = new Date().toISOString().split("T")[0];

  const [subjects,  setSubjects]  = useState([]);
  const [schedule,  setSchedule]  = useState(null);
  const [loading,   setLoading]   = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [subRes, schRes] = await Promise.allSettled([
          getSubjects(),
          getScheduleByDate(today),
        ]);
        if (subRes.status === "fulfilled") setSubjects(subRes.value.data.subjects);
        if (schRes.status === "fulfilled") setSchedule(schRes.value.data.schedule);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [today]);

  const totalSubjects   = subjects.length;
  const completedTasks  = schedule?.tasks?.filter((t) => t.status === "completed").length || 0;
  const totalTasks      = schedule?.tasks?.length || 0;
  const overallProgress = subjects.length
    ? Math.round(subjects.reduce((sum, s) => sum + (s.completionPercentage || 0), 0) / subjects.length)
    : 0;

  if (loading) return <><Navbar /><Spinner text="Loading dashboard..." /></>;

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="max-w-6xl mx-auto px-4 py-8">

        {/* Welcome */}
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-gray-800">
            Good {new Date().getHours() < 12 ? "morning" : new Date().getHours() < 17 ? "afternoon" : "evening"},{" "}
            <span className="text-indigo-600">{user.name?.split(" ")[0]} 👋</span>
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            {new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
          </p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <StatCard icon="📖" label="Total Subjects"    value={totalSubjects}              color="border-indigo-500" />
          <StatCard icon="⏱️" label="Study Hours/Day"  value={`${user.studyHoursPerDay}h`} color="border-blue-500"   />
          <StatCard icon="✅" label="Today's Progress"  value={`${completedTasks}/${totalTasks}`} color="border-green-500"  />
          <StatCard icon="🎯" label="Overall Progress"  value={`${overallProgress}%`}      color="border-purple-500" />
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          {/* Today's Schedule */}
          <div className="bg-white rounded-xl shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-gray-800">📅 Today's Tasks</h2>
              <Link to="/planner" className="text-sm text-indigo-600 hover:underline">
                View Planner →
              </Link>
            </div>

            {!schedule || schedule.tasks.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-gray-400 text-sm mb-3">No schedule for today</p>
                <Link
                  to="/planner"
                  className="inline-block bg-indigo-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-indigo-700 transition"
                >
                  Generate Schedule
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {schedule.tasks.slice(0, 4).map((task) => (
                  <div key={task._id} className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                    <span className="text-lg">
                      {task.status === "completed" ? "✅" : task.status === "missed" ? "❌" : "⏳"}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-medium truncate ${task.status === "completed" ? "line-through text-gray-400" : "text-gray-700"}`}>
                        {task.topic}
                      </p>
                      <p className="text-xs text-gray-400">{task.duration} min</p>
                    </div>
                  </div>
                ))}
                {schedule.tasks.length > 4 && (
                  <p className="text-xs text-gray-400 text-center">
                    +{schedule.tasks.length - 4} more tasks
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Subject Progress */}
          <div className="bg-white rounded-xl shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-gray-800">📊 Subject Progress</h2>
              <Link to="/subjects" className="text-sm text-indigo-600 hover:underline">
                Manage →
              </Link>
            </div>

            {subjects.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-gray-400 text-sm mb-3">No subjects added yet</p>
                <Link
                  to="/subjects"
                  className="inline-block bg-indigo-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-indigo-700 transition"
                >
                  Add Subject
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                {subjects.map((s) => (
                  <div key={s._id}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="font-medium text-gray-700 truncate">{s.subjectName}</span>
                      <span className="text-gray-500 ml-2 shrink-0">{s.completionPercentage}%</span>
                    </div>
                    <div className="w-full bg-gray-100 rounded-full h-2">
                      <div
                        className="bg-indigo-500 h-2 rounded-full transition-all duration-500"
                        style={{ width: `${s.completionPercentage}%` }}
                      />
                    </div>
                    <p className="text-xs text-gray-400 mt-1">
                      {s.completedTopics}/{s.totalTopics} topics · Exam in {s.daysUntilExam}d
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
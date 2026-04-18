import { useState, useEffect } from "react";
import Navbar  from "../components/Navbar";
import Spinner from "../components/Spinner";
import { getSubjects, createSubject, updateSubject, deleteSubject } from "../services/api";

const EMPTY_FORM = { subjectName: "", totalTopics: "", examDate: "", priority: "medium" };

const priorityColors = {
  high:   "bg-red-100 text-red-700",
  medium: "bg-yellow-100 text-yellow-700",
  low:    "bg-green-100 text-green-700",
};

export default function Subjects() {
  const [subjects,  setSubjects]  = useState([]);
  const [form,      setForm]      = useState(EMPTY_FORM);
  const [loading,   setLoading]   = useState(true);
  const [submitting,setSubmitting]= useState(false);
  const [error,     setError]     = useState("");
  const [success,   setSuccess]   = useState("");
  const [editId,    setEditId]    = useState(null);

  const fetchSubjects = async () => {
    try {
      const { data } = await getSubjects();
      setSubjects(data.subjects);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchSubjects(); }, []);

  const flash = (type, msg) => {
    type === "success" ? setSuccess(msg) : setError(msg);
    setTimeout(() => { setSuccess(""); setError(""); }, 3000);
  };

  const handleChange = (e) =>
    setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const payload = { ...form, totalTopics: Number(form.totalTopics) };
      if (editId) {
        await updateSubject(editId, payload);
        flash("success", "Subject updated successfully!");
      } else {
        await createSubject(payload);
        flash("success", "Subject added successfully!");
      }
      setForm(EMPTY_FORM);
      setEditId(null);
      fetchSubjects();
    } catch (err) {
      flash("error", err.response?.data?.message || "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (s) => {
    setEditId(s._id);
    setForm({
      subjectName: s.subjectName,
      totalTopics: s.totalTopics,
      examDate:    s.examDate?.split("T")[0],
      priority:    s.priority,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this subject?")) return;
    try {
      await deleteSubject(id);
      flash("success", "Subject deleted.");
      fetchSubjects();
    } catch {
      flash("error", "Failed to delete subject.");
    }
  };

  if (loading) return <><Navbar /><Spinner text="Loading subjects..." /></>;

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="max-w-4xl mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold text-gray-800 mb-6">📚 Subject Management</h1>

        {/* Alerts */}
        {error   && <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">{error}</div>}
        {success && <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg text-green-700 text-sm">{success}</div>}

        {/* Form */}
        <div className="bg-white rounded-xl shadow-sm p-6 mb-8">
          <h2 className="font-semibold text-gray-700 mb-4">
            {editId ? "✏️ Edit Subject" : "➕ Add New Subject"}
          </h2>
          <form onSubmit={handleSubmit} className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Subject Name</label>
              <input
                name="subjectName"
                value={form.subjectName}
                onChange={handleChange}
                required
                placeholder="e.g. Mathematics"
                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Total Topics</label>
              <input
                name="totalTopics"
                type="number"
                value={form.totalTopics}
                onChange={handleChange}
                required
                min="1" max="500"
                placeholder="e.g. 20"
                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Exam Date</label>
              <input
                name="examDate"
                type="date"
                value={form.examDate}
                onChange={handleChange}
                required
                min={new Date().toISOString().split("T")[0]}
                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Priority</label>
              <select
                name="priority"
                value={form.priority}
                onChange={handleChange}
                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="high">🔴 High</option>
                <option value="medium">🟡 Medium</option>
                <option value="low">🟢 Low</option>
              </select>
            </div>

            <div className="sm:col-span-2 flex gap-3">
              <button
                type="submit"
                disabled={submitting}
                className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white px-6 py-2.5 rounded-lg text-sm font-semibold transition-colors"
              >
                {submitting ? "Saving..." : editId ? "Update Subject" : "Add Subject"}
              </button>
              {editId && (
                <button
                  type="button"
                  onClick={() => { setEditId(null); setForm(EMPTY_FORM); }}
                  className="bg-gray-200 hover:bg-gray-300 text-gray-700 px-6 py-2.5 rounded-lg text-sm font-semibold transition-colors"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Subject List */}
        {subjects.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <p className="text-4xl mb-3">📭</p>
            <p className="font-medium">No subjects yet. Add one above!</p>
          </div>
        ) : (
          <div className="grid gap-4">
            {subjects.map((s) => (
              <div key={s._id} className="bg-white rounded-xl shadow-sm p-5 flex flex-col sm:flex-row sm:items-center gap-4">
                {/* Info */}
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-semibold text-gray-800">{s.subjectName}</h3>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${priorityColors[s.priority]}`}>
                      {s.priority}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mb-3">
                    Exam: {new Date(s.examDate).toLocaleDateString()} · {s.daysUntilExam} days left
                  </p>
                  {/* Progress bar */}
                  <div className="w-full bg-gray-100 rounded-full h-2 mb-1">
                    <div
                      className="bg-indigo-500 h-2 rounded-full transition-all"
                      style={{ width: `${s.completionPercentage}%` }}
                    />
                  </div>
                  <p className="text-xs text-gray-400">
                    {s.completedTopics}/{s.totalTopics} topics completed ({s.completionPercentage}%)
                  </p>
                </div>

                {/* Actions */}
                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={() => handleEdit(s)}
                    className="px-4 py-2 text-sm bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-100 font-medium transition"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(s._id)}
                    className="px-4 py-2 text-sm bg-red-50 text-red-600 rounded-lg hover:bg-red-100 font-medium transition"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
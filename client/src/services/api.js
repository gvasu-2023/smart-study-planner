import axios from "axios";

const API = axios.create({
  baseURL: "http://localhost:5000/api",
});

// Attach token to every request automatically
API.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Auto logout on 401
API.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.href = "/login";
    }
    return Promise.reject(err);
  }
);

// ── Auth ──────────────────────────────────────────────────────
export const registerUser  = (data) => API.post("/auth/register", data);
export const loginUser     = (data) => API.post("/auth/login", data);
export const getMe         = ()     => API.get("/auth/me");

// ── Subjects ──────────────────────────────────────────────────
export const getSubjects   = ()     => API.get("/subjects");
export const createSubject = (data) => API.post("/subjects", data);
export const updateSubject = (id, data) => API.put(`/subjects/${id}`, data);
export const deleteSubject = (id)   => API.delete(`/subjects/${id}`);

// ── Schedule ──────────────────────────────────────────────────
// ── Schedule ──────────────────────────────────────────────────
export const generateSchedule  = ()     => API.post("/schedule/generate");
export const getScheduleByDate = (date) => API.get(`/schedule/${date}`);

// FIXED: ensure IDs are converted to strings explicitly
export const updateTaskStatus  = (scheduleId, taskId, status) => {
  const sid = String(scheduleId).trim();
  const tid = String(taskId).trim();
  console.log(`PATCH /schedule/${sid}/task/${tid}`, { status });
  return API.patch(`/schedule/${sid}/task/${tid}`, { status });
};
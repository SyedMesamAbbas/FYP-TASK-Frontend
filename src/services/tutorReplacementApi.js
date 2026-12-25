import AsyncStorage from "@react-native-async-storage/async-storage";
import { BASE_URL, apiFetch } from "../config/api";

/**
 * Smart Tutor Replacement & Student Transfer Management System
 * ---------------------------------------------------------------------------
 * React-Native (.js) service layer — port of the Flutter screens in
 *   team/mobile/lib/StudentTutorReplacement.dart
 *   team/mobile/lib/ParentChildReplacement.dart
 *   team/mobile/lib/AdminTutorReplacement.dart
 *   team/mobile/lib/TutorReplacementAssignments.dart
 * to this project's architecture (same pattern as services/complaintsApi.js
 * and services/classCancellationApi.js).
 *
 * IMPORTANT URL NOTE: this project's BASE_URL already ends with "/api"
 * (see src/config/api.js), so paths here are "/TutorReplacement/..." and NOT
 * "/api/TutorReplacement/..." like in the Flutter ApiClient.
 *
 * Backend: HouseofTutorAPI/Controllers/TutorReplacementController.cs
 * Route:   api/TutorReplacement
 */

async function request(path, { method = "GET", body } = {}) {
  const token = await AsyncStorage.getItem("token");
  if (!token) throw new Error("Your session has expired. Please sign in again.");

  const response = await apiFetch(`${BASE_URL}/TutorReplacement${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  const text = await response.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }
  if (!response.ok) {
    throw new Error(data?.message || `Request failed (${response.status}).`);
  }
  return data;
}

/** Existing endpoint (StudentController) — used to pick tutor + course. */
async function studentRequest(path, { method = "GET", body } = {}) {
  const token = await AsyncStorage.getItem("token");
  if (!token) throw new Error("Your session has expired. Please sign in again.");

  const response = await apiFetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  const text = await response.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }
  if (!response.ok) {
    throw new Error(data?.message || `Request failed (${response.status}).`);
  }
  return data;
}

/** Exact reason strings validated by the backend — do not rename. */
export const REPLACEMENT_REASONS = [
  "Tutor unavailable",
  "Tutor frequently cancels classes",
  "Not satisfied with teaching quality",
  "Difficulty understanding the tutor",
  "Tutor is taking a long-term leave",
  "Personal preference",
  "Other",
];

export const REPLACEMENT_STATUSES = [
  "Pending",
  "Under Review",
  "Approved",
  "Tutor Assignment Pending",
  "Completed",
  "Rejected",
  "Cancelled",
];

/**
 * True when the assigned tutor rejected the assignment and the student must
 * pick another tutor (backend clears assigned/preferred tutor on reject,
 * status stays "Tutor Assignment Pending").
 */
export function needsNewTutorSelection(request) {
  return (
    request?.status === "Tutor Assignment Pending" &&
    !request?.assigned_tutor_id
  );
}

export function formatReplacementDate(value) {
  if (!value) return "-";
  const raw = String(value);
  const datePart = raw.includes("T") ? raw.split("T")[0] : raw;
  const d = new Date(datePart);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatMoney(value) {
  if (value === null || value === undefined || value === "") return "-";
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString("en-PK") : String(value);
}

export const tutorReplacementApi = {
  // ---------------- Student ----------------
  /** POST /TutorReplacement/request */
  createRequest: (body) => request("/request", { method: "POST", body }),

  /** GET /TutorReplacement/my-requests -> { total, requests[] } */
  myRequests: () => request("/my-requests"),

  /** PUT /TutorReplacement/cancel/{id} (Pending only) */
  cancel: (id) =>
    request(`/cancel/${encodeURIComponent(id)}`, { method: "PUT", body: {} }),

  /** PUT /TutorReplacement/select-tutor/{id} { tutorId } */
  selectTutor: (id, tutorId) =>
    request(`/select-tutor/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: { tutorId },
    }),

  /**
   * GET /TutorReplacement/recommendations?courseId=&currentTutorId=
   * Admin may also pass studentId for any student.
   * -> { total, recommendations[] } sorted by recommendation_score (desc)
   */
  recommendations: (courseId, currentTutorId, studentId) => {
    const params = [
      `courseId=${encodeURIComponent(courseId)}`,
      `currentTutorId=${encodeURIComponent(currentTutorId)}`,
    ];
    if (studentId) params.push(`studentId=${encodeURIComponent(studentId)}`);
    return request(`/recommendations?${params.join("&")}`);
  },

  /** GET /Student/my-tutors (existing) -> [{ tutorId, tutorName, courseId, courseName, isCompleted, ... }] */
  myTutors: () => studentRequest("/Student/my-tutors"),

  // ---------------- Admin ----------------
  /** GET /TutorReplacement/admin/requests?status= -> { total, requests[] } */
  adminRequests: (status) =>
    request(`/admin/requests${status ? `?status=${encodeURIComponent(status)}` : ""}`),

  /**
   * GET /TutorReplacement/admin/request/{id}
   * -> { request, assignment_summary, completed_class_history,
   *      future_classes, recommendations, previous_requests }
   */
  adminRequest: (id) => request(`/admin/request/${encodeURIComponent(id)}`),

  /** PUT /TutorReplacement/admin/review/{id} { decision, adminRemarks, assignedTutorId } */
  adminReview: (id, body) =>
    request(`/admin/review/${encodeURIComponent(id)}`, { method: "PUT", body }),

  /** PUT /TutorReplacement/admin/financial/{id} { approve, remarks } */
  adminFinancial: (id, approve, remarks = null) =>
    request(`/admin/financial/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: { approve, remarks },
    }),

  /** GET /TutorReplacement/admin/history/{studentId} -> { history[], class_transfers[] } */
  adminHistory: (studentId) =>
    request(`/admin/history/${encodeURIComponent(studentId)}`),

  // ---------------- Tutor ----------------
  /** GET /TutorReplacement/tutor/assignments -> { pending_assignments[], assignment_history[] } */
  tutorAssignments: () => request("/tutor/assignments"),

  /** PUT /TutorReplacement/tutor/respond/{id} { accept, reason } — accept transfers remaining classes. */
  tutorRespond: (id, accept, reason = null) =>
    request(`/tutor/respond/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: { accept, reason: reason?.trim() ? reason.trim() : null },
    }),

  /** GET /TutorReplacement/tutor/replacement-info -> { as_previous_tutor[], as_replacement_tutor[] } */
  tutorReplacementInfo: () => request("/tutor/replacement-info"),

  // ---------------- Parent ----------------
  /** GET /TutorReplacement/parent/child/{studentId} -> { student_id, total, requests[] } */
  parentChildRequests: (studentId) =>
    request(`/parent/child/${encodeURIComponent(studentId)}`),
};

export default tutorReplacementApi;

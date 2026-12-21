import AsyncStorage from "@react-native-async-storage/async-storage";
import { BASE_URL, apiFetch } from "../config/api";

// ===========================================================================
// Performance / progress API - React Native port of the ApiClient calls used
// by the group member's StudentProgressSection.dart and
// StudentPerformanceScreen.dart.
//
// Endpoints:
//   GET /api/student/progress            -> [ {courseId, courseTitle, ...} ]
//                                           (backend: StudentProgressController ✓)
//   GET /api/performance/mine            -> student performance report
//   GET /api/performance/students        -> [ {studentId, name} ]  (tutor mode)
//   GET /api/performance/students/{id}   -> selected student report
//
// NOTE: the three /api/performance/* endpoints are NOT implemented in
// FYP-TASK-Backend yet (they are missing from the group member's backend
// too - their Flutter screen was never wired up). StudentProgressSection
// works today; StudentPerformanceScreen needs a PerformanceController
// added to the backend before it returns data.
// ===========================================================================

async function request(path, options = {}) {
  const token = await AsyncStorage.getItem("token");
  if (!token) {
    throw new Error("Your login session has expired. Please sign in again.");
  }

  const response = await apiFetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });

  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch (e) {
    body = { message: text };
  }

  if (!response.ok) {
    throw new Error(
      (body && (body.message || body.title || body.detail)) ||
        `Request failed (${response.status}).`
    );
  }
  return body;
}

/** Course progress rows for the dashboard section (GET /api/student/progress). */
export async function getMyProgress() {
  const data = await request("/student/progress");
  return Array.isArray(data) ? data : [];
}

/** "My Performance" report for the signed-in student (GET /api/performance/mine). */
export async function getMyPerformance() {
  return request("/performance/mine");
}

/** Students linked to the signed-in tutor (GET /api/performance/students). */
export async function getPerformanceStudents() {
  const data = await request("/performance/students");
  return Array.isArray(data) ? data : [];
}

/** Performance report for one of the tutor's students (GET /api/performance/students/{id}). */
export async function getStudentPerformance(studentId) {
  return request(`/performance/students/${studentId}`);
}

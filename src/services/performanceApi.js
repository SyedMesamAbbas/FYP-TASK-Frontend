import AsyncStorage from "@react-native-async-storage/async-storage";
import { BASE_URL, apiFetch } from "../config/api";

// ===========================================================================
// Performance / progress API used by the student dashboard and performance
// screens. The performance report is assembled by PerformanceController from
// the existing Student_Course, Request, Feedback and attendance tables.
//
// Endpoints:
//   GET /api/student/progress            -> course progress rows
//   GET /api/performance/mine            -> signed-in student's report
//   GET /api/performance/students        -> students linked to the tutor
//   GET /api/performance/students/{id}   -> selected student's report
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

/** Insights and risk level; viewer is "student", "parent" or "tutor" (GET .../insights). */
export async function getInsights(viewer, studentId) {
  return request(
    viewer === "student"
      ? "/performance/mine/insights"
      : `/performance/${viewer === "parent" ? "children" : "students"}/${studentId}/insights`
  );
}

/** The tutor's students by risk level (GET /api/performance/warnings). */
export async function getEarlyWarnings() {
  return request("/performance/warnings");
}

/** Performance report for one of the tutor's students (GET /api/performance/students/{id}). */
export async function getStudentPerformance(studentId) {
  return request(`/performance/students/${studentId}`);
}

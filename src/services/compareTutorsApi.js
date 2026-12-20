import {BASE_URL, apiFetch} from "../config/api";

async function getJson(url) {
  const response = await apiFetch(url, {headers: {Accept: "application/json"}});
  let body = {};
  try { body = await response.json(); } catch (_) { /* empty/non-JSON response */ }
  if (!response.ok) throw new Error(body?.message || `Request failed (${response.status}).`);
  return body;
}

/** Backend requires 2-3 tutor IDs and the courseId. */
export function fetchTutorComparison(courseId, tutorIds) {
  const query = new URLSearchParams({courseId: String(courseId), tutorIds: tutorIds.join(",")});
  return getJson(`${BASE_URL}/Student/compare-tutors?${query.toString()}`);
}

/** Optional real tutor profile endpoint for a future profile detail screen. */
export function fetchTutorProfile(tutorId, courseId) {
  const query = courseId ? `?courseId=${encodeURIComponent(courseId)}` : "";
  return getJson(`${BASE_URL}/Student/tutor-profile/${encodeURIComponent(tutorId)}${query}`);
}

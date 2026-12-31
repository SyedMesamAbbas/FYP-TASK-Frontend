import { useCallback, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
import { BASE_URL } from "../../config/api";

// Authenticated JSON request. Throws an Error carrying the server's message.
export const api = async (path, method = "GET", body) => {
  const token = await AsyncStorage.getItem("token");
  let response;
  try {
    response = await fetch(`${BASE_URL}/${path}`, {
      method,
      headers: {
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    throw new Error("Unable to connect to server.");
  }
  let data = null;
  try {
    data = await response.json();
  } catch (e) {
    // Some error responses have no body.
  }
  if (!response.ok) {
    if (response.status === 401) throw new Error("Your session has expired. Please log in again.");
    const error = new Error(data?.message || `Request failed (${response.status}).`);
    // Times with a free LT room, when the chosen one has none.
    error.suggestions = data?.suggestions || [];
    throw error;
  }
  return data;
};

// Loads on every focus, so screens are current after returning from a form.
export const useLoad = (loader, deps) => {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const latest = useRef(0);
  const reload = useCallback(async () => {
    const id = ++latest.current;
    setState(s => ({ ...s, loading: true }));
    try {
      const data = await loader();
      if (id === latest.current) setState({ data, error: null, loading: false });
    } catch (e) {
      if (id === latest.current) setState(s => ({ data: s.data, error: e.message, loading: false }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  return { ...state, reload };
};

const pad = n => String(n).padStart(2, "0");
export const toDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toTime = d => `${pad(d.getHours())}:${pad(d.getMinutes())}:00`;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const niceDate = value => {
  if (!value) return "";
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};
export const niceTime = value => {
  if (!value) return "";
  const [h, m] = value.split(":").map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? "am" : "pm"}`;
};
export const STATUSES = ["Present", "Absent", "Late", "Excused"];

// ============================================================================
// Attendance verification (tutor submits -> student accepts / rejects)
// These values mirror AttendanceRules.VerificationStatuses on the API.
// ============================================================================
export const VERIFICATION_STATUSES = ["Pending", "Accepted", "Rejected"];

export const isIndividualKind = kind => String(kind || "").toLowerCase() === "individual";
export const isMakeupKind = kind => String(kind || "").toLowerCase() === "makeup";
export const kindLabel = kind =>
  isIndividualKind(kind) ? "Individual class" : isMakeupKind(kind) ? "Make-up class" : "Group class";
const kindPath = kind => (isIndividualKind(kind) ? "individual" : isMakeupKind(kind) ? "makeup" : "group");

// Builds "?a=1&b=2", skipping empty values.
const query = params => {
  const pairs = Object.entries(params || {})
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`);
  return pairs.length ? `?${pairs.join("&")}` : "";
};

// ---------------------------------------------------------------- Tutor side

// Individual classes (Visiting + Non-Visiting) that can be marked.
export const loadIndividualClasses = (params = {}) =>
  api(`Attendance/tutor/individual-classes${query(params)}`);

// Topics of the class + the attendance already saved for it (if any).
export const loadIndividualClassForm = requestId =>
  api(`Attendance/tutor/individual-classes/${requestId}/form`);

// Create or correct the attendance of one individual class.
export const saveIndividualAttendance = (requestId, body) =>
  api(`Attendance/tutor/individual-classes/${requestId}`, "POST", body);

// -------------------------------------------------------------- Shared reads

export const historyPath = (role, studentId) => {
  if (role === "tutor") return "Attendance/tutor/attendance/history";
  if (role === "parent") return `Attendance/parent/children/${studentId}/attendance/history`;
  return "Attendance/student/attendance/history";
};

export const pendingPath = studentId =>
  studentId
    ? `Attendance/parent/children/${studentId}/attendance/pending`
    : "Attendance/student/attendance/pending";

// role: "tutor" | "student" | "parent". filters: { kind, verificationStatus, from, to }
export const loadHistory = (role, studentId, filters = {}) =>
  api(`${historyPath(role, studentId)}${query(filters)}`);

// Submissions that are still waiting for the student's decision.
export const loadPendingVerifications = studentId => api(pendingPath(studentId));

// One record in full detail (topics, statuses, rejection reason, remarks).
export const loadAttendanceRecord = (kind, attendanceId) =>
  api(`Attendance/records/${kindPath(kind)}/${attendanceId}`);

// Student decision. reason is required when rejecting.
// satisfied is asked only when the tutor was late.
export const verifyAttendance = (kind, attendanceId, decision, reason, satisfied) =>
  api(
    `Attendance/student/attendance/${kindPath(kind)}/${attendanceId}/verify`,
    "PUT",
    {
      decision,
      reason: decision === "Rejected" ? (reason || "").trim() : null,
      ...(typeof satisfied === "boolean" ? { satisfied } : {}),
    },
  );

// --------------------------------------------------------------- Formatting

export const niceDateTime = (date, start, end) => {
  const datePart = niceDate(date);
  if (!start) return datePart;
  return end ? `${datePart} · ${niceTime(start)} – ${niceTime(end)}` : `${datePart} · ${niceTime(start)}`;
};

export const topicNames = topics =>
  (topics || []).map(t => t.topicName || t.TopicName).filter(Boolean).join(", ");

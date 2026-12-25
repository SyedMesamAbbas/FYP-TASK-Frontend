import AsyncStorage from "@react-native-async-storage/async-storage";
import { BASE_URL, apiFetch } from "../config/api";

/**
 * Extended Teaching Radius — frontend helpers + tutor setting API.
 * Port of the Flutter logic in:
 *   team/mobile/lib/TutorMyProfile.dart        (toggle + quick setting)
 *   team/mobile/lib/StudentFindTutor.dart      (urgent search toggle/badges)
 *
 * Backend policy (Services/ExtendedRadiusPolicy.cs) — fee is ALWAYS
 * calculated on the server, the client only displays it:
 *   distance <= normal radius                       -> normal fee (x1)
 *   normal radius < distance <= extended radius    -> DOUBLE fee (x2)
 *                                                     "Urgent Tutor / Double Fee"
 *   distance > extended radius                      -> tutor is not shown
 *
 * Backend endpoints used:
 *   PUT /Tutor/outside-radius-setting  { acceptOutsideRadius, maximumExtendedRadius }
 *   GET /Student/search-by-time-location-visiting-tutor?...&urgentSearch=true|false
 *        (each tutor: is_urgent_tutor / is_extended_radius_match, urgent_label,
 *         fee_multiplier, hourly_rate = effective fee, distance_km, radius_match)
 */

export const EXTENDED_RADIUS_FEE_MULTIPLIER = 2;
export const URGENT_TUTOR_LABEL = "Urgent Tutor / Double Fee";
export const MAX_EXTENDED_RADIUS_KM = 500;

/** Is this tutor an extended-radius ("urgent") match for the student? */
export function isUrgentTutor(tutor) {
  if (!tutor) return false;
  return (
    tutor.is_urgent_tutor === true ||
    tutor.is_extended_radius_match === true ||
    tutor.radius_match === "extended" ||
    Number(tutor.fee_multiplier ?? 1) > 1
  );
}

export function urgentLabel(tutor) {
  if (!isUrgentTutor(tutor)) return null;
  const label = String(tutor.urgent_label ?? "").trim();
  return label || URGENT_TUTOR_LABEL;
}

export function feeMultiplier(tutor) {
  const n = Number(tutor?.fee_multiplier ?? (isUrgentTutor(tutor) ? 2 : 1));
  return Number.isFinite(n) && n > 0 ? n : 1;
}

/** Tutor profile flag (backend returns several alias keys for safety). */
export function isExtendedRadiusEnabled(profile) {
  if (!profile) return false;
  return (
    profile.teach_outside_radius === true ||
    profile.accept_outside_radius === true ||
    profile.accepts_outside_radius === true ||
    profile.TeachOutsideRadius === true
  );
}

export function maximumExtendedRadiusOf(profile) {
  const v =
    profile?.maximum_extended_radius ??
    profile?.MaximumExtendedRadius ??
    null;
  const n = Number(v);
  return v !== null && Number.isFinite(n) ? n : null;
}

/**
 * PUT /Tutor/outside-radius-setting
 * Turning OFF clears the extended radius on the server.
 * Turning ON requires a normal radius already saved on the profile and a
 * maximumExtendedRadius greater than it (validated again by the backend).
 */
export async function updateOutsideRadiusSetting(
  acceptOutsideRadius,
  maximumExtendedRadius
) {
  const token = await AsyncStorage.getItem("token");
  if (!token) throw new Error("Your session has expired. Please sign in again.");

  const response = await apiFetch(`${BASE_URL}/Tutor/outside-radius-setting`, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      acceptOutsideRadius: !!acceptOutsideRadius,
      maximumExtendedRadius: acceptOutsideRadius
        ? Number(maximumExtendedRadius)
        : null,
    }),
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

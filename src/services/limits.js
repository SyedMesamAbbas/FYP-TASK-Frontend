import { useEffect, useState } from "react";
import { api } from "../screens/Attendance/api";

// The Admin's limits. The defaults are used only until the server answers.
export const DEFAULT_LIMITS = {
  tutorsPerLtRoom: 3,
  studentsPerGroup: 10,
  attendanceAutoAcceptDays: 3,
  maxRadiusKm: 50,
  extendedFeeMultiplier: 2,
  reminderLeadMinutes: 15,
  tutorReplyMinutes: 2,
};

export const minutesText = (n) => (n === 1 ? "1 minute" : `${n} minutes`);

let latest = DEFAULT_LIMITS;

// The last limits read, for validation code outside a component.
export const currentLimits = () => latest;

export async function loadLimits() {
  try {
    const data = await api("Auth/limits");
    if (data?.studentsPerGroup) latest = data;
  } catch (e) {
    // The server validates every value again, so the last known limits will do.
  }
  return latest;
}

export function useLimits() {
  const [limits, setLimits] = useState(latest);
  useEffect(() => {
    let active = true;
    loadLimits().then((value) => active && setLimits(value));
    return () => {
      active = false;
    };
  }, []);
  return limits;
}

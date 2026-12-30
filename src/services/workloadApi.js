import { api } from "../screens/Attendance/api";

// The tutor comes from the login token. date is "yyyy-MM-dd"; empty means today.
export const getWorkload = date => api(`Tutor/workload${date ? `?date=${date}` : ""}`);

export const hours = minutes =>
  minutes % 60 === 0 ? `${minutes / 60}h` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;

export const percent = value => (value === null || value === undefined ? "N/A" : `${value}%`);

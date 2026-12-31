// Wording and dates shared by the complaint screens.
import { niceDate, niceTime, toDate, toTime } from "../Attendance/api";
import { formatSlot } from "./formatSlot";

// The server stores complaint times in UTC without saying so.
const fromUtc = value => {
  const text = String(value);
  return new Date(/(Z|[+-]\d\d:\d\d)$/.test(text) ? text : `${text}Z`);
};

// The day localDateTime shows, as "2027-01-31", for weekly and monthly groups.
export const localDay = value => {
  const date = value ? fromUtc(value) : new Date(NaN);
  return isNaN(date.getTime()) ? "" : toDate(date);
};

export const localDateTime = value => {
  if (!value) return "—";
  const text = String(value);
  const date = fromUtc(value);
  if (isNaN(date.getTime())) return text;
  const day = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
  return `${niceDate(day)}, ${niceTime(toTime(date))}`;
};

export const classDate = value => (value ? niceDate(String(value)) : "No fixed date");

export const classWhen = c => {
  if (!c.related_request_id) return "No class selected";
  return [classDate(c.class_date), formatSlot(c.class_day, c.class_time)].filter(Boolean).join(", ");
};

export const involvesParent = c => c.complainant_role === "Parent" || c.accused_role === "Parent";

// side is "complainant" or "accused".
export const partyName = (c, side) => {
  if (c[`${side}_user_id`] === null) return "Admin";
  if (c[`${side}_role`] === "Parent" && c.student_name) return `Parent of ${c.student_name}`;
  return c[`${side}_name`] || "N/A";
};

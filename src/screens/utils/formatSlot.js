// Display format for weekly slots: "Tue. 8:00-9:00 am".
// Stored values stay as they are; anything unreadable is shown unchanged.
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const RANGE =
  /^(\d{1,2}):(\d{2})\s*(am|pm)?\s*[-–—]\s*(\d{1,2}):(\d{2})\s*(am|pm)?$/i;

export const formatDay = (day) => {
  const text = String(day ?? "").trim();
  const short = DAYS.find((d) => text.toLowerCase().startsWith(d.toLowerCase()));
  return short ? `${short}.` : text;
};

export const formatTime = (time) => {
  const text = String(time ?? "").trim();
  const match = text.match(RANGE);
  if (!match) return text;
  const [, fromHour, fromMin, fromHalf, toHour, toMin, toHalf] = match;
  const half = (toHalf || fromHalf || "").toLowerCase();
  const range = `${Number(fromHour)}:${fromMin}-${Number(toHour)}:${toMin}`;
  return half ? `${range} ${half}` : range;
};

export const formatSlot = (day, time) =>
  `${formatDay(day)} ${formatTime(time)}`.trim();

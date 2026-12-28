// Shows students when a tutor is unavailable (dates and times only, never the reason).
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { api, niceDate, niceTime } from "../screens/Attendance/api";
import { formatSlot } from "../screens/utils/formatSlot";

const cache = new Map(); // tutorId -> { at, rows }
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const load = async tutorId => {
  const known = cache.get(tutorId);
  if (known && Date.now() - known.at < 30000) return known.rows;
  const rows = await api(`Student/tutor-leaves?tutorIds=${tutorId}`);
  cache.set(tutorId, { at: Date.now(), rows });
  return rows;
};

// "5:00-6:00 pm" -> [1020, 1080] in minutes; null when it cannot be read.
const minutes = text => {
  const m = String(text || "").match(/(\d{1,2}):(\d{2})\s*([ap]m)?\s*-\s*(\d{1,2}):(\d{2})\s*([ap]m)/i);
  if (!m) return null;
  const at = (h, min, half) => ((Number(h) % 12) + (half.toLowerCase() === "pm" ? 12 : 0)) * 60 + Number(min);
  const end = at(m[4], m[5], m[6]);
  let start = at(m[1], m[2], m[3] || m[6]);
  if (!m[3] && start >= end) start -= 720;
  return [start, end];
};
const clock = value => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
const crosses = (leave, time) => {
  const slot = minutes(time);
  return !leave.startTime || !slot || (slot[0] < clock(leave.endTime) && clock(leave.startTime) < slot[1]);
};
const sameDay = (a, b) => String(a || "").slice(0, 3).toLowerCase() === String(b || "").slice(0, 3).toLowerCase();

// True when a weekly day off covers this slot (from what has already been loaded).
export const isWeeklyDayOff = (tutorId, day, time) =>
  (cache.get(Number(tutorId))?.rows || []).some(l => l.weekDay && sameDay(l.weekDay, day) && crosses(l, time));

// Does a holiday (not a weekly day off) fall on this weekday and time?
const movesAClass = (leave, day, time) => {
  if (leave.weekDay || !crosses(leave, time)) return false;
  const [y, m, d] = leave.startDate.split("-").map(Number);
  for (let i = 0; i < 7; i++) {
    const next = new Date(y, m - 1, d + i);
    const iso = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
    if (iso > leave.endDate) return false;
    if (sameDay(DAYS[next.getDay()], day)) return true;
  }
  return false;
};

const describe = l => {
  const hours = l.startTime ? `, ${niceTime(l.startTime)} – ${niceTime(l.endTime)}` : "";
  if (l.weekDay) return `Every ${l.weekDay}${hours}`;
  return l.startDate === l.endDate
    ? `${niceDate(l.startDate)}${hours}`
    : `${niceDate(l.startDate)} to ${niceDate(l.endDate)}${hours}`;
};

// With day and time it describes that slot; without them it lists all of the tutor's leave.
// One slot (day and time), a list of slots, or neither (every leave of the tutor).
export default function TutorLeaveInfo({ tutorId, day, time, slots }) {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    let open = true;
    load(Number(tutorId)).then(r => open && setRows(r)).catch(() => {});
    return () => { open = false; };
  }, [tutorId]);

  if (!rows.length) return null;
  if (slots) return <SlotLeaves tutorId={tutorId} rows={rows} slots={slots} />;
  const off = day && isWeeklyDayOff(tutorId, day, time);
  const shown = day ? rows.filter(l => !l.weekDay && movesAClass(l, day, time)) : rows;
  if (!off && !shown.length) return null;

  return (
    <View style={[styles.box, off && styles.offBox]}>
      {off ? <Text style={styles.off}>Unavailable: the tutor's weekly day off.</Text> : (
        <>
          <Text style={styles.title}>Tutor unavailable</Text>
          {shown.slice(0, 4).map((l, i) => <Text key={i} style={styles.line}>{describe(l)}</Text>)}
          {shown.length > 4 ? <Text style={styles.line}>and {shown.length - 4} more</Text> : null}
          {day ? <Text style={styles.line}>A class on such a date moves to an extra week at the end.</Text> : null}
        </>
      )}
    </View>
  );
}

// For a card that lists several slots: each holiday and weekly day off is named once.
const SlotLeaves = ({ tutorId, rows, slots }) => {
  const off = slots.filter(s => isWeeklyDayOff(tutorId, s.day, s.time));
  const moving = rows.filter(l => slots.some(s => movesAClass(l, s.day, s.time)));
  return (
    <>
      {off.length ? (
        <View style={[styles.box, styles.offBox]}>
          <Text style={styles.off}>
            Unavailable (the tutor's weekly day off): {off.map(s => formatSlot(s.day, s.time)).join(", ")}
          </Text>
        </View>
      ) : null}
      {moving.length ? (
        <View style={styles.box}>
          <Text style={styles.title}>Tutor unavailable</Text>
          {moving.slice(0, 4).map((l, i) => <Text key={i} style={styles.line}>{describe(l)}</Text>)}
          {moving.length > 4 ? <Text style={styles.line}>and {moving.length - 4} more</Text> : null}
          <Text style={styles.line}>A class on such a date moves to an extra week at the end.</Text>
        </View>
      ) : null}
    </>
  );
};

const styles = StyleSheet.create({
  box: { backgroundColor: "#FFF7ED", borderRadius: 8, padding: 8, marginVertical: 6 },
  offBox: { backgroundColor: "#FEF2F2" },
  title: { color: "#9A3412", fontWeight: "700", fontSize: 12 },
  line: { color: "#9A3412", fontSize: 12 },
  off: { color: "#B91C1C", fontWeight: "700", fontSize: 12 },
});

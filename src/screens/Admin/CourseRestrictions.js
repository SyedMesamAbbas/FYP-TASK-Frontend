// The Restrictions and Rules tabs of Tutor Monitoring: one course of a tutor, never the account.
import React, { useState } from "react";
import { Alert, Switch, Text, View } from "react-native";
import { api, niceDate, toDate, useLoad } from "../Attendance/api";
import { Button, Card, Dropdown, Empty, Input, Section, Sub, Tabs, Title, styles } from "../Attendance/ui";
import { untilText } from "../../components/CourseRestrictionCards";
import colors from "../utils/colors";

const DURATIONS = [
  { value: 7, label: "7 days" }, { value: 15, label: "15 days" }, { value: 30, label: "30 days" },
  { value: 0, label: "Until restored" },
];
const day = value => (value ? niceDate(toDate(new Date(value))) : "");

const confirm = (title, message, onYes) =>
  Alert.alert(title, message, [{ text: "Cancel", style: "cancel" }, { text: "Confirm", onPress: onYes }]);

// Sends one change, shows the server's answer and reloads.
const useSend = onDone => {
  const [busy, setBusy] = useState(false);
  const send = async (path, method, body) => {
    setBusy(true);
    try {
      const result = await api(path, method, body);
      Alert.alert("Done", result.message);
      onDone();
    } catch (e) {
      Alert.alert("Not saved", e.message);
    }
    setBusy(false);
  };
  return [busy, send];
};

const Problem = ({ state }) => (state.error ? (
  <Card>
    <Text style={styles.error}>{state.error}</Text>
    <Button title="Try again" outline onPress={state.reload} />
  </Card>
) : state.loading && !state.data ? <Empty>Loading...</Empty> : null);

const NewRestriction = ({ onDone }) => {
  const options = useLoad(() => api("Admin/restrictions/options"), []);
  const [form, setForm] = useState({ tutorId: null, courseId: null, reason: "", days: 30 });
  const [busy, send] = useSend(onDone);
  const set = (key, value) => setForm(f => ({ ...f, [key]: value }));
  const tutor = options.data?.find(t => t.id === form.tutorId);

  const submit = () => {
    const course = tutor?.courses.find(c => c.id === form.courseId);
    if (!course || !form.reason.trim()) return Alert.alert("Incomplete", "Choose a tutor and course and write a reason.");
    confirm("Restrict this course?", `${tutor.name} will get no new ${course.name} bookings.`, () =>
      send("Admin/restrictions", "POST", { ...form, days: form.days || null, reason: form.reason.trim() }));
  };

  return (
    <Card>
      <Problem state={options} />
      <Dropdown label="Tutor" placeholder="Select a tutor" searchable selected={[form.tutorId]}
        options={(options.data || []).map(t => ({ value: t.id, label: t.name }))}
        onChange={([value]) => setForm(f => ({ ...f, tutorId: value, courseId: null }))} />
      <Dropdown label="Course" placeholder="Select a course" selected={[form.courseId]}
        options={(tutor?.courses || []).map(c => ({ value: c.id, label: c.name }))}
        onChange={([value]) => set("courseId", value)} />
      <Input label="Reason" value={form.reason} onChangeText={value => set("reason", value)} multiline maxLength={1000} />
      <Dropdown label="Duration" selected={[form.days]} options={DURATIONS} onChange={([value]) => set("days", value)} />
      <Button title="Restrict course" busy={busy} onPress={submit} />
    </Card>
  );
};

const Details = ({ id, onChanged }) => {
  const state = useLoad(() => api(`Admin/restrictions/${id}`), [id]);
  const [note, setNote] = useState("");
  const [days, setDays] = useState(7);
  const [busy, send] = useSend(() => { setNote(""); state.reload(); onChanged(); });
  if (!state.data) return <Problem state={state} />;
  const { restriction: r, feedback, complaints, history } = state.data;
  const base = `Admin/restrictions/${id}`;

  // Every change that needs words takes them from the one note box.
  const withNote = (title, message, path, body) => {
    if (!note.trim()) return Alert.alert("Note needed", "Write in the note box first.");
    confirm(title, message, () => send(path, "PUT", body(note.trim())));
  };
  const openSerious = complaints.some(c => c.isSerious && (c.status === "Pending" || c.status === "UnderReview"));

  return (
    <View>
      {r.status === "Active" ? (
        <>
          {r.requestStatus ? <Sub>Restoration request ({r.requestStatus}): {r.requestMessage}</Sub> : null}
          <Input label="Note, new reason or reply" value={note} onChangeText={setNote} multiline maxLength={1000} />
          {r.requestStatus === "Pending" ? (
            <>
              {[["Approve", "Approve request"], ["Reject", "Reject request"], ["MoreInfo", "Ask for information"]]
                .map(([decision, title]) => (
                  <Button key={decision} title={title} outline={decision !== "Approve"} disabled={busy}
                    onPress={() => withNote(`${title}?`, "The tutor will see your reply.", `${base}/restoration-request`,
                      reply => ({ decision, reply }))} />
                ))}
            </>
          ) : null}
          <Button title="Restore course" disabled={busy} onPress={() => withNote("Restore this course?",
            openSerious ? "A serious complaint is still open. Restore anyway?" : "New bookings open again.",
            `${base}/restore`, text => ({ note: text }))} />
          <Button title="Change reason" outline disabled={busy}
            onPress={() => withNote("Change the reason?", "The old reason stays in the history.", `${base}/reason`,
              text => ({ note: text }))} />
          {r.endAt ? (
            <>
              <Dropdown label="Extend by" selected={[days]} options={DURATIONS} onChange={([value]) => setDays(value)} />
              <Button title="Extend restriction" outline disabled={busy} onPress={() => confirm("Extend the restriction?",
                days ? `${days} more days.` : "It will last until you restore it.",
                () => send(`${base}/extend`, "PUT", { days: days || null }))} />
            </>
          ) : null}
        </>
      ) : null}

      <Section>Ratings ({feedback.length})</Section>
      {feedback.map(f => <Sub key={f.feedbackId}>{f.rating}/5 · {f.student} · {day(f.date)}: {f.comment}</Sub>)}
      <Section>Complaints ({complaints.length})</Section>
      {complaints.map(c => (
        <Sub key={c.complaintId}>
          #{c.complaintId} {c.complaintReason} · {c.complainant} · {c.status}
          {c.isUpheld ? " · upheld" : ""}{c.isSerious ? " · serious" : ""}: {c.complaintDescription}
        </Sub>
      ))}
      <Section>History</Section>
      {history.map(h => <Sub key={h.historyId}>{day(h.date)} · {h.action} by {h.changedBy}: {h.details}</Sub>)}
    </View>
  );
};

export const RestrictionList = () => {
  const [status, setStatus] = useState("Active");
  const [openId, setOpenId] = useState(null);
  const [adding, setAdding] = useState(false);
  const state = useLoad(() => api(`Admin/restrictions?status=${status}`), [status]);

  return (
    <>
      <Button title={adding ? "Cancel" : "Restrict a tutor's course"} outline onPress={() => setAdding(!adding)} />
      {adding ? <NewRestriction onDone={() => { setAdding(false); state.reload(); }} /> : null}
      <Tabs options={["Active", "Expired", "Restored", "All"]} value={status} onChange={setStatus} />
      <Problem state={state} />
      {state.data && !state.data.length ? <Empty>No course restrictions found.</Empty> : null}
      {(state.data || []).map(r => (
        <Card key={r.restrictionId}>
          <Title>{r.tutorName} · {r.courseName}</Title>
          <Sub>{r.status} · {r.type} · from {day(r.startAt)} {r.endedAt ? `to ${day(r.endedAt)}` : untilText(r.endAt)}</Sub>
          <Sub>
            {r.averageRating === null ? "No ratings" : `Average ${r.averageRating} of 5`} · {r.ratingCount} rating(s) ·{" "}
            {r.complaintCount} upheld complaint(s)
          </Sub>
          <Sub>Reason: {r.reason}</Sub>
          {r.requestStatus === "Pending" ? <Sub>Restoration requested.</Sub> : null}
          <Button title={openId === r.restrictionId ? "Hide details" : "View details"} outline
            onPress={() => setOpenId(openId === r.restrictionId ? null : r.restrictionId)} />
          {openId === r.restrictionId ? <Details id={r.restrictionId} onChanged={state.reload} /> : null}
        </Card>
      ))}
    </>
  );
};

const NUMBERS = [
  ["minFeedback", "Minimum ratings"], ["minRating", "Minimum average rating (1 to 5)"],
  ["feedbackDays", "Ratings from the last (days)"], ["minComplaints", "Upheld complaints that fail"],
  ["complaintDays", "Complaints from the last (days)"], ["failuresNeeded", "Failed evaluations before restriction"],
  ["daysBetween", "Days between failed evaluations"],
];

const RulesForm = ({ saved, reload }) => {
  const [form, setForm] = useState(() => ({
    autoEnabled: saved.autoEnabled,
    restrictionDays: saved.restrictionDays || 0,
    ...Object.fromEntries(NUMBERS.map(([key]) => [key, String(saved[key])])),
  }));
  const [busy, send] = useSend(reload);
  const set = (key, value) => setForm(f => ({ ...f, [key]: value }));

  const save = () => {
    const numbers = Object.fromEntries(NUMBERS.map(([key]) => [key, Number(form[key])]));
    const bad = NUMBERS.find(([key]) => form[key].trim() === "" || Number.isNaN(numbers[key])
      || (key !== "minRating" && !Number.isInteger(numbers[key])));
    if (bad) return Alert.alert("Check the value", bad[1]);
    confirm("Save these rules?", form.autoEnabled
      ? "Courses that fail them can be restricted automatically."
      : "No new automatic restrictions. Existing ones stay.",
    () => send("Admin/restriction-settings", "PUT", {
      ...numbers, autoEnabled: form.autoEnabled, restrictionDays: form.restrictionDays || null,
    }));
  };

  return (
    <Card>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Text style={styles.fieldLabel}>Automatic course restriction</Text>
          <Sub>{form.autoEnabled ? "On" : "Off: you can still restrict by hand."}</Sub>
        </View>
        <Switch value={form.autoEnabled} onValueChange={value => set("autoEnabled", value)}
          accessibilityLabel="Automatic course restriction"
          trackColor={{ false: colors.border, true: colors.primary }} thumbColor={colors.white} />
      </View>
      {NUMBERS.map(([key, label]) => (
        <Input key={key} label={label} value={form[key]} onChangeText={value => set(key, value)} keyboardType="numeric" />
      ))}
      <Dropdown label="Restriction lasts" selected={[form.restrictionDays]} options={DURATIONS}
        onChange={([value]) => set("restrictionDays", value)} />
      <Button title="Save rules" busy={busy} onPress={save} />
    </Card>
  );
};

export const RestrictionRules = () => {
  const state = useLoad(() => api("Admin/restriction-settings"), []);
  return state.data ? <RulesForm saved={state.data} reload={state.reload} /> : <Problem state={state} />;
};

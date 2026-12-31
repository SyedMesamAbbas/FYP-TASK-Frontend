import React, { useState } from "react";
import { Alert } from "react-native";
import { api, niceDate, niceDateTime, useLoad } from "../Attendance/api";
import { Screen, Card, Title, Sub, Section, Empty, Button, Input } from "../Attendance/ui";
import { INCIDENT_STATUSES, INCIDENT_TYPES } from "../Attendance/Punctuality";

// Admin: disputed reports, a tutor's performance, and the warning rules.

const Problem = ({ state }) => (state.error ? (
  <Card>
    <Sub>{state.error}</Sub>
    <Button title="Try again" outline onPress={state.reload} />
  </Card>
) : state.loading ? <Empty>Loading...</Empty> : null);

const Report = ({ item, onSaved }) => {
  const [note, setNote] = useState("");
  const [minutes, setMinutes] = useState(String(item.minutes));
  const [busy, setBusy] = useState(false);

  const decide = async verify => {
    setBusy(true);
    try {
      const result = await api(`Admin/incidents/${item.incidentId}`, "PUT", {
        verify, note: note.trim(),
        minutes: verify && item.incidentType !== "Absent" ? Number(minutes) : null,
      });
      Alert.alert("Saved", result.message);
      await onSaved();
    } catch (e) {
      Alert.alert("Not saved", e.message);
    } finally {
      setBusy(false);
    }
  };
  const ask = verify => {
    if (!note.trim()) return Alert.alert("Note needed", "Write why you decide this.");
    Alert.alert(verify ? "Confirm this report?" : "Dismiss this report?", "This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      { text: verify ? "Confirm" : "Dismiss", onPress: () => decide(verify) },
    ]);
  };

  return (
    <Card>
      <Title>{item.tutorName}: {INCIDENT_TYPES[item.incidentType]}</Title>
      <Sub>{niceDateTime(item.classDate, item.startTime, item.endTime)}</Sub>
      <Sub>{INCIDENT_STATUSES[item.status]}{item.reportedByStudent ? " · reported by a student" : ""}</Sub>
      {item.reportNote ? <Sub>Student: {item.reportNote}</Sub> : null}
      {item.tutorReply ? <Sub>Tutor: {item.tutorReply}</Sub> : null}
      {item.incidentType === "Absent" ? null : (
        <Input label="Minutes missed" value={minutes} onChangeText={setMinutes} keyboardType="number-pad" />
      )}
      <Input label="Decision note" value={note} onChangeText={setNote} multiline maxLength={500} />
      <Button title="Confirm report" busy={busy} onPress={() => ask(true)} />
      <Button title="Dismiss (not the tutor's fault)" outline disabled={busy} onPress={() => ask(false)} />
    </Card>
  );
};

export const AdminReports = () => {
  const state = useLoad(() => api("Admin/incidents?open=true"), []);
  if (!state.data) return <Problem state={state} />;
  if (state.data.length === 0) return <Empty>No reports are waiting.</Empty>;
  return state.data.map(i => <Report key={i.incidentId} item={i} onSaved={state.reload} />);
};

export const PerformanceView = ({ tutorId, navigation }) => {
  const state = useLoad(() => api(`Admin/performance/${tutorId}`), [tutorId]);
  if (!state.data) return <Problem state={state} />;
  const { punctuality: p, teaching: t, incidents, warnings, monitoring } = state.data;
  return (
    <>
      <Card>
        <Title>{state.data.tutorName}</Title>
        <Sub>Account {state.data.accountStatus} · last {state.data.windowDays} days, from {niceDate(state.data.from)}</Sub>
        {monitoring ? (
          <Button title={`Open monitoring case (${monitoring.priority})`} outline
            onPress={() => navigation.navigate("AdminMonitoringDetail", { monitoringId: monitoring.monitoringId })} />
        ) : <Sub>No open monitoring case.</Sub>}
        <Sub>Restrict a course in Restrictions; block by suspending the monitoring case.</Sub>
      </Card>

      <Section>Attendance and punctuality</Section>
      <Card>
        <Sub>Classes scheduled: {p.scheduledClasses}, completed: {p.completedClasses}</Sub>
        <Sub>Confirmed absences: {p.verifiedAbsences}</Sub>
        <Sub>Late arrivals: {p.lateArrivals} (average {p.averageDelayMinutes} min)</Sub>
        <Sub>Early departures: {p.earlyDepartures}</Sub>
        <Sub>Timed minutes taught: {p.timedTaughtMinutes} of {p.timedScheduledMinutes}</Sub>
        <Sub>Make-ups booked: {p.makeupsBooked}, completed: {p.makeupsCompleted}</Sub>
      </Card>

      <Section>Teaching quality</Section>
      <Card>
        <Sub>
          {t.feedbackCount === 0 ? "No topic ratings." : `${t.averageRating} of 5 from ${t.feedbackCount} topic rating(s)`}
        </Sub>
        <Sub>Low ratings: {t.negativeCount} · Upheld complaints: {t.upheldComplaints}</Sub>
        {t.recent.map((r, index) => (
          <Sub key={index}>• {r.topicName}: {r.rating}/5{r.comment ? `, ${r.comment}` : ""}</Sub>
        ))}
      </Card>

      <Section>Warnings ({warnings.length})</Section>
      {warnings.length === 0 ? <Empty>No warnings.</Empty> : warnings.map(w => (
        <Card key={w.warningId}>
          <Title>{w.category} · stage {w.stage}</Title>
          <Sub>{w.reason}</Sub>
          <Sub>{niceDate(w.createdAt)} · {w.status}</Sub>
        </Card>
      ))}

      <Section>Late and missed classes ({incidents.length})</Section>
      {incidents.map(i => (
        <Card key={i.incidentId}>
          <Title>{INCIDENT_TYPES[i.incidentType]}{i.incidentType === "Absent" ? "" : ` · ${i.minutes} min`}</Title>
          <Sub>{niceDateTime(i.classDate, i.startTime, i.endTime)}</Sub>
          <Sub>{INCIDENT_STATUSES[i.status]}{i.adminNote ? ` · ${i.adminNote}` : ""}</Sub>
        </Card>
      ))}
    </>
  );
};

const RULES = [
  ["graceMinutes", "Minutes late still counted as on time"],
  ["windowDays", "Days counted"],
  ["responseDays", "Days to report or answer"],
  ["absenceWarning", "Absences for a warning"],
  ["absenceOfficial", "Absences for an official warning and case"],
  ["absenceReview", "Absences for a High priority case"],
  ["lateWarning", "Late classes for a warning"],
  ["lateOfficial", "Late classes for an official warning and case"],
  ["minFeedback", "Ratings needed before judging teaching"],
  ["minRating", "Average rating below this warns"],
  ["minComplaints", "Upheld complaints for a warning"],
  ["improvementDays", "Days given to improve"],
];

const RulesForm = ({ saved, onSaved }) => {
  const [form, setForm] = useState(() => Object.fromEntries(RULES.map(([key]) => [key, String(saved[key])])));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const result = await api("Admin/performance-settings", "PUT",
        Object.fromEntries(RULES.map(([key]) => [key, Number(form[key])])));
      Alert.alert("Saved", result.message);
      await onSaved();
    } catch (e) {
      Alert.alert("Not saved", e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      {RULES.map(([key, label]) => (
        <Input key={key} label={label} value={form[key]} keyboardType="decimal-pad"
          onChangeText={value => setForm(f => ({ ...f, [key]: value }))} />
      ))}
      <Button title="Save warning rules" busy={busy} onPress={save} />
    </Card>
  );
};

export const PerformanceRules = () => {
  const state = useLoad(() => api("Admin/performance-settings"), []);
  return (
    <>
      <Section>Tutor warning rules</Section>
      {state.data ? <RulesForm saved={state.data} onSaved={state.reload} /> : <Problem state={state} />}
    </>
  );
};

export default function AdminTutorPerformance({ navigation, route }) {
  return (
    <Screen navigation={navigation} title="Tutor Performance">
      <PerformanceView tutorId={route.params.tutorId} navigation={navigation} />
    </Screen>
  );
}

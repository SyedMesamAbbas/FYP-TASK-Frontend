import React, { useState } from "react";
import { Alert, Text, View } from "react-native";
import { api, niceDate, useLoad } from "../Attendance/api";
import {
  Screen, Card, Title, Sub, Section, Empty, Button, Input, Tabs, Dropdown, DateField, styles,
} from "../Attendance/ui";
import { localDateTime, localDay } from "../utils/complaintFormat";
import PeriodGroups from "../utils/PeriodGroups";
import colors from "../utils/colors";
import { Chip, MONITORING_STATUSES, NotifySwitch, PRIORITIES, statusLabel } from "./AdminTutorMonitoring";
import { PerformanceView } from "./AdminPerformance";

const VIEWS = ["Case", "Performance", "Activity", "Feedback", "History"];
const ENTRY_TITLES = {
  Started: "Monitoring started", Note: "Admin note", Edited: "Case edited", ProfileChange: "Tutor changed the profile",
};
const EFFECTS = {
  Active: "The tutor keeps working as usual.",
  UnderReview: "The tutor keeps working as usual while you investigate.",
  Suspended: "The tutor's account will be blocked. They can sign in only to ask for restoration.",
  Cleared: "This closes the case for good. Your reason is saved as the resolution.",
};

// Runs one save at a time and shows the server's answer.
const useSave = onSaved => {
  const [busy, setBusy] = useState(false);
  const save = async (path, method, body) => {
    setBusy(true);
    try {
      const result = await api(path, method, body);
      await onSaved();
      Alert.alert("Saved", result.message);
      return true;
    } catch (e) {
      Alert.alert("Not saved", e.message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return [busy, save];
};

const StatusForm = ({ item, onSaved }) => {
  const [status, setStatus] = useState(null);
  const [reason, setReason] = useState("");
  const [notifyTutor, setNotifyTutor] = useState(false);
  const [busy, save] = useSave(onSaved);

  const submit = async () => {
    if (await save(`Admin/monitoring/${item.monitoringId}/status`, "PUT", { status, reason: reason.trim(), notifyTutor })) {
      setStatus(null);
      setReason("");
      setNotifyTutor(false);
    }
  };
  const confirm = () => {
    if (!status) return Alert.alert("Status needed", "Select the new status.");
    if (!reason.trim()) return Alert.alert("Reason needed", "Write why the status is changing.");
    Alert.alert(`Change to ${statusLabel(status)}?`, EFFECTS[status], [
      { text: "Cancel", style: "cancel" },
      { text: "Change status", style: status === "Suspended" ? "destructive" : "default", onPress: submit },
    ]);
  };

  return (
    <Card>
      <Title>Update status</Title>
      <Dropdown label="New status" placeholder="Select a status" selected={[status]}
        options={MONITORING_STATUSES.filter(s => s.value !== item.status)} onChange={([value]) => setStatus(value)} />
      {status ? <Sub>{EFFECTS[status]}</Sub> : null}
      <Input label={status === "Cleared" ? "Resolution" : "Reason"} value={reason} onChangeText={setReason}
        multiline maxLength={2000} />
      <NotifySwitch value={notifyTutor} onChange={setNotifyTutor} />
      <Button title="Change status" busy={busy} danger={status === "Suspended"} onPress={confirm} />
    </Card>
  );
};

const EditForm = ({ item, onSaved }) => {
  const [description, setDescription] = useState(item.description);
  const [priority, setPriority] = useState(item.priority);
  const [endDate, setEndDate] = useState(item.endDate);
  const [busy, save] = useSave(onSaved);
  return (
    <>
      <Input label="Description" value={description} onChangeText={setDescription} multiline maxLength={2000} />
      <Dropdown label="Priority" selected={[priority]} options={PRIORITIES} onChange={([value]) => setPriority(value)} />
      <DateField label="End date (optional)" value={endDate} onChange={setEndDate} />
      {endDate ? <Button title="Remove end date" outline onPress={() => setEndDate(null)} /> : null}
      <Button title="Save changes" busy={busy}
        onPress={() => save(`Admin/monitoring/${item.monitoringId}`, "PUT", { description: description.trim(), priority, endDate })} />
    </>
  );
};

const CaseView = ({ item, onSaved, navigation }) => {
  const [editing, setEditing] = useState(false);
  const closed = item.status === "Cleared";
  const { tutor } = item;
  return (
    <>
      <Card>
        <Title>{tutor.fullName}</Title>
        <Sub>Tutor ID {item.tutorId} · {tutor.email} · {tutor.phone}</Sub>
        <Sub>{[tutor.qualification, tutor.teachingMode, tutor.location].filter(Boolean).join(" · ")}</Sub>
        <View style={styles.wrap}>
          <Chip value={item.status} />
          <Chip value={item.priority} label={`${item.priority} priority`} />
          <Chip value={tutor.accountStatus} label={`Account ${tutor.accountStatus}`} />
          {item.endDatePassed ? <Chip value="High" label="End date passed" /> : null}
        </View>
        <Button title="View tutor profile" outline
          onPress={() => navigation.navigate("AdminTutorDetailScreen", { tutorId: item.tutorId })} />
        {tutor.accountStatus === "Blocked" ? (
          <Button title="Open Blocked Tutor to restore" outline onPress={() => navigation.navigate("BlockList")} />
        ) : null}
      </Card>

      {item.flags.length > 0 ? (
        <Card style={{ borderColor: colors.danger }}>
          <Title>Repeated issues</Title>
          {item.flags.map(flag => <Sub key={flag}>• {flag}</Sub>)}
          <Sub>For your information only. Nothing happens automatically.</Sub>
        </Card>
      ) : null}

      <Card>
        <Title>{item.reason}</Title>
        <Sub>From {niceDate(item.startDate)}{item.endDate ? ` to ${niceDate(item.endDate)}` : ", no end date"}</Sub>
        <Sub>Started by {item.startedBy} (ID {item.startedByUserId})</Sub>
        {editing ? null : <Text style={[styles.checkLabel, { marginTop: 8 }]}>{item.description}</Text>}
        {closed ? (
          <>
            <Section>Resolution</Section>
            <Text style={styles.checkLabel}>{item.resolution}</Text>
            <Sub>{localDateTime(item.resolvedAt)}</Sub>
          </>
        ) : (
          <>
            {editing ? <EditForm item={item} onSaved={async () => { setEditing(false); await onSaved(); }} /> : null}
            <Button title={editing ? "Close" : "Edit case"} outline onPress={() => setEditing(!editing)} />
          </>
        )}
      </Card>

      {closed ? null : <StatusForm item={item} onSaved={onSaved} />}

      <Section>Other monitoring cases</Section>
      {item.otherCases.length === 0 ? <Empty>No other cases for this tutor.</Empty> : item.otherCases.map(c => (
        <Card key={c.monitoringId} onPress={() => navigation.push("AdminMonitoringDetail", { monitoringId: c.monitoringId })}>
          <Title>{c.reason}</Title>
          <Sub>Case #{c.monitoringId} · from {niceDate(c.startDate)}</Sub>
          <View style={styles.wrap}><Chip value={c.status} /></View>
          {c.resolution ? <Sub>Resolution: {c.resolution}</Sub> : null}
        </Card>
      ))}
    </>
  );
};

const LoadProblem = ({ state }) => (state.error ? (
  <Card>
    <Text style={styles.error}>{state.error}</Text>
    <Button title="Try again" outline onPress={state.reload} />
  </Card>
) : state.loading ? <Empty>Loading...</Empty> : null);

const ActivityView = ({ monitoringId }) => {
  const [category, setCategory] = useState("");
  const [period, setPeriod] = useState("During this case");
  const state = useLoad(
    () => api(`Admin/monitoring/${monitoringId}/activity?category=${category}&all=${period === "All time"}`),
    [monitoringId, category, period],
  );
  return (
    <>
      <Tabs options={["During this case", "All time"]} value={period} onChange={setPeriod} />
      <Dropdown label="Activity" selected={[category]} onChange={([value]) => setCategory(value)}
        options={[{ value: "", label: "All" }, ...(state.data?.categories || []).map(value => ({ value, label: value }))]} />
      {state.error || !state.data ? <LoadProblem state={state} /> : (
        <>
          <Sub>{state.data.total} record(s){state.data.total > state.data.items.length ? `, newest ${state.data.items.length} shown` : ""}</Sub>
          {state.data.items.length === 0 ? <Empty>No activity recorded.</Empty> : state.data.items.map((a, index) => (
            <Card key={index} style={a.attention ? { borderColor: colors.danger } : null}>
              <Title>{a.title}</Title>
              <Sub>{a.details}</Sub>
              <Sub>
                {a.category} · {a.dateOnly ? `Class of ${localDateTime(a.at).split(",")[0]}` : localDateTime(a.at)}
              </Sub>
            </Card>
          ))}
        </>
      )}
    </>
  );
};

const FeedbackView = ({ monitoringId }) => {
  const state = useLoad(() => api(`Admin/monitoring/${monitoringId}/feedback-complaints`), [monitoringId]);
  if (state.error || !state.data) return <LoadProblem state={state} />;
  const { complaints, feedback, averageRating } = state.data;
  return (
    <>
      <Section>Complaints ({complaints.length})</Section>
      {complaints.length === 0 ? <Empty>No complaints about this tutor.</Empty> : complaints.map(c => (
        <Card key={c.complaintId}>
          <Title>{c.reason}</Title>
          <Sub>#{c.complaintId} · {c.complainantRole} {c.complainantName} · {localDateTime(c.createdAt)}</Sub>
          <Sub>{c.withdrawn ? "Withdrawn by user" : statusLabel(c.status)}</Sub>
          <Text style={[styles.checkLabel, { marginTop: 6 }]}>{c.description}</Text>
          {c.adminResponse ? <Sub>Admin response: {c.adminResponse}</Sub> : null}
        </Card>
      ))}
      <Section>Student feedback ({feedback.length}){averageRating === null ? "" : ` · average ${averageRating} of 5`}</Section>
      {feedback.length === 0 ? <Empty>No feedback for this tutor.</Empty> : (
        <PeriodGroups items={feedback} dateOf={f => localDay(f.feedbackDate)} ratingOf={f => f.rating} render={f => (
        <Card key={f.feedbackId}>
          <Title>{f.rating} of 5 · {f.studentName}</Title>
          <Sub>{f.courseName} · {localDateTime(f.feedbackDate)}</Sub>
          <Text style={[styles.checkLabel, { marginTop: 6 }]}>{f.comment}</Text>
        </Card>
        )} />
      )}
    </>
  );
};

const HistoryView = ({ item, onSaved }) => {
  const [note, setNote] = useState("");
  const [busy, save] = useSave(onSaved);
  const add = async () => {
    if (!note.trim()) return Alert.alert("Note needed", "Write the note first.");
    if (await save(`Admin/monitoring/${item.monitoringId}/notes`, "POST", { note: note.trim() })) setNote("");
  };
  return (
    <>
      <Card>
        <Input label="Internal note" value={note} onChangeText={setNote} multiline maxLength={2000}
          placeholder="Only Admins can read this" />
        <Button title="Add note" busy={busy} onPress={add} />
      </Card>
      {item.history.map(h => (
        <Card key={h.historyId}>
          <Title>
            {h.entryType === "StatusChange"
              ? `${statusLabel(h.previousStatus)} → ${statusLabel(h.newStatus)}` : ENTRY_TITLES[h.entryType]}
          </Title>
          <Text style={styles.checkLabel}>{h.details}</Text>
          <Sub>{h.changedByRole} {h.changedBy} · {localDateTime(h.createdAt)}</Sub>
        </Card>
      ))}
    </>
  );
};

export default function AdminMonitoringDetail({ navigation, route }) {
  const { monitoringId } = route.params;
  const [view, setView] = useState("Case");
  const state = useLoad(() => api(`Admin/monitoring/${monitoringId}`), [monitoringId]);
  return (
    <Screen navigation={navigation} title={`Monitoring case #${monitoringId}`} state={state}>
      {item => (
        <>
          <Tabs options={VIEWS} value={view} onChange={setView} />
          {view === "Case" ? <CaseView item={item} onSaved={state.reload} navigation={navigation} />
            : view === "Performance" ? <PerformanceView tutorId={item.tutorId} navigation={navigation} />
            : view === "Activity" ? <ActivityView monitoringId={monitoringId} />
              : view === "Feedback" ? <FeedbackView monitoringId={monitoringId} />
                : <HistoryView item={item} onSaved={state.reload} />}
        </>
      )}
    </Screen>
  );
}

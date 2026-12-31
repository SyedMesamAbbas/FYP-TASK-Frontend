import React, { useState } from "react";
import { Alert, Text, View } from "react-native";
import { api, niceDateTime, niceTime, useLoad } from "./api";
import { Card, Title, Sub, Section, Button, Input, Dropdown, CheckRow, styles } from "./ui";

// Arrival times, late classes and the fee choice that follows them.

export const INCIDENT_TYPES = { Absent: "Did not come", Late: "Came late", LeftEarly: "Left early" };
export const INCIDENT_STATUSES = {
  Reported: "Waiting for the tutor", Disputed: "Disputed, Admin decides", Verified: "Confirmed", Dismissed: "Dismissed",
};

// "Rs 1,050" without depending on the device locale.
export const rupees = value => `Rs ${Math.round(Number(value) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
const clock = value => (value ? niceTime(String(value).slice(11, 16)) : "");

export const needsSatisfaction = item => Number(item?.missingMinutes) > 0 || !!item?.timeInQuestion;

// Asks, asks again, then runs: these choices cannot be taken back.
const confirmed = (title, message, action) =>
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: "Confirm", onPress: action },
  ]);

export const TimingLine = ({ record }) => (
  <>
    {record?.arrivedAt ? (
      <Sub>Tutor arrived {clock(record.arrivedAt)}{record.endedAt ? `, ended ${clock(record.endedAt)}` : ""}</Sub>
    ) : null}
    {record?.missingMinutes > 0 ? <Sub>{record.missingMinutes} minute(s) of the class were missed.</Sub> : null}
    {record?.timeInQuestion ? <Sub>The length of this class is still being checked.</Sub> : null}
  </>
);

// Asked before a late class is accepted.
export const SatisfiedQuestion = ({ value, onChange }) => (
  <View style={styles.field}>
    <Text style={styles.fieldLabel}>Were you satisfied with the class?</Text>
    <CheckRow multi={false} label="Yes" checked={value === true} onPress={() => onChange(true)}
      note="Whoever pays then chooses Full Pay or Fee Adjustment." />
    <CheckRow multi={false} label="No" checked={value === false} onPress={() => onChange(false)}
      note="Only the time actually taught is charged. You can also send feedback or a complaint." />
  </View>
);

const FeeChoiceCard = ({ item, busy, onChoose }) => {
  const settled = item.choice
    ? `${item.choice === "Full" ? "Full Pay" : "Fee Adjustment"}: ${rupees(item.payableAmount)}`
      + (item.settledBy === "Payer" ? "" : " (applied automatically)")
    : null;
  const waiting = item.timeInQuestion
    ? "The length of this class is still being checked."
    : !item.dueBy
      ? "Waiting for the attendance to be confirmed."
      : item.parentPays ? "Your parent chooses how this class is paid." : "Waiting for a decision.";
  const choose = (choice, label, amount) =>
    confirmed(`${label}?`, `You will pay ${rupees(amount)} for this class. This cannot be changed.`,
      () => onChoose(item, choice));

  return (
    <Card>
      <Title>{item.tutorName} was late</Title>
      <Sub>{item.studentName} · {niceDateTime(item.classDate, item.startTime)}</Sub>
      <Sub>Taught {item.taughtMinutes} of {item.scheduledMinutes} minutes ({item.missingMinutes} missed)</Sub>
      <Sub>Original fee: {rupees(item.fullAmount)}</Sub>
      <Sub>Adjustment: - {rupees(item.deduction)}</Sub>
      <Sub>Adjusted fee: {rupees(item.adjustedAmount)}</Sub>
      {settled ? <Section>{settled}</Section> : item.canChoose ? (
        <>
          <Sub>Choose by {String(item.dueBy).slice(0, 10)}, or the adjusted fee applies.</Sub>
          <Button title={`Full Pay ${rupees(item.fullAmount)}`} outline busy={busy}
            onPress={() => choose("Full", "Full Pay", item.fullAmount)} />
          <Button title={`Fee Adjustment ${rupees(item.adjustedAmount)}`} busy={busy}
            onPress={() => choose("Adjustment", "Fee Adjustment", item.adjustedAmount)} />
        </>
      ) : <Sub>{waiting}</Sub>}
    </Card>
  );
};

// Late classes of the student, or of the parent's children. Shows nothing when there are none.
export const FeeChoices = ({ showSettled = false, refreshKey = 0, onChanged }) => {
  const state = useLoad(() => api("TutorPerformance/fee-choices"), [refreshKey]);
  const [busyId, setBusyId] = useState(null);

  const choose = async (item, choice) => {
    setBusyId(item.choiceId);
    try {
      const result = await api(`TutorPerformance/fee-choices/${item.choiceId}`, "PUT", { choice });
      Alert.alert("Saved", result.message);
      await onChanged?.();
    } catch (e) {
      Alert.alert("Not saved", e.message);
    } finally {
      setBusyId(null);
      await state.reload();
    }
  };

  const items = (Array.isArray(state.data) ? state.data : []).filter(i => showSettled || !i.choice);
  if (items.length === 0) return null;
  return (
    <>
      <Section>Late class fees</Section>
      {items.map(item => (
        <FeeChoiceCard key={item.choiceId} item={item} busy={busyId === item.choiceId} onChoose={choose} />
      ))}
    </>
  );
};

// Student: "my tutor did not come" or "came late", for classes of the last few days.
export const ReportTutor = () => {
  const state = useLoad(() => api("TutorPerformance/student/reportable"), []);
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState(null);
  const [type, setType] = useState(null);
  const [minutes, setMinutes] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const classes = Array.isArray(state.data) ? state.data : [];
  if (classes.length === 0) return null;
  const key = c => `${c.tutorId}|${c.classDate}|${c.startTime}`;

  const send = async () => {
    const item = classes.find(c => key(c) === chosen);
    setBusy(true);
    try {
      const result = await api("TutorPerformance/student/reports", "POST", {
        tutorId: item.tutorId, classDate: item.classDate, startTime: item.startTime, type,
        minutes: type === "Late" ? Number(minutes) : null, note: note.trim(),
      });
      Alert.alert("Report sent", result.message);
      setOpen(false);
      setChosen(null);
      setType(null);
      setMinutes("");
      setNote("");
      await state.reload();
    } catch (e) {
      Alert.alert("Not sent", e.message);
    } finally {
      setBusy(false);
    }
  };
  const submit = () => {
    if (!chosen || !type) return Alert.alert("Missing details", "Select the class and what happened.");
    if (type === "Late" && !(Number(minutes) > 0)) return Alert.alert("Missing details", "Enter the minutes late.");
    confirmed("Send this report?", "Your tutor can accept or dispute it.", send);
  };

  return (
    <Card>
      <Title>Tutor did not come or was late?</Title>
      {!open ? <Button title="Report a class" outline onPress={() => setOpen(true)} /> : (
        <>
          <Dropdown label="Class" placeholder="Select the class" selected={[chosen]}
            options={classes.map(c => ({
              value: key(c), label: `${c.courseTitle} · ${niceDateTime(c.classDate, c.startTime)}`, note: c.tutorName,
            }))}
            onChange={([value]) => setChosen(value)} />
          <CheckRow multi={false} label="Tutor did not come" checked={type === "Absent"} onPress={() => setType("Absent")} />
          <CheckRow multi={false} label="Tutor came late" checked={type === "Late"} onPress={() => setType("Late")} />
          {type === "Late" ? (
            <Input label="Minutes late" value={minutes} onChangeText={setMinutes} keyboardType="number-pad" />
          ) : null}
          <Input label="Note (optional)" value={note} onChangeText={setNote} multiline maxLength={500} />
          <Button title="Send report" busy={busy} onPress={submit} />
          <Button title="Close" outline disabled={busy} onPress={() => setOpen(false)} />
        </>
      )}
    </Card>
  );
};

// Tutor: arrive and end buttons for today's classes, group and make-up classes included.
export const ClassTiming = () => {
  const state = useLoad(() => api("TutorPerformance/tutor/today"), []);
  const [busyKey, setBusyKey] = useState(null);

  const tap = async (item, action) => {
    setBusyKey(item.startTime);
    try {
      const result = await api(`TutorPerformance/tutor/${action}`, "POST", { startTime: item.startTime });
      Alert.alert("Saved", result.message);
    } catch (e) {
      Alert.alert("Not saved", e.message);
    } finally {
      setBusyKey(null);
      await state.reload();
    }
  };

  if (state.error) return <Sub>Arrival buttons could not load: {state.error}</Sub>;
  const sessions = Array.isArray(state.data) ? state.data : [];
  if (sessions.length === 0) return null;
  return (
    <>
      <Section>Class timing</Section>
      {sessions.map(item => (
        <Card key={item.startTime}>
          <Title>{item.courseTitle}</Title>
          <Sub>{niceTime(item.startTime)} – {niceTime(item.endTime)} · {(item.students || []).join(", ")}</Sub>
          {item.arrivedAt ? (
            <Sub>Arrived {clock(item.arrivedAt)}{item.endedAt ? `, ended ${clock(item.endedAt)}` : ""}</Sub>
          ) : null}
          {item.canArrive ? (
            <Button title="I have arrived" busy={busyKey === item.startTime} onPress={() => tap(item, "arrive")} />
          ) : null}
          {item.canEnd ? (
            <Button title="End class" outline busy={busyKey === item.startTime}
              onPress={() => confirmed("End this class?", "The time now is saved as the end of the class.",
                () => tap(item, "end"))} />
          ) : null}
        </Card>
      ))}
    </>
  );
};

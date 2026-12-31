import React, { useState } from "react";
import { Alert } from "react-native";
import { api, niceDate, niceDateTime, useLoad } from "../Attendance/api";
import { Screen, Card, Title, Sub, Section, Empty, Button, Input } from "../Attendance/ui";
import { INCIDENT_STATUSES, INCIDENT_TYPES } from "../Attendance/Punctuality";

// The tutor's own warnings, and the late or missed classes they can accept or dispute.
const Incident = ({ item, onSaved }) => {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const reply = async accept => {
    setBusy(true);
    try {
      const result = await api(`TutorPerformance/tutor/incidents/${item.incidentId}/reply`, "PUT",
        { accept, note: note.trim() });
      Alert.alert("Saved", result.message);
      await onSaved();
    } catch (e) {
      Alert.alert("Not saved", e.message);
    } finally {
      setBusy(false);
    }
  };
  const accept = () =>
    Alert.alert("Accept this?", "It is then recorded as confirmed.", [
      { text: "Cancel", style: "cancel" },
      { text: "Accept", onPress: () => reply(true) },
    ]);

  return (
    <Card>
      <Title>{INCIDENT_TYPES[item.incidentType]}{item.incidentType === "Absent" ? "" : ` · ${item.minutes} min`}</Title>
      <Sub>{niceDateTime(item.classDate, item.startTime, item.endTime)}</Sub>
      <Sub>{INCIDENT_STATUSES[item.status]}</Sub>
      {item.reportNote ? <Sub>Student: {item.reportNote}</Sub> : null}
      {item.tutorReply ? <Sub>Your reply: {item.tutorReply}</Sub> : null}
      {item.canReply ? (
        <>
          <Input label="Reply (needed to dispute)" value={note} onChangeText={setNote} multiline maxLength={500} />
          <Button title="Accept" busy={busy} onPress={accept} />
          <Button title="Dispute" outline danger disabled={busy} onPress={() => reply(false)} />
        </>
      ) : null}
    </Card>
  );
};

export default function TutorRecord({ navigation }) {
  const state = useLoad(() => api("TutorPerformance/tutor/my-record"), []);
  return (
    <Screen navigation={navigation} title="Punctuality & Warnings" state={state}>
      {data => (
        <>
          <Section>Warnings</Section>
          {data.warnings.length === 0 ? <Empty>No warnings.</Empty> : data.warnings.map(w => (
            <Card key={w.warningId}>
              <Title>{w.category}</Title>
              <Sub>{w.reason}</Sub>
              <Sub>
                {niceDate(w.createdAt)} · {w.status}
                {w.status === "Open" && w.monitoringUntil ? ` · improve by ${niceDate(w.monitoringUntil)}` : ""}
              </Sub>
            </Card>
          ))}
          <Section>Late and missed classes</Section>
          {data.incidents.length === 0 ? <Empty>Nothing recorded.</Empty> : data.incidents.map(i => (
            <Incident key={i.incidentId} item={i} onSaved={state.reload} />
          ))}
        </>
      )}
    </Screen>
  );
}

// Study requests for one topic, shown apart from course requests.
import React, { useState } from "react";
import { Alert, View } from "react-native";

import { api, niceDate, useLoad } from "../screens/Attendance/api";
import { Button, Card, Input, Section, Sub, Title } from "../screens/Attendance/ui";
import { complete, rupees, SessionPicker } from "./TopicStudyBooking";

function TopicRequest({ request: r, reload }) {
  const [mode, setMode] = useState(null); // "reject" or "suggest"
  const [text, setText] = useState("");
  const [slots, setSlots] = useState([]);
  const [busy, setBusy] = useState(false);

  const answer = async (path, body) => {
    setBusy(true);
    try {
      const result = await api(`Tutor/topic-study/${r.topicRequestId}/${path}`, "PUT", body);
      setMode(null);
      Alert.alert("Topic request", result.message);
    } catch (e) {
      Alert.alert("Not done", e.message);
    } finally {
      setBusy(false);
      reload();
    }
  };

  const busyTimes = r.sessions.some(s => s.problem);

  return (
    <Card>
      <Sub>TOPIC STUDY REQUEST{r.status === "Suggested" ? " · waiting for the student" : ""}</Sub>
      <Title>{r.topicName}</Title>
      {r.isSpecial ? <Sub>Special topic added by the student</Sub> : null}
      <Sub>{r.courseName} · {r.level}</Sub>
      {r.problem ? <Sub>Problem: {r.problem}</Sub> : null}
      <Sub>Student: {r.studentName}</Sub>
      <Sub>{[r.studentPhone, r.studentEmail].filter(Boolean).join(" · ")}</Sub>
      <Sub>
        {r.teachingMode}
        {r.distanceKm != null ? ` · student ${r.distanceKm} km away` : ""}
        {Number(r.feeMultiplier) > 1 ? ` · outside your radius (${r.feeMultiplier}× fee)` : ""}
      </Sub>
      <Sub>{r.sessionCount} session(s) × 1 hour = {r.totalHours} hour(s)</Sub>
      {r.sessions.map((s, i) => (
        <View key={i}>
          <Sub>{niceDate(s.date)}, {s.time}{s.room ? ` · ${s.room}` : ""}</Sub>
          {s.problem ? <Sub>Not available: {s.problem}</Sub> : null}
        </View>
      ))}
      <Sub>Estimated fee {rupees(r.estimatedFee)}</Sub>

      {r.status === "Pending" && mode === null ? (
        <View>
          <Button title="Accept" busy={busy} disabled={busyTimes} onPress={() => answer("accept")} />
          <Button title="Suggest other times" outline onPress={() => { setMode("suggest"); setText(""); setSlots([]); }} />
        </View>
      ) : null}
      {mode === "suggest" ? (
        <View>
          <SessionPicker
            count={r.sessionCount}
            loadSlots={date => api(`Tutor/topic-study/${r.topicRequestId}/slots?date=${date}`)}
            value={slots}
            onChange={setSlots}
          />
          <Input label="Note to the student (optional)" value={text} onChangeText={setText} maxLength={500} />
          <Button title="Send these times" busy={busy} disabled={!complete(slots, r.sessionCount)}
            onPress={() => answer("suggest", { slots, note: text })} />
          <Button title="Back" outline onPress={() => setMode(null)} />
        </View>
      ) : null}
      {mode === "reject" ? (
        <View>
          <Input label="Why are you rejecting it?" value={text} onChangeText={setText} maxLength={500} />
          <Button title="Confirm rejection" danger busy={busy} disabled={!text.trim()}
            onPress={() => answer("reject", { reason: text.trim() })} />
          <Button title="Back" outline onPress={() => setMode(null)} />
        </View>
      ) : null}
      {mode === null ? (
        <Button title="Reject" outline danger onPress={() => { setMode("reject"); setText(""); }} />
      ) : null}
    </Card>
  );
}

export default function TutorTopicRequests() {
  const state = useLoad(() => api("Tutor/topic-study"), []);
  if (state.error && !state.data) return <Sub>Topic requests could not be loaded: {state.error}</Sub>;
  if (!state.data?.length) return null;
  return (
    <View>
      <Section>Topic requests</Section>
      {state.data.map(r => <TopicRequest key={r.topicRequestId} request={r} reload={state.reload} />)}
    </View>
  );
}

// Reschedule and preschedule requests, for students and tutors.
import React, { useState } from "react";
import { Alert, View } from "react-native";
import { Screen, Card, Title, Sub, Empty, Button, Tabs, Badge } from "../Attendance/ui";
import { api, useLoad, niceDate } from "../Attendance/api";

const TABS = ["Pending", "Accepted", "Rejected", "Expired"];
const BADGE = { Accepted: "Present", Rejected: "Absent", Pending: "Late", Expired: "Excused" };
const ENDPOINTS = {
  Student: {
    accept: r => `Student/accept-${r.type.toLowerCase()}/${r.requestId}`,
    reject: r => `Student/reject-request/${r.requestId}`,
    method: "POST",
  },
  Tutor: {
    accept: r => `Tutor/accept-re-and-pre-schedule-request/${r.requestId}`,
    reject: r => `Tutor/reject-re-and-pre-schedule-request/${r.requestId}`,
    method: "PUT",
  },
};
const slot = (date, time) => (date ? `${niceDate(date)}, ${time || ""}` : "Not available");

export default function ScheduleRequests({ navigation, route }) {
  const role = route.params?.role === "Tutor" ? "Tutor" : "Student";
  const [tab, setTab] = useState("Pending");
  const [busyId, setBusyId] = useState(null);
  const state = useLoad(() => api(`${role}/schedule-requests`), [role]);

  const answer = (request, action) => {
    const word = action === "accept" ? "Accept" : "Reject";
    Alert.alert(`${word} request`, `${request.course}: ${slot(request.proposedDate, request.proposedTime)}`, [
      { text: "Cancel", style: "cancel" },
      {
        text: word,
        onPress: async () => {
          setBusyId(request.requestId);
          try {
            const endpoints = ENDPOINTS[role];
            const result = await api(endpoints[action](request), endpoints.method);
            Alert.alert(word, result.message);
          } catch (e) {
            Alert.alert("Error", e.message);
          }
          setBusyId(null);
          await state.reload();
        },
      },
    ]);
  };

  return (
    <Screen navigation={navigation} title="Schedule Requests" state={state}>
      {data => {
        const shown = data.requests.filter(r => r.status === tab);
        return (
          <>
            <Tabs options={TABS} value={tab} onChange={setTab} />
            {shown.length === 0 ? <Empty>No {tab.toLowerCase()} requests.</Empty> : shown.map(r => (
              <Card key={r.requestId}>
                <Title>{r.course} · {r.type}</Title>
                <Badge status={BADGE[r.status]} label={r.status} />
                <Sub>{role === "Student" ? "Tutor" : r.isGroup ? "Group" : "Student"}: {r.otherName}</Sub>
                {r.initiatedBy ? <Sub>Requested by: {r.initiatedBy === role ? `You (${role})` : r.initiatedBy}</Sub> : null}
                <Sub>Original: {slot(r.originalDate, r.originalTime)}</Sub>
                <Sub>Proposed: {slot(r.proposedDate, r.proposedTime)}</Sub>
                {r.roomName ? <Sub>LT Room: {r.roomName}</Sub> : null}
                {r.canRespond ? (
                  <View>
                    <Button title="Accept" busy={busyId === r.requestId} disabled={busyId !== null}
                      onPress={() => answer(r, "accept")} />
                    <Button title="Reject" outline danger disabled={busyId !== null} onPress={() => answer(r, "reject")} />
                  </View>
                ) : r.status === "Pending" ? (
                  <Sub>{r.waitingForOthers ? "Waiting for the others to accept." : "Waiting for the other side."}</Sub>
                ) : null}
              </Card>
            ))}
          </>
        );
      }}
    </Screen>
  );
}

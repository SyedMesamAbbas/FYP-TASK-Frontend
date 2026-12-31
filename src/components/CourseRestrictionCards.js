// Restricted courses on the tutor's home and, for affected students, the stay-or-replace choice.
// Show nothing when there is nothing to say or it cannot be loaded, so the screen always works.
import React, { useState } from "react";
import { Alert } from "react-native";
import { Button, Card, Input, Sub, Title } from "../screens/Attendance/ui";
import { api, niceDate, toDate, useLoad } from "../screens/Attendance/api";

export const untilText = endAt =>
  (endAt ? `until ${niceDate(toDate(new Date(endAt)))}` : "until the Admin restores it");

const TutorRestriction = ({ item, onSent }) => {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const waiting = item.requestStatus === "Pending";

  const send = async () => {
    if (!message.trim()) return Alert.alert("Message needed", "Tell the Admin why the course should be restored.");
    setBusy(true);
    try {
      const result = await api(`Tutor/restrictions/${item.restrictionId}/restoration-request`, "POST",
        { message: message.trim() });
      Alert.alert("Course restoration", result.message);
      setMessage("");
      onSent();
    } catch (e) {
      Alert.alert("Not sent", e.message);
    }
    setBusy(false);
  };

  return (
    <Card>
      <Title>{item.courseName} is restricted</Title>
      <Sub>{item.type === "Automatic" ? "Restricted automatically" : "Restricted by the Admin"} {untilText(item.endAt)}.</Sub>
      <Sub>Reason: {item.reason}</Sub>
      <Sub>No new bookings for this course. Your other courses and existing classes continue.</Sub>
      {item.requestReply ? <Sub>Admin: {item.requestReply}</Sub> : null}
      {waiting ? <Sub>Your restoration request is waiting for the Admin.</Sub> : (
        <>
          <Input label={item.requestStatus === "MoreInfo" ? "Your answer" : "Request course restoration"}
            value={message} onChangeText={setMessage} multiline maxLength={1000}
            placeholder="Explain what has changed" />
          <Button title="Send to Admin" outline busy={busy} onPress={send} />
        </>
      )}
    </Card>
  );
};

export const TutorRestrictionCards = () => {
  const { data, reload } = useLoad(() => api("Tutor/restrictions"), []);
  if (!Array.isArray(data)) return null;
  return data.map(item => <TutorRestriction key={item.restrictionId} item={item} onSent={reload} />);
};

export const StudentRestrictionCards = ({ navigation }) => {
  const { data, reload } = useLoad(() => api("Student/course-restrictions"), []);
  if (!Array.isArray(data)) return null;

  const stay = item => Alert.alert("Stay with the same tutor?",
    `Your existing ${item.courseName} classes continue. New bookings with ${item.tutorName} for this course are blocked.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Stay",
        onPress: async () => {
          try {
            const result = await api(`Student/course-restrictions/${item.restrictionId}/stay`, "POST");
            Alert.alert("Saved", result.message);
            reload();
          } catch (e) {
            Alert.alert("Not saved", e.message);
          }
        },
      },
    ]);

  return data.map(item => (
    <Card key={item.restrictionId}>
      <Title>{item.tutorName}'s {item.courseName} is restricted</Title>
      <Sub>
        Because of {item.cause}, {item.courseName} of {item.tutorName} is blocked for new bookings.
        Do you want to replace your tutor or stay with the same tutor?
      </Sub>
      <Button title="Stay with same tutor" outline onPress={() => stay(item)} />
      <Button title="Replace tutor" onPress={() => navigation.navigate("RequestTutorReplacement", {
        preselectedTutorId: item.tutorId,
        preselectedCourseId: item.courseId,
        preselectedTutorName: item.tutorName,
        preselectedCourseName: item.courseName,
      })} />
    </Card>
  ));
};

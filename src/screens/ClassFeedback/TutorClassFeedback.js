// The tutor's ended classes: give feedback, or open the one already saved.
import React from "react";
import { Badge, Button, Card, Empty, Screen, Sub, Title } from "../Attendance/ui";
import { api, useLoad } from "../Attendance/api";
import { classWhen } from "./feedbackParts";

export default function TutorClassFeedback({ navigation, route }) {
  const studentId = route.params?.studentId;
  const state = useLoad(
    () => api(`class-feedback/tutor/classes${studentId ? `?studentId=${studentId}` : ""}`),
    [studentId],
  );

  const open = item =>
    item.feedbackId
      ? navigation.navigate("ClassFeedbackDetail", { feedbackId: item.feedbackId })
      : navigation.navigate("ClassFeedbackForm", {
        requestId: item.requestId, studyGroupId: item.studyGroupId, studentId: item.studentId,
      });

  return (
    <Screen navigation={navigation} title="Class Feedback" state={state}>
      {items => (
        <>
          {studentId ? (
            <Button title="View feedback history" outline
              onPress={() => navigation.navigate("ClassFeedbackHistory", { role: "tutor", studentId })} />
          ) : null}
          <Sub>Feedback is optional. It can be given once a class has ended.</Sub>
          {!items.length ? <Empty>No ended classes yet.</Empty> : null}
          {items.map(item => (
            <Card key={`${item.requestId}-${item.studyGroupId}-${item.studentId}`}
              onPress={item.blockedReason ? undefined : () => open(item)}>
              <Title>{item.studentName}</Title>
              <Sub>{item.courseTitle}{item.groupName ? ` · ${item.groupName}` : ""}</Sub>
              <Sub>{classWhen(item)}</Sub>
              {item.blockedReason ? <Sub>{item.blockedReason}</Sub> : (
                <Badge status={item.feedbackId ? "Completed" : "Scheduled"}
                  label={item.feedbackId ? "Feedback saved" : "Give feedback"} />
              )}
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}

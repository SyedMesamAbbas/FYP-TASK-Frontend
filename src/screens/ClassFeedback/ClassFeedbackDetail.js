// One feedback record. canEdit is true only for its tutor within the editing days.
import React from "react";
import { Button, Card, Screen, Section, Sub, Title } from "../Attendance/ui";
import { api, niceDate, useLoad } from "../Attendance/api";
import { classWhen, Level } from "./feedbackParts";

export default function ClassFeedbackDetail({ navigation, route }) {
  const { feedbackId } = route.params;
  const state = useLoad(() => api(`class-feedback/${feedbackId}`), [feedbackId]);
  return (
    <Screen navigation={navigation} title="Class Feedback" state={state}>
      {({ feedback: f, canEdit }) => (
        <>
          <Card>
            <Title>{f.courseTitle}{f.topicName ? ` · ${f.topicName}` : ""}</Title>
            <Sub>Student: {f.studentName}</Sub>
            <Sub>Tutor: {f.tutorName}</Sub>
            <Sub>Class: {classWhen(f)}</Sub>
            <Sub>
              Feedback given: {niceDate(f.createdAt)}
              {f.updatedAt !== f.createdAt ? ` · updated ${niceDate(f.updatedAt)}` : ""}
            </Sub>
          </Card>
          <Card>
            <Level label="Understanding" value={f.understanding} />
            <Level label="Homework" value={f.homework} comment={f.homeworkComment} />
            <Level label="Participation" value={f.participation} comment={f.participationComment} />
          </Card>
          <Section>Weak areas</Section>
          <Card>
            {!f.weakAreas.length ? <Sub>None identified.</Sub> : null}
            {f.weakAreas.map(w => (
              <React.Fragment key={w.topicId}>
                <Title>{w.topicName}</Title>
                <Sub>{w.note}</Sub>
              </React.Fragment>
            ))}
          </Card>
          <Section>Improvement suggestions</Section>
          <Card><Sub>{f.suggestions || "No suggestions written."}</Sub></Card>
          {canEdit ? (
            <Button title="Edit feedback" onPress={() => navigation.navigate("ClassFeedbackForm", { feedbackId })} />
          ) : null}
        </>
      )}
    </Screen>
  );
}

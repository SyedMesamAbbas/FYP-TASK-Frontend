import React from "react";
import { Button, Card, Empty, Screen, Section, Sub, Title } from "../Attendance/ui";
import { api, useLoad } from "../Attendance/api";
import { dayTime } from "../Assessment/academicApi";
import { ObjectiveRow, StatusBadge, when, who } from "./lessonParts";

// One lesson for its tutor or its student. The server sends canEdit and canSaveProgress
// as true only to the tutor of the class, so students can only read.
export default function LessonDetail({ navigation, route }) {
  const { lessonId } = route.params;
  const state = useLoad(() => api(`lesson-plans/${lessonId}`), [lessonId]);
  return (
    <Screen navigation={navigation} title="Lesson" state={state}>
      {({ lesson, progressHistory }) => (
        <>
          <Card>
            <Title>{lesson.title}</Title>
            <Sub>{lesson.courseTitle} · {lesson.topicName}</Sub>
            <Sub>{who(lesson)}</Sub>
            <Sub>Tutor: {lesson.tutorName}</Sub>
            <Sub>{when(lesson)}</Sub>
            <Sub>Planned duration: {lesson.plannedMinutes} min</Sub>
            {lesson.actualMinutes == null ? null : <Sub>Actual duration: {lesson.actualMinutes} min</Sub>}
            {lesson.fullyCovered == null ? null : <Sub>Fully covered: {lesson.fullyCovered ? "Yes" : "No"}</Sub>}
            <StatusBadge status={lesson.status} />
          </Card>
          {lesson.description ? <Card><Title>Instructions</Title><Sub>{lesson.description}</Sub></Card> : null}
          {lesson.remarks ? <Card><Title>Tutor remarks</Title><Sub>{lesson.remarks}</Sub></Card> : null}
          <Section>Learning objectives</Section>
          <Card>
            {!lesson.objectives.length ? <Empty>No objectives.</Empty> : null}
            {lesson.objectives.map(o => <ObjectiveRow key={o.objectiveId} objective={o} />)}
          </Card>
          {lesson.canEdit ? (
            <Button title="Edit lesson plan" onPress={() => navigation.navigate("LessonPlanForm",
              { requestId: lesson.requestId, studyGroupId: lesson.studyGroupId })} />
          ) : null}
          {lesson.canSaveProgress ? (
            <Button title={lesson.progressUpdatedAt ? "Update progress" : "Save lesson progress"}
              onPress={() => navigation.navigate("LessonProgressForm", { lessonId })} />
          ) : null}
          <Section>Progress history</Section>
          {!progressHistory.length ? <Empty>No progress saved yet.</Empty> : null}
          {progressHistory.map(h => (
            <Card key={h.logId}>
              {h.objective ? <Title>{h.objective}</Title> : null}
              <Sub>{h.note || (h.oldStatus ? `${h.oldStatus} → ${h.newStatus}` : h.newStatus)}</Sub>
              <Sub>{dayTime(h.changedAt)}</Sub>
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}

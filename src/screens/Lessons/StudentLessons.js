import React, { useState } from "react";
import { Card, Empty, Screen, Section, Sub, Tabs } from "../Attendance/ui";
import { api, niceDate, useLoad } from "../Attendance/api";
import { LessonCard, ObjectiveRow, SubjectCard, WaitingCard } from "./lessonParts";

// View only: students cannot change a lesson plan.
export default function StudentLessons({ navigation }) {
  const [tab, setTab] = useState("Upcoming");
  const state = useLoad(() => api("lesson-plans/student"), []);
  const open = l => navigation.navigate("LessonDetail", { lessonId: l.lessonId });
  return (
    <Screen navigation={navigation} title="My Lessons" state={state}>
      {data => (
        <>
          <Tabs options={["Upcoming", "Objectives", "History", "Progress"]} value={tab} onChange={setTab} />
          {tab === "Upcoming" ? (
            <>
              {!data.upcoming.length ? <Empty>Your tutor has not planned a coming lesson yet.</Empty> : null}
              {data.upcoming.map(l => <LessonCard key={l.lessonId} lesson={l} forStudent showObjectives onPress={() => open(l)} />)}
            </>
          ) : null}
          {tab === "Objectives" ? (
            <>
              <Section>Pending</Section>
              {!data.pending.length ? <Empty>No objectives are waiting for a new lesson.</Empty> : null}
              {data.pending.map(p => <WaitingCard key={p.objective.objectiveId} item={p} forStudent />)}
              <Section>Completed</Section>
              {!data.completed.length ? <Empty>No completed objectives yet.</Empty> : null}
              {data.completed.map(c => (
                <Card key={c.objective.objectiveId}>
                  <Sub>{c.courseTitle} · {c.objective.topicName} · {niceDate(c.objective.completedIn)}</Sub>
                  <ObjectiveRow objective={c.objective} />
                </Card>
              ))}
            </>
          ) : null}
          {tab === "History" ? (
            <>
              {!data.history.length ? <Empty>No past lessons yet.</Empty> : null}
              {data.history.map(l => <LessonCard key={l.lessonId} lesson={l} forStudent onPress={() => open(l)} />)}
            </>
          ) : null}
          {tab === "Progress" ? (
            <>
              {!data.subjects.length ? <Empty>Progress appears after your first lesson plan.</Empty> : null}
              {data.subjects.map(s => <SubjectCard key={s.key} subject={s} forStudent />)}
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
}

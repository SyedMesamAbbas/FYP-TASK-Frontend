import React, { useState } from "react";
import { Button, Card, Dropdown, Empty, Screen, Section, Sub, Tabs, Title } from "../Attendance/ui";
import { api, niceDate, useLoad } from "../Attendance/api";
import { LessonCard, ObjectiveRow, SubjectCard, WaitingCard, when, who } from "./lessonParts";

const ClassCard = ({ item, navigation }) => {
  if (item.lesson)
    return <LessonCard lesson={item.lesson} onPress={() => navigation.navigate("LessonDetail", { lessonId: item.lesson.lessonId })} />;
  return (
    <Card>
      <Title>{item.courseTitle}</Title>
      <Sub>{who(item)}</Sub>
      <Sub>{when(item)}</Sub>
      <Sub>No lesson plan{item.waitingObjectives ? ` · ${item.waitingObjectives} earlier objective(s) will be added` : ""}</Sub>
      {item.canPlan ? (
        <Button title="Create lesson plan" onPress={() => navigation.navigate("LessonPlanForm",
          { requestId: item.requestId, studyGroupId: item.studyGroupId })} />
      ) : <Sub>The class has started, so a plan can no longer be added.</Sub>}
    </Card>
  );
};

const History = ({ navigation }) => {
  const [filter, setFilter] = useState({ person: "", course: "" });
  const [kind, id] = filter.person.split(":");
  const query = [kind && `${kind}=${id}`, filter.course && `courseId=${filter.course}`].filter(Boolean).join("&");
  const { data, error, loading, reload } = useLoad(() => api(`lesson-plans/tutor/history${query ? `?${query}` : ""}`), [query]);
  if (!data) return error
    ? <Card><Sub>{error}</Sub><Button title="Try again" outline onPress={reload} /></Card>
    : <Empty>{loading ? "Loading..." : "No lessons yet."}</Empty>;
  return (
    <>
      <Dropdown label="Student or group" selected={[filter.person]} onChange={v => setFilter(f => ({ ...f, person: v[0] }))}
        options={[{ value: "", label: "All" },
          ...data.students.map(s => ({ value: `studentId:${s.id}`, label: s.name })),
          ...data.groups.map(g => ({ value: `studyGroupId:${g.id}`, label: `Group: ${g.name}` }))]} />
      <Dropdown label="Subject" selected={[filter.course]} onChange={v => setFilter(f => ({ ...f, course: v[0] }))}
        options={[{ value: "", label: "All" }, ...data.courses.map(c => ({ value: c.id, label: c.name }))]} />
      {error ? <Sub>{error}</Sub> : null}
      {!data.lessons.length ? <Empty>No lessons found.</Empty> : null}
      {data.lessons.map(l => (
        <LessonCard key={l.lessonId} lesson={l} onPress={() => navigation.navigate("LessonDetail", { lessonId: l.lessonId })} />
      ))}
    </>
  );
};

export default function TutorLessons({ navigation }) {
  const [tab, setTab] = useState("Lessons");
  const state = useLoad(() => api("lesson-plans/tutor"), []);
  const open = lesson => navigation.navigate("LessonDetail", { lessonId: lesson.lessonId });
  const group = (title, lessons, empty) => (
    <>
      <Section>{title}</Section>
      {!lessons.length ? <Empty>{empty}</Empty> : null}
      {lessons.map(l => <LessonCard key={l.lessonId} lesson={l} onPress={() => open(l)} />)}
    </>
  );
  return (
    <Screen navigation={navigation} title="Lesson Planning" state={state}>
      {data => (
        <>
          <Tabs options={["Lessons", "Pending", "History", "Progress"]} value={tab} onChange={setTab} />
          {tab === "Lessons" ? (
            <>
              <Section>Today</Section>
              {!data.today.length ? <Empty>No classes today.</Empty> : null}
              {data.today.map(c => <ClassCard key={`${c.requestId}-${c.studyGroupId}`} item={c} navigation={navigation} />)}
              {data.waitingForProgress.length ? group("Waiting for progress", data.waitingForProgress) : null}
              <Section>Upcoming</Section>
              {!data.upcoming.length ? <Empty>No classes in the next 14 days.</Empty> : null}
              {data.upcoming.map(c => <ClassCard key={`${c.requestId}-${c.studyGroupId}`} item={c} navigation={navigation} />)}
              {group("Partially completed", data.partiallyCompleted, "No partially completed lessons.")}
              {group("Completed", data.completed, "No completed lessons yet.")}
            </>
          ) : null}
          {tab === "Pending" ? (
            <>
              <Section>Pending objectives</Section>
              {!data.pending.length ? <Empty>Nothing is waiting for a new lesson plan.</Empty> : null}
              {data.pending.map(p => <WaitingCard key={p.objective.objectiveId} item={p} />)}
              <Section>Carried forward to coming lessons</Section>
              {!data.carriedForward.length ? <Empty>No carried-forward objectives.</Empty> : null}
              {data.carriedForward.map(c => (
                <Card key={c.objective.objectiveId} onPress={() => open(c)}>
                  <Title>{c.lessonTitle}</Title>
                  <Sub>{who(c)} · {niceDate(c.classDate)}</Sub>
                  <ObjectiveRow objective={c.objective} />
                </Card>
              ))}
            </>
          ) : null}
          {tab === "History" ? <History navigation={navigation} /> : null}
          {tab === "Progress" ? (
            <>
              <Sub>A topic is covered when every objective planned for it is completed.</Sub>
              {!data.subjects.length ? <Empty>Progress appears after your first lesson plan.</Empty> : null}
              {data.subjects.map(s => <SubjectCard key={s.key} subject={s} />)}
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
}

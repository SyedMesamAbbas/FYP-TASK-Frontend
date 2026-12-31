// One subject, topic by topic: assignments and quizzes, study tasks, files and classes.
import React, { useState } from "react";

import { api, niceDate, useLoad } from "./Attendance/api";
import { Card, Dropdown, Empty, Screen, Section, Sub, Title } from "./Attendance/ui";

const mark = a =>
  !a.published ? "no result yet" : a.isAbsent ? "absent" : `${a.marks} of ${a.totalMarks}`;

const Items = ({ assessments = [], tasks = [], materials = [], classDates = [] }) => (
  <>
    {assessments.map(a => (
      <Sub key={`a${a.assessmentId}`}>• {a.type}: {a.title} ({niceDate(a.date)}), {mark(a)}</Sub>
    ))}
    {tasks.map(t => (
      <Sub key={`t${t.studyTaskId}`}>• {t.activity} task, {niceDate(t.date)}, {t.minutes} min: {t.status}</Sub>
    ))}
    {materials.map(m => (
      <Sub key={`m${m.materialId}`}>• File: {m.title} ({m.fileName})</Sub>
    ))}
    {classDates.length ? <Sub>• Classes: {classDates.map(niceDate).join(", ")}</Sub> : null}
  </>
);

const empty = t => !t.assessments?.length && !t.tasks?.length && !t.materials?.length && !t.classDates?.length;

export default function SubjectTopics({ navigation, route }) {
  const [courseId, setCourseId] = useState(route?.params?.courseId || null);
  const [studentId, setStudentId] = useState(route?.params?.studentId || null);
  const courses = useLoad(() => api("SubjectTopics/courses"), []);
  const course = courses.data?.find(c => c.courseId === courseId);
  // Only a tutor's course list names students; a tutor picks one before anything is loaded.
  const forTutor = !!courses.data?.[0]?.students;
  const ready = course && (!forTutor || studentId);
  const subject = useLoad(
    () => (ready
      ? api(`SubjectTopics/${courseId}${forTutor ? `?studentId=${studentId}` : ""}`)
      : Promise.resolve(null)),
    [courseId, studentId, ready],
  );
  const general = subject.data?.general;

  return (
    <Screen navigation={navigation} title="Topics and Tasks" state={courses}>
      <Dropdown
        label="Subject"
        placeholder="Choose a subject"
        selected={courseId ? [courseId] : []}
        options={(courses.data || []).map(c => ({ value: c.courseId, label: c.courseName }))}
        onChange={ids => { setCourseId(ids[0]); setStudentId(null); }}
      />
      {forTutor && course ? (
        <Dropdown
          label="Student"
          placeholder="Choose a student"
          selected={studentId ? [studentId] : []}
          options={course.students.map(s => ({ value: s.studentId, label: s.name }))}
          onChange={ids => setStudentId(ids[0])}
          searchable
        />
      ) : null}
      {subject.error ? <Sub>{subject.error}</Sub> : null}
      {subject.loading && ready ? <Sub>Loading...</Sub> : null}
      {ready && subject.data ? (
        <>
          {subject.data.topics.length === 0 ? <Empty>This subject has no topics yet.</Empty> : null}
          {subject.data.topics.map(t => (
            <Card key={t.topicId}>
              <Title>{t.topicName}</Title>
              {t.isSpecial ? <Sub>Special topic</Sub> : null}
              {t.description ? <Sub>{t.description}</Sub> : null}
              {empty(t) ? <Sub>Nothing for this topic yet.</Sub> : <Items {...t} />}
            </Card>
          ))}
          {general && !empty(general) ? (
            <>
              <Section>Whole subject</Section>
              <Card><Items {...general} /></Card>
            </>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

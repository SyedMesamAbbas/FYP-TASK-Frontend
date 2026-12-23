// Tutor: topic-wise results and each student's progress.
import React, { useState } from "react";
import { Screen, Card, Title, Sub, Section, Empty, Dropdown } from "../Attendance/ui";
import { useLoad } from "../Attendance/api";
import { StatusBadge, PercentBars } from "./AssessmentUi";
import { api, percent } from "./academicApi";

export default function TutorProgress({ navigation }) {
  const [courseId, setCourseId] = useState(0);
  const state = useLoad(
    () => api(`academics/tutor/overview${courseId ? `?courseId=${courseId}` : ""}`),
    [courseId],
  );

  return (
    <Screen navigation={navigation} title="Progress Monitoring" state={state}>
      {data => (
        <>
          <Dropdown label="Subject" selected={[courseId]} onChange={v => setCourseId(v[0])}
            options={[{ value: 0, label: "All subjects" },
              ...data.courses.map(c => ({ value: c.courseId, label: c.courseTitle }))]} />
          <Section>Topic-wise performance (weakest first)</Section>
          {data.topics.length === 0
            ? <Empty>Publish results for assessments with topics to see this.</Empty>
            : <PercentBars values={data.topics.map(t => [`${t.topicName} · ${t.courseTitle}`, t.average])} />}
          {data.topics.map(t => (
            <Card key={t.topicId}>
              <Title>{t.topicName}</Title>
              <Sub>{t.assessments} assessment(s) · {t.completed ? "Covered in class" : "No class record"} · {t.weakStudents} weak student(s)</Sub>
              <StatusBadge label={t.status} />
              {t.needsRevision ? <StatusBadge label="Needs revision" /> : null}
            </Card>
          ))}
          <Section>Students</Section>
          {data.students.length === 0 ? <Empty>No enrolled students.</Empty> : null}
          {data.students.map(s => (
            <Card key={s.studentId} onPress={() => navigation.navigate("AcademicDashboard",
              { path: `academics/tutor/students/${s.studentId}`, title: s.name })}>
              <Title>{s.name}</Title>
              <Sub>Average {percent(s.average)} · {s.assessments} assessment(s)</Sub>
              {s.trend !== "NotEnoughData" ? <StatusBadge label={s.trend} /> : null}
              {s.isWeak ? <StatusBadge label="Weak" /> : null}
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}

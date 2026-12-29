// One student's academic progress. Used by student, tutor, parent and admin.
// route.params: { path: "academics/me" | ".../students/5" | ..., title }
import React, { useState } from "react";
import { Screen, Card, Title, Sub, Section, Empty, Button, Tabs, Dropdown } from "../Attendance/ui";
import { useLoad } from "../Attendance/api";
import PerformanceInsights from "../../components/PerformanceInsights";
import { StatusBadge, Metrics, PercentBars, PercentLine } from "./AssessmentUi";
import { api, ASSESSMENT_TYPES, day, dayTime, download, num, percent, trendText } from "./academicApi";

const ResultCard = ({ r }) => (
  <Card>
    <Title>{r.title}{r.isRetake ? " (retake)" : ""}</Title>
    <Sub>{r.courseTitle} · {ASSESSMENT_TYPES[r.type] || r.type} · {day(r.date)} · {r.tutorName}</Sub>
    <Sub>{r.isAbsent ? "Absent" : `${num(r.obtainedMarks)}/${num(r.totalMarks)} · ${percent(r.percentage)}`}</Sub>
    <StatusBadge label={r.isAbsent ? "Absent" : r.passed ? "Passed" : "Failed"} />
    {!r.counted ? <Sub>Kept in history; another attempt counts towards the average.</Sub> : null}
    {r.feedback ? <Sub>Feedback: {r.feedback}</Sub> : null}
  </Card>
);

const Overview = ({ report }) => {
  const s = report.summary;
  const marks = (p, m) => (s[p] == null ? "-" : `${percent(s[p])} (${s[m]})`);
  const weakSubjects = report.subjects.filter(x => x.isWeak);
  const weakTopics = report.topics.filter(x => x.status === "Weak");
  return (
    <>
      <Metrics items={[
        ["Overall percentage", percent(s.averagePercentage)], ["Total assessments", s.totalAssessments],
        ["Attempted", s.attempted], ["Absent", s.absent],
        ["Highest", marks("highestPercentage", "highestMarks")], ["Lowest", marks("lowestPercentage", "lowestMarks")],
        ["Passed", s.passed], ["Failed", s.failed],
        ["Pending assignments", s.pendingAssignments], ["Completed assignments", s.completedAssignments],
      ]} />
      <Card><Title>Improvement</Title><Sub>{trendText(s.trend)}</Sub></Card>
      <Section>Weak subjects and topics</Section>
      {!weakSubjects.length && !weakTopics.length ? <Empty>No weak subjects or topics in published results.</Empty> : null}
      {weakSubjects.map(x => (
        <Card key={x.courseId}><Title>{x.courseTitle}: {percent(x.average)}</Title><StatusBadge label="Weak" /></Card>
      ))}
      {weakTopics.map(t => (
        <Card key={t.topicId}>
          <Title>{t.topicName} · {percent(t.average)}</Title>
          <Sub>{t.courseTitle}. {t.recommendation}</Sub>
        </Card>
      ))}
      <Section>Recent results</Section>
      {!report.results.length ? <Empty>No published results yet.</Empty> : null}
      {report.results.slice(0, 5).map(r => <ResultCard key={r.assessmentId} r={r} />)}
      <Section>Assignments</Section>
      {!report.assignments.length ? <Empty>No assignments yet.</Empty> : null}
      {report.assignments.slice(0, 8).map(a => (
        <Card key={a.assessmentId}>
          <Title>{a.title}</Title>
          <Sub>{a.courseTitle} · due {dayTime(a.deadline)}</Sub>
          <StatusBadge label={a.status} />
        </Card>
      ))}
    </>
  );
};

const Subjects = ({ report }) => {
  const weak = report.thresholds.weak;
  if (!report.subjects.length) return <Empty>No subject results yet.</Empty>;
  return (
    <>
      <Section>Subject-wise performance</Section>
      <PercentBars weakBelow={weak} values={report.subjects.map(s => [s.courseTitle, s.average])} />
      {report.subjects.map(s => (
        <React.Fragment key={s.courseId}>
          <Section>{s.courseTitle}</Section>
          <Card><Sub>Passed {s.passed} · Failed {s.failed} · {trendText(s.trend)}</Sub></Card>
          {s.midTerm != null || s.final != null ? (
            <>
              <Sub>Mid-Term compared with Final</Sub>
              <PercentBars weakBelow={weak} values={[["Mid-Term Exam", s.midTerm], ["Final Exam", s.final]]} />
              {s.midToFinalChange != null ? (
                <Card>
                  <Sub>{s.midToFinalChange >= 0 ? "Improved" : "Declined"} by {num(Math.abs(s.midToFinalChange))} points from Mid-Term to Final.</Sub>
                </Card>
              ) : null}
            </>
          ) : null}
        </React.Fragment>
      ))}
    </>
  );
};

const Topics = ({ report }) => {
  if (!report.topics.length) return <Empty>Topic results appear after assessments with topics are published.</Empty>;
  const courses = [...new Set(report.topics.map(t => t.courseTitle))];
  return courses.map(course => {
    const topics = report.topics.filter(t => t.courseTitle === course);
    return (
      <React.Fragment key={course}>
        <Section>{course}</Section>
        <PercentBars weakBelow={report.thresholds.weak} values={topics.map(t => [t.topicName, t.average])} />
        {topics.map(t => (
          <Card key={t.topicId}>
            <Title>{t.topicName}</Title>
            <Sub>{t.assessments} assessment(s) · {t.completed ? "Covered in class" : "No class record"}</Sub>
            <StatusBadge label={t.status} />
            {t.recommendation ? <Sub>{t.recommendation}</Sub> : null}
          </Card>
        ))}
      </React.Fragment>
    );
  });
};

const History = ({ report }) => {
  const [courseId, setCourseId] = useState(null);
  if (!report.results.length) return <Empty>No published results yet.</Empty>;
  const courses = new Map(report.results.map(r => [r.courseId, r.courseTitle]));
  const selected = courses.has(courseId) ? courseId : [...courses.keys()][0];
  // Results arrive newest first; the chart shows the oldest on the left.
  const points = report.results
    .filter(r => r.courseId === selected && r.percentage != null && r.counted)
    .reverse()
    .map(r => [day(r.date), r.percentage]);
  return (
    <>
      <Dropdown label="Subject" selected={[selected]} onChange={v => setCourseId(v[0])}
        options={[...courses].map(([value, label]) => ({ value, label }))} />
      <PercentLine label="Assessment history (%)" points={points} />
      <Section>Monthly progress (all subjects)</Section>
      <PercentLine label="Monthly average (%)" points={report.monthly.map(m => [m.month, m.average])} />
      {[...report.monthly].reverse().map(m => (
        <Card key={m.month}>
          <Title>{m.month} · {percent(m.average)}</Title>
          <Sub>{m.assessments} assessment(s) · passed {m.passed} · failed {m.failed}</Sub>
        </Card>
      ))}
      <Section>All results</Section>
      {report.results.map(r => <ResultCard key={r.assessmentId} r={r} />)}
    </>
  );
};

const PAGES = { Overview, Subjects, Topics, History };
const PARENT_PATH = "academics/parent/children/";

export default function AcademicDashboard({ navigation, route }) {
  const { path = "academics/me", title = "Academic Progress" } = route.params || {};
  const [tab, setTab] = useState("Overview");
  const state = useLoad(() => api(path), [path]);
  const Page = PAGES[tab];
  return (
    <Screen navigation={navigation} title={title} state={state}>
      {report => (
        <>
          <Title>{report.studentName}</Title>
          <Button title="Download PDF report" outline onPress={() => download(`${path}/pdf`, "progress-report.pdf")} />
          <Tabs options={Object.keys(PAGES)} value={tab} onChange={setTab} />
          <Page report={report} />
          {tab === "Overview" && path.startsWith(PARENT_PATH) ? (
            <PerformanceInsights viewer="parent" studentId={Number(path.slice(PARENT_PATH.length))} />
          ) : null}
        </>
      )}
    </Screen>
  );
}

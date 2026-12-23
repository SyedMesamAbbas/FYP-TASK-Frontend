// Admin: read-only academic monitoring, and the threshold / retake settings.
import React, { useState } from "react";
import { Alert } from "react-native";
import { Screen, Card, Title, Sub, Section, Empty, Button, CheckRow, Dropdown, Input } from "../Attendance/ui";
import { useLoad } from "../Attendance/api";
import { StatusBadge, Metrics, PercentBars } from "./AssessmentUi";
import { api, ASSESSMENT_TYPES, download, percent, runAction } from "./academicApi";

export function AdminAcademics({ navigation }) {
  const [weakOnly, setWeakOnly] = useState(false);
  const state = useLoad(() => api("admin/academics/overview"), []);

  return (
    <Screen navigation={navigation} title="Academic Performance" state={state}>
      {data => {
        const t = data.totals;
        const students = data.students.filter(s => !weakOnly || s.isWeak || s.consistentlyWeak);
        return (
          <>
            <Button title="Threshold and retake settings" onPress={() => navigation.navigate("AcademicSettings")} />
            <Button title="Download performance report (PDF)" outline
              onPress={() => download("admin/academics/report.pdf", "academic-performance.pdf")} />
            <Section>Assessment statistics</Section>
            <Metrics items={[
              ["Assessments", t.assessments], ["Draft", t.draft], ["Published", t.published], ["Closed", t.closed],
              ["Published results", t.publishedResults], ["Pending results", t.pendingResults],
              ["Average", percent(t.averagePercentage)], ["Pass rate", percent(t.passRate)],
            ]} />
            {t.byType.map(x => <Sub key={x.type}>{ASSESSMENT_TYPES[x.type]}: {x.count}</Sub>)}
            <Section>Subject-wise performance</Section>
            {data.subjects.length
              ? <PercentBars values={data.subjects.map(s => [s.courseTitle, s.average])} />
              : <Empty>No assessments yet.</Empty>}
            <Section>Tutor assessment activity</Section>
            {data.tutors.map(x => (
              <Card key={x.tutorId}>
                <Title>{x.name}</Title>
                <Sub>{x.assessments} assessment(s), {x.draft} draft · {x.publishedResults} published and {x.pendingResults} pending results · average {percent(x.average)}</Sub>
              </Card>
            ))}
            <Section>Weak topics</Section>
            {!data.weakTopics.length ? <Empty>No weak topics in published results.</Empty> : null}
            {data.weakTopics.map(x => (
              <Card key={x.topicId}>
                <Title>{x.topicName} · {percent(x.average)}</Title>
                <Sub>{x.courseTitle} · {x.weakStudents} of {x.students} student(s) weak</Sub>
              </Card>
            ))}
            <Section>Student progress</Section>
            <CheckRow label="Weak students only" checked={weakOnly} onPress={() => setWeakOnly(!weakOnly)} />
            {!students.length ? <Empty>No students to show.</Empty> : null}
            {students.map(s => (
              <Card key={s.studentId} onPress={() => navigation.navigate("AcademicDashboard",
                { path: `admin/academics/students/${s.studentId}`, title: s.name })}>
                <Title>{s.name}</Title>
                <Sub>Average {percent(s.average)} · {s.results} result(s)</Sub>
                {s.trend !== "NotEnoughData" ? <StatusBadge label={s.trend} /> : null}
                {s.isWeak ? <StatusBadge label="Weak" /> : null}
                {s.consistentlyWeak ? <Sub>Consistently weak</Sub> : null}
              </Card>
            ))}
          </>
        );
      }}
    </Screen>
  );
}

const NUMBER_FIELDS = [
  ["weakThreshold", "Weak topic: average below (%)"],
  ["strongThreshold", "Strong topic: average at or above (%)"],
  ["trendMargin", "Consistent: change within (points)"],
  ["deadlineReminderHours", "Deadline reminder (hours before)"],
];

export function AcademicSettings({ navigation }) {
  const [form, setForm] = useState(null);
  const state = useLoad(async () => {
    const s = await api("admin/academics/settings");
    setForm(Object.fromEntries([...NUMBER_FIELDS.map(([k]) => [k, String(s[k])]), ["retakePolicy", s.retakePolicy]]));
    return s;
  }, []);

  const save = () => {
    if (NUMBER_FIELDS.some(([k]) => form[k].trim() === "" || Number.isNaN(Number(form[k])))) {
      return Alert.alert("Check the form", "Fill in every field with a number.");
    }
    const body = { retakePolicy: form.retakePolicy };
    NUMBER_FIELDS.forEach(([k]) => { body[k] = Number(form[k]); });
    runAction(() => api("admin/academics/settings", "PUT", body));
  };

  return (
    <Screen navigation={navigation} title="Academic Settings" state={state}>
      {form ? (
        <>
          {NUMBER_FIELDS.map(([key, label]) => (
            <Input key={key} label={label} value={form[key]} keyboardType="decimal-pad"
              onChangeText={v => setForm(f => ({ ...f, [key]: v }))} />
          ))}
          <Dropdown label="Retake result that counts" selected={[form.retakePolicy]}
            onChange={v => setForm(f => ({ ...f, retakePolicy: v[0] }))}
            options={[{ value: "Latest", label: "Latest attempt" }, { value: "Best", label: "Best attempt" },
              { value: "Original", label: "Original attempt" }]} />
          <Button title="Save settings" onPress={save} />
        </>
      ) : null}
    </Screen>
  );
}

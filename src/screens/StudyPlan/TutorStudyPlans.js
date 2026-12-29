// Tutor: review each student's study plan and send advice.
import React, { useState } from "react";
import { Screen, Card, Title, Sub, Section, Empty, Button, Tabs, Dropdown, Input, Badge } from "../Attendance/ui";
import { api, useLoad } from "../Attendance/api";
import { runAction } from "../Assessment/academicApi";
import { AdviceText, ProgressView, TaskCard, TopicCard } from "./StudyPlan";

export default function TutorStudyPlans({ navigation }) {
  const state = useLoad(() => api("study-plan/tutor/students"), []);
  return (
    <Screen navigation={navigation} title="Study Plans" state={state}>
      {students => (
        <>
          {!students.length ? <Empty>No enrolled students.</Empty> : null}
          {students.map(s => (
            <Card key={s.studentId} onPress={() => navigation.navigate("TutorStudyPlanDetail", { studentId: s.studentId, name: s.name })}>
              <Title>{s.name}</Title>
              <Sub>{s.hasPlan
                ? `This week: ${s.weekCompleted} of ${s.weekPlanned} study tasks done · ${s.missedTasks} missed`
                : "No study plan yet"}</Sub>
              {s.weakTopics ? <Badge status="Absent" label={`${s.weakTopics} weak topic(s)`} /> : null}
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}

const KINDS = [
  { value: "Practice", label: "Practise a topic" }, { value: "Revision", label: "Revise a topic" },
  { value: "PlanChange", label: "Change the study plan" }, { value: "Feedback", label: "Feedback on progress" },
];

const AdviceForm = ({ data, onSent }) => {
  const [form, setForm] = useState({ kind: "Practice", courseId: data.courses[0]?.courseId, topicId: null, message: "" });
  const [busy, setBusy] = useState(false);
  const set = values => setForm(f => ({ ...f, ...values }));
  const needsTopic = form.kind === "Practice" || form.kind === "Revision";
  if (!data.courses.length) return <Empty>This student has no active subject with you.</Empty>;

  const send = async () => {
    setBusy(true);
    const ok = await runAction(() => api(`study-plan/tutor/students/${data.studentId}/recommendations`, "POST",
      { ...form, topicId: needsTopic ? form.topicId : null }));
    setBusy(false);
    if (ok) {
      set({ topicId: null, message: "" });
      onSent();
    }
  };

  return (
    <>
      <Dropdown label="Type of advice" selected={[form.kind]} onChange={v => set({ kind: v[0] })} options={KINDS} />
      <Dropdown label="Subject" selected={[form.courseId]} onChange={v => set({ courseId: v[0], topicId: null })}
        options={data.courses.map(c => ({ value: c.courseId, label: c.courseTitle }))} />
      {needsTopic ? (
        <Dropdown label="Topic" placeholder="Select a topic" selected={[form.topicId]} onChange={v => set({ topicId: v[0] })}
          options={data.topics.filter(t => t.courseId === form.courseId).map(t => ({ value: t.topicId, label: t.topicName, note: t.category }))} />
      ) : null}
      <Input label={needsTopic ? "Message (optional)" : "Message"} value={form.message} multiline maxLength={1000}
        onChangeText={message => set({ message })} />
      <Button title="Send to student" busy={busy} onPress={send}
        disabled={needsTopic ? !form.topicId : !form.message.trim()} />
    </>
  );
};

const ANSWER = { Pending: "Waiting for the student", Accepted: "Accepted", Dismissed: "Dismissed" };

export function TutorStudyPlanDetail({ navigation, route }) {
  const { studentId, name } = route.params;
  const [tab, setTab] = useState("Topics");
  const state = useLoad(() => api(`study-plan/tutor/students/${studentId}`), [studentId]);
  return (
    <Screen navigation={navigation} title={name || "Study Plan"} state={state}>
      {data => (
        <>
          <Tabs options={["Topics", "Plan", "Progress", "Advice"]} value={tab} onChange={setTab} />
          {tab === "Topics" ? (
            <>
              <Section>Weak topics</Section>
              {!data.weakTopics.length ? <Empty>No weak topics in published results.</Empty> : null}
              {data.weakTopics.map(t => <TopicCard key={t.topicId} topic={t} />)}
              <Section>All topics</Section>
              {!data.topics.length ? <Empty>These subjects have no topics yet.</Empty> : null}
              {data.topics.map(t => <TopicCard key={t.topicId} topic={t} />)}
            </>
          ) : null}
          {tab === "Plan" ? (
            <>
              {!data.configured ? <Empty>The student has not chosen a study time yet.</Empty> : null}
              {data.missed.length ? <Section>Missed tasks</Section> : null}
              {data.missed.map(t => <TaskCard key={t.studyTaskId} task={t} showDate />)}
              <Section>Next 7 days</Section>
              {!data.week.length ? <Empty>No study tasks planned.</Empty> : null}
              {data.week.map(t => <TaskCard key={t.studyTaskId} task={t} showDate />)}
            </>
          ) : null}
          {tab === "Progress" ? <ProgressView progress={data.progress} /> : null}
          {tab === "Advice" ? (
            <>
              <AdviceForm data={data} onSent={state.reload} />
              <Section>Sent advice</Section>
              {!data.recommendations.length ? <Empty>Nothing sent yet.</Empty> : null}
              {data.recommendations.map(r => (
                <Card key={r.recommendationId}>
                  <AdviceText advice={r} />
                  <Badge status={r.status === "Accepted" ? "Present" : r.status === "Dismissed" ? "Absent" : "Late"} label={ANSWER[r.status]} />
                </Card>
              ))}
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
}

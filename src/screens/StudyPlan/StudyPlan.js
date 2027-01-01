// Student: daily study plan, weak topics and learning progress.
import React, { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import colors from "../utils/colors";
import { Screen, Card, Title, Sub, Section, Empty, Button, Tabs, Badge, DateField } from "../Attendance/ui";
import { api, niceDate, toDate, useLoad } from "../Attendance/api";
import { Metrics, PercentBars, FormModal } from "../Assessment/AssessmentUi";
import { ASSESSMENT_TYPES, percent } from "../Assessment/academicApi";
import { appNow } from "../../services/appClock";

// Reuses the colours the shared badge already knows.
const COLORS = {
  High: "Absent", Medium: "Late", Low: "Scheduled",
  Weak: "Absent", "Needs Improvement": "Late", Average: "Scheduled", Strong: "Present",
};
const Tag = ({ label, suffix = "" }) => <Badge status={COLORS[label] || label} label={`${label}${suffix}`} />;
const Row = ({ children }) => <View style={styles.row}>{children}</View>;

const dayTitle = (date, today) => {
  const [y, m, d] = date.split("-").map(Number);
  const name = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date(y, m - 1, d).getDay()];
  return `${date === today ? "Today" : name} · ${niceDate(date)}`;
};

export const TaskCard = ({ task, children, showDate }) => (
  <Card>
    <Title>{task.topicName}</Title>
    <Sub>{task.courseTitle} · {task.activity} · {task.minutes} minutes{showDate ? ` · ${niceDate(task.taskDate)}` : ""}</Sub>
    <Row>
      <Tag label={task.priority} suffix=" priority" />
      <Badge status={task.status === "Pending" ? "Late" : task.status === "Completed" ? "Present" : task.status} label={task.status} />
      {task.fromTutor ? <Badge status="Scheduled" label="From tutor" /> : null}
    </Row>
    {children}
  </Card>
);

export const TopicCard = ({ topic }) => (
  <Card>
    <Title>{topic.topicName}</Title>
    <Sub>{topic.courseTitle}{topic.latest != null ? ` · Latest result ${percent(topic.latest)}` : ""}</Sub>
    <Row>
      <Tag label={topic.category} />
      <Badge status={topic.completed ? "Present" : "Late"} label={topic.completed ? "Covered in class" : "Not covered yet"} />
    </Row>
    <Sub>{topic.reason}</Sub>
  </Card>
);

export const ProgressView = ({ progress: p }) => {
  const most = Math.max(1, ...p.weeks.map(w => w.minutes));
  return (
    <>
      <Metrics items={[
        ["Total topics", p.totalTopics], ["Covered in class", p.completedTopics],
        ["Pending topics", p.pendingTopics], ["Weak topics", p.weakTopics],
        ["Under revision", p.revisionTopics], ["Study tasks this week", `${p.weekCompleted}/${p.weekPlanned}`],
      ]} />
      <PercentBars values={[
        ["Overall learning progress", p.overallPercentage], ["Today's study tasks", p.today.percentage],
        ["This week's study tasks", p.weekPercentage],
        ...(p.weeklyGoalMinutes
          ? [[`Weekly goal: ${p.weekMinutes} of ${p.weeklyGoalMinutes} minutes`, Math.min(100, (100 * p.weekMinutes) / p.weeklyGoalMinutes)]]
          : []),
      ]} />
      <Section>This week, day by day</Section>
      <PercentBars values={p.days.map(d => [`${d.day} · ${d.completed} of ${d.planned} done`, d.percentage])} />
      <Section>Minutes studied, last 6 weeks</Section>
      <Card>
        {p.weeks.map(w => (
          <View key={w.start} style={styles.weekRow}>
            <Sub>Week of {niceDate(w.start)}: {w.minutes} minutes</Sub>
            <View style={styles.track}><View style={[styles.fill, { width: `${(100 * w.minutes) / most}%` }]} /></View>
          </View>
        ))}
      </Card>
      <Sub>Self-study is kept separate from class attendance. Topics are covered only through your classes.</Sub>
    </>
  );
};

const ADVICE = { Practice: "Practice", Revision: "Revision", PlanChange: "Plan change", Feedback: "Feedback" };

export const AdviceText = ({ advice }) => (
  <>
    <Title>{ADVICE[advice.kind]}{advice.topicName ? `: ${advice.topicName}` : ""}</Title>
    <Sub>{advice.courseTitle} · {advice.tutorName}</Sub>
    {advice.message ? <Sub>{advice.message}</Sub> : null}
  </>
);

export default function StudyPlan({ navigation }) {
  const [tab, setTab] = useState("Today");
  const [open, setOpen] = useState(null);
  const [date, setDate] = useState(null);
  const [busy, setBusy] = useState(false);
  const state = useLoad(() => api("study-plan"), []);

  const run = async (path, method, body) => {
    if (busy) return;
    setBusy(true);
    try {
      await api(path, method, body);
      setOpen(null);
    } catch (e) {
      Alert.alert("Study plan", e.message);
    }
    await state.reload();
    setBusy(false);
  };
  const setStatus = (task, status) => run(`study-plan/tasks/${task.studyTaskId}/status`, "PUT", { status });
  const show = task => { setDate(null); setOpen(task); };

  const taskList = tasks => tasks.map(task => (
    <TaskCard key={task.studyTaskId} task={task}>
      {task.status === "Pending"
        ? <Button title="Mark as completed" busy={busy} onPress={() => setStatus(task, "Completed")} /> : null}
      <Button title="Details" outline onPress={() => show(task)} />
    </TaskCard>
  ));

  const setup = (
    <Card>
      <Title>Start your study plan</Title>
      <Sub>Choose how much time you can study each day. Your plan is then made from your subjects, results and classes.</Sub>
      <Button title="Choose study time" onPress={() => navigation.navigate("StudyPreferences")} />
    </Card>
  );

  const renderToday = data => (
    <>
      {!data.configured ? setup : null}
      {data.missed.length ? (
        <>
          <Section>Missed tasks</Section>
          {data.missed.map(task => {
            const suggested = data.suggestedDates.find(s => s.studyTaskId === task.studyTaskId);
            return (
              <TaskCard key={task.studyTaskId} task={task} showDate>
                <Sub>{suggested ? `Suggested new date: ${niceDate(suggested.date)}` : "No free day found. Choose a date yourself."}</Sub>
                <Button title="Details" outline onPress={() => show(task)} />
              </TaskCard>
            );
          })}
          {data.suggestedDates.length ? (
            <Button title="Accept all suggested dates" busy={busy}
              onPress={() => run("study-plan/tasks/accept-suggested", "POST")} />
          ) : null}
        </>
      ) : null}
      {data.recommendations.length ? <Section>Advice from your tutor</Section> : null}
      {data.recommendations.map(r => {
        const adds = r.kind === "Practice" || r.kind === "Revision";
        const answer = accept => run(`study-plan/recommendations/${r.recommendationId}/respond`, "POST", { accept });
        return (
          <Card key={r.recommendationId}>
            <AdviceText advice={r} />
            <Button title={adds ? "Add to plan" : "Mark as read"} busy={busy} onPress={() => answer(true)} />
            {adds ? <Button title="Dismiss" outline disabled={busy} onPress={() => answer(false)} /> : null}
          </Card>
        );
      })}
      {data.configured ? (
        <>
          <Section>Today's study plan</Section>
          {data.today.length
            ? <PercentBars values={[[`${data.progress.today.completed} of ${data.progress.today.planned} tasks done`, data.progress.today.percentage]]} />
            : <Empty>No study tasks for today.</Empty>}
          {taskList(data.today)}
        </>
      ) : null}
      <Section>Upcoming assessments</Section>
      {!data.upcomingAssessments.length ? <Empty>No upcoming assessments.</Empty> : null}
      {data.upcomingAssessments.map(a => (
        <Card key={a.assessmentId} onPress={() => navigation.navigate("StudentAssessmentDetail", { assessmentId: a.assessmentId })}>
          <Title>{a.title}</Title>
          <Sub>{a.courseTitle} · {ASSESSMENT_TYPES[a.type] || a.type} · {niceDate(a.date)} ({a.inDays === 0 ? "today" : `in ${a.inDays} day(s)`})</Sub>
          {a.pendingTopics.length ? <Sub>Not covered yet: {a.pendingTopics.join(", ")}</Sub> : null}
        </Card>
      ))}
    </>
  );

  const renderWeek = data => {
    if (!data.configured) return setup;
    const days = [...new Set(data.week.map(t => t.taskDate))];
    return (
      <>
        {!days.length ? <Empty>No study tasks in the next 7 days.</Empty> : null}
        {days.map(d => (
          <React.Fragment key={d}>
            <Section>{dayTitle(d, data.progress.today.date)}</Section>
            {taskList(data.week.filter(t => t.taskDate === d))}
          </React.Fragment>
        ))}
        <Button title="Study history" outline onPress={() => navigation.navigate("StudyHistory")} />
      </>
    );
  };

  const renderTopics = data => (
    <>
      <Section>Weak topics</Section>
      {!data.weakTopics.length ? <Empty>No weak topics in published results.</Empty> : null}
      {data.weakTopics.map(t => <TopicCard key={t.topicId} topic={t} />)}
      <Section>Recommended topics</Section>
      {!data.recommendedTopics.length ? <Empty>Nothing to recommend yet.</Empty> : null}
      {data.recommendedTopics.map(t => (
        <Card key={t.topicId}>
          <Title>{t.topicName}</Title>
          <Sub>{t.courseTitle}. {t.reason}</Sub>
          <Row><Tag label={t.priority} suffix=" priority" /></Row>
        </Card>
      ))}
      <Section>All topics</Section>
      {data.topics.map(t => <TopicCard key={t.topicId} topic={t} />)}
      {data.coursesWithoutTopics.length ? (
        <Card>
          <Title>Subjects without topics</Title>
          <Sub>{data.coursesWithoutTopics.join(", ")}. These can be planned after the Admin adds their topics.</Sub>
        </Card>
      ) : null}
    </>
  );

  return (
    <Screen navigation={navigation} title="Smart Study Plan" state={state}>
      {data => (
        <>
          <Tabs options={["Today", "Week", "Topics", "Progress"]} value={tab} onChange={setTab} />
          {data.realisticDate ? (
            <Card>
              <Title>Your target date is too early</Title>
              <Sub>With {data.dailyMinutes} minutes a day you could finish around {niceDate(data.realisticDate)}, not {niceDate(data.targetDate)}. Add study time or choose a later date.</Sub>
            </Card>
          ) : null}
          {tab === "Today" ? renderToday(data) : null}
          {tab === "Week" ? renderWeek(data) : null}
          {tab === "Topics" ? renderTopics(data) : null}
          {tab === "Progress" ? <ProgressView progress={data.progress} /> : null}
          {data.configured ? (
            <Button title="Study time and reminders" outline onPress={() => navigation.navigate("StudyPreferences")} />
          ) : null}
          <FormModal visible={!!open} title={open?.topicName} onClose={() => setOpen(null)}>
            {open ? (
              <>
                <Sub>{open.courseTitle} · {open.activity} · {open.minutes} minutes</Sub>
                <Sub>Planned for {niceDate(open.taskDate)}</Sub>
                <Sub>Why: {open.reason}</Sub>
                {open.status === "Pending" ? (
                  <>
                    <Button title="Mark as completed" busy={busy} onPress={() => setStatus(open, "Completed")} />
                    <Section>Move to another day</Section>
                    <DateField label="New date" value={date} onChange={setDate} minimumDate={appNow()} />
                    <Button title="Move task" outline busy={busy} disabled={!date}
                      onPress={() => run(`study-plan/tasks/${open.studyTaskId}/reschedule`, "POST", { date })} />
                  </>
                ) : null}
                {open.canUndo
                  ? <Button title="Set back to pending" outline busy={busy} onPress={() => setStatus(open, "Pending")} /> : null}
              </>
            ) : null}
          </FormModal>
        </>
      )}
    </Screen>
  );
}

export function StudyHistory({ navigation }) {
  const [from, setFrom] = useState(() => toDate(new Date(appNow().getTime() - 30 * 24 * 3600 * 1000)));
  const [to, setTo] = useState(() => toDate(appNow()));
  const state = useLoad(() => api(`study-plan/history?from=${from}&to=${to}`), [from, to]);
  return (
    <Screen navigation={navigation} title="Study History" state={state}>
      {tasks => (
        <>
          <Row>
            <DateField label="From" value={from} onChange={setFrom} />
            <DateField label="To" value={to} onChange={setTo} />
          </Row>
          {!tasks.length ? <Empty>No study tasks in these dates.</Empty> : null}
          {tasks.map(t => <TaskCard key={t.studyTaskId} task={t} showDate />)}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  weekRow: { marginVertical: 5 },
  track: { height: 9, borderRadius: 5, backgroundColor: colors.progressBackground, marginTop: 4, overflow: "hidden" },
  fill: { height: 9, borderRadius: 5, backgroundColor: colors.primary },
});

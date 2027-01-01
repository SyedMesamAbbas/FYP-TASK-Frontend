// Student: create or edit a learning goal. The API checks every value again.
import React, { useState } from "react";
import { Alert } from "react-native";
import { Screen, Sub, Button, Dropdown, DateField, Input, Empty } from "../Attendance/ui";
import { api, toDate, useLoad } from "../Attendance/api";
import { runAction } from "../Assessment/academicApi";
import { ACTIVITIES } from "./goalParts";
import { appNow } from "../../services/appClock";

const PERIODS = [
  { value: "Weekly", label: "Weekly", note: "Up to 7 days" },
  { value: "Monthly", label: "Monthly", note: "Up to 31 days" },
];

// Weekly: seven days. Monthly: to the end of the start month.
const endFor = (period, start) => {
  const [y, m, d] = start.split("-").map(Number);
  return toDate(period === "Weekly" ? new Date(y, m - 1, d + 6) : new Date(y, m, 0));
};

const Form = ({ courses, goal, period, navigation }) => {
  const [form, setForm] = useState(() => {
    if (goal) return { ...goal, targetValue: String(goal.target), description: goal.description || "" };
    const today = toDate(appNow());
    const kind = period || "Weekly";
    return {
      title: "", description: "", courseId: courses.length === 1 ? courses[0].courseId : null,
      period: kind, activity: "Classes", targetValue: "", startDate: today, endDate: endFor(kind, today),
    };
  });
  const [busy, setBusy] = useState(false);
  const set = (key, value) => setForm(f => ({ ...f, [key]: value }));
  const setRange = (kind, start) => setForm(f => ({ ...f, period: kind, startDate: start, endDate: endFor(kind, start) }));

  // The subject of an existing goal stays selectable after the student leaves it.
  const options = courses.map(c => ({ value: c.courseId, label: c.courseTitle }));
  if (goal && !options.some(o => o.value === goal.courseId)) options.push({ value: goal.courseId, label: goal.courseTitle });

  const save = async () => {
    const target = Number(form.targetValue);
    const problem = !form.title.trim() ? "Enter a goal title."
      : !form.courseId ? "Choose a subject."
      : !Number.isInteger(target) || target < 1 ? "The target must be a whole number above 0."
      : form.endDate < form.startDate ? "The end date cannot be before the start date."
      : null;
    if (problem) return Alert.alert("Learning goal", problem);
    setBusy(true);
    const ok = await runAction(() => api(goal ? `learning-goals/${goal.goalId}` : "learning-goals", goal ? "PUT" : "POST", {
      title: form.title, description: form.description, courseId: form.courseId, period: form.period,
      activity: form.activity, targetValue: target, startDate: form.startDate, endDate: form.endDate,
    }));
    setBusy(false);
    if (ok) navigation.goBack();
  };

  if (!options.length) return <Empty>You need an enrolled subject before you can set a goal.</Empty>;

  return (
    <>
      <Input label="Goal title" value={form.title} maxLength={150} onChangeText={v => set("title", v)} placeholder="For example: Finish 3 topics" />
      <Input label="Description (optional)" value={form.description} maxLength={1000} multiline onChangeText={v => set("description", v)}
        placeholder="What do you want to achieve?" />
      <Dropdown label="Subject" placeholder="Choose a subject" options={options} selected={[form.courseId]} onChange={v => set("courseId", v[0])} />
      <Dropdown label="Target type" options={PERIODS} selected={[form.period]} onChange={v => setRange(v[0], form.startDate)} />
      <Dropdown label="What to measure" options={ACTIVITIES} selected={[form.activity]} onChange={v => set("activity", v[0])} />
      <Sub>{ACTIVITIES.find(a => a.value === form.activity)?.note}</Sub>
      <Input label={form.activity === "StudyHours" ? "Target (hours)" : "Target"} value={form.targetValue} keyboardType="number-pad" maxLength={4}
        onChangeText={v => set("targetValue", v.replace(/[^0-9]/g, ""))} placeholder="For example: 5" />
      <DateField label="Start date" value={form.startDate} onChange={v => setRange(form.period, v)} />
      <DateField label="End date (deadline)" value={form.endDate} onChange={v => set("endDate", v)} />
      <Button title={goal ? "Save changes" : "Create goal"} busy={busy} onPress={save} />
    </>
  );
};

export default function GoalForm({ navigation, route }) {
  const { goalId, period } = route.params || {};
  // Not reloaded on focus, so nothing the student typed is replaced.
  const state = useLoad(async () => ({
    courses: await api("learning-goals/courses"),
    goal: goalId ? await api(`learning-goals/${goalId}`) : null,
  }), [goalId]);
  return (
    <Screen navigation={navigation} title={goalId ? "Edit Goal" : "New Goal"} state={state}>
      {data => <Form courses={data.courses} goal={data.goal} period={period} navigation={navigation} />}
    </Screen>
  );
}

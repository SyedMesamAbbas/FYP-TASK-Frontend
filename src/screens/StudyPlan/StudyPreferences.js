// Student: study time, weekly goal, target date and reminder choices.
import React, { useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";
import colors from "../utils/colors";
import { Screen, Section, Sub, Button, Dropdown, DateField } from "../Attendance/ui";
import { api, useLoad } from "../Attendance/api";
import { runAction } from "../Assessment/academicApi";
import { appNow } from "../../services/appClock";

const DAYS = [
  ["Mon", "Monday"], ["Tue", "Tuesday"], ["Wed", "Wednesday"], ["Thu", "Thursday"],
  ["Fri", "Friday"], ["Sat", "Saturday"], ["Sun", "Sunday"],
];
const REMINDERS = [
  ["remindDaily", "Daily study tasks", "Tasks left today and missed tasks"],
  ["remindWeekly", "Weekly goal", "When last week's goal was missed"],
  ["remindAssessments", "Upcoming assessments", "Up to 3 days before"],
  ["remindRevision", "Topics to revise", "Weekly summary of weak and uncovered topics"],
];
const time = m => (m < 60 ? `${m} minutes` : `${m / 60} hour${m === 60 ? "" : "s"}`);
// Keeps a saved value selectable even if it is not one of the usual choices.
const choices = (list, value) => [...new Set([...list, value])].sort((a, b) => a - b).map(v => ({ value: v, label: v ? time(v) : "No goal" }));

const Form = ({ saved, navigation }) => {
  const [form, setForm] = useState(saved);
  const [busy, setBusy] = useState(false);
  const set = (key, value) => setForm(f => ({ ...f, [key]: value }));
  const most = form.dailyMinutes * form.studyDays.length;
  const goal = Math.min(form.weeklyGoalMinutes, most);

  const save = async () => {
    setBusy(true);
    const ok = await runAction(() => api("study-plan/preferences", "PUT", { ...form, weeklyGoalMinutes: goal }));
    setBusy(false);
    if (ok) navigation.goBack();
  };

  return (
    <>
      <Dropdown label="Study time each day" selected={[form.dailyMinutes]} onChange={v => set("dailyMinutes", v[0])}
        options={choices([30, 45, 60, 90, 120, 150, 180, 240], form.dailyMinutes)} />
      <Dropdown label="Study days" multi placeholder="Choose days" selected={form.studyDays} onChange={v => set("studyDays", v)}
        options={DAYS.map(([value, label]) => ({ value, label }))} />
      <DateField label="Preferred study time (reminders are sent after this)" mode="time" value={form.preferredTime}
        onChange={v => set("preferredTime", v)} />
      <Dropdown label="Weekly learning goal" selected={[goal]} onChange={v => set("weeklyGoalMinutes", v[0])}
        options={choices([0, 60, 120, 180, 300, 420, 600, 900].filter(v => v <= most), goal)} />
      <Sub>At most {most} minutes with this study time.</Sub>
      <DateField label="Finish my topics by (optional)" value={form.targetDate} onChange={v => set("targetDate", v)}
        minimumDate={new Date(appNow().getTime() + 24 * 3600 * 1000)} />
      {form.targetDate ? <Button title="Clear target date" outline onPress={() => set("targetDate", null)} /> : null}
      <Section>Reminders (at most one a day)</Section>
      {REMINDERS.map(([key, label, note]) => (
        <View key={key} style={styles.row}>
          <View style={styles.flex}>
            <Text style={styles.label}>{label}</Text>
            <Sub>{note}</Sub>
          </View>
          <Switch value={form[key]} onValueChange={v => set(key, v)} accessibilityLabel={label}
            trackColor={{ false: colors.border, true: colors.primary }} thumbColor={colors.white} />
        </View>
      ))}
      <Button title="Save" busy={busy} disabled={!form.studyDays.length} onPress={save} />
    </>
  );
};

export default function StudyPreferences({ navigation }) {
  const state = useLoad(() => api("study-plan/preferences"), []);
  return (
    <Screen navigation={navigation} title="Study Time & Reminders" state={state}>
      {saved => <Form saved={saved} navigation={navigation} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  flex: { flex: 1 },
  label: { fontSize: 14, fontWeight: "600", color: colors.text },
});

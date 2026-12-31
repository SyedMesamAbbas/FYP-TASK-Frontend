import React, { useEffect, useState } from "react";
import { Alert, Switch, Text, View } from "react-native";
import { api, niceDate, toDate, useLoad } from "../Attendance/api";
import {
  Screen, Card, Title, Sub, Section, Empty, Button, Input, Tabs, Dropdown, DateField, styles,
} from "../Attendance/ui";
import { RestrictionList, RestrictionRules } from "./CourseRestrictions";
import { AdminReports, PerformanceRules } from "./AdminPerformance";
import colors from "../utils/colors";

const VIEWS = ["Monitored", "All tutors", "Reports", "Restrictions", "Rules"];
export const PRIORITIES = ["Low", "Medium", "High"].map(value => ({ value, label: value }));
export const MONITORING_STATUSES = [
  { value: "Active", label: "Active" },
  { value: "UnderReview", label: "Under Review" },
  { value: "Suspended", label: "Suspended" },
  { value: "Cleared", label: "Cleared" },
];
const FILTERS = [{ value: "", label: "Open cases" }, ...MONITORING_STATUSES, { value: "All", label: "All cases" }];
const TINTS = {
  Active: colors.primary, UnderReview: "#B7791F", Suspended: colors.danger, Cleared: colors.success,
  High: colors.danger, Medium: "#B7791F", Low: colors.muted, Blocked: colors.danger,
};

export const statusLabel = status => MONITORING_STATUSES.find(s => s.value === status)?.label || status;

export const Chip = ({ value, label }) => {
  const tint = TINTS[value] || colors.muted;
  return (
    <View style={[styles.badge, { borderColor: tint }]}>
      <Text style={[styles.badgeText, { color: tint }]}>{label || statusLabel(value)}</Text>
    </View>
  );
};

export const NotifySwitch = ({ value, onChange }) => (
  <View style={styles.row}>
    <View style={styles.flex}>
      <Text style={styles.fieldLabel}>Notify tutor</Text>
      <Sub>The tutor never sees the reason, description or notes.</Sub>
    </View>
    <Switch value={value} onValueChange={onChange} accessibilityLabel="Notify tutor"
      trackColor={{ false: colors.border, true: colors.primary }} thumbColor={colors.white} />
  </View>
);

const StartForm = ({ tutor, reasons, onDone, onCancel }) => {
  const [form, setForm] = useState({
    reason: null, description: "", priority: "Medium", startDate: toDate(new Date()), endDate: null, notifyTutor: false,
  });
  const [busy, setBusy] = useState(false);
  const set = (key, value) => setForm(f => ({ ...f, [key]: value }));

  const start = async () => {
    if (!form.reason) return Alert.alert("Reason needed", "Select why this tutor is being monitored.");
    if (!form.description.trim()) return Alert.alert("Description needed", "Describe the issue.");
    setBusy(true);
    try {
      const result = await api("Admin/monitoring", "POST",
        { ...form, description: form.description.trim(), tutorId: tutor.tutorId });
      onDone(result.monitoringId);
    } catch (e) {
      Alert.alert("Not started", e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Section>Start monitoring</Section>
      <Dropdown label="Reason" placeholder="Select a reason" selected={[form.reason]}
        options={reasons.map(value => ({ value, label: value }))} onChange={([value]) => set("reason", value)} />
      <Input label="Description" value={form.description} onChangeText={value => set("description", value)}
        multiline maxLength={2000} placeholder="What happened?" />
      <Dropdown label="Priority" selected={[form.priority]} options={PRIORITIES}
        onChange={([value]) => set("priority", value)} />
      <View style={styles.row}>
        <DateField label="Start date" value={form.startDate} maximumDate={new Date()}
          onChange={value => set("startDate", value)} />
        <DateField label="End date (optional)" value={form.endDate} onChange={value => set("endDate", value)} />
      </View>
      {form.endDate ? <Button title="Remove end date" outline onPress={() => set("endDate", null)} /> : null}
      <NotifySwitch value={form.notifyTutor} onChange={value => set("notifyTutor", value)} />
      <Sub>Monitoring does not block or limit the tutor.</Sub>
      <Button title="Start monitoring" busy={busy} onPress={start} />
      <Button title="Cancel" outline disabled={busy} onPress={onCancel} />
    </>
  );
};

export default function AdminTutorMonitoring({ navigation, route }) {
  const [view, setView] = useState(route?.params?.tab || "Monitored");
  // A notification can reach a screen that is already open.
  useEffect(() => {
    if (route?.params?.tab) setView(route.params.tab);
  }, [route?.params]);
  // The last two tabs load their own data.
  const cases = view === "Monitored" || view === "All tutors";
  const [status, setStatus] = useState("");
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [startFor, setStartFor] = useState(null);

  // Search when typing stops, not on every letter.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), 400);
    return () => clearTimeout(timer);
  }, [text]);

  const q = encodeURIComponent(search);
  const state = useLoad(
    () => (cases
      ? api(view === "Monitored" ? `Admin/monitoring?status=${status}&search=${q}` : `Admin/monitoring/tutors?search=${q}`)
        .then(data => ({ view, data }))
      : Promise.resolve(null)),
    [view, status, q],
  );
  const open = monitoringId => navigation.navigate("AdminMonitoringDetail", { monitoringId });

  return (
    <Screen navigation={navigation} title="Tutor Monitoring">
      <Tabs options={VIEWS} value={view} onChange={setView} />
      {cases ? (
        <Input value={text} onChangeText={setText} placeholder="Search by tutor name or ID" autoCorrect={false}
          accessibilityLabel="Search by tutor name or ID" />
      ) : null}
      {view === "Restrictions" ? <RestrictionList /> : null}
      {view === "Reports" ? <AdminReports /> : null}
      {view === "Rules" ? <><RestrictionRules /><PerformanceRules /></> : null}
      {view === "Monitored" ? (
        <Dropdown label="Status" selected={[status]} options={FILTERS} onChange={([value]) => setStatus(value)} />
      ) : null}
      {state.error ? (
        <Card>
          <Text style={styles.error}>{state.error}</Text>
          <Button title="Try again" outline onPress={state.reload} />
        </Card>
      ) : null}

      {/* The data of the previous tab has another shape while the new one loads. */}
      {!cases ? null : state.data?.view !== view ? (state.loading ? <Empty>Loading...</Empty> : null) : view === "Monitored" ? (
        state.data.data.length === 0 ? <Empty>No monitoring cases found.</Empty> : state.data.data.map(m => (
          <Card key={m.monitoringId} onPress={() => open(m.monitoringId)}>
            <Title>{m.tutorName}</Title>
            <Sub>Tutor ID {m.tutorId} · Case #{m.monitoringId} · since {niceDate(m.startDate)}</Sub>
            <View style={styles.wrap}>
              <Chip value={m.status} />
              <Chip value={m.priority} label={`${m.priority} priority`} />
              {m.accountStatus !== "Active" ? <Chip value={m.accountStatus} label={`Account ${m.accountStatus}`} /> : null}
              {m.endDatePassed ? <Chip value="High" label="End date passed" /> : null}
            </View>
            <Section>{m.reason}</Section>
            <Text style={styles.sub} numberOfLines={2}>{m.description}</Text>
            <Sub>{m.complaintCount} complaint(s) · {m.averageRating === null ? "no ratings" : `rated ${m.averageRating} of 5`}</Sub>
          </Card>
        ))
      ) : state.data.data.tutors.length === 0 ? <Empty>No tutors found.</Empty> : state.data.data.tutors.map(t => (
        <Card key={t.tutorId}>
          <Title>{t.fullName}</Title>
          <Sub>Tutor ID {t.tutorId} · {t.email}</Sub>
          <Sub>{t.teachingMode || "Teaching mode not set"} · {t.totalCases} monitoring case(s) so far</Sub>
          <View style={styles.wrap}>
            <Chip value={t.accountStatus} label={`Account ${t.accountStatus}`} />
            {t.openCase ? <Chip value={t.openCase.status} label={`Monitoring: ${statusLabel(t.openCase.status)}`} /> : null}
          </View>
          <Button title="Performance" outline
            onPress={() => navigation.navigate("AdminTutorPerformance", { tutorId: t.tutorId })} />
          {t.openCase ? (
            <Button title="Open case" outline onPress={() => open(t.openCase.monitoringId)} />
          ) : startFor === t.tutorId ? (
            <StartForm tutor={t} reasons={state.data.data.reasons} onCancel={() => setStartFor(null)}
              onDone={id => { setStartFor(null); open(id); }} />
          ) : (
            <Button title="Place under monitoring" outline onPress={() => setStartFor(t.tutorId)} />
          )}
        </Card>
      ))}
    </Screen>
  );
}

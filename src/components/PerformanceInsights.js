// Performance insights for a student, their parent and their tutor: trend, risk level with its
// reasons, strengths, topics to improve and suggestions. Everything comes from recorded results
// and attendance; the levels are fixed rules, explained at the bottom of the section.
import React, { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import colors from "../screens/utils/colors";
import { Card, Title, Sub, Section, Button } from "../screens/Attendance/ui";
import { useLoad } from "../screens/Attendance/api";
import { getInsights } from "../services/performanceApi";

const AMBER = "#B7791F";
const RISK = {
  "Low Risk": ["check-circle", colors.success],
  "Moderate Risk": ["warning", AMBER],
  "High Risk": ["error", colors.danger],
  "Insufficient Data": ["help-outline", colors.muted],
};
const TREND = {
  Improving: ["trending-up", colors.success],
  Declining: ["trending-down", colors.danger],
  Stable: ["trending-flat", colors.primary],
  "Insufficient Data": ["help-outline", colors.muted],
};
const TOPIC = {
  Strong: ["star", colors.success],
  Improving: ["trending-up", colors.success],
  Stable: ["trending-flat", colors.primary],
  Declining: ["trending-down", colors.danger],
  "Needs Attention": ["priority-high", colors.danger],
  "Not Assessed": ["help-outline", colors.muted],
};

export const percent = value => (value == null ? "N/A" : `${Math.round(value * 10) / 10}%`);
const results = count => `${count} result${count === 1 ? "" : "s"}`;

// Always an icon with words, never colour alone.
const Label = ({ map, value }) => {
  const [icon, tint] = map[value] || ["help-outline", colors.muted];
  return (
    <View style={[styles.label, { borderColor: tint }]}>
      <Icon name={icon} size={15} color={tint} />
      <Text style={[styles.labelText, { color: tint }]}>{value}</Text>
    </View>
  );
};
export const RiskLabel = ({ risk }) => <Label map={RISK} value={risk} />;
export const TrendLabel = ({ trend }) => <Label map={TREND} value={trend.status} />;

export const Points = ({ icon, items }) => items.map(text => (
  <View key={text} style={styles.point}>
    <Icon name={icon} size={16} color={colors.muted} />
    <Text style={styles.pointText}>{text}</Text>
  </View>
));

const Bar = ({ label, value }) => (
  <View style={styles.bar}>
    <Text style={styles.barLabel}>{label}</Text>
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${Math.max(0, Math.min(100, value))}%` }]} />
    </View>
    <Text style={styles.barValue}>{percent(value)}</Text>
  </View>
);

const trendMessage = (trend, mine) => {
  const who = mine ? "Your" : "The student's";
  if (trend.status === "Improving") return `${who} academic performance is improving.`;
  if (trend.status === "Declining") return `${who} recent assessment performance has declined. Additional revision may help.`;
  if (trend.status === "Stable") return `${who} academic performance is stable.`;
  return "Not enough assessment history is available to identify a reliable performance trend.";
};

const TrendDetail = ({ trend }) => trend.change == null ? null : (
  <>
    <Bar label="Previous" value={trend.previous} />
    <Bar label="Recent" value={trend.recent} />
    <Sub>Change: {trend.change > 0 ? "+" : ""}{Math.round(trend.change * 10) / 10} points, from {results(trend.resultsUsed)}.</Sub>
  </>
);

const TopicRow = ({ topic }) => (
  <View style={styles.topic}>
    <View style={styles.flex}>
      <Text style={styles.topicName}>{topic.topicName}</Text>
      <Sub>
        {topic.assessments
          ? `Average ${percent(topic.average)} · latest ${percent(topic.latest)} · ${results(topic.assessments)}`
          : "No results yet"}
      </Sub>
      <Sub>{topic.recommendation}</Sub>
      {topic.feedback ? <Sub>Tutor feedback: {topic.feedback}</Sub> : null}
    </View>
    <Label map={TOPIC} value={topic.status} />
  </View>
);

const Subject = ({ subject, showActions }) => {
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <Title>{subject.courseTitle}</Title>
      <View style={styles.row}>
        <RiskLabel risk={subject.risk} />
        <TrendLabel trend={subject.trend} />
      </View>
      <Sub>Average {percent(subject.average)} ({results(subject.results)}) · attendance {percent(subject.attendancePercentage)}</Sub>
      <TrendDetail trend={subject.trend} />
      {subject.reasons.length ? <Text style={styles.heading}>Reasons</Text> : null}
      <Points icon="chevron-right" items={subject.reasons} />
      {subject.outlook ? <Sub>Estimate: {subject.outlook}</Sub> : null}
      {subject.note ? <Sub>{subject.note}</Sub> : null}
      {showActions && subject.actions.length ? (
        <>
          <Text style={styles.heading}>Recommended actions</Text>
          <Points icon="lightbulb-outline" items={subject.actions} />
        </>
      ) : null}
      {subject.topics.length ? (
        <TouchableOpacity style={styles.toggle} onPress={() => setOpen(!open)} accessibilityRole="button"
          accessibilityState={{ expanded: open }}>
          <Text style={styles.toggleText}>{open ? "Hide topics" : `Show topics (${subject.topics.length})`}</Text>
          <Icon name={open ? "expand-less" : "expand-more"} size={20} color={colors.primary} />
        </TouchableOpacity>
      ) : <Sub>This subject has no topics yet.</Sub>}
      {open ? subject.topics.map(t => <TopicRow key={t.topicId} topic={t} />) : null}
    </Card>
  );
};

// viewer: "student" | "parent" | "tutor". Pass onOpenPlan to give a tutor the advice button.
export default function PerformanceInsights({ viewer = "student", studentId, refreshKey, onOpenPlan }) {
  const { data, error, loading, reload } = useLoad(() => getInsights(viewer, studentId), [viewer, studentId, refreshKey]);
  // While another student is loading, the previous student's insights must not stay on screen.
  const current = data && (viewer === "student" || data.studentId === Number(studentId)) ? data : null;

  if (!current) {
    return (
      <View>
        <Section>Performance insights</Section>
        <Card>
          {error && !loading ? (
            <>
              <Text style={styles.error}>{error}</Text>
              <Button title="Retry" outline onPress={reload} />
            </>
          ) : <ActivityIndicator color={colors.primary} />}
        </Card>
      </View>
    );
  }

  const { trend, risk, strengths, toImprove, suggestions, subjects, limits } = current;
  const mine = viewer === "student";
  return (
    <View>
      <Section>Performance insights</Section>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Card>
        <Title>Performance trend</Title>
        <View style={styles.row}><TrendLabel trend={trend} /></View>
        <Sub>{trendMessage(trend, mine)}</Sub>
        <TrendDetail trend={trend} />
        <Sub>Current average: {percent(current.average)} ({results(current.results)})</Sub>
        <Sub>
          {current.attendancePercentage == null ? "Attendance data is not available."
            : `Attendance: ${percent(current.attendancePercentage)} (${current.attendanceRecords} classes)`}
        </Sub>
      </Card>

      <Card>
        <Title>Academic risk</Title>
        <View style={styles.row}><RiskLabel risk={risk} /></View>
        <Sub>
          {risk === "Insufficient Data"
            ? "Not enough information for a reliable performance assessment. At least 3 results in one subject are needed."
            : "The highest level among the subjects below. It is a guide for support, not a mark or a penalty."}
        </Sub>
      </Card>

      <Card>
        <Title>Academic strengths</Title>
        {strengths.length
          ? <Points icon="star" items={strengths.map(t => `${t.topicName}: ${percent(t.average)} (${results(t.assessments)})`)} />
          : <Sub>{current.results ? "No topic has reached the strong level yet." : "Topic-wise analysis will appear when assessments are available."}</Sub>}
      </Card>

      <Card>
        <Title>Areas requiring improvement</Title>
        {toImprove.length
          ? <Points icon="priority-high" items={toImprove.map(t => `${t.topicName}: latest ${percent(t.latest)}. ${t.recommendation}.`)} />
          : <Sub>{current.results ? "No weak or declining topics in published results." : "Topic-wise analysis will appear when assessments are available."}</Sub>}
      </Card>

      {suggestions.length ? (
        <Card>
          <Title>{mine ? "Suggestions for you" : "Suggestions for the student"}</Title>
          <Points icon="lightbulb-outline" items={suggestions} />
        </Card>
      ) : null}
      {onOpenPlan && subjects.length ? <Button title="Recommend topics or give advice" outline onPress={() => onOpenPlan(current)} /> : null}

      <Section>By subject</Section>
      {subjects.length ? null : <Card><Sub>No current subjects.</Sub></Card>}
      {subjects.map(s => <Subject key={s.courseId} subject={s} showActions={viewer === "tutor"} />)}
      <Text style={styles.method}>
        How this works: fixed rules compare published results, topic results, attendance, overdue assignments and
        tutor ratings. A result below {percent(limits.weak)} is low, and a change of more than {limits.trendMargin} points
        is a trend. Missing marks are never counted as zero, and no future mark is predicted.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginVertical: 6 },
  label: {
    flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderRadius: 20,
    paddingHorizontal: 9, paddingVertical: 3, alignSelf: "flex-start",
  },
  labelText: { fontSize: 12, fontWeight: "700" },
  heading: { fontSize: 13, fontWeight: "700", color: colors.text, marginTop: 10 },
  point: { flexDirection: "row", gap: 6, marginTop: 6 },
  pointText: { flex: 1, fontSize: 13, color: colors.text },
  bar: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 },
  barLabel: { width: 60, fontSize: 12, color: colors.muted },
  track: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.lightGray, overflow: "hidden" },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.primary },
  barValue: { width: 48, textAlign: "right", fontSize: 12, fontWeight: "700", color: colors.text },
  topic: {
    flexDirection: "row", alignItems: "flex-start", gap: 8, paddingVertical: 10,
    borderTopWidth: 1, borderTopColor: colors.border,
  },
  topicName: { fontSize: 14, fontWeight: "600", color: colors.text },
  toggle: { flexDirection: "row", alignItems: "center", marginTop: 10, minHeight: 32 },
  toggleText: { color: colors.primary, fontWeight: "700", fontSize: 13 },
  error: { color: colors.danger, marginBottom: 8 },
  method: { fontSize: 12, color: colors.muted, marginBottom: 14 },
});

// Pieces shared by the learning goal screens and the dashboard card.
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import colors from "../utils/colors";
import { Badge, Card, Sub, Title } from "../Attendance/ui";
import { niceDate } from "../Attendance/api";

// Reuses the colours the shared badge already knows.
const STATUS = { Completed: "Present", Overdue: "Absent", Pending: "Late", "In Progress": "Scheduled" };

export const ACTIVITIES = [
  { value: "Classes", label: "Classes attended", note: "Counted from your accepted attendance" },
  { value: "StudyHours", label: "Study hours", note: "Attended classes and completed study tasks" },
  { value: "StudyTasks", label: "Self-study tasks", note: "Completed in your Smart Study Plan" },
  { value: "Topics", label: "Course topics", note: "Covered in classes you attended" },
  { value: "Assignments", label: "Assignments", note: "Submitted assignments" },
  { value: "Other", label: "Other (e.g. a course milestone)", note: "You update the progress yourself" },
];

export const GoalProgress = ({ goal }) => (
  <>
    <View style={styles.head}>
      <Text style={styles.count}>{goal.completed} of {goal.target} {goal.unit}</Text>
      <Text style={styles.percent}>{goal.percentage}%</Text>
    </View>
    <View style={styles.track} accessibilityLabel={`${goal.percentage}% complete`}>
      <View style={[styles.fill, {
        width: `${goal.percentage}%`,
        backgroundColor: goal.status === "Overdue" ? colors.danger : goal.status === "Completed" ? colors.success : colors.primary,
      }]} />
    </View>
  </>
);

export const GoalCard = ({ goal, onPress }) => (
  <Card onPress={onPress}>
    <Title>{goal.title}</Title>
    <Sub>{goal.courseTitle}</Sub>
    <View style={styles.row}>
      <Badge status="Scheduled" label={goal.period} />
      <Badge status={STATUS[goal.status]} label={goal.status} />
    </View>
    <GoalProgress goal={goal} />
    <Sub>Remaining: {goal.remaining} {goal.unit} · Deadline: {niceDate(goal.endDate)}</Sub>
  </Card>
);

export const AchievementCard = ({ badge }) => (
  <Card>
    <View style={styles.badgeRow}>
      <View style={[styles.icon, badge.earned && styles.iconEarned]}>
        <Icon name={badge.icon} size={26} color={badge.earned ? colors.white : colors.muted} />
      </View>
      <View style={styles.flex}>
        <Title>{badge.name}</Title>
        <Sub>{badge.description}</Sub>
        <Sub>{badge.earned ? `Earned on ${niceDate(badge.earnedOn)}` : `Progress: ${badge.current} of ${badge.target}`}</Sub>
      </View>
    </View>
  </Card>
);

const styles = StyleSheet.create({
  head: { flexDirection: "row", justifyContent: "space-between", gap: 8, marginTop: 8 },
  count: { flex: 1, color: colors.text },
  percent: { fontWeight: "700", color: colors.text },
  track: { height: 9, borderRadius: 5, backgroundColor: colors.progressBackground, marginTop: 4, marginBottom: 6, overflow: "hidden" },
  fill: { height: 9, borderRadius: 5 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  badgeRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  icon: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: colors.progressBackground },
  iconEarned: { backgroundColor: colors.primary },
  flex: { flex: 1 },
});

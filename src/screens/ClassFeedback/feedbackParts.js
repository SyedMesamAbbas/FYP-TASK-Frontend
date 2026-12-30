// Shared pieces of the class feedback screens.
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Card, Sub, Title } from "../Attendance/ui";
import { niceDate, niceTime } from "../Attendance/api";
import colors from "../utils/colors";

// Green for the strong levels, amber for the middle one, red for the levels that need work.
const TINTS = {
  Excellent: colors.success, Good: colors.success, "Highly Active": colors.success, Active: colors.success,
  Average: "#B7791F",
  "Needs Improvement": colors.danger, Poor: colors.danger, "Not Submitted": colors.danger, "Less Active": colors.danger,
};

export const classWhen = item => `${niceDate(item.classDate)} · ${niceTime(item.startTime)}`;

export const Level = ({ label, value, comment }) => (
  <View style={styles.level}>
    <Text style={styles.label}>{label}</Text>
    <Text style={[styles.value, { color: TINTS[value] || colors.muted }]}>{value || "No homework rated"}</Text>
    {comment ? <Sub>{comment}</Sub> : null}
  </View>
);

export const FeedbackCard = ({ item, onPress, showStudent }) => (
  <Card onPress={onPress}>
    <Title>{item.courseTitle}{item.topicName ? ` · ${item.topicName}` : ""}</Title>
    {showStudent ? <Sub>{item.studentName}</Sub> : null}
    <Sub>{classWhen(item)} · {item.tutorName}</Sub>
    <Level label="Understanding" value={item.understanding} />
    <Level label="Homework" value={item.homework} />
    <Level label="Participation" value={item.participation} />
    {item.weakAreas.length ? <Sub>Weak areas: {item.weakAreas.map(w => w.topicName).join(", ")}</Sub> : null}
  </Card>
);

const styles = StyleSheet.create({
  level: { marginTop: 6 },
  label: { fontSize: 12, fontWeight: "600", color: colors.muted },
  value: { fontSize: 14, fontWeight: "700" },
});

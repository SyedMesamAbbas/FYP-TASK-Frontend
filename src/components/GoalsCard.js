// Dashboard summary of learning goals and badges. Shows nothing if it cannot be loaded, so the
// dashboard always works.
import React from "react";
import { StyleSheet, View } from "react-native";
import { Badge, Card, Sub, Title } from "../screens/Attendance/ui";
import { api, useLoad } from "../screens/Attendance/api";

const line = (name, p) => (p.current
  ? `${name}: ${p.completed} of ${p.current} goals complete, ${p.percentage}% average`
  : `${name}: no target running`);

export default function GoalsCard({ navigation }) {
  const { data } = useLoad(() => api("learning-goals"), []);
  if (!data) return null;
  const s = data.summary;
  const recent = data.badges.filter(b => b.earned).sort((a, b) => b.earnedOn.localeCompare(a.earnedOn)).slice(0, 3);
  // Current targets with what is done and left, nearest deadline first.
  const current = data.goals.filter(g => g.isCurrent && g.status !== "Completed").slice(0, 3);
  return (
    <Card onPress={() => navigation.navigate("LearningGoals")}>
      <Title>My Learning Goals</Title>
      {s.total ? (
        <>
          <Sub>{s.total} total · {s.completed} completed · {s.inProgress} in progress · {s.overdue} overdue</Sub>
          <Sub>{line("This week", data.weekly)}</Sub>
          <Sub>{line("This month", data.monthly)}</Sub>
          {current.map(g => (
            <Sub key={g.goalId}>{g.title}: {g.completed} of {g.target} {g.unit}, {g.remaining} left ({g.percentage}%)</Sub>
          ))}
        </>
      ) : <Sub>Tap to set your first weekly or monthly goal.</Sub>}
      <Sub>Achievements: {data.badgesEarned} of {data.badges.length} badges earned</Sub>
      {recent.length ? (
        <View style={styles.row}>{recent.map(b => <Badge key={b.code} status="Present" label={b.name} />)}</View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 } });

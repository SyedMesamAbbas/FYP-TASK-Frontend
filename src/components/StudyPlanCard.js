// Dashboard summary of the study plan. Shows nothing if it cannot be loaded, so the
// dashboard always works.
import React from "react";
import { StyleSheet, View } from "react-native";
import { Card, Title, Sub, Badge } from "../screens/Attendance/ui";
import { api, useLoad } from "../screens/Attendance/api";

export default function StudyPlanCard({ navigation }) {
  const { data } = useLoad(() => api("study-plan"), []);
  if (!data) return null;
  const pending = data.today.filter(t => t.status === "Pending");
  const weak = data.weakTopics;
  return (
    <Card onPress={() => navigation.navigate("StudyPlan")}>
      <Title>Smart Study Plan</Title>
      <Sub>
        {!data.configured ? "Tap to choose your study time and start your plan."
          : pending.length ? `Today: ${pending.slice(0, 3).map(t => `${t.topicName} (${t.minutes} min)`).join(", ")}`
          : "No study tasks left for today."}
      </Sub>
      {weak.length ? (
        <Sub>Weak topics: {weak.slice(0, 3).map(t => t.topicName).join(", ")}{weak.length > 3 ? ` and ${weak.length - 3} more` : ""}</Sub>
      ) : null}
      <View style={styles.row}>
        {pending.length ? <Badge status="Late" label={`${pending.length} pending today`} /> : null}
        {data.missed.length ? <Badge status="Absent" label={`${data.missed.length} missed`} /> : null}
        {data.recommendations.length ? <Badge status="Scheduled" label="Advice from tutor" /> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 } });

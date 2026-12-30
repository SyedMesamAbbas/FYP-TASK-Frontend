// Dashboard summary for tutors. Shows nothing if it cannot be loaded, so the dashboard always works.
import React from "react";
import { Card, Title, Sub } from "../screens/Attendance/ui";
import { useLoad } from "../screens/Attendance/api";
import { getWorkload, hours, percent } from "../services/workloadApi";

export default function WorkloadCard({ navigation }) {
  const { data } = useLoad(() => getWorkload(), []);
  if (!data) return null;
  const { day, week, activeStudents } = data;
  const warnings = week.warnings.length;
  return (
    <Card onPress={() => navigation.navigate("TutorWorkload")}>
      <Title>My Workload</Title>
      <Sub>Today: {day.totals.classes} class{day.totals.classes === 1 ? "" : "es"}, {hours(day.totals.scheduledMinutes)}</Sub>
      <Sub>
        This week: {hours(week.totals.scheduledMinutes)} of {hours(week.totals.availableMinutes)} available
        ({percent(week.totals.utilization)})
      </Sub>
      <Sub>Active students: {activeStudents.count}</Sub>
      {warnings ? <Sub>⚠ {warnings} schedule warning{warnings === 1 ? "" : "s"}</Sub> : null}
    </Card>
  );
}

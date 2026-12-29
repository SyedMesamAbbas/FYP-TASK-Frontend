// Dashboard summary for tutors. Shows nothing if it cannot be loaded, so the dashboard always works.
import React from "react";
import { Card, Title, Sub } from "../screens/Attendance/ui";
import { useLoad } from "../screens/Attendance/api";
import { getEarlyWarnings } from "../services/performanceApi";

export default function EarlyWarningCard({ navigation }) {
  const { data } = useLoad(getEarlyWarnings, []);
  if (!data) return null;
  const count = data.highRisk + data.moderateRisk;
  return (
    <Card onPress={() => navigation.navigate("EarlyWarnings")}>
      <Title>Early Warnings</Title>
      <Sub>
        {count
          ? `${count} student${count === 1 ? " needs" : "s need"} attention · high risk: ${data.highRisk}, moderate risk: ${data.moderateRisk}`
          : "No students need attention right now."}
      </Sub>
    </Card>
  );
}

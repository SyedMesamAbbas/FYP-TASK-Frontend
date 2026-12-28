// Student: assigned assessments and published results. route.params.initialFilter preselects a tab.
import React, { useState } from "react";
import { Screen, Card, Title, Sub, Empty, Button, Tabs } from "../Attendance/ui";
import { useLoad } from "../Attendance/api";
import { StatusBadge } from "./AssessmentUi";
import { api, ASSESSMENT_TYPES, day, dayTime } from "./academicApi";

export default function StudentAssessments({ navigation, route }) {
  const [filter, setFilter] = useState(route.params?.initialFilter || "All");
  const state = useLoad(() => api("student/assessments"), []);

  return (
    <Screen navigation={navigation} title="Assessments & Results" state={state}>
      {items => {
        const shown = items.filter(a =>
          filter === "Available" ? a.assessmentType === "Assignment"
            : filter === "My Submissions" ? !!a.submittedAt
              : filter === "Results" ? a.published : true);
        return (
          <>
            <Button title="My progress dashboard"
              onPress={() => navigation.navigate("AcademicDashboard", { path: "academics/me", title: "My Progress" })} />
            <Tabs options={["All", "Available", "My Submissions", "Results"]} value={filter} onChange={setFilter} />
            {shown.length === 0 ? <Empty>Nothing here yet.</Empty> : null}
            {shown.map(a => (
              <Card key={a.assessmentId}
                onPress={() => navigation.navigate("StudentAssessmentDetail", { assessmentId: a.assessmentId })}>
                <Title>{a.title}</Title>
                <Sub>{a.courseTitle} · {ASSESSMENT_TYPES[a.assessmentType]} · {day(a.assessmentDate)}</Sub>
                {a.submissionDeadline ? <Sub>Due {dayTime(a.submissionDeadline)}</Sub> : null}
                {a.submissionStatus ? <StatusBadge label={a.submissionStatus} /> : null}
                {a.result ? <StatusBadge label={a.result} /> : null}
              </Card>
            ))}
          </>
        );
      }}
    </Screen>
  );
}

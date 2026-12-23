// Tutor: list of assessments. route.params.examsOnly shows Mid-Term and Final only.
import React, { useState } from "react";
import { Screen, Card, Title, Sub, Empty, Button, Dropdown } from "../Attendance/ui";
import { useLoad } from "../Attendance/api";
import { StatusBadge } from "./AssessmentUi";
import { api, ASSESSMENT_TYPES, day } from "./academicApi";

export default function TutorAssessments({ navigation, route }) {
  const examsOnly = !!route.params?.examsOnly;
  const [type, setType] = useState("All");
  const state = useLoad(
    () => api(examsOnly ? "assessments?type=MidTerm,Final" : "assessments"),
    [examsOnly],
  );
  const typeKeys = examsOnly ? ["MidTerm", "Final"] : Object.keys(ASSESSMENT_TYPES);

  return (
    <Screen navigation={navigation} title={examsOnly ? "Mid-Term & Final Exams" : "Assessments"} state={state}>
      {items => {
        const shown = items.filter(a => type === "All" || a.assessmentType === type);
        return (
          <>
            <Button
              title={examsOnly ? "Schedule an exam" : "Create assessment"}
              onPress={() => navigation.navigate("TutorAssessmentForm", {
                initialType: examsOnly ? (type === "All" ? "MidTerm" : type) : "Quiz",
              })}
            />
            <Button title="Topic-wise performance and student progress" outline
              onPress={() => navigation.navigate("TutorProgress")} />
            <Dropdown label="Filter by type" selected={[type]} onChange={v => setType(v[0])}
              options={[{ value: "All", label: "All" },
                ...typeKeys.map(k => ({ value: k, label: ASSESSMENT_TYPES[k] }))]} />
            {shown.length === 0 ? <Empty>No assessments yet.</Empty> : null}
            {shown.map(a => (
              <Card key={a.assessmentId}
                onPress={() => navigation.navigate("TutorAssessmentDetail", { assessmentId: a.assessmentId })}>
                <Title>{a.title}{a.retakeOfAssessmentId != null ? " (retake)" : ""}</Title>
                <Sub>{a.courseTitle} · {ASSESSMENT_TYPES[a.assessmentType]} · {day(a.assessmentDate)}</Sub>
                <Sub>Results published: {a.publishedCount}/{a.studentCount}</Sub>
                <StatusBadge label={a.status} />
              </Card>
            ))}
          </>
        );
      }}
    </Screen>
  );
}

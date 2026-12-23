// Student: assessment details, result, and assignment submission.
import React, { useState } from "react";
import { Screen, Card, Title, Sub, Section, Button } from "../Attendance/ui";
import { useLoad } from "../Attendance/api";
import { StatusBadge } from "./AssessmentUi";
import { api, ASSESSMENT_TYPES, day, dayTime, download, num, percent, pickFiles, runAction, submitAssignment } from "./academicApi";

export default function StudentAssessmentDetail({ navigation, route }) {
  const { assessmentId } = route.params;
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const state = useLoad(() => api(`student/assessments/${assessmentId}`), [assessmentId]);

  const submit = async () => {
    setBusy(true);
    const ok = await runAction(() => submitAssignment(assessmentId, files));
    setBusy(false);
    if (ok) {
      setFiles([]);
      state.reload();
    }
  };

  return (
    <Screen navigation={navigation} title="Assessment" state={state}>
      {a => (
        <>
          <Card>
            <Title>{a.title}</Title>
            <Sub>{a.courseTitle} · {ASSESSMENT_TYPES[a.assessmentType]} · {a.tutorName}</Sub>
            <Sub>Date: {day(a.assessmentDate)}</Sub>
            {a.submissionDeadline ? <Sub>Deadline: {dayTime(a.submissionDeadline)}</Sub> : null}
            <Sub>Total {num(a.totalMarks)} · passing {num(a.passingMarks)}</Sub>
            {a.topics.length ? <Sub>Topics: {a.topics.join(", ")}</Sub> : null}
            {a.description ? <Sub>{a.description}</Sub> : null}
            {a.instructions ? <Sub>Instructions: {a.instructions}</Sub> : null}
          </Card>
          <Card>
            {a.published ? (
              <>
                <Title>Result: {a.isAbsent ? "Absent" : `${num(a.marks)}/${num(a.totalMarks)} · ${percent(a.percentage)}`}</Title>
                <StatusBadge label={a.result} />
                {a.feedback ? <Sub>Feedback: {a.feedback}</Sub> : null}
              </>
            ) : <Sub>Marks and feedback appear after your tutor publishes them.</Sub>}
          </Card>
          {a.submissionStatus ? (
            <>
              <Section>My submission</Section>
              <Card>
                <StatusBadge label={a.submissionStatus} />
                {a.submittedAt ? <Sub>Submitted {dayTime(a.submittedAt)}</Sub> : null}
                {a.files.map(f => (
                  <Button key={f.fileId} outline title={`Download ${f.originalName}`}
                    onPress={() => download(`academics/files/${f.fileId}`, f.originalName)} />
                ))}
                {a.canSubmit ? (
                  <>
                    {files.map((f, i) => <Sub key={i}>Selected: {f.name}</Sub>)}
                    <Button title="Choose files" outline disabled={busy} onPress={async () => {
                      const chosen = await pickFiles();
                      if (chosen.length) setFiles(chosen);
                    }} />
                    <Button title={a.submittedAt ? "Replace submission" : "Submit assignment"}
                      busy={busy} disabled={!files.length} onPress={submit} />
                  </>
                ) : a.submitBlockedReason ? <Sub>{a.submitBlockedReason}</Sub> : null}
              </Card>
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
}

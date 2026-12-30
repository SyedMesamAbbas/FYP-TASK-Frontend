// Tutor: finished courses that need a final quiz, and all final quizzes with their results.
import React, { useState } from "react";
import { View } from "react-native";
import { Screen, Card, Title, Sub, Section, Empty, Button } from "../Attendance/ui";
import { useLoad } from "../Attendance/api";
import { StatusBadge } from "../Assessment/AssessmentUi";
import { api, confirm, day, percent, runAction } from "../Assessment/academicApi";

export default function TutorFinalQuizzes({ navigation }) {
  const state = useLoad(() => api("final-quiz/tutor"), []);
  const [busy, setBusy] = useState(false);

  const open = quizId => navigation.navigate("FinalQuizForm", { quizId });
  const retake = quiz =>
    confirm("Give a retake", "A draft copy of this quiz is made for the students who failed. You can change its questions before publishing.",
      async () => {
        if (busy) return;
        setBusy(true);
        let quizId = null;
        const ok = await runAction(async () => {
          const result = await api(`final-quiz/${quiz.quizId}/retake`, "POST", {});
          quizId = result.quizId;
          return result;
        });
        setBusy(false);
        if (ok) open(quizId);
        else state.reload();
      });
  const remove = quiz =>
    confirm("Delete draft", `Delete the draft of "${quiz.title}"?`, async () => {
      if (await runAction(() => api(`final-quiz/${quiz.quizId}`, "DELETE"))) state.reload();
    });

  return (
    <Screen navigation={navigation} title="Final Quizzes" state={state}>
      {({ courses, quizzes, passPercentage }) => (
        <>
          <Section>Completed courses without a final quiz</Section>
          {!courses.length ? (
            <Empty>None. A course appears here when all its classes are completed, or when you end its study group.</Empty>
          ) : null}
          {courses.map(c => (
            <Card key={`${c.courseId}-${c.studyGroupId}-${c.studentId}`}>
              <Title>{c.courseTitle}</Title>
              {c.groupName ? <Sub>Group: {c.groupName}</Sub> : null}
              <Sub>{c.students.join(", ")}</Sub>
              {c.topics.length ? (
                <Button title="Create final quiz" onPress={() => navigation.navigate("FinalQuizForm", { course: c })} />
              ) : <Sub>This course has no topics yet. Ask the Admin to add them first.</Sub>}
            </Card>
          ))}

          <Section>My final quizzes (pass mark {percent(passPercentage)})</Section>
          {!quizzes.length ? <Empty>No final quizzes yet.</Empty> : null}
          {quizzes.map(q => (
            <Card key={q.quizId}>
              <Title>{q.title}{q.isRetake ? " (retake)" : ""}</Title>
              <Sub>{q.groupName ? `Group: ${q.groupName} · ` : ""}{q.questionCount} questions · {day(q.date)}</Sub>
              <StatusBadge label={q.status} />
              {q.students.map(s => (
                <View key={s.studentId}>
                  <Sub>
                    {s.studentName}
                    {q.status === "Draft" ? "" : s.submitted ? `: ${percent(s.percentage)}, ${s.passed ? "Pass" : "Fail"}` : ": not taken yet"}
                  </Sub>
                  {s.submitted ? (
                    <Button outline title={`Performance of ${s.studentName}`}
                      onPress={() => navigation.navigate("FinalQuizPerformance", { attemptId: s.attemptId })} />
                  ) : null}
                </View>
              ))}
              {q.students.some(s => s.canRetake) ? (
                <Button title="Give a retake" busy={busy} onPress={() => retake(q)} />
              ) : null}
              <Button outline={q.status !== "Draft"} title={q.status === "Draft" ? "Edit and publish" : "View questions"}
                onPress={() => open(q.quizId)} />
              {q.status === "Draft" ? <Button outline danger title="Delete draft" onPress={() => remove(q)} /> : null}
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}

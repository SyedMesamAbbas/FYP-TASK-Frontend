// Final Quiz Performance, for both roles.
// route.params: { quizId } for the student's own result, { attemptId } for a tutor.
import React from "react";
import { Screen, Card, Title, Sub, Section, Button } from "../Attendance/ui";
import { useLoad } from "../Attendance/api";
import { FileRow, Metrics, PercentBars, StatusBadge } from "../Assessment/AssessmentUi";
import { api, dayTime, num, percent } from "../Assessment/academicApi";
import QuizOptions from "./QuizOptions";

export default function FinalQuizPerformance({ navigation, route }) {
  const { quizId, attemptId } = route.params;
  const forTutor = attemptId != null;
  const state = useLoad(
    () => api(forTutor ? `final-quiz/tutor/attempts/${attemptId}/performance` : `final-quiz/student/${quizId}/performance`),
    [quizId, attemptId],
  );

  return (
    <Screen navigation={navigation} title="Final Quiz Performance" state={state}>
      {r => (
        <>
          <Card>
            <Title>{r.courseName}{r.isRetake ? " (retake)" : ""}</Title>
            <Sub>{forTutor ? `Student: ${r.studentName}` : `Tutor: ${r.tutorName}`}</Sub>
            <Sub>Submitted {dayTime(r.submittedAt)}</Sub>
            <StatusBadge label={r.passed ? "Passed" : "Failed"} />
          </Card>
          <Metrics items={[
            ["Percentage", percent(r.percentage)], ["Result", r.passed ? "Pass" : "Fail"],
            ["Marks", `${num(r.obtainedMarks)}/${num(r.totalMarks)}`], ["Pass mark", percent(r.passPercentage)],
            ["Correct", r.correctAnswers], ["Incorrect", r.incorrectAnswers],
            ["Total questions", r.totalQuestions],
          ]} />

          {!forTutor && r.certificate ? (
            <Card>
              <Title>Certificate {r.certificate.certificateNumber}</Title>
              <FileRow navigation={navigation} label="Certificate" name={`${r.certificate.certificateNumber}.pdf`}
                path={`final-quiz/certificates/${r.certificate.certificateId}/pdf`} />
            </Card>
          ) : null}
          {forTutor && r.certificate ? <Card><Sub>Certificate issued: {r.certificate.certificateNumber}</Sub></Card> : null}
          {!forTutor && !r.passed ? (
            <Card><Sub>A certificate needs {percent(r.passPercentage)}. Your tutor can give you a retake.</Sub></Card>
          ) : null}

          {r.course ? (
            <>
              <Section>Course with you</Section>
              <Metrics items={[
                ["Classes completed", `${r.course.completedClasses}/${r.course.totalClasses}`],
                ["Attendance", r.course.attendanceRecords ? percent(r.course.attendancePercentage) : "-"],
              ]} />
            </>
          ) : null}

          <Section>Topic-wise performance</Section>
          <PercentBars weakBelow={r.weakBelow}
            values={r.topics.map(t => [`${t.topicName} (${t.correctAnswers}/${t.totalQuestions}, ${t.status})`, t.percentage])} />

          {r.attempts.length > 1 ? (
            <>
              <Section>All attempts</Section>
              {r.attempts.map(a => (
                <Card key={a.attemptId}>
                  <Sub>Attempt {a.number} · {dayTime(a.submittedAt)} · {percent(a.percentage)}</Sub>
                  <StatusBadge label={a.passed ? "Passed" : "Failed"} />
                  {a.attemptId !== r.attemptId ? (
                    <Button outline title="Open" onPress={() => navigation.push("FinalQuizPerformance",
                      forTutor ? { attemptId: a.attemptId } : { quizId: a.quizId })} />
                  ) : null}
                </Card>
              ))}
            </>
          ) : null}

          <Section>Questions</Section>
          {r.questions.map((q, i) => (
            <Card key={q.questionId}>
              <Title>{i + 1}. {q.questionText}</Title>
              <Sub>Topic: {q.topicName} · {q.isCorrect ? "Correct" : "Incorrect"}</Sub>
              <QuizOptions question={q} selected={q.selectedOption} correct={q.correctOption} />
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}

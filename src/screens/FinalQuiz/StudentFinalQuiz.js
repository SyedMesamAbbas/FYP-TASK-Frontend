// Student: the list of final quizzes, and the screen to take one.
import React, { useState } from "react";
import { Alert } from "react-native";
import { Screen, Card, Title, Sub, Section, Empty, Button } from "../Attendance/ui";
import { useLoad } from "../Attendance/api";
import { StatusBadge } from "../Assessment/AssessmentUi";
import { api, confirm, day, percent } from "../Assessment/academicApi";
import QuizOptions from "./QuizOptions";

export default function StudentFinalQuizzes({ navigation }) {
  const state = useLoad(() => api("final-quiz/student"), []);
  return (
    <Screen navigation={navigation} title="Final Quizzes" state={state}>
      {quizzes => (
        <>
          <Button outline title="My certificates" onPress={() => navigation.navigate("MyCertificates")} />
          <Section>Course completion quizzes</Section>
          {!quizzes.length ? <Empty>No final quizzes yet. Your tutor adds one after you complete a course.</Empty> : null}
          {quizzes.map(q => (
            <Card key={q.quizId}>
              <Title>{q.title}{q.isRetake ? " (retake)" : ""}</Title>
              <Sub>{q.tutorName} · {day(q.date)} · {q.totalQuestions} questions</Sub>
              {q.status !== "Available" ? <Sub>Result: {percent(q.percentage)}</Sub> : null}
              <StatusBadge label={q.status} />
              {q.status === "Available" ? (
                <Button title="Take quiz" onPress={() => navigation.navigate("StudentFinalQuiz", { quizId: q.quizId })} />
              ) : (
                <Button outline title="View performance"
                  onPress={() => navigation.navigate("FinalQuizPerformance", { quizId: q.quizId })} />
              )}
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}

export function StudentFinalQuiz({ navigation, route }) {
  const { quizId } = route.params;
  const state = useLoad(() => api(`final-quiz/student/${quizId}`), [quizId]);
  const [answers, setAnswers] = useState({}); // questionId: letter
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const showResult = () => navigation.replace("FinalQuizPerformance", { quizId });

  const submit = () =>
    confirm("Submit final quiz", "You can submit only once, and answers cannot be changed afterwards. Submit now?",
      async () => {
        if (busy) return;
        setBusy(true);
        try {
          const result = await api(`final-quiz/student/${quizId}/submit`, "POST", {
            answers: Object.entries(answers).map(([questionId, option]) => ({ questionId: Number(questionId), option })),
          });
          Alert.alert(result.passed ? "Passed" : "Not passed", result.message);
          showResult();
        } catch (e) {
          Alert.alert("Error", e.message);
          setBusy(false);
          state.reload();
        }
      });

  return (
    <Screen navigation={navigation} title={review ? "Review Answers" : "Final Quiz"} state={state}>
      {quiz => {
        if (quiz.submitted) {
          return (
            <Card>
              <Title>{quiz.title}</Title>
              <Sub>You have already submitted this quiz.</Sub>
              <Button title="View performance" onPress={showResult} />
            </Card>
          );
        }
        const left = quiz.questions.filter(q => !answers[q.questionId]).length;
        return (
          <>
            <Card>
              <Title>{quiz.title}{quiz.isRetake ? " (retake)" : ""}</Title>
              <Sub>{quiz.courseTitle} · {quiz.tutorName}</Sub>
              <Sub>{quiz.questions.length} questions, 1 mark each. Pass mark: {percent(quiz.passPercentage)}</Sub>
              <Sub>You can submit this quiz only once.</Sub>
              {quiz.instructions ? <Sub>{quiz.instructions}</Sub> : null}
            </Card>
            {quiz.questions.map((q, i) => (
              <Card key={q.questionId}>
                <Title>{i + 1}. {q.questionText}</Title>
                <Sub>Topic: {q.topicName}</Sub>
                <QuizOptions question={q} selected={answers[q.questionId]}
                  onChoose={review ? undefined : l => setAnswers(a => ({ ...a, [q.questionId]: l }))} />
              </Card>
            ))}
            {review ? (
              <>
                <Button title="Submit quiz" busy={busy} onPress={submit} />
                <Button outline title="Change answers" disabled={busy} onPress={() => setReview(false)} />
              </>
            ) : (
              <>
                {left ? <Sub>{left} question(s) still need an answer.</Sub> : null}
                <Button title="Review answers" disabled={left > 0} onPress={() => setReview(true)} />
              </>
            )}
          </>
        );
      }}
    </Screen>
  );
}

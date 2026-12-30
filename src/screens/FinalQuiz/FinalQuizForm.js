// Tutor: write the questions of a final quiz, review the whole quiz and publish it.
// route.params: { course } for a new quiz, or { quizId } for an existing one (read-only once published).
import React, { useEffect, useRef, useState } from "react";
import { Alert, Text } from "react-native";
import { Screen, Card, Title, Sub, Section, Empty, Button, Dropdown, Input, Tabs, styles } from "../Attendance/ui";
import { useLoad } from "../Attendance/api";
import { FormModal, StatusBadge } from "../Assessment/AssessmentUi";
import { api, confirm, runAction } from "../Assessment/academicApi";
import QuizOptions, { LETTERS } from "./QuizOptions";

const MAX_QUESTIONS = 100;
const BLANK = {
  topicId: null, questionText: "", optionA: "", optionB: "", optionC: "", optionD: "", correctOption: null,
};

const problemOf = q => {
  const options = LETTERS.map(l => q[`option${l}`].trim());
  if (!q.topicId) return "Choose the topic.";
  if (!q.questionText.trim()) return "Write the question.";
  if (options.some(o => !o)) return "Fill in all four options.";
  if (new Set(options.map(o => o.toLowerCase())).size !== 4) return "The four options must be different.";
  if (!q.correctOption) return "Choose the correct answer.";
  return null;
};

export default function FinalQuizForm({ navigation, route }) {
  const { course } = route.params || {};
  const [quizId, setQuizId] = useState(route.params?.quizId ?? null);
  const [questions, setQuestions] = useState([]);
  const [instructions, setInstructions] = useState("");
  const [editing, setEditing] = useState(null); // { index, question }
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const loaded = useRef(false);
  const unsaved = useRef(false);

  // The quiz is read once; coming back to the screen must not undo what was typed.
  const first = useRef(null);
  const state = useLoad(async () => {
    if (!first.current) {
      first.current = route.params?.quizId ? await api(`final-quiz/tutor/${route.params.quizId}`)
        : { ...course, status: "Draft", questions: [] };
    }
    return first.current;
  }, []);
  useEffect(() => {
    if (state.data && !loaded.current) {
      loaded.current = true;
      setQuestions(state.data.questions);
      setInstructions(state.data.instructions || "");
    }
  }, [state.data]);

  useEffect(() => navigation.addListener("beforeRemove", e => {
    if (!unsaved.current) return;
    e.preventDefault();
    Alert.alert("Leave without saving?", "The questions you changed are not saved yet.", [
      { text: "Stay", style: "cancel" },
      { text: "Leave", style: "destructive", onPress: () => { unsaved.current = false; navigation.dispatch(e.data.action); } },
    ]);
  }), [navigation]);

  const change = next => { unsaved.current = true; setQuestions(next); };
  const setField = key => value => setEditing(e => ({ ...e, question: { ...e.question, [key]: value } }));
  const keepQuestion = () => {
    const error = problemOf(editing.question);
    if (error) return Alert.alert("Check the question", error);
    const next = [...questions];
    next[editing.index] = editing.question;
    change(next);
    setEditing(null);
  };

  const store = async () => {
    const body = {
      courseId: state.data.courseId, studentId: state.data.studentId ?? null,
      studyGroupId: state.data.studyGroupId ?? null, instructions, questions,
    };
    const result = quizId ? await api(`final-quiz/${quizId}`, "PUT", body) : await api("final-quiz", "POST", body);
    setQuizId(result.quizId);
    unsaved.current = false;
    return result;
  };
  const run = async action => {
    if (busy) return;
    setBusy(true);
    const ok = await runAction(action);
    setBusy(false);
    if (ok) navigation.goBack();
  };
  const publish = () =>
    confirm("Publish final quiz", "The student can take it once and is notified now. You cannot change it afterwards.",
      () => run(async () => {
        const saved = await store();
        return api(`final-quiz/${saved.quizId}/publish`, "POST");
      }));

  return (
    <Screen navigation={navigation} title={review ? "Review Final Quiz" : "Final Quiz"} state={state}>
      {data => {
        const draft = data.status === "Draft";
        const topicName = q => data.topics.find(t => t.topicId === q.topicId)?.topicName || q.topicName || "Topic";
        const missing = data.topics.filter(t => !questions.some(q => q.topicId === t.topicId));
        const showAll = review || !draft;
        return (
          <>
            <Card>
              <Title>{data.courseTitle}{data.isRetake ? " (retake)" : ""}</Title>
              <Sub>{data.students.join(", ")}</Sub>
              <Sub>{questions.length} questions, 1 mark each</Sub>
              {!draft ? <StatusBadge label={data.status} /> : null}
            </Card>

            {draft ? (
              <Card>
                <Title>Topics covered: {data.topics.length - missing.length} of {data.topics.length}</Title>
                <Sub>
                  {missing.length ? `Still needs a question: ${missing.map(t => t.topicName).join(", ")}`
                    : "The whole course is covered."}
                </Sub>
              </Card>
            ) : null}

            {draft && !review ? (
              <Input label="Instructions (optional)" value={instructions} multiline maxLength={2000}
                onChangeText={v => { unsaved.current = true; setInstructions(v); }} />
            ) : instructions ? <Card><Sub>{instructions}</Sub></Card> : null}

            <Section>Questions</Section>
            {!questions.length ? <Empty>No questions yet.</Empty> : null}
            {questions.map((q, i) => (
              <Card key={i}>
                <Title>{i + 1}. {q.questionText}</Title>
                <Sub>Topic: {topicName(q)}</Sub>
                {showAll ? <QuizOptions question={q} correct={q.correctOption} />
                  : <Sub>Correct answer: {q.correctOption}. {q[`option${q.correctOption}`]}</Sub>}
                {draft && !review ? (
                  <>
                    <Button outline title="Edit" onPress={() => setEditing({ index: i, question: q })} />
                    <Button outline danger title="Remove"
                      onPress={() => confirm("Remove question", `Remove question ${i + 1}?`,
                        () => change(questions.filter((_, n) => n !== i)))} />
                  </>
                ) : null}
              </Card>
            ))}

            {draft && !review ? (
              <>
                {questions.length < MAX_QUESTIONS ? (
                  <Button title="Add question"
                    onPress={() => setEditing({
                      index: questions.length,
                      question: { ...BLANK, topicId: missing[0]?.topicId ?? null },
                    })} />
                ) : null}
                <Button outline title="Save draft" busy={busy} disabled={!questions.length} onPress={() => run(store)} />
                <Button title="Review quiz" disabled={!questions.length} onPress={() => setReview(true)} />
              </>
            ) : null}
            {draft && review ? (
              <>
                <Button title="Publish quiz" busy={busy} disabled={missing.length > 0} onPress={publish} />
                <Button outline title="Back to editing" onPress={() => setReview(false)} />
              </>
            ) : null}

            {editing ? (
              <FormModal visible title={`Question ${editing.index + 1}`} saveTitle="Keep question"
                onClose={() => setEditing(null)} onSave={keepQuestion}>
                <Dropdown label="Topic" placeholder="Choose the topic"
                  selected={editing.question.topicId ? [editing.question.topicId] : []}
                  onChange={v => setField("topicId")(v[0])}
                  options={data.topics.map(t => ({ value: t.topicId, label: t.topicName }))} />
                <Input label="Question" value={editing.question.questionText} multiline maxLength={1000}
                  onChangeText={setField("questionText")} />
                {LETTERS.map(l => (
                  <Input key={l} label={`Option ${l}`} value={editing.question[`option${l}`]} maxLength={300}
                    onChangeText={setField(`option${l}`)} />
                ))}
                <Text style={styles.fieldLabel}>Correct answer</Text>
                <Tabs options={LETTERS} value={editing.question.correctOption} onChange={setField("correctOption")} />
              </FormModal>
            ) : null}
          </>
        );
      }}
    </Screen>
  );
}

import React, { useState } from "react";
import { View } from "react-native";
import { Button, Card, CheckRow, Empty, Input, Screen, Section, Sub, Title } from "../Attendance/ui";
import { api, niceDate, useLoad } from "../Attendance/api";
import { runAction } from "../Assessment/academicApi";
import { when, who } from "./lessonParts";

const STATUSES = ["Completed", "Partially Completed", "Pending"];

const Form = ({ lesson, navigation }) => {
  const saved = !!lesson.progressUpdatedAt;
  const [status, setStatus] = useState(() =>
    Object.fromEntries(lesson.objectives.map(o => [o.objectiveId, saved ? o.status : null])));
  const [minutes, setMinutes] = useState(String(lesson.actualMinutes ?? lesson.plannedMinutes));
  const [remarks, setRemarks] = useState(lesson.remarks ?? "");
  const [covered, setCovered] = useState(!!lesson.fullyCovered);
  const [busy, setBusy] = useState(false);
  const values = Object.values(status);
  const allDone = values.every(s => s === "Completed");

  if (!lesson.canSaveProgress) return <Empty>Progress can be saved when the class has ended.</Empty>;

  const save = async () => {
    setBusy(true);
    const ok = await runAction(() => api(`lesson-plans/tutor/${lesson.lessonId}/progress`, "PUT", {
      actualMinutes: Number(minutes), fullyCovered: covered && allDone, remarks,
      objectives: lesson.objectives.map(o => ({ objectiveId: o.objectiveId, status: status[o.objectiveId] })),
    }));
    setBusy(false);
    if (ok) navigation.goBack();
  };

  return (
    <>
      <Card>
        <Title>{lesson.title}</Title>
        <Sub>{who(lesson)} · {lesson.topicName}</Sub>
        <Sub>{when(lesson)}</Sub>
      </Card>
      <Section>Learning objectives</Section>
      {lesson.objectives.map(o => (
        <Card key={o.objectiveId}>
          <Title>{o.text}</Title>
          {o.carriedForward ? <Sub>Carried forward from {niceDate(o.originalDate)}</Sub> : null}
          {STATUSES.map(s => (
            <CheckRow key={s} label={s} multi={false} checked={status[o.objectiveId] === s}
              onPress={() => setStatus(all => ({ ...all, [o.objectiveId]: s }))} />
          ))}
        </Card>
      ))}
      <Card>
        <Input label="Actual class duration (minutes)" value={minutes} maxLength={3} keyboardType="number-pad"
          onChangeText={v => setMinutes(v.replace(/\D/g, ""))} />
        <CheckRow label="The planned lesson was fully covered" checked={covered && allDone} disabled={!allDone}
          note={allDone ? null : "Possible when every objective is completed."} onPress={() => setCovered(!covered)} />
        <Input label="Remarks (optional)" value={remarks} maxLength={1000} multiline onChangeText={setRemarks} />
        <Sub>Visible to the student{lesson.groupName ? "s of this group" : ""}.</Sub>
      </Card>
      {!allDone && values.every(Boolean) ? (
        <View><Sub>Unfinished objectives will continue in the next class.</Sub></View>
      ) : null}
      <Button title="Save progress" busy={busy} disabled={!values.every(Boolean) || minutes === ""} onPress={save} />
    </>
  );
};

export default function LessonProgressForm({ navigation, route }) {
  const { lessonId } = route.params;
  const state = useLoad(() => api(`lesson-plans/${lessonId}`), [lessonId]);
  return (
    <Screen navigation={navigation} title="Lesson Progress" state={state}>
      {data => <Form lesson={data.lesson} navigation={navigation} />}
    </Screen>
  );
}

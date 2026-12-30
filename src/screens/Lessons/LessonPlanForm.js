import React, { useState } from "react";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import { Button, Card, Dropdown, Empty, Input, Screen, Section, Sub, Title, styles as ui } from "../Attendance/ui";
import { api, useLoad } from "../Attendance/api";
import { runAction } from "../Assessment/academicApi";
import colors from "../utils/colors";
import { ObjectiveRow, when, who } from "./lessonParts";

const Form = ({ data, navigation }) => {
  const lesson = data.lesson;
  const [form, setForm] = useState({
    topicId: lesson?.topicId ?? null,
    title: lesson?.title ?? "",
    description: lesson?.description ?? "",
    plannedMinutes: String(lesson?.plannedMinutes ?? data.classMinutes),
  });
  const [objectives, setObjectives] = useState(() => {
    const own = (lesson?.objectives || []).filter(o => !o.carriedForward);
    return own.length || lesson || data.carried.length ? own.map(o => ({ objectiveId: o.objectiveId, text: o.text })) : [{ text: "" }];
  });
  const [busy, setBusy] = useState(false);
  const set = values => setForm(f => ({ ...f, ...values }));
  // Objectives of earlier lessons are added by the server and cannot be changed here.
  const carried = lesson ? lesson.objectives.filter(o => o.carriedForward) : data.carried.map(c => c.objective);
  const written = objectives.map(o => ({ ...o, text: o.text.trim() })).filter(o => o.text);
  const ready = form.topicId && form.title.trim() && Number(form.plannedMinutes) > 0 && written.length + carried.length > 0;

  if (lesson ? !lesson.canEdit : !data.canPlan)
    return <Empty>The class has already started, so its plan can no longer be changed.</Empty>;

  const save = async () => {
    setBusy(true);
    const ok = await runAction(() => api(lesson ? `lesson-plans/tutor/${lesson.lessonId}` : "lesson-plans/tutor",
      lesson ? "PUT" : "POST", {
        requestId: data.requestId, studyGroupId: data.studyGroupId, topicId: form.topicId, title: form.title,
        description: form.description, plannedMinutes: Number(form.plannedMinutes), objectives: written,
      }));
    setBusy(false);
    if (ok) navigation.goBack();
  };

  return (
    <>
      <Card>
        <Title>{data.courseTitle}</Title>
        <Sub>{who(data)}</Sub>
        <Sub>{when(data)}</Sub>
      </Card>
      <Card>
        {data.topics.length ? (
          <Dropdown label="Topic" placeholder="Select a topic" selected={[form.topicId]} onChange={v => set({ topicId: v[0] })}
            options={data.topics.map(t => ({ value: t.topicId, label: t.topicName }))} />
        ) : <Sub>This subject has no topics yet. Ask the Admin to add them.</Sub>}
        <Input label="Lesson title" value={form.title} maxLength={200} onChangeText={title => set({ title })} />
        <Input label="Planned duration (minutes)" value={form.plannedMinutes} maxLength={3} keyboardType="number-pad"
          onChangeText={v => set({ plannedMinutes: v.replace(/\D/g, "") })} />
        <Input label="Description or instructions (optional)" value={form.description} maxLength={1000} multiline
          onChangeText={description => set({ description })} />
      </Card>
      {carried.length ? (
        <Card>
          <Title>From earlier lessons</Title>
          <Sub>These unfinished objectives are part of this lesson.</Sub>
          {carried.map(o => <ObjectiveRow key={o.objectiveId} objective={{ ...o, carriedForward: true }} />)}
        </Card>
      ) : null}
      <Section>Learning objectives</Section>
      <Card>
        {objectives.map((o, i) => (
          <View key={i} style={ui.row}>
            <View style={ui.flex}>
              <Input placeholder={`Objective ${i + 1}`} value={o.text} maxLength={300}
                onChangeText={text => setObjectives(list => list.map((x, n) => (n === i ? { ...x, text } : x)))} />
            </View>
            <TouchableOpacity style={styles.remove} accessibilityLabel={`Remove objective ${i + 1}`}
              onPress={() => setObjectives(list => list.filter((_, n) => n !== i))}>
              <Icon name="delete-outline" size={22} color={colors.danger} />
            </TouchableOpacity>
          </View>
        ))}
        <Button title="Add objective" outline disabled={objectives.length >= 30}
          onPress={() => setObjectives(list => [...list, { text: "" }])} />
      </Card>
      <Button title={lesson ? "Save changes" : "Save lesson plan"} busy={busy} disabled={!ready} onPress={save} />
    </>
  );
};

export default function LessonPlanForm({ navigation, route }) {
  const { requestId, studyGroupId } = route.params;
  const state = useLoad(() => api(`lesson-plans/tutor/classes/${requestId}${studyGroupId ? `?studyGroupId=${studyGroupId}` : ""}`),
    [requestId, studyGroupId]);
  return (
    <Screen navigation={navigation} title="Lesson Plan" state={{ ...state, loading: state.loading && !state.data }}>
      {data => <Form data={data} navigation={navigation} />}
    </Screen>
  );
}

const styles = StyleSheet.create({ remove: { padding: 8, marginBottom: 8 } });

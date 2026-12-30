// Create or edit the feedback of one student for one class.
import React, { useState } from "react";
import { Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Button, Card, Dropdown, Empty, Input, Screen, Section, Sub, Title } from "../Attendance/ui";
import { api, useLoad } from "../Attendance/api";
import colors from "../utils/colors";
import { classWhen } from "./feedbackParts";

const Choices = ({ options, value, onChange }) => (
  <View style={styles.row}>
    {options.map(option => {
      const on = value === option;
      return (
        <TouchableOpacity key={option} style={[styles.chip, on && styles.chipOn]} onPress={() => onChange(option)}
          accessibilityRole="radio" accessibilityState={{ selected: on }}>
          <Text style={[styles.chipText, on && styles.chipTextOn]}>{option}</Text>
        </TouchableOpacity>
      );
    })}
  </View>
);

const Fields = ({ form, navigation }) => {
  const saved = form.feedback;
  const [topicId, setTopicId] = useState(saved ? saved.topicId : form.suggestedTopicId);
  const [understanding, setUnderstanding] = useState(saved?.understanding);
  const [homework, setHomework] = useState(saved?.homework || null);
  const [participation, setParticipation] = useState(saved?.participation);
  const [homeworkComment, setHomeworkComment] = useState(saved?.homeworkComment || "");
  const [participationComment, setParticipationComment] = useState(saved?.participationComment || "");
  const [suggestions, setSuggestions] = useState(saved?.suggestions || "");
  const [weak, setWeak] = useState(saved?.weakAreas.map(w => w.topicId) || []);
  const [notes, setNotes] = useState(
    Object.fromEntries((saved?.weakAreas || []).map(w => [w.topicId, w.note])),
  );
  const [busy, setBusy] = useState(false);

  const options = form.topics.map(t => ({ value: t.topicId, label: t.topicName }));

  const save = async () => {
    setBusy(true);
    const body = {
      requestId: form.requestId,
      studyGroupId: form.studyGroupId,
      studentId: form.studentId,
      topicId: topicId || null,
      understanding, homework, participation, homeworkComment, participationComment, suggestions,
      weakAreas: weak.map(id => ({ topicId: id, note: notes[id] })),
    };
    try {
      const result = saved
        ? await api(`class-feedback/tutor/${saved.feedbackId}`, "PUT", body)
        : await api("class-feedback/tutor", "POST", body);
      Alert.alert("Class feedback", result.message);
      navigation.goBack();
    } catch (e) {
      Alert.alert("Error", e.message);
      setBusy(false);
    }
  };

  const submit = () => {
    if (!understanding) return Alert.alert("Required", "Choose the understanding level.");
    if (!participation) return Alert.alert("Required", "Choose the participation level.");
    if (weak.some(id => !(notes[id] || "").trim())) return Alert.alert("Required", "Explain every weak area.");
    Alert.alert(
      saved ? "Update feedback?" : "Save feedback?",
      saved ? "The student will see the new version."
        : `The student and parents will see it. You can edit it for ${form.editDays} days.`,
      [{ text: "Cancel", style: "cancel" }, { text: "Save", onPress: save }],
    );
  };

  if (!form.canEdit) return <Empty>Feedback can only be changed for {form.editDays} days.</Empty>;

  return (
    <>
      <Card>
        <Title>{form.studentName}</Title>
        <Sub>{form.courseTitle}</Sub>
        <Sub>{classWhen(form)}</Sub>
      </Card>
      <Dropdown label="Topic of the class (optional)" placeholder="Select a topic" options={options}
        selected={topicId ? [topicId] : []} onChange={([value]) => setTopicId(value)} />

      <Section>Understanding level</Section>
      <Choices options={form.levels.understanding} value={understanding} onChange={setUnderstanding} />

      <Section>Homework performance (tap again to clear)</Section>
      {form.assignments.length ? (
        <Card>
          <Sub>Recent assignments in this subject:</Sub>
          {form.assignments.map((a, index) => (
            <Sub key={index}>
              • {a.title}: {a.status}{a.obtainedMarks == null ? "" : `, ${a.obtainedMarks}/${a.totalMarks}`}
            </Sub>
          ))}
        </Card>
      ) : null}
      <Choices options={form.levels.homework} value={homework}
        onChange={value => setHomework(value === homework ? null : value)} />
      <Input label="Homework comment (optional)" value={homeworkComment} onChangeText={setHomeworkComment}
        maxLength={500} multiline />

      <Section>Class participation</Section>
      <Choices options={form.levels.participation} value={participation} onChange={setParticipation} />
      <Input label="About the participation (optional)" value={participationComment}
        onChangeText={setParticipationComment} maxLength={500} multiline />

      <Section>Weak areas</Section>
      <Dropdown multi label="Topics the student is struggling with" placeholder="Select topics" options={options}
        selected={weak} onChange={setWeak} />
      {weak.map(id => (
        <Input key={id} label={`${options.find(o => o.value === id)?.label}: what is difficult?`}
          value={notes[id] || ""} onChangeText={text => setNotes(n => ({ ...n, [id]: text }))}
          maxLength={500} multiline />
      ))}

      <Section>Improvement suggestions</Section>
      <Input value={suggestions} onChangeText={setSuggestions} maxLength={1000} multiline
        placeholder="For example: revise the last topic and practise extra exercises." />

      <Button title={saved ? "Update feedback" : "Save feedback"} onPress={submit} busy={busy} />
    </>
  );
};

export default function ClassFeedbackForm({ navigation, route }) {
  const { feedbackId, requestId, studyGroupId, studentId } = route.params;
  const state = useLoad(
    () => api(feedbackId
      ? `class-feedback/tutor/form?feedbackId=${feedbackId}`
      : `class-feedback/tutor/form?requestId=${requestId}&studentId=${studentId}`
        + (studyGroupId ? `&studyGroupId=${studyGroupId}` : "")),
    [feedbackId, requestId, studyGroupId, studentId],
  );
  return (
    <Screen navigation={navigation} title="Class Feedback" state={state}>
      {form => <Fields form={form} navigation={navigation} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 10 },
  chip: {
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, borderRadius: 20,
    paddingHorizontal: 14, paddingVertical: 8,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.text, fontSize: 13, fontWeight: "600" },
  chipTextOn: { color: colors.white },
});

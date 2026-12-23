// Tutor: create a draft, or edit one when route.params.existing is given.
import React, { useState } from "react";
import { Alert, View } from "react-native";
import { Screen, Empty, Button, Dropdown, Input, DateField } from "../Attendance/ui";
import { useLoad } from "../Attendance/api";
import { api, ASSESSMENT_TYPES, runAction } from "./academicApi";

export default function TutorAssessmentForm({ navigation, route }) {
  const { existing, initialType = "Quiz" } = route.params || {};
  const [form, setForm] = useState({
    assessmentType: existing?.assessmentType || initialType,
    courseId: existing?.courseId ?? null,
    studyGroupId: existing?.studyGroupId ?? null,
    topicIds: existing?.topicIds || [],
    title: existing?.title || "",
    description: existing?.description || "",
    instructions: existing?.instructions || "",
    totalMarks: existing ? String(existing.totalMarks) : "",
    passingMarks: existing ? String(existing.passingMarks) : "",
    assessmentDate: existing?.assessmentDate || "",
    deadlineDate: existing?.submissionDeadline?.slice(0, 10) || "",
    deadlineTime: existing?.submissionDeadline?.slice(11, 19) || "23:59:00",
  });
  const [busy, setBusy] = useState(false);
  const state = useLoad(() => api("assessments/options"), []);
  const set = key => value => setForm(f => ({ ...f, [key]: value }));
  const isAssignment = form.assessmentType === "Assignment";

  const problem = () => {
    const total = Number(form.totalMarks);
    const passing = Number(form.passingMarks);
    if (!form.courseId) return "Choose a subject.";
    if (!form.title.trim()) return "Enter a title.";
    if (!(total > 0)) return "Enter total marks above zero.";
    if (form.passingMarks.trim() === "" || !(passing >= 0)) return "Enter passing marks.";
    if (passing > total) return "Passing marks cannot be more than total marks.";
    if (!form.assessmentDate) return "Choose the assessment date.";
    if (isAssignment && !form.deadlineDate) return "Choose the submission deadline.";
    return null;
  };

  const save = async () => {
    const error = problem();
    if (error) return Alert.alert("Check the form", error);
    const { deadlineDate, deadlineTime, ...rest } = form;
    const body = {
      ...rest,
      title: form.title.trim(),
      totalMarks: Number(form.totalMarks),
      passingMarks: Number(form.passingMarks),
      submissionDeadline: isAssignment ? `${deadlineDate}T${deadlineTime}` : null,
    };
    setBusy(true);
    const ok = await runAction(() => existing
      ? api(`assessments/${existing.assessmentId}`, "PUT", body)
      : api("assessments", "POST", body));
    setBusy(false);
    if (ok) navigation.goBack();
  };

  return (
    <Screen navigation={navigation} title={existing ? "Edit Draft" : "New Assessment"} state={state}>
      {courses => {
        const course = courses.find(c => c.courseId === form.courseId);
        return (
          <>
            {courses.length === 0 ? <Empty>You have no enrolled students yet.</Empty> : null}
            <Dropdown label="Assessment type" selected={[form.assessmentType]}
              onChange={v => set("assessmentType")(v[0])}
              options={Object.entries(ASSESSMENT_TYPES).map(([value, label]) => ({ value, label }))} />
            <Dropdown label="Subject" placeholder="Choose subject" selected={[form.courseId]}
              onChange={v => setForm(f => ({ ...f, courseId: v[0], studyGroupId: null, topicIds: [] }))}
              options={courses.map(c => ({ value: c.courseId, label: c.courseTitle, note: `${c.studentCount} student(s)` }))} />
            {course?.groups.length ? (
              <Dropdown label="Students" selected={[form.studyGroupId ?? 0]}
                onChange={v => set("studyGroupId")(v[0] || null)}
                options={[{ value: 0, label: "All my students in this subject" },
                  ...course.groups.map(g => ({ value: g.studyGroupId, label: g.groupName }))]} />
            ) : null}
            {course ? (
              <Dropdown label="Topics covered" placeholder="Choose topics" multi selected={form.topicIds}
                onChange={set("topicIds")}
                options={course.topics.map(t => ({ value: t.topicId, label: t.topicName }))} />
            ) : null}
            <Input label="Title" value={form.title} onChangeText={set("title")} maxLength={150} />
            <Input label="Description" value={form.description} onChangeText={set("description")} multiline maxLength={1000} />
            <Input label="Instructions for students" value={form.instructions} onChangeText={set("instructions")} multiline maxLength={2000} />
            <Input label="Total marks" value={form.totalMarks} onChangeText={set("totalMarks")} keyboardType="decimal-pad" />
            <Input label="Passing marks" value={form.passingMarks} onChangeText={set("passingMarks")} keyboardType="decimal-pad" />
            <View><DateField label="Assessment date" value={form.assessmentDate} onChange={set("assessmentDate")} /></View>
            {isAssignment ? (
              <>
                <View><DateField label="Submission deadline (date)" value={form.deadlineDate} onChange={set("deadlineDate")} /></View>
                <View><DateField label="Submission deadline (time)" mode="time" value={form.deadlineTime} onChange={set("deadlineTime")} /></View>
              </>
            ) : null}
            <Button title="Save draft" busy={busy} onPress={save} />
          </>
        );
      }}
    </Screen>
  );
}

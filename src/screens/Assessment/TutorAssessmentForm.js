// Tutor: create a draft, or edit one when route.params.existing is given.
// A published assignment can change only its title, description, instructions and deadline.
import React, { useState } from "react";
import { Alert, View } from "react-native";
import { Screen, Sub, Empty, Button, Dropdown, Input, DateField } from "../Attendance/ui";
import { useLoad } from "../Attendance/api";
import { api, ASSESSMENT_TYPES, attachQuestion, pickFiles, runAction } from "./academicApi";

export default function TutorAssessmentForm({ navigation, route }) {
  const { existing, initialType = "Quiz", courseId, topicIds } = route.params || {};
  const [form, setForm] = useState({
    assessmentType: existing?.assessmentType || initialType,
    courseId: existing?.courseId ?? courseId ?? null,
    studyGroupId: existing?.studyGroupId ?? null,
    topicIds: existing?.topicIds || topicIds || [],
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
  const [file, setFile] = useState(null);
  const published = !!existing && existing.status !== "Draft";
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
    const ok = await runAction(async () => {
      if (existing) return api(`assessments/${existing.assessmentId}`, "PUT", body);
      const created = await api("assessments", "POST", body);
      if (!file) return created;
      // The draft is already saved, so a failed upload must not create it again.
      try {
        await attachQuestion(created.assessmentId, file);
      } catch (e) {
        return { message: `Draft saved, but the file was not attached: ${e.message}` };
      }
      return created;
    });
    setBusy(false);
    if (ok) navigation.goBack();
  };

  return (
    <Screen navigation={navigation} title={published ? "Update Assignment" : existing ? "Edit Draft" : "New Assessment"} state={state}>
      {courses => {
        const course = courses.find(c => c.courseId === form.courseId);
        // A special topic belongs to one student, so the assessment goes to that student only.
        const owner = course?.topics.find(t => t.studentId && form.topicIds.includes(t.topicId));
        return (
          <>
            {!published ? (
              <>
              {courses.length === 0 ? <Empty>You have no enrolled students yet.</Empty> : null}
              <Dropdown label="Assessment type" selected={[form.assessmentType]}
                onChange={v => set("assessmentType")(v[0])}
                options={Object.entries(ASSESSMENT_TYPES).map(([value, label]) => ({ value, label }))} />
              <Dropdown label="Subject" placeholder="Choose subject" selected={[form.courseId]}
                onChange={v => setForm(f => ({ ...f, courseId: v[0], studyGroupId: null, topicIds: [] }))}
                options={courses.map(c => ({ value: c.courseId, label: c.courseTitle, note: `${c.studentCount} student(s)` }))} />
              {course?.groups.length && !owner ? (
                <Dropdown label="Students" selected={[form.studyGroupId ?? 0]}
                  onChange={v => set("studyGroupId")(v[0] || null)}
                  options={[{ value: 0, label: "All my students in this subject" },
                    ...course.groups.map(g => ({ value: g.studyGroupId, label: g.groupName }))]} />
              ) : null}
              {course ? (
                <Dropdown label="Topics covered" placeholder="Choose topics" multi selected={form.topicIds}
                  onChange={ids => setForm(f => ({
                    ...f, topicIds: ids,
                    studyGroupId: course.topics.some(t => t.studentId && ids.includes(t.topicId)) ? null : f.studyGroupId,
                  }))}
                  options={course.topics
                    .filter(t => !t.studentId || !owner || t.studentId === owner.studentId)
                    .map(t => ({
                      value: t.topicId, label: t.topicName, note: t.studentId ? `Special topic of ${t.studentName}` : undefined,
                    }))} />
              ) : null}
              {owner ? <Sub>Only {owner.studentName} will get this, because it covers their special topic.</Sub> : null}
              </>
            ) : null}
            <Input label="Title" value={form.title} onChangeText={set("title")} maxLength={150} />
            <Input label="Description" value={form.description} onChangeText={set("description")} multiline maxLength={1000} />
            <Input label="Instructions for students" value={form.instructions} onChangeText={set("instructions")} multiline maxLength={2000} />
            {!published ? (
              <>
              <Input label="Total marks" value={form.totalMarks} onChangeText={set("totalMarks")} keyboardType="decimal-pad" />
              <Input label="Passing marks" value={form.passingMarks} onChangeText={set("passingMarks")} keyboardType="decimal-pad" />
              <View><DateField label="Assessment date" value={form.assessmentDate} onChange={set("assessmentDate")} /></View>
              </>
            ) : null}
            {isAssignment ? (
              <>
                <View><DateField label="Submission deadline (date)" value={form.deadlineDate} onChange={set("deadlineDate")} /></View>
                <View><DateField label="Submission deadline (time)" mode="time" value={form.deadlineTime} onChange={set("deadlineTime")} /></View>
              </>
            ) : null}
            {!existing ? (
              <>
                {file ? <Sub>Selected: {file.name}</Sub> : null}
                <Button title={file ? "Choose another file" : "Attach question file (optional)"} outline disabled={busy}
                  onPress={async () => {
                    const [chosen] = await pickFiles(false);
                    if (chosen) setFile(chosen);
                  }} />
              </>
            ) : null}
            <Button title={published ? "Save changes" : "Save draft"} busy={busy} onPress={save} />
          </>
        );
      }}
    </Screen>
  );
}

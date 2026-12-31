// One subject, topic by topic: assignments and quizzes, study tasks, files and classes.
import React, { useState } from "react";
import { StyleSheet, Text } from "react-native";

import { api, niceDate, useLoad } from "./Attendance/api";
import { Button, Card, Dropdown, Empty, Input, Screen, Section, Sub, Title } from "./Attendance/ui";
import { confirm, runAction } from "./Assessment/academicApi";
import colors from "./utils/colors";

const mark = a =>
  !a.published ? "no result yet" : a.isAbsent ? "absent" : `${a.marks} of ${a.totalMarks}`;

const Link = ({ onPress, children }) => (
  <Text style={styles.link} onPress={onPress} accessibilityRole="link">{children}</Text>
);

const Items = ({ assessments = [], tasks = [], materials = [], classDates = [], navigation, forTutor }) => (
  <>
    {assessments.map(a => (
      <Link key={`a${a.assessmentId}`}
        onPress={() => navigation.navigate(forTutor ? "TutorAssessmentDetail" : "StudentAssessmentDetail",
          { assessmentId: a.assessmentId })}>
        • {a.type}: {a.title} ({niceDate(a.date)}), {mark(a)}
      </Link>
    ))}
    {tasks.map(t => (
      <Sub key={`t${t.studyTaskId}`}>• {t.activity} task, {niceDate(t.date)}, {t.minutes} min: {t.status}</Sub>
    ))}
    {materials.map(m => (
      <Link key={`m${m.materialId}`}
        onPress={() => navigation.navigate("FilePreview", { path: `StudyMaterial/${m.materialId}/file`, name: m.fileName })}>
        • File: {m.title} ({m.fileName})
      </Link>
    ))}
    {classDates.length ? <Sub>• Classes: {classDates.map(niceDate).join(", ")}</Sub> : null}
  </>
);

const empty = t => !t.assessments?.length && !t.tasks?.length && !t.materials?.length && !t.classDates?.length;

/** A student adds a topic of their own; only they and their tutors of the subject see it. */
const AddTopic = ({ courseId, onDone, onCancel }) => {
  const [topicName, setTopicName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const ok = await runAction(() => api(`SubjectTopics/${courseId}`, "POST", { topicName, description }));
    setBusy(false);
    if (ok) onDone();
  };
  return (
    <Card>
      <Title>Add my own topic</Title>
      <Sub>Only you and your tutors of this subject will see it.</Sub>
      <Input label="Topic name" value={topicName} onChangeText={setTopicName} maxLength={200} />
      <Input label="What do you need help with? (optional)" value={description} onChangeText={setDescription}
        multiline maxLength={500} />
      <Button title="Save topic" busy={busy} disabled={!topicName.trim()} onPress={save} />
      <Button title="Cancel" outline disabled={busy} onPress={onCancel} />
    </Card>
  );
};

export default function SubjectTopics({ navigation, route }) {
  const [courseId, setCourseId] = useState(route?.params?.courseId || null);
  const [studentId, setStudentId] = useState(route?.params?.studentId || null);
  const [adding, setAdding] = useState(false);
  const courses = useLoad(() => api("SubjectTopics/courses"), []);
  const course = courses.data?.find(c => c.courseId === courseId);
  // Only a tutor's course list names students; a tutor picks one before anything is loaded.
  const forTutor = !!courses.data?.[0]?.students;
  const ready = course && (!forTutor || studentId);
  const subject = useLoad(
    () => (ready
      ? api(`SubjectTopics/${courseId}${forTutor ? `?studentId=${studentId}` : ""}`)
      : Promise.resolve(null)),
    [courseId, studentId, ready],
  );
  const general = subject.data?.general;
  const remove = t => confirm("Delete this topic?", `"${t.topicName}" will be removed from your topics.`, async () => {
    if (await runAction(() => api(`SubjectTopics/special/${t.topicId}`, "DELETE"))) subject.reload();
  });

  return (
    <Screen navigation={navigation} title="Topics and Tasks" state={courses}>
      <Dropdown
        label="Subject"
        placeholder="Choose a subject"
        selected={courseId ? [courseId] : []}
        options={(courses.data || []).map(c => ({ value: c.courseId, label: c.courseName }))}
        onChange={ids => { setCourseId(ids[0]); setStudentId(null); setAdding(false); }}
      />
      {forTutor && course ? (
        <Dropdown
          label="Student"
          placeholder="Choose a student"
          selected={studentId ? [studentId] : []}
          options={course.students.map(s => ({ value: s.studentId, label: s.name }))}
          onChange={ids => setStudentId(ids[0])}
          searchable
        />
      ) : null}
      {subject.error ? <Sub>{subject.error}</Sub> : null}
      {subject.loading && ready ? <Sub>Loading...</Sub> : null}
      {ready && subject.data ? (
        <>
          {forTutor ? null : adding ? (
            <AddTopic courseId={courseId} onCancel={() => setAdding(false)}
              onDone={() => { setAdding(false); subject.reload(); }} />
          ) : (
            <Button title="Add my own topic" outline onPress={() => setAdding(true)} />
          )}
          {subject.data.topics.length === 0 ? <Empty>This subject has no topics yet.</Empty> : null}
          {subject.data.topics.map(t => (
            <Card key={t.topicId}>
              <Title>{t.topicName}</Title>
              {t.isSpecial ? <Sub>Special topic</Sub> : null}
              {t.description ? <Sub>{t.description}</Sub> : null}
              {empty(t) ? <Sub>Nothing for this topic yet.</Sub> : <Items {...t} navigation={navigation} forTutor={forTutor} />}
              {t.canAddTasks ? (
                <>
                  <Button title="Give task" outline
                    onPress={() => navigation.navigate("TutorAssessmentForm",
                      { initialType: "Assignment", courseId, topicIds: [t.topicId] })} />
                  <Button title="Share file" outline
                    onPress={() => navigation.navigate("TutorMaterials", { courseId, topicId: t.topicId })} />
                </>
              ) : null}
              {t.canDelete ? <Button title="Delete topic" outline danger onPress={() => remove(t)} /> : null}
            </Card>
          ))}
          {general && !empty(general) ? (
            <>
              <Section>Whole subject</Section>
              <Card><Items {...general} navigation={navigation} forTutor={forTutor} /></Card>
            </>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  link: { color: colors.primary, fontSize: 14, fontWeight: "600", marginTop: 6 },
});

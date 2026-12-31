// A tutor's experience and rating in each subject. Ratings are the students' course stars.
import React, { useEffect, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";

import { api, niceDate, useLoad } from "../screens/Attendance/api";
import { Button, Card, Input, Section, Sub, Title } from "../screens/Attendance/ui";
import colors from "../screens/utils/colors";

const years = value => (value == null ? "not given" : `${value} year${value === 1 ? "" : "s"}`);
const stars = (rating, count) =>
  count ? `★ ${Number(rating).toFixed(1)} of 5 from ${count} rating${count === 1 ? "" : "s"}` : "No ratings yet";

/** One line on a tutor card, for the subject being searched. */
export function SubjectRecordLine({ tutorId, courseId }) {
  const [subject, setSubject] = useState(null);
  useEffect(() => {
    let live = true;
    api(`SubjectRating/tutor/${tutorId}`)
      .then(data => live && setSubject(data.subjects.find(s => s.courseId === Number(courseId)) || null))
      .catch(() => {}); // The card is complete without this line.
    return () => { live = false; };
  }, [tutorId, courseId]);

  if (!subject) return null;
  return (
    <Text style={styles.line}>
      This subject: experience {years(subject.experienceYears)} · {stars(subject.rating, subject.ratingCount)}
      {subject.classesHeld ? ` · ${subject.classesHeld} classes held, ${subject.studentsTaught} student(s)` : ""}
    </Text>
  );
}

/** Admin only: what each student thought of the tutor in one subject. */
function Students({ tutorId, courseId }) {
  const state = useLoad(() => api(`SubjectRating/tutor/${tutorId}/course/${courseId}/students`), [tutorId, courseId]);
  if (state.error) return <Sub>{state.error}</Sub>;
  if (!state.data) return <Sub>Loading...</Sub>;
  if (state.data.length === 0) return <Sub>No student has rated this subject yet.</Sub>;
  return state.data.map(s => (
    <View key={s.studentId} style={styles.student}>
      <Title>{s.studentName}</Title>
      <Sub>{stars(s.rating, s.ratingCount)}</Sub>
      {s.feedback.map((f, i) => (
        <Sub key={i}>
          • {f.rating ?? "-"}/5{f.feedbackDate ? ` on ${niceDate(f.feedbackDate.slice(0, 10))}` : ""}
          {f.comment ? `: ${f.comment}` : ""}
        </Sub>
      ))}
      {s.topics.length ? <Sub>Topic ratings (not part of the average):</Sub> : null}
      {s.topics.map((t, i) => (
        <Sub key={i}>• {t.topicName}: {t.rating}/5{t.comment ? `, ${t.comment}` : ""}</Sub>
      ))}
    </View>
  ));
}

function Experience({ subject, onSaved }) {
  const [text, setText] = useState(subject.experienceYears == null ? "" : String(subject.experienceYears));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await api(`SubjectRating/experience/${subject.courseId}`, "PUT", { years: text === "" ? null : Number(text) });
      onSaved();
    } catch (e) {
      Alert.alert("Not saved", e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View>
      <Input
        label="Years of experience in this subject"
        value={text}
        keyboardType="number-pad"
        maxLength={2}
        onChangeText={value => setText(value.replace(/[^0-9]/g, ""))}
      />
      <Button title="Save experience" outline busy={busy} onPress={save} />
    </View>
  );
}

/**
 * All subjects of one tutor. With `admin`, a subject opens to its students' ratings;
 * without a tutorId it is the signed-in tutor's own list, where experience can be edited.
 */
export default function SubjectRecords({ tutorId, admin }) {
  const state = useLoad(() => api(tutorId ? `SubjectRating/tutor/${tutorId}` : "SubjectRating/mine"), [tutorId]);
  const [open, setOpen] = useState(null);
  const data = state.data;

  return (
    <View>
      <Section>Experience and rating by subject</Section>
      {state.error ? <Sub>{state.error}</Sub> : null}
      {data ? <Sub>Average of all subjects: {stars(data.rating, data.ratingCount)}</Sub> : null}
      {data?.subjects.length === 0 ? <Sub>No subjects yet.</Sub> : null}
      {data?.subjects.map(s => (
        <Card key={s.courseId}>
          <Title>{s.courseName}</Title>
          <Sub>{stars(s.rating, s.ratingCount)}</Sub>
          <Sub>Experience: {years(s.experienceYears)}</Sub>
          <Sub>{s.classesHeld} classes held · {s.studentsTaught} student(s) taught</Sub>
          {s.verificationStatus && s.verificationStatus !== "Verified" ? <Sub>Subject {s.verificationStatus.toLowerCase()}</Sub> : null}
          {!tutorId && s.verificationStatus ? <Experience subject={s} onSaved={state.reload} /> : null}
          {admin ? (
            <Button
              title={open === s.courseId ? "Hide students" : "Ratings by student"}
              outline
              onPress={() => setOpen(open === s.courseId ? null : s.courseId)}
            />
          ) : null}
          {admin && open === s.courseId ? <Students tutorId={tutorId} courseId={s.courseId} /> : null}
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { color: colors.primary, fontSize: 13, fontWeight: "600", marginTop: 6 },
  student: { marginTop: 12 },
});

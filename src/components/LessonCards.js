// Home screen summaries of the lesson plans. They show nothing if they cannot be loaded,
// so the home screens always work.
import React from "react";
import { StyleSheet, View } from "react-native";
import { Badge, Card, Sub, Title, styles as ui } from "../screens/Attendance/ui";
import { api, niceDate, useLoad } from "../screens/Attendance/api";

export function TutorLessonCard({ navigation }) {
  const { data } = useLoad(() => api("lesson-plans/tutor"), []);
  if (!data) return null;
  const missing = [...data.today, ...data.upcoming].filter(c => c.canPlan).length;
  const planned = data.today.filter(c => c.lesson).length;
  return (
    <Card style={styles.tutorHome} onPress={() => navigation.navigate("TutorLessons")}>
      <Title>Lesson Planning</Title>
      <Sub>{data.today.length ? `Today: ${planned} of ${data.today.length} class(es) planned` : "No classes today."}</Sub>
      <View style={ui.wrap}>
        {missing ? <Badge status="Absent" label={`${missing} coming without a plan`} /> : null}
        {data.waitingForProgress.length ? <Badge status="Late" label={`${data.waitingForProgress.length} waiting for progress`} /> : null}
        {data.pending.length ? <Badge status="Late" label={`${data.pending.length} pending objective(s)`} /> : null}
      </View>
    </Card>
  );
}

export function StudentLessonCard({ navigation }) {
  const { data } = useLoad(() => api("lesson-plans/student"), []);
  if (!data) return null;
  const next = data.upcoming[0];
  return (
    <Card onPress={() => navigation.navigate("StudentLessons")}>
      <Title>My Lessons</Title>
      <Sub>{next ? `Next: ${next.title} (${next.courseTitle}), ${niceDate(next.classDate)}` : "No coming lesson is planned yet."}</Sub>
      {data.pending.length ? <View style={ui.wrap}><Badge status="Late" label={`${data.pending.length} pending objective(s)`} /></View> : null}
    </Card>
  );
}

// The tutor home screen has no side padding of its own.
const styles = StyleSheet.create({ tutorHome: { marginHorizontal: 16 } });

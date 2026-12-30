import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Badge, Card, Sub, Title, styles as ui } from "../Attendance/ui";
import { niceDate, niceTime } from "../Attendance/api";
import colors from "../utils/colors";

// Lesson and objective statuses use the colours of the attendance badges.
const TINT = {
  Completed: "Present", Covered: "Present", Planned: "Scheduled", "In progress": "Scheduled",
  "Partially completed": "Late", "Partially Completed": "Late", "Waiting for progress": "Late",
  Pending: "Absent", Cancelled: "Absent",
};
export const StatusBadge = ({ status }) => <Badge status={TINT[status]} label={status} />;

export const who = item => item.groupName ? `Group: ${item.groupName}` : item.studentName;
export const when = item => `${niceDate(item.classDate)}, ${niceTime(item.startTime)} - ${niceTime(item.endTime)}`;

export const ObjectiveRow = ({ objective: o, showStatus = true, note }) => (
  <View style={styles.objective}>
    <View style={ui.flex}>
      <Text style={styles.text}>{o.text}</Text>
      {o.carriedForward ? (
        <Sub>Carried forward from {niceDate(o.originalDate)}{o.originalTitle ? ` (${o.originalTitle})` : ""}</Sub>
      ) : null}
      {o.completedIn && o.status !== "Completed" ? <Sub>Completed in the class of {niceDate(o.completedIn)}</Sub>
        : o.continuedIn ? <Sub>Continued in the class of {niceDate(o.continuedIn)}</Sub> : null}
      {note ? <Sub>{note}</Sub> : null}
      {o.carriedForward ? <View style={styles.badge}><Badge status="Late" label="Carried forward" /></View> : null}
    </View>
    {showStatus ? <StatusBadge status={o.status} /> : null}
  </View>
);

export const LessonCard = ({ lesson, onPress, forStudent, showObjectives }) => {
  const done = lesson.objectives.filter(o => o.status === "Completed").length;
  const carried = lesson.objectives.filter(o => o.carriedForward).length;
  return (
    <Card onPress={onPress}>
      <Title>{lesson.title}</Title>
      <Sub>{[lesson.courseTitle, lesson.topicName].join(" · ")}</Sub>
      <Sub>{forStudent ? `Tutor: ${lesson.tutorName}${lesson.groupName ? ` · ${who(lesson)}` : ""}` : who(lesson)}</Sub>
      <Sub>{when(lesson)}</Sub>
      <Sub>Planned {lesson.plannedMinutes} min{lesson.actualMinutes == null ? "" : ` · Actual ${lesson.actualMinutes} min`}</Sub>
      {lesson.remarks ? <Sub>Remarks: {lesson.remarks}</Sub> : null}
      <View style={ui.wrap}>
        <StatusBadge status={lesson.status} />
        <Badge label={`${done} of ${lesson.objectives.length} objectives`} />
        {carried ? <Badge status="Late" label={`${carried} carried forward`} /> : null}
      </View>
      {showObjectives ? lesson.objectives.map(o => <ObjectiveRow key={o.objectiveId} objective={o} />) : null}
    </Card>
  );
};

// An objective that waits for a class whose plan is not made yet.
export const WaitingCard = ({ item, forStudent }) => (
  <Card>
    <Sub>{[item.courseTitle, item.objective.topicName, forStudent && !item.groupName ? null : who(item)].filter(Boolean).join(" · ")}</Sub>
    <ObjectiveRow
      objective={{ ...item.objective, carriedForward: false }}
      note={`First planned on ${niceDate(item.objective.originalDate)}. ${item.nextClassDate
        ? `Next class: ${niceDate(item.nextClassDate)}` : "No coming class yet"}`}
    />
  </Card>
);

export const SubjectCard = ({ subject, forStudent }) => (
  <Card>
    <Title>{subject.courseTitle}</Title>
    <Sub>{forStudent ? `Tutor: ${subject.tutorName}` : who(subject)}</Sub>
    <Sub>{subject.coveredTopics} of {subject.totalTopics} topics covered ({subject.percentage}%)</Sub>
    <View style={styles.track}><View style={[styles.fill, { width: `${subject.percentage}%` }]} /></View>
    {subject.topics.map(t => (
      <View key={t.topicId} style={styles.objective}>
        <View style={ui.flex}>
          <Text style={styles.text}>{t.topicName}</Text>
          {t.objectives ? <Sub>{t.completed} of {t.objectives} objectives completed</Sub> : null}
        </View>
        <StatusBadge status={t.status} />
      </View>
    ))}
  </Card>
);

const styles = StyleSheet.create({
  objective: {
    flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8,
    borderTopWidth: 1, borderTopColor: colors.cardBorder, marginTop: 6,
  },
  text: { fontSize: 14, color: colors.text },
  badge: { marginTop: 4 },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.progressBackground, marginTop: 8, overflow: "hidden" },
  fill: { height: 8, backgroundColor: colors.primary },
});

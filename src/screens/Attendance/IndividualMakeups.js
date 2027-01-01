import React, { useState } from "react";
import { Alert, View } from "react-native";
import { api, useLoad, niceDate } from "./api";
import { Screen, Card, Title, Sub, Section, Empty, Button, DateField, Dropdown, styles } from "./ui";
import SlotClock, { slotOf } from "../../components/SlotClock";
import { appNow } from "../../services/appClock";

// Make-up classes of one-to-one courses: the tutor offers a time, the student answers.

const unique = (rows, key) => [...new Map(rows.map(r => [r[key], r])).values()];

// Absent classes before leave classes, the oldest first.
const inOrder = rows => [...rows].sort((a, b) =>
  (a.onLeave - b.onLeave) || String(a.classDate).localeCompare(String(b.classDate)));

// Subject -> student -> missed topics -> date and time. One make-up replaces one missed class.
const OfferSteps = ({ missed, busy, onSend }) => {
  const [courseId, setCourseId] = useState(null);
  const [studentId, setStudentId] = useState(null);
  const [topicIds, setTopicIds] = useState([]);
  const [classDate, setClassDate] = useState(null);
  const [startTime, setStartTime] = useState(null);

  const ofCourse = missed.filter(m => m.courseId === courseId);
  const classes = inOrder(ofCourse.filter(m => m.studentId === studentId));
  const topics = unique(classes.flatMap(c => c.topics), "topicId");
  // Only what is still listed counts, so a reload cannot leave an old choice behind.
  const chosen = topicIds.filter(id => topics.some(t => t.topicId === id));
  const target = topics.length === 0
    ? classes[0]
    : classes.find(c => c.topics.some(t => chosen.includes(t.topicId)));

  const chooseStudent = id => {
    setStudentId(id);
    setTopicIds([]);
  };
  const chooseCourse = id => {
    setCourseId(id);
    const students = unique(missed.filter(m => m.courseId === id), "studentId");
    chooseStudent(students.length === 1 ? students[0].studentId : null);
  };
  const send = () => {
    if (!target) return Alert.alert("Required", "Select at least one missed topic.");
    if (!classDate || !startTime) return Alert.alert("Required", "Select the date and time slot.");
    onSend(target.requestId, { classDate, startTime, endTime: slotOf(startTime).end, topicIds: chosen });
  };

  return (
    <Card>
      <Dropdown label="1. Subject" placeholder="Select subject" selected={[courseId]}
        options={unique(missed, "courseId").map(m => ({ value: m.courseId, label: m.courseTitle }))}
        onChange={([id]) => chooseCourse(id)} />
      {courseId ? (
        <Dropdown label="2. Student" placeholder="Select student" selected={[studentId]}
          options={unique(ofCourse, "studentId").map(m => ({ value: m.studentId, label: m.studentName }))}
          onChange={([id]) => chooseStudent(id)} />
      ) : null}
      {topics.length > 0 ? (
        <Dropdown label="3. Missed topics" placeholder="Select one or more" multi selected={chosen}
          onChange={setTopicIds}
          options={topics.map(t => ({ value: t.topicId, label: t.topicName }))} />
      ) : null}
      {classes.length > 0 && topics.length === 0 ? <Sub>No topics to choose. The make-up is for the missed class.</Sub> : null}
      {target ? (
        <>
          <Sub>Replaces the class of {niceDate(target.classDate)}, {target.time} ({target.reason}).</Sub>
          <DateField label="Date" value={classDate} onChange={setClassDate} minimumDate={appNow()} />
          <SlotClock value={startTime} onChange={setStartTime} />
          <Button title="Send to student" busy={busy} onPress={send} />
        </>
      ) : null}
    </Card>
  );
};
export const IndividualMakeups = ({ navigation, route }) => {
  // Opened from a notification there is no role; only the tutor stack can create group make-ups.
  const role = route.params?.role
    || (navigation.getState?.()?.routeNames?.includes("MakeupCreate") ? "tutor" : "student");
  const tutor = role === "tutor";
  const state = useLoad(async () => {
    const [offers, missed] = await Promise.all([
      api("IndividualMakeup/offers"),
      tutor ? api("IndividualMakeup/tutor/missed") : [],
    ]);
    return { offers, missed };
  }, [role]);

  const [busy, setBusy] = useState(false);
  // A new key empties the steps after an offer is sent.
  const [sent, setSent] = useState(0);

  const run = async (path, method, body) => {
    setBusy(true);
    try {
      const result = await api(path, method, body);
      Alert.alert("Done", result?.message || "Saved.");
      if (method === "POST") setSent(n => n + 1);
      await state.reload();
    } catch (e) {
      Alert.alert("Error", e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen navigation={navigation} title="One-to-One Make-Ups" state={state}>
      {({ offers, missed }) => (
        <>
          <Section>{tutor ? "Waiting for the student" : "Offered to you"}</Section>
          {offers.length === 0 ? <Empty>No make-up offers.</Empty> : offers.map(o => (
            <Card key={o.requestId}>
              <Title>{o.courseTitle}</Title>
              <Sub>{tutor ? `Student: ${o.studentName}` : `Tutor: ${o.tutorName}`}</Sub>
              <Sub>{niceDate(o.classDate)}, {o.time}</Sub>
              {o.topics?.length ? <Sub>Topics: {o.topics.join(", ")}</Sub> : null}
              {o.missedDate ? <Sub>For the class of {niceDate(o.missedDate)}</Sub> : null}
              {tutor ? (
                <Button title="Withdraw" outline danger disabled={busy}
                  onPress={() => run(`IndividualMakeup/tutor/${o.requestId}/cancel`, "PUT")} />
              ) : (
                <View style={styles.row}>
                  <View style={styles.flex}>
                    <Button title="Accept" disabled={busy}
                      onPress={() => run(`IndividualMakeup/student/${o.requestId}/accept`, "PUT")} />
                  </View>
                  <View style={styles.flex}>
                    <Button title="Reject" outline danger disabled={busy}
                      onPress={() => run(`IndividualMakeup/student/${o.requestId}/reject`, "PUT")} />
                  </View>
                </View>
              )}
            </Card>
          ))}

          {tutor ? (
            <>
              <Section>Offer a make-up</Section>
              {missed.length === 0 ? <Empty>Nothing to make up.</Empty> : (
                <OfferSteps key={sent} missed={missed} busy={busy}
                  onSend={(id, body) => run(`IndividualMakeup/tutor/${id}`, "POST", body)} />
              )}
              {missed.length > 0 ? <Section>Missed classes without a make-up</Section> : null}
              {missed.map(m => (
                <Card key={m.requestId}>
                  <Title>{m.studentName} · {m.courseTitle}</Title>
                  <Sub>{niceDate(m.classDate)}, {m.time}</Sub>
                  <Sub>{m.reason}</Sub>
                </Card>
              ))}
              <Sub>A make-up is charged only when you and the student both attend it.</Sub>
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
};

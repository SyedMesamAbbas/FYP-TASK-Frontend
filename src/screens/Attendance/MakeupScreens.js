import React, { useEffect, useState } from "react";
import { View, Text, Alert, ActivityIndicator, TouchableOpacity } from "react-native";
import colors from "../utils/colors";
import { api, useLoad, niceDate, niceTime, STATUSES } from "./api";
import {
  Screen, Card, Title, Sub, Section, Empty, Badge, Button, Input, Dropdown, CheckRow, DateField,
  STATUS_COLORS, TutorPresence, styles,
} from "./ui";

const listPath = (role, studentId) => ({
  tutor: "MakeupClass/tutor",
  student: "MakeupClass/student",
  parent: `MakeupClass/parent/children/${studentId}`,
})[role];

// Group make-ups are for Non-Visiting tutors only; a Visiting tutor gets the one-to-one ones.
const loadMakeups = async (role, studentId) => {
  if (role === "tutor" && !(await api("Attendance/tutor/eligibility")).canMarkGroupAttendance) {
    return { groups: false, items: [] };
  }
  return { groups: true, items: await api(listPath(role, studentId)) };
};

export const MakeupList = ({ navigation, route }) => {
  const { role, studentId } = route.params;
  const state = useLoad(() => loadMakeups(role, studentId), [role, studentId]);
  return (
    <Screen navigation={navigation} title="Make-Up Classes" state={state}>
      {({ groups, items }) => (
        <>
          {role !== "parent" ? (
            <Card onPress={() => navigation.navigate("IndividualMakeups", { role })}>
              <Title>One-to-one make-up classes</Title>
              <Sub>{role === "tutor" ? "Missed individual classes and your offers." : "Times your tutor offered you."}</Sub>
            </Card>
          ) : null}
          {role === "tutor" && groups ? (
            <>
              <Button title="Schedule Make-Up Class" onPress={() => navigation.navigate("MakeupCreate")} />
              <View style={{ height: 10 }} />
            </>
          ) : null}
          {groups && items.length === 0 ? <Empty>No make-up classes.</Empty> : items.map(m => (
            <Card key={m.makeupClassId}
              onPress={() => navigation.navigate("MakeupDetail", { makeupClassId: m.makeupClassId, role })}>
              <View style={styles.row}>
                <View style={styles.flex}><Title>{m.courseTitle}</Title></View>
                <Badge status={m.status} />
              </View>
              <Sub>{niceDate(m.classDate)}, {niceTime(m.startTime)} – {niceTime(m.endTime)}</Sub>
              <Sub>{m.groupName}{m.roomName ? ` · ${m.roomName}` : ""}</Sub>
              <Sub>Topics: {m.topics.map(t => t.topicName).join(", ")}</Sub>
              {role === "tutor" ? <Sub>{m.students.length} student(s)</Sub> : null}
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
};

export const MakeupDetail = ({ navigation, route }) => {
  const { makeupClassId, role } = route.params;
  const state = useLoad(() => api(`MakeupClass/${makeupClassId}`), [makeupClassId]);
  const [marks, setMarks] = useState({});
  const [presence, setPresence] = useState(null);
  const [busy, setBusy] = useState(false);

  const run = async (path, body) => {
    setBusy(true);
    try {
      const result = await api(path, "PUT", body);
      Alert.alert("Success", result?.message || "Saved.");
      await state.reload();
    } catch (e) {
      Alert.alert("Error", e.message);
    } finally {
      setBusy(false);
    }
  };

  const cancel = () =>
    Alert.alert("Cancel Class", "Cancel this make-up class? Students will be notified.", [
      { text: "Keep", style: "cancel" },
      { text: "Cancel Class", style: "destructive", onPress: () => run(`MakeupClass/tutor/${makeupClassId}/cancel`) },
    ]);

  return (
    <Screen navigation={navigation} title="Make-Up Class" state={state}>
      {m => {
        const required = m.students.filter(s => s.isRequired);
        const statusOf = s => marks[s.studentId] || s.attendanceStatus;
        const canMark = role === "tutor" && m.status !== "Cancelled";
        const tutorStatus = presence || m.tutorStatus || "Present";
        return (
          <>
            <Card>
              <View style={styles.row}>
                <View style={styles.flex}><Title>{m.courseTitle}</Title></View>
                <Badge status={m.status} />
              </View>
              <Sub>Group: {m.groupName}</Sub>
              <Sub>Tutor: {m.tutorName}</Sub>
              <Sub>Date: {niceDate(m.classDate)}</Sub>
              <Sub>Time: {niceTime(m.startTime)} – {niceTime(m.endTime)}</Sub>
              <Sub>Room: {m.roomName || "To be announced"}</Sub>
              {m.remarks ? <Sub>Note: {m.remarks}</Sub> : null}
            </Card>
            <Section>Topics</Section>
            <Card>{m.topics.map(t => <Sub key={t.topicId}>• {t.topicName}</Sub>)}</Card>
            {canMark ? <TutorPresence value={tutorStatus} onChange={setPresence} /> : null}
            {!canMark && m.status === "Completed" ? <Sub>Tutor: {m.tutorStatus}</Sub> : null}
            <Section>{role === "tutor" ? "Students" : "Attendance"}</Section>
            {required.length === 0 ? <Empty>No students are required to attend.</Empty> : null}
            {required.map(s => (
              <Card key={s.studentId}>
                <Title>{s.studentName}</Title>
                {canMark ? (
                  <View style={styles.wrap}>
                    {STATUSES.map(status => {
                      const on = statusOf(s) === status;
                      return (
                        <TouchableOpacity key={status}
                          accessibilityLabel={`${s.studentName} ${status}`}
                          accessibilityState={{ selected: on }}
                          onPress={() => setMarks({ ...marks, [s.studentId]: status })}
                          style={[styles.badge, { borderColor: STATUS_COLORS[status], paddingVertical: 6 },
                            on && { backgroundColor: STATUS_COLORS[status] }]}>
                          <Text style={[styles.badgeText, { color: on ? colors.white : STATUS_COLORS[status] }]}>
                            {status}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : s.attendanceStatus ? <Badge status={s.attendanceStatus} /> : <Sub>Not marked yet</Sub>}
              </Card>
            ))}
            {canMark ? (
              <>
                <Button title="Save Make-Up Attendance" busy={busy}
                  disabled={required.length === 0 || required.some(s => !statusOf(s))}
                  onPress={() => run(`MakeupClass/tutor/${makeupClassId}/attendance`,
                    { tutorStatus, attendance: required.map(s => ({ studentId: s.studentId, status: statusOf(s) })) })} />
                <Sub>Attendance can be saved on or after the class date.</Sub>
              </>
            ) : null}
            {role === "tutor" && m.status === "Scheduled"
              ? <Button title="Cancel Class" outline danger disabled={busy} onPress={cancel} /> : null}
          </>
        );
      }}
    </Screen>
  );
};

// Subject -> group -> missed topics -> students who missed them -> schedule.
export const MakeupCreate = ({ navigation }) => {
  const state = useLoad(async () => {
    const [courses, rooms] = await Promise.all([api("MakeupClass/tutor/courses"), api("MakeupClass/tutor/rooms")]);
    return { courses, rooms };
  }, []);
  const [courseId, setCourseId] = useState(null);
  const [groupId, setGroupId] = useState(null);
  const [topics, setTopics] = useState(null);
  const [topicIds, setTopicIds] = useState([]);
  const [students, setStudents] = useState(null);
  const [studentIds, setStudentIds] = useState([]);
  const [classDate, setClassDate] = useState(null);
  const [startTime, setStartTime] = useState(null);
  const [endTime, setEndTime] = useState(null);
  const [roomId, setRoomId] = useState(null);
  const [remarks, setRemarks] = useState("");
  const [saving, setSaving] = useState(false);

  const course = state.data?.courses.find(c => c.courseId === courseId);

  const chooseGroup = id => {
    setGroupId(id);
    setTopicIds([]);
    setStudentIds([]);
  };
  const chooseCourse = id => {
    setCourseId(id);
    const groups = state.data.courses.find(c => c.courseId === id).groups;
    chooseGroup(groups.length === 1 ? groups[0].studyGroupId : null);
  };

  useEffect(() => {
    let active = true;
    setTopics(null);
    if (groupId) {
      api(`MakeupClass/tutor/groups/${groupId}/missed-topics`)
        .then(data => active && setTopics(data))
        .catch(e => active && Alert.alert("Error", e.message));
    }
    return () => { active = false; };
  }, [groupId]);

  useEffect(() => {
    let active = true;
    setStudents(null);
    if (groupId && topicIds.length) {
      api(`MakeupClass/tutor/groups/${groupId}/missed-students?${topicIds.map(t => `topicIds=${t}`).join("&")}`)
        .then(data => {
          if (!active) return;
          setStudents(data);
          setStudentIds(ids => ids.filter(id => data.some(s => s.studentId === id)));
        })
        .catch(e => active && Alert.alert("Error", e.message));
    }
    return () => { active = false; };
  }, [groupId, topicIds]);

  const save = async () => {
    if (!classDate || !startTime || !endTime) return Alert.alert("Required", "Select the date and time.");
    setSaving(true);
    try {
      const result = await api("MakeupClass/tutor", "POST", {
        studyGroupId: groupId, classDate, startTime, endTime, ltRoomId: roomId,
        remarks: remarks.trim() || null, topicIds, studentIds,
      });
      Alert.alert("Scheduled", result?.message || "Make-up class scheduled and students notified.");
      navigation.goBack();
    } catch (e) {
      Alert.alert("Error", e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen navigation={navigation} title="Schedule Make-Up" state={state}>
      {({ courses, rooms }) => (
        <>
          {courses.length === 0 ? <Empty>You have no study groups yet.</Empty> : null}
          <Dropdown label="1. Subject" placeholder="Select subject" selected={[courseId]}
            options={courses.map(c => ({ value: c.courseId, label: c.courseTitle }))}
            onChange={([id]) => chooseCourse(id)} />
          {course && course.groups.length > 1 ? (
            <Dropdown label="Group" placeholder="Select group" selected={[groupId]}
              options={course.groups.map(g => ({ value: g.studyGroupId, label: g.groupName }))}
              onChange={([id]) => chooseGroup(id)} />
          ) : null}
          {groupId && !topics ? <ActivityIndicator color={colors.primary} /> : null}
          {topics && topics.length === 0 ? <Empty>No missed topics need a make-up class.</Empty> : null}
          {topics && topics.length > 0 ? (
            <Dropdown label="2. Missed topics" placeholder="Select one or more" multi selected={topicIds}
              onChange={setTopicIds}
              options={topics.map(t => ({ value: t.topicId, label: t.topicName,
                note: `Missed by ${t.studentCount} student(s)` }))} />
          ) : null}
          {topicIds.length && !students ? <ActivityIndicator color={colors.primary} /> : null}
          {students && topicIds.length ? (
            <>
              <Section>3. Students who missed these topics</Section>
              <Card>
                {students.length === 0 ? <Empty>No students to invite.</Empty> : students.map(s => (
                  <CheckRow key={s.studentId} label={s.studentName}
                    note={`Missed: ${s.missedTopics.map(t => t.topicName).join(", ")}` +
                      (s.alreadyScheduled.length
                        ? `\nAlready scheduled: ${s.alreadyScheduled.map(t => t.topicName).join(", ")}` : "")}
                    checked={studentIds.includes(s.studentId)}
                    onPress={() => setStudentIds(studentIds.includes(s.studentId)
                      ? studentIds.filter(id => id !== s.studentId) : [...studentIds, s.studentId])} />
                ))}
              </Card>
            </>
          ) : null}
          {studentIds.length && topicIds.length ? (
            <>
              <Section>4. Schedule</Section>
              <DateField label="Date" value={classDate} onChange={setClassDate} minimumDate={new Date()} />
              <View style={styles.row}>
                <DateField label="Start time" mode="time" value={startTime} onChange={setStartTime} />
                <DateField label="End time" mode="time" value={endTime} onChange={setEndTime} />
              </View>
              <Dropdown label="LT room (optional)" placeholder="No room" selected={[roomId]}
                options={[{ value: null, label: "No room" },
                  ...rooms.map(r => ({ value: r.ltRoomId, label: r.roomName }))]}
                onChange={([id]) => setRoomId(id)} />
              <Input label="Note for students (optional)" value={remarks} onChangeText={setRemarks} maxLength={500} />
              <Button title="Create & Notify Students" onPress={save} busy={saving} />
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
};

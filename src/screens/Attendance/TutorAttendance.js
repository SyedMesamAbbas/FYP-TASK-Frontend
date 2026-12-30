import React, { useEffect, useState } from "react";
import { View, Text, Alert, ActivityIndicator } from "react-native";
import colors from "../utils/colors";
import { api, useLoad, niceDate, niceTime, STATUSES } from "./api";
import { MoveGroupClass } from "./GroupClasses";
import {
  Screen, Card, Title, Sub, Section, Empty, Badge, Button, Input, Tabs, Stats, Dropdown,
  StatusPicker, VerifyBadge, TopicLine, styles, TutorPresence,
} from "./ui";

export const TutorGroups = ({ navigation }) => {
  const state = useLoad(() => api("Attendance/tutor/groups"), []);
  return (
    <Screen navigation={navigation} title="Group Attendance" state={state}>
      {groups => groups.length === 0 ? <Empty>You have no study groups yet.</Empty> : groups.map(g => (
        <Card key={g.studyGroupId} onPress={() => navigation.navigate("TutorGroup", g)}>
          <Title>{g.groupName}</Title>
          <Sub>{g.courseTitle}</Sub>
          <Sub>{g.memberCount} students · {g.classCount} classes conducted</Sub>
        </Card>
      ))}
    </Screen>
  );
};

export const TutorGroup = ({ navigation, route }) => {
  const { studyGroupId, groupName } = route.params;
  const [tab, setTab] = useState("Classes");
  const state = useLoad(async () => {
    const [classes, students, form] = await Promise.all([
      api(`Attendance/tutor/groups/${studyGroupId}/classes`),
      api(`Attendance/tutor/groups/${studyGroupId}/students`),
      api(`Attendance/tutor/groups/${studyGroupId}/class-form`),
    ]);
    return { classes, students, upcoming: form.upcomingClasses || [] };
  }, [studyGroupId]);

  return (
    <Screen navigation={navigation} title={groupName} state={state}>
      {({ classes, students, upcoming }) => (
        <>
          <Button title="Mark Attendance" onPress={() => navigation.navigate("ClassForm", { studyGroupId })} />
          <Button title="Group fees and end group" outline
            onPress={() => navigation.navigate("EndGroup", { studyGroupId })} />
          <View style={{ height: 10 }} />
          <Tabs options={["Classes", "Upcoming", "Students"]} value={tab} onChange={setTab} />
          {tab === "Upcoming" ? (
            upcoming.length === 0 ? <Empty>No upcoming classes.</Empty> : upcoming.map(c => (
              <Card key={c.requestId}>
                <Title>{niceDate(c.classDate)}</Title>
                <Sub>{niceTime(c.startTime)} – {niceTime(c.endTime)}</Sub>
                {c.roomName ? <Sub>LT Room: {c.roomName}</Sub> : null}
                <MoveGroupClass side="Tutor" item={c} onSent={state.reload} />
              </Card>
            ))
          ) : tab === "Classes" ? (
            classes.length === 0 ? <Empty>No classes recorded yet.</Empty> : classes.map(c => (
              <Card key={c.groupClassId}
                onPress={() => navigation.navigate("ClassForm", { studyGroupId, existing: c })}>
                <Title>{niceDate(c.classDate)}</Title>
                <Sub>{niceTime(c.startTime)} – {niceTime(c.endTime)}</Sub>
                <TopicLine topics={c.topics} />
                <View style={styles.wrap}>
                  {c.attendance.map(a => (
                    <Badge key={a.studentId} status={a.attendanceStatus} label={`${a.studentName}: ${a.attendanceStatus}`} />
                  ))}
                </View>
                <View style={styles.wrap}>
                  {c.attendance.map(a => (
                    <VerifyBadge key={`v-${a.studentId}`} status={a.verificationStatus || "Pending"}
                      label={`${a.studentName}: ${a.verificationStatus || "Pending"}`} />
                  ))}
                </View>
                {c.attendance.some(a => a.rejectionReason) ? (
                  <Sub>{c.attendance.filter(a => a.rejectionReason)
                    .map(a => `${a.studentName} rejected: ${a.rejectionReason}`).join(" · ")}</Sub>
                ) : null}
                <Sub>Tap to edit</Sub>
              </Card>
            ))
          ) : (
            students.length === 0 ? <Empty>No students in this group.</Empty> : students.map(s => (
              <Card key={s.studentId} onPress={() => navigation.navigate("AttendanceReport",
                { studyGroupId, studentId: s.studentId, role: "tutor" })}>
                <Title>{s.studentName}</Title>
                <Stats total={s.totalClasses} attended={s.attendedClasses} missed={s.missedClasses}
                  percentage={s.attendancePercentage} />
                {s.outstandingTopics > 0 ? <Sub>{s.outstandingTopics} missed topic(s) need a make-up</Sub> : null}
              </Card>
            ))
          )}
        </>
      )}
    </Screen>
  );
};

// Mark attendance for a new class, or correct a saved one (route.params.existing).
export const ClassForm = ({ navigation, route }) => {
  const { studyGroupId, existing } = route.params;
  // A new class is picked from the group's schedule; a saved one keeps its date and time.
  const [slot, setSlot] = useState(existing || null);
  const [remarks, setRemarks] = useState(existing?.remarks || "");
  const [topicIds, setTopicIds] = useState(existing?.topics.map(t => t.topicId) || []);
  const [marks, setMarks] = useState(() =>
    Object.fromEntries((existing?.attendance || []).map(a => [a.studentId, a.attendanceStatus])));
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [tutorStatus, setTutorStatus] = useState(existing?.tutorStatus || "Present");

  useEffect(() => {
    let active = true;
    api(`Attendance/tutor/groups/${studyGroupId}/class-form`)
      .then(data => active && setForm(data))
      .catch(e => active && setError(e.message));
    return () => { active = false; };
  }, [studyGroupId]);

  const open = (form?.scheduledClasses || []).filter(c => !c.marked);
  const label = c => `${niceDate(c.classDate)}, ${niceTime(c.startTime)} – ${niceTime(c.endTime)}`;

  // A saved class keeps its original student list and any since-deactivated topics.
  const students = existing ? existing.attendance : form?.students || [];
  const topics = [...(form?.topics || [])];
  existing?.topics.forEach(t => {
    if (!topics.some(x => x.topicId === t.topicId)) topics.push(t);
  });

  const save = async () => {
    if (!slot) return Alert.alert("Required", "Select a class.");
    if (topicIds.length === 0) return Alert.alert("Required", "Select at least one covered topic.");
    if (students.some(s => !marks[s.studentId])) return Alert.alert("Required", "Mark every student.");
    setSaving(true);
    try {
      const body = {
        classDate: slot.classDate, startTime: slot.startTime, endTime: slot.endTime, remarks: remarks.trim() || null, topicIds,
        tutorStatus,
        attendance: students.map(s => ({ studentId: s.studentId, status: marks[s.studentId], remarks: s.remarks })),
      };
      const result = existing
        ? await api(`Attendance/tutor/classes/${existing.groupClassId}`, "PUT", body)
        : await api(`Attendance/tutor/groups/${studyGroupId}/classes`, "POST", body);
      Alert.alert("Success", result.message);
      navigation.goBack();
    } catch (e) {
      Alert.alert("Error", e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen navigation={navigation} title={existing ? "Edit Attendance" : "Mark Attendance"}>
      {existing ? <Card><Title>{label(existing)}</Title></Card> : null}
      {!existing && form ? (
        <>
          <Dropdown label="Class" placeholder="Select class" selected={slot ? [slot.requestId] : []}
            options={open.map(c => ({ value: c.requestId, label: label(c) }))}
            onChange={([id]) => setSlot(open.find(c => c.requestId === id))} />
          {open.length === 0 ? (
            <Sub>
              No class is waiting for attendance.
              {form.nextClassDate ? ` The next class is on ${niceDate(form.nextClassDate)}.` : ""}
            </Sub>
          ) : null}
        </>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!form && !error ? <ActivityIndicator color={colors.primary} /> : null}
      {form ? (
        <>
          <Dropdown label="Topics covered" placeholder="Select topics" multi selected={topicIds} onChange={setTopicIds}
            options={topics.map(t => ({ value: t.topicId, label: t.topicName,
              note: t.alreadyCovered ? "Covered in an earlier class" : null }))} />
          {topics.length === 0 ? <Sub>The admin has not added topics for this subject yet.</Sub> : null}
          <TutorPresence value={tutorStatus} onChange={setTutorStatus} />
          <Section>Students ({students.length})</Section>
          {students.length === 0 ? <Empty>This group has no students.</Empty> : (
            <Button title="Mark all Present" outline onPress={() =>
              setMarks(Object.fromEntries(students.map(s => [s.studentId, "Present"])))} />
          )}
          <View style={{ height: 8 }} />
          {students.map(s => (
            <Card key={s.studentId}>
              <Title>{s.studentName}</Title>
              <StatusPicker value={marks[s.studentId]}
                onChange={status => setMarks({ ...marks, [s.studentId]: status })} statuses={STATUSES} />
              {existing ? (
                <View style={styles.wrap}>
                  <VerifyBadge status={existing.attendance.find(a => a.studentId === s.studentId)?.verificationStatus || "Pending"} />
                </View>
              ) : null}
            </Card>
          ))}
          <Input label="Remarks (optional)" value={remarks} onChangeText={setRemarks} maxLength={500} />
          <Button title={existing ? "Update Attendance" : "Save Attendance"} onPress={save} busy={saving}
            disabled={students.length === 0} />
        </>
      ) : null}
    </Screen>
  );
};

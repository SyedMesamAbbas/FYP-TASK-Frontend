import React, { useState } from "react";
import { View } from "react-native";
import { api, useLoad, niceDate, niceTime } from "./api";
import { Screen, Card, Title, Sub, Section, Empty, Badge, Tabs, Stats, VerifyBadge, TopicLine, styles } from "./ui";

const STATE_LABELS = {
  Pending: "Make-up needed",
  MakeupScheduled: "Make-up scheduled",
  CompletedInMakeup: "Completed in make-up",
  AttendedLater: "Attended in a later class",
};

// Student: own groups. Parent: pass route.params.studentId for a child.
export const MyAttendance = ({ navigation, route }) => {
  const studentId = route.params?.studentId;
  const role = studentId ? "parent" : "student";
  const state = useLoad(
    () => api(studentId ? `Attendance/parent/children/${studentId}/summary` : "Attendance/student/summary"),
    [studentId],
  );
  return (
    <Screen navigation={navigation} title="Attendance" state={state}>
      {groups => groups.length === 0 ? <Empty>Not enrolled in any LT study group yet.</Empty> : groups.map(g => (
        <Card key={g.studyGroupId} onPress={() => navigation.navigate("AttendanceReport",
          { studyGroupId: g.studyGroupId, studentId, role })}>
          <Title>{g.courseTitle}</Title>
          <Sub>{g.groupName} · {g.tutorName}</Sub>
          <Stats total={g.totalClasses} attended={g.attendedClasses} missed={g.missedClasses}
            percentage={g.attendancePercentage} />
          {g.outstandingTopics > 0 ? <Sub>{g.outstandingTopics} missed topic(s) outstanding</Sub> : null}
        </Card>
      ))}
    </Screen>
  );
};

export const AttendanceReport = ({ navigation, route }) => {
  const { studyGroupId, studentId, role } = route.params;
  const [tab, setTab] = useState("Classes");
  const path = {
    tutor: `Attendance/tutor/groups/${studyGroupId}/students/${studentId}`,
    student: `Attendance/student/groups/${studyGroupId}`,
    parent: `Attendance/parent/children/${studentId}/groups/${studyGroupId}`,
  }[role];
  const state = useLoad(() => api(path), [path]);
  return (
    <Screen navigation={navigation} title="Attendance Details" state={state}>
      {r => (
        <>
          <Card>
            <Title>{r.studentName}</Title>
            <Sub>{r.courseTitle} · {r.groupName} · {r.tutorName}</Sub>
            <Stats total={r.totalClasses} attended={r.attendedClasses} missed={r.missedClasses}
              percentage={r.attendancePercentage} />
          </Card>
          <Tabs options={["Classes", "Absent Dates", "Missed Topics"]} value={tab} onChange={setTab} />
          {tab === "Classes" ? (
            r.classes.length === 0 ? <Empty>No classes conducted yet.</Empty> : r.classes.map(c => (
              <Card key={c.groupClassId}
                onPress={c.attendanceId ? () => navigation.navigate("AttendanceRecordDetail",
                  { kind: "group", attendanceId: c.attendanceId, role }) : undefined}>
                <View style={styles.row}>
                  <View style={styles.flex}><Title>{niceDate(c.classDate)}</Title></View>
                  <Badge status={c.attendanceStatus} />
                </View>
                <Sub>{niceTime(c.startTime)} – {niceTime(c.endTime)}</Sub>
                <TopicLine topics={c.topics} />
                <View style={styles.wrap}>
                  <VerifyBadge status={c.verificationStatus} />
                </View>
                {c.rejectionReason ? <Sub>Rejected: {c.rejectionReason}</Sub> : null}
              </Card>
            ))
          ) : null}
          {tab === "Absent Dates" ? (
            r.absentDates.length === 0 ? <Empty>No absences.</Empty> : r.absentDates.map((a, i) => (
              <Card key={i}>
                <View style={styles.row}>
                  <View style={styles.flex}><Title>{niceDate(a.classDate)}</Title></View>
                  <Badge status={a.attendanceStatus} />
                </View>
              </Card>
            ))
          ) : null}
          {tab === "Missed Topics" ? (
            <>
              <Section>Topics missed due to absence</Section>
              {r.missedTopics.length === 0 ? <Empty>No missed topics.</Empty> : r.missedTopics.map(t => (
                <Card key={t.topicId}
                  onPress={t.makeupClassId && role !== "tutor" ? () => navigation.navigate("MakeupDetail",
                    { makeupClassId: t.makeupClassId, role }) : undefined}>
                  <Title>{t.topicName}</Title>
                  <Sub>Missed on {t.missedOn.map(niceDate).join(", ")}</Sub>
                  <Badge status={t.state} label={STATE_LABELS[t.state]} />
                </Card>
              ))}
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
};

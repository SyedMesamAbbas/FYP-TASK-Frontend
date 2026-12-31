import React, { useState } from "react";
import { View, Text, Alert } from "react-native";
import {
  useLoad, niceDateTime, loadHistory, loadAttendanceRecord, verifyAttendance, kindLabel,
  VERIFICATION_STATUSES,
} from "./api";
import {
  Screen, Card, Title, Sub, Section, Empty, Badge, VerifyBadge, Button, Tabs, TopicLine, styles,
} from "./ui";
import { RejectReasonModal } from "./StudentVerification";
import { FeeChoices, ReportTutor, SatisfiedQuestion, TimingLine, needsSatisfaction } from "./Punctuality";

const VERIFICATION_TABS = ["All", ...VERIFICATION_STATUSES];

// ---------------------------------------------------------------------------
// Attendance history for all three teaching scenarios.
//   role "tutor"   : everything this tutor submitted (group + individual)
//   role "student" : the logged-in student's own history
//   role "parent"  : a linked child's history (route.params.studentId)
// Every row shows date, attendance status, verification status and topics.
// ---------------------------------------------------------------------------
export const AttendanceHistoryScreen = ({ navigation, route }) => {
  const role = route.params?.role || "student";
  const studentId = route.params?.studentId;
  const [tab, setTab] = useState("All");
  const state = useLoad(() => loadHistory(role, studentId), [role, studentId]);

  const openDetail = item =>
    navigation.navigate("AttendanceRecordDetail", {
      kind: item.kind,
      attendanceId: item.attendanceId,
      role,
    });

  return (
    <Screen
      navigation={navigation}
      title={role === "parent" ? "Child Attendance" : "Attendance History"}
      state={state}>
      {records => {
        const shown = tab === "All" ? records : records.filter(r => r.verificationStatus === tab);
        const pending = records.filter(r => r.verificationStatus === "Pending").length;
        return (
          <>
            {role === "student" && pending > 0 ? (
              <Card onPress={() => navigation.navigate("StudentAttendanceVerify")}>
                <Title>{pending} submission(s) waiting for you</Title>
                <Sub>Tap to review the attendance your tutor submitted.</Sub>
              </Card>
            ) : null}
            {role === "student" ? <ReportTutor /> : null}
            <Tabs options={VERIFICATION_TABS} value={tab} onChange={setTab} />
            {shown.length === 0 ? (
              <Empty>
                {tab === "All"
                  ? "No attendance recorded yet."
                  : `No ${tab.toLowerCase()} attendance.`}
              </Empty>
            ) : (
              shown.map(item => (
                <Card key={`${item.kind}-${item.attendanceId}`} onPress={() => openDetail(item)}>
                  <View style={styles.row}>
                    <View style={styles.flex}>
                      <Title>{item.courseTitle}</Title>
                    </View>
                    <VerifyBadge status={item.verificationStatus} />
                  </View>
                  {role !== "student" ? <Sub>{item.studentName}</Sub> : null}
                  {role !== "tutor" ? <Sub>{item.tutorName}</Sub> : null}
                  <Sub>{niceDateTime(item.classDate, item.startTime, item.endTime)}</Sub>
                  <Sub>{kindLabel(item.kind)}{item.groupName ? ` · ${item.groupName}` : ""}</Sub>
                  <View style={styles.wrap}>
                    <Badge status={item.attendanceStatus} />
                    <Badge status={item.tutorStatus} label={`Tutor: ${item.tutorStatus}`} />
                  </View>
                  <TopicLine topics={item.topics} />
                  <TimingLine record={item} />
                  {item.verificationStatus === "Rejected" && item.rejectionReason ? (
                    <Sub>Rejected: {item.rejectionReason}</Sub>
                  ) : null}
                </Card>
              ))
            )}
          </>
        );
      }}
    </Screen>
  );
};

// ---------------------------------------------------------------------------
// One record in full detail. The student can still verify it from here while
// it is Pending; the tutor and the parent see it read-only.
// ---------------------------------------------------------------------------
export const AttendanceRecordDetail = ({ navigation, route }) => {
  const { kind, attendanceId } = route.params || {};
  const role = route.params?.role || "student";
  const state = useLoad(() => loadAttendanceRecord(kind, attendanceId), [kind, attendanceId]);
  const [busy, setBusy] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [satisfied, setSatisfied] = useState(undefined);
  const [decided, setDecided] = useState(0);

  const decide = async (decision, reason) => {
    if (decision === "Accepted" && needsSatisfaction(state.data) && satisfied === undefined) {
      Alert.alert("One question first", "Your tutor was late. Say whether you were satisfied with the class.");
      return;
    }
    setBusy(true);
    try {
      const result = await verifyAttendance(kind, attendanceId, decision, reason, satisfied);
      await state.reload();
      setDecided(n => n + 1);
      Alert.alert(decision === "Accepted" ? "Attendance accepted" : "Attendance rejected", result.message);
    } catch (e) {
      Alert.alert("Could not save your decision", e.message);
    } finally {
      setBusy(false);
      setRejectOpen(false);
    }
  };

  return (
    <Screen navigation={navigation} title="Class Record" state={state}>
      {record => (
        <>
          <Card>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Title>{record.courseTitle}</Title>
              </View>
              <Badge status={record.attendanceStatus} />
            </View>
            <Sub>{kindLabel(record.kind)}{record.groupName ? ` · ${record.groupName}` : ""}</Sub>
            <Sub>{niceDateTime(record.classDate, record.startTime, record.endTime)}</Sub>
            <Sub>Student: {record.studentName}</Sub>
            <Sub>Tutor: {record.tutorName}</Sub>
            <View style={styles.wrap}>
              <VerifyBadge status={record.verificationStatus} label={`Verification: ${record.verificationStatus}`} />
            </View>
          </Card>

          <Section>Topics covered</Section>
          {record.topics && record.topics.length > 0 ? (
            record.topics.map(topic => (
              <Card key={topic.topicId}>
                <Text style={styles.checkLabel}>{topic.topicName}</Text>
              </Card>
            ))
          ) : (
            <Empty>No topics were recorded for this class.</Empty>
          )}
          {role !== "parent" && record.topics?.length > 0 ? (
            <Button title="Topic feedback" outline onPress={() => navigation.navigate("MyFeedback", { tab: "Topics" })} />
          ) : null}

          <Section>Details</Section>
          <Card>
            <Sub>Attendance status: {record.attendanceStatus}</Sub>
            <Sub>Tutor was: {record.tutorStatus}</Sub>
            {record.adminDecided ? <Sub>Decided by Admin: {record.adminNote}</Sub> : null}
            <Sub>Verification: {record.verificationStatus}</Sub>
            {record.submittedDate ? <Sub>Submitted: {String(record.submittedDate).slice(0, 16).replace("T", " ")}</Sub> : null}
            {record.verifiedDate ? <Sub>Verified: {String(record.verifiedDate).slice(0, 16).replace("T", " ")}</Sub> : null}
            <TimingLine record={record} />
            {record.remarks ? <Sub>Tutor remarks: {record.remarks}</Sub> : null}
            {record.rejectionReason ? <Sub>Rejection reason: {record.rejectionReason}</Sub> : null}
          </Card>

          {role === "student" && record.canVerify ? (
            <>
              <Section>This submission is waiting for you</Section>
              {needsSatisfaction(record) ? <SatisfiedQuestion value={satisfied} onChange={setSatisfied} /> : null}
              <Button title="Accept attendance" onPress={() => decide("Accepted", null)} busy={busy} />
              <Button title="Reject attendance" outline danger onPress={() => setRejectOpen(true)} disabled={busy} />
              <RejectReasonModal
                visible={rejectOpen}
                submitting={busy}
                onCancel={() => setRejectOpen(false)}
                onSubmit={reason => decide("Rejected", reason)}
              />
            </>
          ) : null}

          {role === "student" ? <FeeChoices refreshKey={decided} /> : null}

          {record.verificationStatus === "Pending" && role !== "student" ? (
            <Sub>Waiting for the student to confirm this attendance.</Sub>
          ) : null}
          {record.verificationStatus === "Rejected" && role === "tutor" ? (
            <Sub>Correct this record from the attendance screen and save it again.</Sub>
          ) : null}
        </>
      )}
    </Screen>
  );
};

// ---------------------------------------------------------------------------
// Small helper used by the parent screens: a child's attendance at a glance.
// ---------------------------------------------------------------------------
export const ChildAttendanceSummary = ({ navigation, studentId }) => {
  const state = useLoad(() => loadHistory("parent", studentId), [studentId]);
  return (
    <Screen navigation={navigation} title="Child Attendance" state={state}>
      {records => {
        const total = records.length;
        const attended = records.filter(r =>
          r.attendanceStatus === "Present" || r.attendanceStatus === "Late").length;
        const pending = records.filter(r => r.verificationStatus === "Pending").length;
        return (
          <>
            <Card>
              <Title>{attended}/{total} classes attended</Title>
              <Sub>{pending} submission(s) waiting for your child to confirm.</Sub>
            </Card>
            {records.slice(0, 10).map(item => (
              <Card
                key={`${item.kind}-${item.attendanceId}`}
                onPress={() =>
                  navigation.navigate("AttendanceRecordDetail", {
                    kind: item.kind,
                    attendanceId: item.attendanceId,
                    role: "parent",
                  })
                }>
                <View style={styles.row}>
                  <View style={styles.flex}>
                    <Title>{item.courseTitle}</Title>
                  </View>
                  <Badge status={item.attendanceStatus} />
                </View>
                <Sub>{niceDateTime(item.classDate, item.startTime, item.endTime)}</Sub>
                <TopicLine topics={item.topics} />
              </Card>
            ))}
            <Button
              title="See the full history"
              outline
              onPress={() => navigation.navigate("ParentAttendanceHistory", { studentId })}
            />
          </>
        );
      }}
    </Screen>
  );
};

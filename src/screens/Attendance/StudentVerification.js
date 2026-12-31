import React, { useState } from "react";
import {
  View, Text, Modal, TextInput, TouchableOpacity, Alert, StyleSheet, ActivityIndicator,
} from "react-native";
import colors from "../utils/colors";
import {
  useLoad, niceDateTime, loadPendingVerifications, verifyAttendance, kindLabel, topicNames,
} from "./api";
import { Screen, Card, Title, Sub, Empty, Button, Badge, VerifyBadge, Section, styles } from "./ui";
import { FeeChoices, SatisfiedQuestion, TimingLine, needsSatisfaction } from "./Punctuality";

// ---------------------------------------------------------------------------
// Reject dialog shared by the verification screen and the record detail screen.
// A reason is mandatory: the tutor needs to know what to correct.
// ---------------------------------------------------------------------------
export const RejectReasonModal = ({ visible, submitting, onCancel, onSubmit }) => {
  const [reason, setReason] = useState("");
  const [error, setError] = useState(null);

  const close = () => {
    setReason("");
    setError(null);
    onCancel();
  };

  const submit = () => {
    const text = reason.trim();
    if (text.length < 5) {
      setError("Please write at least 5 characters explaining the rejection.");
      return;
    }
    setError(null);
    onSubmit(text);
    setReason("");
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <View style={modal.backdrop}>
        <View style={modal.sheet}>
          <Text style={modal.heading}>Reject this attendance</Text>
          <Sub>Tell your tutor why it is wrong (the class, the status or the topics).</Sub>
          <TextInput
            style={modal.input}
            value={reason}
            onChangeText={setReason}
            placeholder="e.g. The class was not conducted on this date."
            placeholderTextColor={colors.placeholder}
            multiline
            maxLength={500}
            accessibilityLabel="Rejection reason"
          />
          <Text style={modal.counter}>{reason.length}/500</Text>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button title="Reject attendance" danger onPress={submit} busy={submitting} />
          <Button title="Cancel" outline onPress={close} />
        </View>
      </View>
    </Modal>
  );
};

// ---------------------------------------------------------------------------
// Student: submissions waiting for the student's decision, with the topics the
// tutor says were covered. Accept confirms them; Reject explains the problem
// and notifies the tutor so the record can be corrected.
// ---------------------------------------------------------------------------
export const StudentAttendanceVerify = ({ navigation, route }) => {
  const highlightId = route.params?.attendanceId;
  const state = useLoad(() => loadPendingVerifications(), []);
  const [busyKey, setBusyKey] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejecting, setRejecting] = useState(false);
  const [satisfied, setSatisfied] = useState({});
  const [decided, setDecided] = useState(0);

  const decide = async (item, decision, reason) => {
    const key = `${item.kind}-${item.attendanceId}`;
    if (decision === "Accepted" && needsSatisfaction(item) && satisfied[key] === undefined) {
      Alert.alert("One question first", "Your tutor was late. Say whether you were satisfied with the class.");
      return;
    }
    setBusyKey(key);
    try {
      const result = await verifyAttendance(item.kind, item.attendanceId, decision, reason, satisfied[key]);
      await state.reload();
      setDecided(n => n + 1);
      Alert.alert(decision === "Accepted" ? "Attendance accepted" : "Attendance rejected", result.message);
    } catch (e) {
      Alert.alert("Could not save your decision", e.message);
    } finally {
      setBusyKey(null);
      setRejecting(false);
      setRejectTarget(null);
    }
  };

  return (
    <Screen navigation={navigation} title="Verify Attendance" state={state}>
      {items => (
        <>
          {items.length === 0 ? (
            <>
              <Empty>Nothing is waiting for your confirmation.</Empty>
              <Button
                title="See my attendance history"
                outline
                onPress={() => navigation.navigate("StudentAttendanceHistory")}
              />
            </>
          ) : (
            <>
              <Section>{items.length} submission(s) need your decision</Section>
              {items.map(item => {
                const key = `${item.kind}-${item.attendanceId}`;
                const busy = busyKey === key;
                const focused = highlightId && Number(highlightId) === Number(item.attendanceId);
                return (
                  <Card key={key} style={focused ? { borderColor: colors.primary } : undefined}>
                    <View style={styles.row}>
                      <View style={styles.flex}>
                        <Title>{item.courseTitle}</Title>
                      </View>
                      <VerifyBadge status={item.verificationStatus} />
                    </View>
                    <Sub>{item.tutorName}</Sub>
                    <Sub>{niceDateTime(item.classDate, item.startTime, item.endTime)}</Sub>
                    <Sub>{kindLabel(item.kind)}{item.groupName ? ` · ${item.groupName}` : ""}</Sub>
                    <View style={styles.wrap}>
                      <Badge status={item.attendanceStatus} label={`You: ${item.attendanceStatus}`} />
                      <Badge status={item.tutorStatus} label={`Tutor: ${item.tutorStatus}`} />
                    </View>
                    <Sub>
                      {topicNames(item.topics)
                        ? `Topics: ${topicNames(item.topics)}`
                        : "No topics were recorded for this class."}
                    </Sub>
                    {item.remarks ? <Sub>Remarks: {item.remarks}</Sub> : null}
                    <TimingLine record={item} />
                    {needsSatisfaction(item) ? (
                      <SatisfiedQuestion value={satisfied[key]}
                        onChange={value => setSatisfied(s => ({ ...s, [key]: value }))} />
                    ) : null}
                    {busy ? <ActivityIndicator color={colors.primary} /> : null}
                    <Button
                      title="Accept attendance"
                      onPress={() => decide(item, "Accepted", null)}
                      disabled={busy}
                      busy={busy}
                    />
                    <Button
                      title="Reject attendance"
                      outline
                      danger
                      onPress={() => setRejectTarget(item)}
                      disabled={busy}
                    />
                    <TouchableOpacity
                      onPress={() =>
                        navigation.navigate("AttendanceRecordDetail", {
                          kind: item.kind,
                          attendanceId: item.attendanceId,
                          role: "student",
                        })
                      }>
                      <Sub>View full details</Sub>
                    </TouchableOpacity>
                  </Card>
                );
              })}
            </>
          )}
          <FeeChoices refreshKey={decided} />
          <RejectReasonModal
            visible={!!rejectTarget}
            submitting={rejecting}
            onCancel={() => setRejectTarget(null)}
            onSubmit={reason => {
              if (!rejectTarget) return;
              setRejecting(true);
              decide(rejectTarget, "Rejected", reason);
            }}
          />
        </>
      )}
    </Screen>
  );
};

const modal = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    padding: 18,
    paddingBottom: 26,
  },
  heading: { fontSize: 17, fontWeight: "800", color: colors.text, marginBottom: 4 },
  input: {
    minHeight: 96,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 12,
    marginTop: 12,
    color: colors.text,
    textAlignVertical: "top",
  },
  counter: { alignSelf: "flex-end", fontSize: 11, color: colors.muted, marginTop: 4 },
});

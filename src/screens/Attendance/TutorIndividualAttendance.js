import React, { useEffect, useState } from "react";
import { View, Text, Alert, ActivityIndicator } from "react-native";
import colors from "../utils/colors";
import {
  api, useLoad, niceDateTime, loadIndividualClasses, loadIndividualClassForm,
  saveIndividualAttendance, STATUSES,
} from "./api";
import {
  Screen, Card, Title, Sub, Section, Empty, Badge, Button, Input, Tabs, VerifyBadge,
  StatusPicker, TutorPresence, styles,
} from "./ui";

// ---------------------------------------------------------------------------
// Hub: one entry point for every attendance task of a tutor.
// Group attendance stays Non-Visiting only (unchanged); individual attendance
// is available to Visiting and Non-Visiting tutors.
// ---------------------------------------------------------------------------
export const TutorAttendanceHome = ({ navigation }) => {
  const state = useLoad(() => api("Attendance/tutor/eligibility"), []);
  return (
    <Screen navigation={navigation} title="Attendance" state={state}>
      {info => (
        <>
          {info?.canMarkGroupAttendance ? (
            <Card onPress={() => navigation.navigate("TutorGroups")}>
              <Title>Group classes</Title>
              <Sub>Non-Visiting study groups · mark every student of the group.</Sub>
            </Card>
          ) : null}
          <Card onPress={() => navigation.navigate("TutorIndividualClasses")}>
            <Title>Individual classes</Title>
            <Sub>
              {info?.teachingMode ? `${info.teachingMode} tutor · ` : ""}
              one student per class, Visiting or Non-Visiting.
            </Sub>
          </Card>
          <Card onPress={() => navigation.navigate("IndividualMakeups", { role: "tutor" })}>
            <Title>One-to-one make-up classes</Title>
            <Sub>Offer a new time for classes that you or the student missed.</Sub>
          </Card>
          <Card onPress={() => navigation.navigate("TutorAttendanceHistory")}>
            <Title>Attendance history</Title>
            <Sub>Everything you submitted, with each student's verification status.</Sub>
          </Card>
          {info?.canMarkGroupAttendance ? (
            <Card onPress={() => navigation.navigate("MakeupList")}>
              <Title>Make-up classes</Title>
              <Sub>Schedule and mark make-up classes for missed topics.</Sub>
            </Card>
          ) : null}
        </>
      )}
    </Screen>
  );
};

// ---------------------------------------------------------------------------
// Individual classes of this tutor (Visiting and Non-Visiting).
// ---------------------------------------------------------------------------
export const TutorIndividualClasses = ({ navigation }) => {
  const [tab, setTab] = useState("To mark");
  const state = useLoad(() => loadIndividualClasses(), []);

  return (
    <Screen navigation={navigation} title="Individual Attendance" state={state}>
      {classes => {
        const toMark = classes.filter(c => !c.isMarked);
        const marked = classes.filter(c => c.isMarked);
        const shown = tab === "To mark" ? toMark : marked;
        return (
          <>
            <Tabs options={["To mark", "Marked"]} value={tab} onChange={setTab} />
            {shown.length === 0 ? (
              <Empty>
                {tab === "To mark"
                  ? "No individual class is waiting for attendance."
                  : "You have not marked any individual class yet."}
              </Empty>
            ) : (
              shown.map(c => (
                <Card
                  key={c.requestId}
                  onPress={() => navigation.navigate("IndividualAttendanceForm", { requestId: c.requestId })}>
                  <View style={styles.row}>
                    <View style={styles.flex}>
                      <Title>{c.studentName}</Title>
                    </View>
                    {c.isMarked ? <VerifyBadge status={c.verificationStatus} /> : null}
                  </View>
                  <Sub>{c.courseTitle}</Sub>
                  <Sub>{niceDateTime(c.classDate, c.startTime, c.endTime)}</Sub>
                  {c.isMarked ? (
                    <View style={styles.wrap}>
                      <Badge status={c.attendanceStatus} />
                      <Sub>Tap to correct</Sub>
                    </View>
                  ) : (
                    <Sub>Tap to mark attendance and the topics covered</Sub>
                  )}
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
// Mark / correct the attendance of one individual class.
// route.params.requestId = Request.request_id of the class.
// ---------------------------------------------------------------------------
export const IndividualAttendanceForm = ({ navigation, route }) => {
  const { requestId } = route.params || {};
  const [form, setForm] = useState(null);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState("Present");
  const [tutorStatus, setTutorStatus] = useState("Present");
  const [remarks, setRemarks] = useState("");
  const [topicIds, setTopicIds] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    loadIndividualClassForm(requestId)
      .then(data => {
        if (!active) return;
        setForm(data);
        setStatus(data.existing?.attendanceStatus || "Present");
        setTutorStatus(data.existing?.tutorStatus || "Present");
        setRemarks(data.existing?.remarks || "");
        // A make-up starts with the topics it was offered for.
        setTopicIds(data.existing?.topicIds || data.makeupTopicIds || []);
      })
      .catch(e => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [requestId]);

  const toggleTopic = id =>
    setTopicIds(current =>
      current.includes(id) ? current.filter(x => x !== id) : [...current, id]);

  const save = async () => {
    if (topicIds.length === 0)
      return Alert.alert("Required", "Select at least one topic covered in this class.");
    setSaving(true);
    try {
      const result = await saveIndividualAttendance(requestId, {
        status,
        tutorStatus,
        remarks: remarks.trim() || null,
        topicIds,
      });
      Alert.alert("Success", `${result.message} The student was asked to verify it.`);
      navigation.goBack();
    } catch (e) {
      Alert.alert("Error", e.message);
    } finally {
      setSaving(false);
    }
  };

  const rejected = form?.existing?.verificationStatus === "Rejected";

  return (
    <Screen navigation={navigation} title="Individual Attendance">
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!form && !error ? <ActivityIndicator color={colors.primary} /> : null}
      {form ? (
        <>
          <Card>
            <View style={styles.row}>
              <View style={styles.flex}>
                <Title>{form.studentName}</Title>
              </View>
              {form.existing ? <VerifyBadge status={form.existing.verificationStatus} /> : null}
            </View>
            <Sub>{form.courseTitle}</Sub>
            <Sub>{niceDateTime(form.classDate, form.startTime, form.endTime)}</Sub>
            <Sub>{form.teachingMode === "Visiting" ? "Visiting class" : "Non-Visiting class"}</Sub>
          </Card>

          {rejected ? (
            <Card>
              <Title>Rejected by the student</Title>
              <Sub>{form.existing.rejectionReason || "No reason given."}</Sub>
              <Sub>Correct the record below and save it again: the student will be asked to verify it once more.</Sub>
            </Card>
          ) : null}

          {form.existing?.adminDecided ? (
            <Card>
              <Title>Decided by Admin</Title>
              <Sub>{form.existing.adminNote}</Sub>
              <Sub>This record can no longer be changed.</Sub>
            </Card>
          ) : null}

          <TutorPresence value={tutorStatus} onChange={setTutorStatus} />

          <Section>Student attendance</Section>
          <StatusPicker value={status} onChange={setStatus} statuses={STATUSES} />

          <Section>Topics covered ({topicIds.length} selected)</Section>
          {form.topics.length === 0 ? (
            <Sub>The admin has not added topics for this subject yet.</Sub>
          ) : (
            form.topics.map(topic => {
              const on = topicIds.includes(topic.topicId);
              return (
                <Card key={topic.topicId} onPress={() => toggleTopic(topic.topicId)}>
                  <View style={styles.row}>
                    <Text style={{ color: on ? colors.primary : colors.muted, fontSize: 18 }}>
                      {on ? "☑" : "☐"}
                    </Text>
                    <View style={styles.flex}>
                      <Text style={styles.checkLabel}>{topic.topicName}</Text>
                      {topic.alreadyCovered ? (
                        <Sub>Covered in an earlier class</Sub>
                      ) : null}
                    </View>
                  </View>
                </Card>
              );
            })
          )}

          <Input
            label="Remarks (optional)"
            value={remarks}
            onChangeText={setRemarks}
            maxLength={300}
            placeholder="Anything the student should know"
          />
          <Button
            title={form.existing ? "Update attendance" : "Save attendance"}
            onPress={save}
            busy={saving}
            disabled={topicIds.length === 0 || !!form.existing?.adminDecided}
          />
          <Sub>The record is submitted for the student's verification (status: Pending).</Sub>
        </>
      ) : null}
    </Screen>
  );
};

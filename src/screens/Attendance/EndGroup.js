import React, { useState } from "react";
import { Alert, View } from "react-native";
import { api, useLoad, niceDateTime } from "./api";
import { Screen, Card, Title, Sub, Section, Empty, Button, styles } from "./ui";

const rupees = value => `Rs ${Number(value || 0).toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;

// The tutor sees what each student has been charged, then ends the group.
export const EndGroup = ({ navigation, route }) => {
  const { studyGroupId } = route.params;
  const state = useLoad(() => api(`GroupFee/tutor/${studyGroupId}`), [studyGroupId]);
  const [saving, setSaving] = useState(false);

  const end = async () => {
    setSaving(true);
    try {
      const result = await api(`GroupFee/tutor/${studyGroupId}/end`, "POST");
      Alert.alert("Group ended", result.message, [{ text: "OK", onPress: () => navigation.goBack() }]);
    } catch (e) {
      Alert.alert("Group not ended", e.message);
      state.reload();
    } finally {
      setSaving(false);
    }
  };

  const confirm = classesToCancel =>
    Alert.alert("End this group?",
      "The students' fees become final."
      + (classesToCancel > 0 ? ` ${classesToCancel} coming class(es) of this group will be cancelled.` : "")
      + " This cannot be undone.", [
        { text: "Cancel", style: "cancel" },
        { text: "End group", style: "destructive", onPress: end },
      ]);

  return (
    <Screen navigation={navigation} title="Group Fees" state={state}>
      {({ groupName, ended, students, waiting, classesToCancel }) => {
        const total = students.reduce((sum, s) => sum + s.amount, 0);
        return (
          <>
            <Card>
              <Title>{groupName}</Title>
              <Sub>{ended ? "This group has ended."
                : "Each class is charged when its attendance is accepted. Its price is shared by the students who attended."}</Sub>
              {classesToCancel > 0
                ? <Sub>{classesToCancel} coming class(es) will be cancelled when you end the group.</Sub> : null}
            </Card>

            <Section>Students</Section>
            {students.length === 0 ? <Empty>Nothing has been charged.</Empty> : students.map(s => (
              <Card key={s.studentId}>
                <View style={styles.row}>
                  <View style={styles.flex}><Title>{s.studentName}</Title></View>
                  <Title>{rupees(s.amount)}</Title>
                </View>
                <Sub>{s.sessions} class(es) charged</Sub>
              </Card>
            ))}

            {waiting.length > 0 ? <Section>Settle these before ending the group</Section> : null}
            {waiting.map(d => (
              <Card key={`${d.kind}-${d.attendanceId}`}>
                <Title>{d.studentName} · {rupees(d.amount)}</Title>
                <Sub>{niceDateTime(d.classDate, d.startTime, d.endTime)}{d.kind === "makeup" ? " · Make-up class" : ""}</Sub>
                <Sub>{d.rejected ? "Rejected: correct the record, or wait for Admin." : "Waiting for the student (accepted automatically if not answered)."}</Sub>
              </Card>
            ))}

            {students.length > 0 ? <Section>Total: {rupees(total)}</Section> : null}
            {ended ? null : <Button title="End group" danger busy={saving} disabled={waiting.length > 0}
              onPress={() => confirm(classesToCancel)} />}
          </>
        );
      }}
    </Screen>
  );
};

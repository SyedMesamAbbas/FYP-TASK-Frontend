import React, { useEffect, useState } from "react";
import { Alert } from "react-native";
import { api, useLoad } from "../Attendance/api";
import { Button, Card, Input, Screen, Sub, Tabs, Title } from "../Attendance/ui";

export const FIELDS = [
  ["LT rooms and study groups", [
    ["tutorsPerLtRoom", "Maximum tutors in one LT room", "Used by every room, for Non-Visiting classes."],
    ["studentsPerGroup", "Maximum students in one tutor's study group", "New and open groups use it. Nobody is removed."],
  ]],
  ["Tutor requests", [
    ["tutorReplyMinutes", "Tutor reply time (minutes)", "After this, the request goes to the next tutor. Requests already waiting keep their time."],
  ]],
  ["Attendance", [
    ["attendanceAutoAcceptDays", "Days before attendance is accepted automatically", "When the student does not answer."],
  ]],
  ["Extended radius", [
    ["maxRadiusKm", "Maximum radius a tutor can set (KM)"],
    ["extendedFeeMultiplier", "Fee multiplier in the extended radius", "2 means double fee. New bookings only."],
  ]],
  ["Quiz and reminders", [
    ["quizPassPercentage", "Final quiz pass percentage", "Published quizzes keep their own pass mark."],
    ["reminderLeadMinutes", "Class reminder (minutes before class)"],
  ]],
  ["Class feedback", [
    ["feedbackEditDays", "Days a tutor can change class feedback", "Counted from the day it was saved."],
  ]],
  ["Password reset", [
    ["resetRequestsPerDay", "Reset requests allowed per day", "For each user."],
    ["resetApprovedHours", "Hours to use an approved reset"],
  ]],
];

const AdminSettings = ({ navigation }) => {
  const state = useLoad(() => api("Admin/settings"), []);
  const [values, setValues] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!state.data) return;
    setValues(Object.fromEntries(Object.entries(state.data).map(([k, v]) => [k, String(v)])));
  }, [state.data]);

  const save = async () => {
    const body = { dateChangeAllowed: values.dateChangeAllowed === "true" };
    for (const [, fields] of FIELDS) {
      for (const [key, label] of fields) {
        const number = Number(String(values[key] ?? "").trim() || NaN);
        if (!Number.isFinite(number)) {
          Alert.alert("Check the values", `${label}: enter a number.`);
          return;
        }
        body[key] = number;
      }
    }
    try {
      setBusy(true);
      const result = await api("Admin/settings", "PUT", body);
      Alert.alert("Saved", result.message);
      state.reload();
    } catch (e) {
      Alert.alert("Not saved", e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen navigation={navigation} title="Settings" state={state}>
      {() => (
        <>
          {FIELDS.map(([section, fields]) => (
            <Card key={section}>
              <Title>{section}</Title>
              {fields.map(([key, label, note]) => (
                <React.Fragment key={key}>
                  <Input
                    label={label}
                    value={values[key] ?? ""}
                    onChangeText={(text) => setValues((old) => ({ ...old, [key]: text }))}
                    keyboardType="decimal-pad"
                    accessibilityLabel={label}
                  />
                  {note ? <Sub>{note}</Sub> : null}
                </React.Fragment>
              ))}
            </Card>
          ))}
          <Card>
            <Title>Users can change the app date</Title>
            <Tabs options={["Off", "On"]} value={values.dateChangeAllowed === "true" ? "On" : "Off"}
              onChange={(choice) => setValues((old) => ({ ...old, dateChangeAllowed: String(choice === "On") }))} />
            <Sub>For a demo or testing. Students, tutors and parents get a Change App Date button that changes the date on their own phone. Turn it off to put every phone back on the real date.</Sub>
          </Card>
          <Button title="Save settings" onPress={save} busy={busy} />
        </>
      )}
    </Screen>
  );
};

export default AdminSettings;

import React, { useState } from "react";
import { Alert, View } from "react-native";
import { api, useLoad, niceDate } from "./api";
import { Screen, Card, Title, Sub, Section, Empty, Button, DateField, styles } from "./ui";

// Make-up classes of one-to-one courses: the tutor offers a time, the student answers.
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

  const [open, setOpen] = useState(null);
  const [classDate, setClassDate] = useState(null);
  const [startTime, setStartTime] = useState(null);
  const [endTime, setEndTime] = useState(null);
  const [busy, setBusy] = useState(false);

  const run = async (path, method, body) => {
    setBusy(true);
    try {
      const result = await api(path, method, body);
      Alert.alert("Done", result?.message || "Saved.");
      setOpen(null);
      await state.reload();
    } catch (e) {
      Alert.alert("Error", e.message);
    } finally {
      setBusy(false);
    }
  };

  const choose = id => {
    setOpen(open === id ? null : id);
    setClassDate(null);
    setStartTime(null);
    setEndTime(null);
  };

  const send = id => {
    if (!classDate || !startTime || !endTime) return Alert.alert("Required", "Select the date and time.");
    run(`IndividualMakeup/tutor/${id}`, "POST", { classDate, startTime, endTime });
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
              <Section>Missed classes without a make-up</Section>
              {missed.length === 0 ? <Empty>Nothing to make up.</Empty> : missed.map(m => (
                <Card key={m.requestId}>
                  <Title>{m.studentName} · {m.courseTitle}</Title>
                  <Sub>{niceDate(m.classDate)}, {m.time}</Sub>
                  <Sub>{m.reason}</Sub>
                  <Button title={open === m.requestId ? "Close" : "Offer make-up"} outline
                    onPress={() => choose(m.requestId)} />
                  {open === m.requestId ? (
                    <>
                      <DateField label="Date" value={classDate} onChange={setClassDate} minimumDate={new Date()} />
                      <View style={styles.row}>
                        <DateField label="Start time" mode="time" value={startTime} onChange={setStartTime} />
                        <DateField label="End time" mode="time" value={endTime} onChange={setEndTime} />
                      </View>
                      <Button title="Send to student" busy={busy} onPress={() => send(m.requestId)} />
                    </>
                  ) : null}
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

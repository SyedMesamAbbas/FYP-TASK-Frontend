// Booking one-hour sessions on one topic. The tutor search screens work as usual; only when they
// are opened for a topic do the tutor cards offer this instead of weekly slots.
import React, { createContext, useContext, useState } from "react";
import { useNavigation } from "@react-navigation/native";
import { Alert, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { api, niceDate } from "../screens/Attendance/api";
import { Button, Card, DateField, Dropdown, Sub, Title } from "../screens/Attendance/ui";
import colors from "../screens/utils/colors";
import { appNow } from "../services/appClock";

/** { courseId, topicId, topicName, level, sessions, problem } while a topic is being requested. */
export const TopicContext = createContext(null);

export const withTopic = Screen => props => (
  <TopicContext.Provider value={props.route?.params?.topic || null}>
    <Screen {...props} />
  </TopicContext.Provider>
);

/** Shown on the tutor search screens in place of the course plan while a topic is being requested. */
export const TopicBanner = ({ topic }) => (
  <Card>
    <Title>{topic.topicName}</Title>
    <Sub>{topic.level} · {topic.sessions} session(s) of 1 hour</Sub>
    <Sub>
      Only tutors with at least {topic.sessions} free weekly slot(s) matching your schedule are shown.
      Choose a tutor, then a date and hour for each session.
    </Sub>
  </Card>
);

export const noTopicTutor = topic =>
  `No tutor has ${topic.sessions} matching free slot(s) for the ${topic.level} level. ` +
  (topic.sessions > 1 ? "Try fewer sessions or another level." : "Try another level.");

export const rupees = value => `Rs. ${Number(value || 0).toLocaleString("en-US")}`;

/** One row per session: a date, then one of the hours that are really free on it. */
export function SessionPicker({ count, loadSlots, value, onChange }) {
  const [free, setFree] = useState({});
  const [error, setError] = useState("");

  const chooseDate = async (index, date) => {
    onChange(Array.from({ length: count }, (_, i) => (i === index ? { date } : value[i] || {})));
    setError("");
    if (free[date]) return;
    try {
      const data = await loadSlots(date);
      setFree(old => ({ ...old, [date]: data.slots.map(s => s.time) }));
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <View>
      {Array.from({ length: count }, (_, i) => {
        const row = value[i] || {};
        // An hour taken by another session of this request is not offered twice.
        const taken = value.filter((s, j) => j !== i && s?.date === row.date).map(s => s.time);
        const times = (free[row.date] || []).filter(t => !taken.includes(t));
        return (
          <View key={i} style={styles.session}>
            <DateField
              label={`Session ${i + 1} date`}
              value={row.date || ""}
              minimumDate={appNow()}
              onChange={date => chooseDate(i, date)}
            />
            {row.date && free[row.date] && times.length === 0 ? (
              <Sub>No free hour on {niceDate(row.date)}. Choose another date.</Sub>
            ) : row.date ? (
              <Dropdown
                label={`Session ${i + 1} time`}
                placeholder={free[row.date] ? "Choose a free hour" : "Loading..."}
                selected={row.time ? [row.time] : []}
                options={times.map(t => ({ value: t, label: t }))}
                onChange={ids =>
                  onChange(Array.from({ length: count }, (_, j) =>
                    j === i ? { date: row.date, time: ids[0] } : value[j] || {}))
                }
              />
            ) : null}
          </View>
        );
      })}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

export const complete = (slots, count) =>
  slots.length === count && slots.every(s => s?.date && s?.time);

export default function TopicStudyBooking({ tutorId, tutorName }) {
  const navigation = useNavigation();
  const topic = useContext(TopicContext);
  const [open, setOpen] = useState(false);
  const [fee, setFee] = useState(null);
  const [slots, setSlots] = useState([]);
  const [busy, setBusy] = useState(false);

  const query = date =>
    `Student/topic-study/slots?tutorId=${tutorId}&courseId=${topic.courseId}&level=${topic.level}` +
    (date ? `&date=${date}` : "");

  const start = async () => {
    try {
      setFee(await api(query()));
      setSlots([]);
      setOpen(true);
    } catch (e) {
      Alert.alert("Topic request", e.message);
    }
  };

  const send = async () => {
    setBusy(true);
    try {
      const result = await api("Student/topic-study", "POST", {
        tutorId,
        courseId: topic.courseId,
        topicId: topic.topicId,
        topicName: topic.topicName,
        level: topic.level,
        problem: topic.problem || null,
        slots,
      });
      setOpen(false);
      Alert.alert("Request sent", result.message);
      navigation.navigate("TopicStudy");
    } catch (e) {
      Alert.alert("Not sent", e.message);
    } finally {
      setBusy(false);
    }
  };

  const total = fee ? fee.hourlyFee * topic.sessions : 0;

  return (
    <View>
      <Button title={`Request ${topic.sessions} session(s) on this topic`} onPress={start} />
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <ScrollView style={styles.page} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Card>
            <Title>{topic.topicName}</Title>
            <Sub>{tutorName} · {fee?.teachingMode} · {topic.level}</Sub>
            {topic.problem ? <Sub>{topic.problem}</Sub> : null}
          </Card>
          <SessionPicker
            count={topic.sessions}
            loadSlots={date => api(query(date))}
            value={slots}
            onChange={setSlots}
          />
          {fee ? (
            <Card>
              <Title>Estimated fee: {rupees(total)}</Title>
              <Sub>Tutor fee {rupees(fee.normalHourlyFee)} per hour</Sub>
              <Sub>{topic.sessions} session(s) × 1 hour = {topic.sessions} hour(s)</Sub>
              <Sub>
                {Number(fee.multiplier) > 1
                  ? `Extra charge: outside the tutor's radius, ${fee.multiplier}× (${rupees(total - fee.normalHourlyFee * topic.sessions)})`
                  : "No extra charges"}
              </Sub>
              <Sub>Nothing is charged now. You pay for attended classes under My Fee.</Sub>
            </Card>
          ) : null}
          <Button title="Send request" busy={busy} disabled={!complete(slots, topic.sessions)} onPress={send} />
          <TouchableOpacity onPress={() => setOpen(false)} style={styles.close} accessibilityRole="button">
            <Text style={styles.closeText}>Close</Text>
          </TouchableOpacity>
        </ScrollView>
      </Modal>
    </View>
  );
}


/** Home screen entry. */
export const TopicHelpCard = ({ navigation }) => (
  <Card onPress={() => navigation.navigate("TopicStudy")}>
    <Title>Stuck on one topic?</Title>
    <Sub>Ask a tutor to teach only that topic.</Sub>
  </Card>
);

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#F8FAFC" },
  content: { padding: 16, paddingBottom: 40 },
  session: { marginBottom: 12 },
  error: { color: "#B91C1C", marginVertical: 6 },
  close: { alignSelf: "center", padding: 14 },
  closeText: { color: colors.primary || "#249688", fontWeight: "700" },
});

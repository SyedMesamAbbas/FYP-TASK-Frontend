// Feedback & Ratings for students and tutors: received, given and still to rate.
import React, { useState } from "react";
import { Alert, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import { Screen, Card, Title, Sub, Section, Empty, Button, Tabs } from "../Attendance/ui";
import { api, useLoad, niceDate, toDate } from "../Attendance/api";
import FeedbackReplyBox from "../../components/FeedbackReplyBox";
import colors from "./colors";

const TABS = ["Received", "Given", "To Rate"];
const LABELS = ["Poor", "Fair", "Good", "Very Good", "Excellent"];
const STAR = "#F5B82E";

// Feedback times come in UTC; show the date on this phone.
const day = value => (value ? niceDate(toDate(new Date(value))) : "");

const Stars = ({ rating, size = 18 }) => (
  <View style={styles.row} accessibilityLabel={`${rating} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map(star => (
      <Icon key={star} size={size} color={STAR}
        name={rating >= star - 0.25 ? "star" : rating >= star - 0.75 ? "star-half" : "star-border"} />
    ))}
  </View>
);

const Summary = ({ data }) => {
  const total = data.totalCount;
  return (
    <Card>
      <View style={styles.row}>
        <View style={styles.average}>
          <Text style={styles.averageValue}>{total ? data.averageRating.toFixed(1) : "–"}</Text>
          <Stars rating={data.averageRating} />
          <Sub>{total} review{total === 1 ? "" : "s"}</Sub>
        </View>
        <View style={styles.flex}>
          {[5, 4, 3, 2, 1].map(star => (
            <View key={star} style={styles.barRow}>
              <Text style={styles.barText}>{star}</Text>
              <View style={styles.bar}>
                <View style={[styles.barFill, { width: `${total ? (data.starCounts[star - 1] * 100) / total : 0}%` }]} />
              </View>
              <Text style={styles.barText}>{data.starCounts[star - 1]}</Text>
            </View>
          ))}
        </View>
      </View>
    </Card>
  );
};

const RateDialog = ({ target, onClose, onSent }) => {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!comment.trim()) return Alert.alert("Comment required", "Please write a comment.");
    setBusy(true);
    try {
      const result = await api("Feedback", "POST", {
        counterpartId: target.counterpartId,
        courseId: target.courseId,
        requestGroupId: target.requestGroupId,
        rating,
        comment: comment.trim(),
      });
      Alert.alert("Feedback", result.message);
      onSent();
    } catch (e) {
      Alert.alert("Error", e.message);
      setBusy(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => !busy && onClose()}>
      <View style={styles.overlay}>
        <ScrollView style={styles.dialog} keyboardShouldPersistTaps="handled">
          <Title>Give Feedback</Title>
          <Sub>{target.counterpartName} · {target.courseName}</Sub>
          <View style={styles.pickRow}>
            {[1, 2, 3, 4, 5].map(star => (
              <TouchableOpacity key={star} disabled={busy} onPress={() => setRating(star)} accessibilityLabel={`${star} star`}>
                <Icon name={star <= rating ? "star" : "star-border"} size={40} color={STAR} />
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.ratingLabel}>{LABELS[rating - 1]} ({rating} / 5)</Text>
          <TextInput style={styles.input} value={comment} onChangeText={setComment} editable={!busy}
            multiline maxLength={255} textAlignVertical="top"
            placeholder="Write your feedback here..." placeholderTextColor={colors.placeholder} />
          <Text style={styles.counter}>{comment.length}/255</Text>
          <Button title="Submit" busy={busy} onPress={submit} />
          <Button title="Cancel" outline disabled={busy} onPress={onClose} />
        </ScrollView>
      </View>
    </Modal>
  );
};

export default function MyFeedbackScreen({ navigation }) {
  const [tab, setTab] = useState("Received");
  const [target, setTarget] = useState(null);
  const state = useLoad(async () => {
    const [received, given, pending] = await Promise.all([
      api("Feedback/received"), api("Feedback/given"), api("Feedback/pending"),
    ]);
    return { ...received, given, pending };
  }, []);

  const entry = (f, given) => (
    <Card key={f.id} onPress={() => navigation.navigate("FeedbackDetail", { id: f.id })}>
      <Title>{given ? `To ${f.receiverName}` : f.reviewerName}</Title>
      <View style={styles.row}>
        <Stars rating={f.rating || 0} />
        <Text style={styles.date}>{day(f.date)}</Text>
      </View>
      <Sub>{f.courseName}</Sub>
      {f.comment ? <Text style={styles.comment} numberOfLines={2}>{f.comment}</Text> : null}
    </Card>
  );

  return (
    <Screen navigation={navigation} title="Feedback & Ratings" state={state}>
      {data => (
        <>
          <Summary data={data} />
          <Tabs options={TABS} value={tab} onChange={setTab} />
          {tab === "Received" ? (
            data.items.length ? data.items.map(f => entry(f, false)) : <Empty>No feedback received yet.</Empty>
          ) : tab === "Given" ? (
            data.given.length ? data.given.map(f => entry(f, true)) : <Empty>You have not given any feedback yet.</Empty>
          ) : data.pending.length ? (
            data.pending.map((p, i) => (
              <Card key={`${p.counterpartId}-${p.courseId}-${p.requestGroupId}-${i}`}>
                <Title>{p.counterpartName}</Title>
                <Sub>{p.courseName}</Sub>
                <Sub>{p.status}{p.startedDate ? ` · booked ${niceDate(p.startedDate)}` : ""}</Sub>
                <Button title="Give Feedback" onPress={() => setTarget(p)} />
              </Card>
            ))
          ) : <Empty>Nothing to rate right now.</Empty>}
          {target ? (
            <RateDialog target={target} onClose={() => setTarget(null)}
              onSent={() => { setTarget(null); state.reload(); }} />
          ) : null}
        </>
      )}
    </Screen>
  );
}

export function FeedbackDetailScreen({ navigation, route }) {
  const id = route.params?.id;
  const state = useLoad(() => api(`Feedback/${id}`), [id]);
  const row = (label, value) => <Sub>{label}: {value}</Sub>;
  return (
    <Screen navigation={navigation} title="Feedback Details" state={state}>
      {f => (
<>
        <Card>
          <View style={styles.center}>
            <Stars rating={f.rating || 0} size={34} />
            <Sub>{f.rating} out of 5</Sub>
          </View>
          <Section>Comment</Section>
          <Text style={styles.comment}>{f.comment || "No comment."}</Text>
          <Section>Details</Section>
          {row("From", `${f.reviewerName} (${f.reviewerRole})`)}
          {row("To", f.receiverName)}
          {row("Course", f.courseName)}
          {f.date ? row("Submitted", day(f.date)) : null}
          {f.enrolmentStartedDate ? row("Booked", niceDate(f.enrolmentStartedDate)) : null}
          {f.enrolmentStatus ? row("Enrolment", f.enrolmentStatus) : null}
        </Card>
<FeedbackReplyBox feedbackId={id} />
</>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  flex: { flex: 1 },
  center: { alignItems: "center" },
  average: { alignItems: "center", marginRight: 18 },
  averageValue: { fontSize: 34, fontWeight: "800", color: colors.text },
  barRow: { flexDirection: "row", alignItems: "center", marginVertical: 2 },
  barText: { width: 24, textAlign: "center", fontSize: 12, color: colors.muted },
  bar: { flex: 1, height: 7, borderRadius: 4, backgroundColor: colors.border, overflow: "hidden" },
  barFill: { height: 7, backgroundColor: STAR },
  date: { marginLeft: "auto", fontSize: 12, color: colors.muted },
  comment: { marginTop: 6, color: colors.text },
  overlay: { flex: 1, justifyContent: "center", padding: 20, backgroundColor: "rgba(15,23,42,0.5)" },
  dialog: { flexGrow: 0, backgroundColor: colors.white, borderRadius: 16, padding: 16 },
  pickRow: { flexDirection: "row", justifyContent: "center", marginTop: 14 },
  ratingLabel: { textAlign: "center", fontWeight: "700", color: colors.text, marginBottom: 10 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10, minHeight: 90, color: colors.text },
  counter: { textAlign: "right", fontSize: 12, color: colors.muted, marginBottom: 8 },
});

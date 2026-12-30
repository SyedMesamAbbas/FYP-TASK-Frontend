import React, { useState } from "react";
import { Text, View } from "react-native";
import { api, useLoad } from "../Attendance/api";
import {
  Screen, Card, Title, Sub, Empty, Button, Input, Tabs, Dropdown, Badge, styles,
} from "../Attendance/ui";
import { confirm, runAction } from "../Assessment/academicApi";
import { localDateTime } from "../utils/complaintFormat";

const VIEWS = ["Tickets", "Questions"];
const AUDIENCES = [
  { value: "All", label: "Everyone" },
  { value: "Student", label: "Students" },
  { value: "Tutor", label: "Tutors" },
  { value: "Parent", label: "Parents" },
];
const STATUSES = [
  { value: "Open", label: "Open (waiting for you)" },
  { value: "Answered", label: "Answered" },
  { value: "Closed", label: "Closed" },
];

const FaqForm = ({ faq, onDone, onCancel }) => {
  const [question, setQuestion] = useState(faq.question || "");
  const [answer, setAnswer] = useState(faq.answer || "");
  const [audience, setAudience] = useState(faq.audience || "All");
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    const body = { question, answer, audience };
    const saved = await runAction(() =>
      faq.faqId
        ? api(`Support/faqs/${faq.faqId}`, "PUT", body)
        : api("Support/faqs", "POST", body),
    );
    setBusy(false);
    if (saved) onDone();
  };

  return (
    <Card>
      <Title>{faq.faqId ? "Edit question" : "New question"}</Title>
      <Input label="Question" value={question} onChangeText={setQuestion} maxLength={300} />
      <Input label="Answer" value={answer} onChangeText={setAnswer} multiline maxLength={2000} />
      <Dropdown label="Who can see it" selected={[audience]} options={AUDIENCES}
        onChange={([value]) => setAudience(value)} />
      <Button title="Save" busy={busy} disabled={!question.trim() || !answer.trim()}
        onPress={save} />
      <Button title="Cancel" outline disabled={busy} onPress={onCancel} />
    </Card>
  );
};

const Tickets = ({ navigation }) => {
  const [status, setStatus] = useState("Open");
  const state = useLoad(() => api(`Support/tickets?status=${status}`), [status]);
  return (
    <>
      <Dropdown label="Status" selected={[status]} options={STATUSES}
        onChange={([value]) => setStatus(value)} />
      {state.error ? <Text style={styles.error}>{state.error}</Text>
        : !state.data ? <Empty>Loading...</Empty>
          : state.data.length === 0 ? <Empty>No tickets here.</Empty> : state.data.map(t => (
            <Card key={t.ticketId}
              onPress={() => navigation.navigate("SupportTicketDetail", { ticketId: t.ticketId })}>
              <Title>{t.subject}</Title>
              <Sub>#{t.ticketId} · {t.userRole} {t.userName}</Sub>
              <Sub>{t.category} · {localDateTime(t.updatedAt)}</Sub>
              <View style={styles.wrap}><Badge status={t.status} /></View>
            </Card>
          ))}
    </>
  );
};

const Questions = () => {
  const [editing, setEditing] = useState(null);
  const state = useLoad(() => api("Support/faqs"), []);
  const remove = faq =>
    confirm("Delete this question?", faq.question, async () => {
      if (await runAction(() => api(`Support/faqs/${faq.faqId}`, "DELETE"))) state.reload();
    });

  if (editing) {
    return (
      <FaqForm faq={editing} onCancel={() => setEditing(null)}
        onDone={() => { setEditing(null); state.reload(); }} />
    );
  }
  return (
    <>
      <Button title="Add a question" onPress={() => setEditing({})} />
      {state.error ? <Text style={styles.error}>{state.error}</Text>
        : !state.data ? <Empty>Loading...</Empty>
          : state.data.length === 0 ? <Empty>No questions yet.</Empty> : state.data.map(f => (
            <Card key={f.faqId} style={styles.field}>
              <Title>{f.question}</Title>
              <Text style={styles.checkLabel}>{f.answer}</Text>
              <Sub>Seen by: {AUDIENCES.find(a => a.value === f.audience)?.label}</Sub>
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Button title="Edit" outline onPress={() => setEditing(f)} />
                </View>
                <View style={styles.flex}>
                  <Button title="Delete" outline danger onPress={() => remove(f)} />
                </View>
              </View>
            </Card>
          ))}
    </>
  );
};

export default function AdminSupport({ navigation }) {
  const [view, setView] = useState("Tickets");
  return (
    <Screen navigation={navigation} title="Help Center">
      <Tabs options={VIEWS} value={view} onChange={setView} />
      {view === "Tickets" ? <Tickets navigation={navigation} /> : <Questions />}
    </Screen>
  );
}

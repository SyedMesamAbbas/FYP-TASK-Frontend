import React, { useState } from "react";
import { Alert, Text, View } from "react-native";
import { api, useLoad } from "../Attendance/api";
import {
  Screen, Card, Title, Sub, Empty, Button, Input, Tabs, Dropdown, Badge, styles,
} from "../Attendance/ui";
import { localDateTime } from "../utils/complaintFormat";

const VIEWS = ["Questions", "My tickets", "New ticket"];

const NewTicket = ({ categories, onSent }) => {
  const [category, setCategory] = useState(null);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    try {
      const result = await api("Support/tickets", "POST", { category, subject, message });
      Alert.alert("Sent", result.message);
      onSent(result.ticketId);
    } catch (e) {
      Alert.alert("Not sent", e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <Title>Ask the Admin</Title>
      <Sub>For a problem with a person, use Complaints instead.</Sub>
      <Dropdown label="Category" placeholder="Select a category" selected={[category]}
        options={categories.map(value => ({ value, label: value }))}
        onChange={([value]) => setCategory(value)} />
      <Input label="Subject" value={subject} onChangeText={setSubject} maxLength={150} />
      <Input label="Message" value={message} onChangeText={setMessage} multiline maxLength={2000} />
      <Button title="Send ticket" busy={busy} onPress={send}
        disabled={!category || !subject.trim() || !message.trim()} />
    </Card>
  );
};

export default function HelpCenter({ navigation }) {
  const [view, setView] = useState("Questions");
  const [openFaq, setOpenFaq] = useState(null);
  const state = useLoad(async () => {
    const [faqs, tickets, categories] = await Promise.all([
      api("Support/faqs"), api("Support/tickets"), api("Support/categories"),
    ]);
    return { faqs, tickets, categories };
  }, []);
  const openTicket = ticketId => navigation.navigate("SupportTicketDetail", { ticketId });

  return (
    <Screen navigation={navigation} title="Help Center" state={state}>
      {({ faqs, tickets, categories }) => (
        <>
          <Tabs options={VIEWS} value={view} onChange={setView} />
          {view === "Questions" ? (
            faqs.length === 0 ? <Empty>No questions have been added yet.</Empty> : faqs.map(f => (
              <Card key={f.faqId} onPress={() => setOpenFaq(openFaq === f.faqId ? null : f.faqId)}>
                <Title>{f.question}</Title>
                {openFaq === f.faqId ? <Text style={styles.checkLabel}>{f.answer}</Text>
                  : <Sub>Tap to read the answer</Sub>}
              </Card>
            ))
          ) : view === "My tickets" ? (
            tickets.length === 0 ? <Empty>You have no tickets.</Empty> : tickets.map(t => (
              <Card key={t.ticketId} onPress={() => openTicket(t.ticketId)}>
                <Title>{t.subject}</Title>
                <Sub>#{t.ticketId} · {t.category} · {localDateTime(t.updatedAt)}</Sub>
                <View style={styles.wrap}><Badge status={t.status} /></View>
              </Card>
            ))
          ) : (
            <NewTicket categories={categories}
              onSent={id => { setView("My tickets"); openTicket(id); }} />
          )}
        </>
      )}
    </Screen>
  );
}

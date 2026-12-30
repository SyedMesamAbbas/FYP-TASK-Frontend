import React, { useEffect, useState } from "react";
import { Alert, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { api, useLoad } from "../Attendance/api";
import { Screen, Card, Title, Sub, Button, Input, Badge, styles } from "../Attendance/ui";
import { confirm, runAction } from "../Assessment/academicApi";
import { localDateTime } from "../utils/complaintFormat";
import colors from "../utils/colors";

// Used by students, tutors and parents, and by the Admin.
export default function TicketDetail({ navigation, route }) {
  const { ticketId } = route.params;
  const [isAdmin, setIsAdmin] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const state = useLoad(() => api(`Support/tickets/${ticketId}`), [ticketId]);

  useEffect(() => {
    AsyncStorage.getItem("role").then(role => setIsAdmin(role === "Admin"));
  }, []);

  const send = async () => {
    setBusy(true);
    try {
      await api(`Support/tickets/${ticketId}/replies`, "POST", { message });
      setMessage("");
      await state.reload();
    } catch (e) {
      Alert.alert("Not sent", e.message);
    } finally {
      setBusy(false);
    }
  };
  const close = () =>
    confirm("Close this ticket?", "Nobody can reply after it is closed.", async () => {
      const path = `Support/tickets/${ticketId}/close`;
      if (await runAction(() => api(path, "PUT"))) state.reload();
    });

  return (
    <Screen navigation={navigation} title={`Ticket #${ticketId}`} state={state}>
      {ticket => (
        <>
          <Card>
            <Title>{ticket.subject}</Title>
            <Sub>{ticket.category} · {localDateTime(ticket.createdAt)}</Sub>
            {isAdmin ? <Sub>{ticket.userRole} {ticket.userName}</Sub> : null}
            <View style={styles.wrap}><Badge status={ticket.status} /></View>
          </Card>
          {ticket.replies.map(r => (
            <Card key={r.replyId}
              style={r.isAdmin ? { backgroundColor: colors.lightGreen } : null}>
              <Sub>
                {r.isAdmin ? "Admin" : isAdmin ? ticket.userName : "You"} ·{" "}
                {localDateTime(r.createdAt)}
              </Sub>
              <Text style={styles.checkLabel}>{r.message}</Text>
            </Card>
          ))}
          {ticket.status === "Closed" ? null : (
            <Card>
              <Input label="Reply" value={message} onChangeText={setMessage} multiline
                maxLength={2000} />
              <Button title="Send reply" busy={busy} disabled={!message.trim()} onPress={send} />
              <Button title="Close ticket" outline danger disabled={busy} onPress={close} />
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}

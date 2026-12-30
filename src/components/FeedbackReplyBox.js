import React, { useState } from "react";
import { Text } from "react-native";
import { api, useLoad } from "../screens/Attendance/api";
import { Card, Title, Sub, Button, Input, styles } from "../screens/Attendance/ui";
import { runAction } from "../screens/Assessment/academicApi";
import { localDateTime } from "../screens/utils/complaintFormat";

/** Shows the tutor's reply to a review, or lets the tutor write it once. */
export default function FeedbackReplyBox({ feedbackId }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const state = useLoad(() => api(`FeedbackReply/${feedbackId}`), [feedbackId]);

  const send = async () => {
    setBusy(true);
    const path = `FeedbackReply/${feedbackId}`;
    const saved = await runAction(() => api(path, "POST", { replyText: text.trim() }));
    setBusy(false);
    if (saved) state.reload();
  };

  if (state.data?.reply) {
    return (
      <Card>
        <Title>Tutor's reply</Title>
        <Text style={styles.checkLabel}>{state.data.reply.replyText}</Text>
        <Sub>{localDateTime(state.data.reply.createdAt)}</Sub>
      </Card>
    );
  }
  if (!state.data?.canReply) return null;
  return (
    <Card>
      <Title>Reply to this review</Title>
      <Sub>Everyone who opens your reviews can read it. You can reply only once.</Sub>
      <Input value={text} onChangeText={setText} multiline maxLength={500}
        placeholder="Write your reply" />
      <Button title="Post reply" busy={busy} disabled={!text.trim()} onPress={send} />
    </Card>
  );
}

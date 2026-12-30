import React from "react";
import { View } from "react-native";
import { api, useLoad } from "../Attendance/api";
import { Screen, Card, Title, Sub, Empty, Badge, styles } from "../Attendance/ui";
import { localDateTime } from "../utils/complaintFormat";

// Parents see their children's tutors; tutors see their students' parents.
export default function ParentChatList({ navigation }) {
  const state = useLoad(() => api("ParentChat/contacts"), []);
  return (
    <Screen navigation={navigation} title="Messages" state={state}>
      {contacts =>
        contacts.length === 0 ? (
          <Empty>There is nobody to write to yet.</Empty>
        ) : (
          contacts.map(c => (
            <Card key={c.otherUserId}
              onPress={() =>
                navigation.navigate("ParentChatThread", { otherUserId: c.otherUserId })
              }>
              <Title>{c.otherName}</Title>
              <Sub>About: {c.children.filter(Boolean).join(", ")}</Sub>
              <Sub>{c.lastMessage || "No messages yet"}</Sub>
              {c.lastMessageAt ? <Sub>{localDateTime(c.lastMessageAt)}</Sub> : null}
              {c.unreadCount > 0 ? (
                <View style={styles.wrap}>
                  <Badge status="Scheduled" label={`${c.unreadCount} new`} />
                </View>
              ) : null}
            </Card>
          ))
        )
      }
    </Screen>
  );
}

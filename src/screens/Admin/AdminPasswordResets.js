import React, { useState } from "react";
import { Linking, Text, View } from "react-native";
import { api, useLoad } from "../Attendance/api";
import { Screen, Card, Title, Sub, Empty, Button, Tabs, Badge, styles } from "../Attendance/ui";
import { confirm, runAction } from "../Assessment/academicApi";
import { localDateTime } from "../utils/complaintFormat";

const VIEWS = ["Waiting", "Closed"];

export default function AdminPasswordResets({ navigation }) {
  const [view, setView] = useState("Waiting");
  const state = useLoad(() => api("PasswordReset/admin"), []);

  const decide = (item, approve) =>
    confirm(
      approve ? "Approve this reset?" : "Reject this reset?",
      approve
        ? `Approve only if ${item.fullName} read the code ${item.callCode} on the phone.`
        : "The user will have to send a new request.",
      async () => {
        const path = `PasswordReset/admin/${item.resetId}/decision`;
        if (await runAction(() => api(path, "PUT", { approve }))) state.reload();
      },
    );

  return (
    <Screen navigation={navigation} title="Password Resets" state={state}>
      {items => {
        const shown = items.filter(i => (i.status === "Pending") === (view === "Waiting"));
        return (
          <>
            <Tabs options={VIEWS} value={view} onChange={setView} />
            {shown.length === 0 ? <Empty>No requests here.</Empty> : shown.map(item => (
              <Card key={item.resetId}>
                <Title>{item.fullName}</Title>
                <Sub>{item.role} · {item.email}</Sub>
                <Sub>Asked on {localDateTime(item.createdAt)}</Sub>
                {item.status === "Pending" ? (
                  <>
                    <Text style={styles.section}>Code: {item.callCode}</Text>
                    <Sub>Call the number below. The user must read this code to you.</Sub>
                    <Button title={`Call ${item.phone}`} outline
                      onPress={() => Linking.openURL(`tel:${item.phone}`)} />
                    <View style={styles.row}>
                      <View style={styles.flex}>
                        <Button title="Reject" danger outline onPress={() => decide(item, false)} />
                      </View>
                      <View style={styles.flex}>
                        <Button title="Approve" onPress={() => decide(item, true)} />
                      </View>
                    </View>
                  </>
                ) : (
                  <View style={styles.wrap}><Badge status={item.status} /></View>
                )}
              </Card>
            ))}
          </>
        );
      }}
    </Screen>
  );
}

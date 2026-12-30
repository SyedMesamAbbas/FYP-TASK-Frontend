import React, { useState } from "react";
import { Alert, Switch, Text, View } from "react-native";
import { api, useLoad } from "../Attendance/api";
import { Screen, Card, Sub, styles } from "../Attendance/ui";
import colors from "./colors";

export default function NotificationSettings({ navigation }) {
  const [saving, setSaving] = useState(null);
  const state = useLoad(() => api("NotificationPreference"), []);

  const change = async (category, isEnabled) => {
    setSaving(category);
    try {
      await api("NotificationPreference", "PUT", { category, isEnabled });
      await state.reload();
    } catch (e) {
      Alert.alert("Not saved", e.message);
    } finally {
      setSaving(null);
    }
  };

  return (
    <Screen navigation={navigation} title="Notification Settings" state={state}>
      {groups => (
        <>
          <Card>
            {groups.map(g => (
              <View key={g.category} style={styles.checkRow}>
                <Text style={[styles.checkLabel, styles.flex]}>{g.label}</Text>
                <Switch value={g.isEnabled} disabled={saving !== null}
                  onValueChange={value => change(g.category, value)}
                  accessibilityLabel={g.label} thumbColor={colors.white}
                  trackColor={{ false: colors.border, true: colors.primary }} />
              </View>
            ))}
          </Card>
          <Sub>
            Messages about your account, payments, requests, cancelled or moved classes and
            attendance to check are always sent.
          </Sub>
        </>
      )}
    </Screen>
  );
}

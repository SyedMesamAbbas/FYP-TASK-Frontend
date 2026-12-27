import React from "react";
import { View, Alert } from "react-native";
import { useLoad, niceDate } from "./api";
import { getMyNotifications, markNotificationRead } from "../../services/notificationApi";
import { Screen, Card, Title, Sub, Empty, Button, styles } from "./ui";
import colors from "../utils/colors";

// The make-up class notifications (scheduled / cancelled) among all of the user's notifications.
const loadMakeupNotifications = async () => {
  const data = await getMyNotifications();
  const notifications = (data?.notifications || []).filter(n => n.notificationType?.startsWith("Makeup"));
  return { notifications, unreadCount: notifications.filter(n => !n.isRead).length };
};

// Stored in-app notifications (make-up class scheduled / cancelled).
export const Updates = ({ navigation, route }) => {
  const { role } = route.params;
  const state = useLoad(loadMakeupNotifications, []);

  const open = async n => {
    try {
      if (!n.isRead) await markNotificationRead(n.notificationId);
    } catch (e) {
      Alert.alert("Error", e.message);
    }
    if (n.actionRoute === "MakeupDetail" && n.actionId) {
      navigation.navigate("MakeupDetail", { makeupClassId: n.actionId, role });
    } else {
      await state.reload();
    }
  };

  // Only the make-up ones: the other notifications stay unread.
  const readAll = async () => {
    try {
      await Promise.all(state.data.notifications.filter(n => !n.isRead)
        .map(n => markNotificationRead(n.notificationId)));
      await state.reload();
    } catch (e) {
      Alert.alert("Error", e.message);
    }
  };

  return (
    <Screen navigation={navigation} title="Make-Up Notifications" state={state}>
      {data => (
        <>
          {data.unreadCount > 0 ? <Button title="Mark all as read" outline onPress={readAll} /> : null}
          <View style={{ height: 8 }} />
          {data.notifications.length === 0 ? <Empty>No notifications.</Empty> : data.notifications.map(n => (
            <Card key={n.notificationId} onPress={() => open(n)}>
              <View style={styles.row}>
                {!n.isRead ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.danger }} /> : null}
                <View style={styles.flex}><Title>{n.title}</Title></View>
              </View>
              <Sub>{n.message}</Sub>
              <Sub>{niceDate(n.createdAt)}</Sub>
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
};

// Small entry point with an unread count, for screens that already exist.
export const UpdatesBanner = ({ navigation }) => {
  const state = useLoad(loadMakeupNotifications, []);
  const count = state.data?.unreadCount || 0;
  return (
    <View style={{ paddingHorizontal: 14, paddingBottom: 6 }}>
      <Button outline title={count ? `Make-up class notifications (${count} new)` : "Make-up class notifications"}
        onPress={() => navigation.navigate("Updates")} />
    </View>
  );
};

import React from "react";
import { Text, TouchableOpacity, View, StyleSheet } from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import { useNotifications } from "../context/NotificationContext";

export default function NotificationBell({ navigation, color = "#1E293B", size = 24, style }) {
  const { unreadCount } = useNotifications();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
      style={[styles.button, style]}
      onPress={() => navigation.navigate("InAppNotifications")}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      activeOpacity={0.75}
    >
      <Icon name="notifications-none" size={size} color={color} />
      {unreadCount > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{unreadCount > 99 ? "99+" : unreadCount}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: { minWidth: 42, minHeight: 42, alignItems: "center", justifyContent: "center", position: "relative" },
  badge: { position: "absolute", right: 0, top: 1, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4, alignItems: "center", justifyContent: "center", backgroundColor: "#EF4444", borderWidth: 1, borderColor: "#FFFFFF" },
  badgeText: { color: "#FFFFFF", fontSize: 9, fontWeight: "800" },
});

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Text, TouchableOpacity, View, StyleSheet } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Icon from "react-native-vector-icons/MaterialIcons";
import { getUnreadCount } from "../services/chatService";

// ===========================================================================
// ChatBadgeButton - React Native port of the group member's ChatBadgeButton.dart
//
// Dashboard shortcut + unread badge. Polls every 12 seconds so it also updates
// when the app returns to the foreground and SignalR wasn't open.
//
// Usage (StudentHome.js / TutorHome.js, next to <NotificationBell />):
//   import ChatBadgeButton from "../../components/ChatBadgeButton";
//   <ChatBadgeButton navigation={navigation} />
// ===========================================================================

export default function ChatBadgeButton({
  navigation: navigationProp,
  color = "#1F2937",
  size = 23,
  style,
}) {
  const hookNavigation = useNavigation();
  const navigation = navigationProp || hookNavigation;
  const [count, setCount] = useState(0);
  const timerRef = useRef(null);

  const refresh = useCallback(async () => {
    try {
      const token = await AsyncStorage.getItem("token");
      if (!token) {
        setCount(0);
        return;
      }
      const value = await getUnreadCount();
      setCount(value);
    } catch (error) {
      // Keep the last known badge when the network is temporarily unavailable.
    }
  }, []);

  // Refresh whenever the dashboard is (re)focused: covers coming back from
  // the chat screens and app foregrounding.
  useFocusEffect(
    useCallback(() => {
      refresh();
      return undefined;
    }, [refresh])
  );

  // Periodic poll, same cadence as the Flutter badge (12 seconds).
  useEffect(() => {
    timerRef.current = setInterval(refresh, 12000);
    return () => clearInterval(timerRef.current);
  }, [refresh]);

  // Refresh immediately when the app becomes active again.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  const openChats = async () => {
    try {
      await navigation.navigate("ChatList");
    } catch (e) {
      // Screen not registered in this stack - ignore.
    }
    refresh();
  };

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={count > 0 ? `Chats, ${count} unread` : "Chats"}
      style={[styles.button, style]}
      onPress={openChats}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      activeOpacity={0.75}
    >
      <Icon name="chat-bubble-outline" size={size} color={color} />
      {count > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count > 99 ? "99+" : count}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    minWidth: 42,
    minHeight: 42,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
    marginRight: 6,
  },
  badge: {
    position: "absolute",
    right: 2,
    top: 3,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EF4444",
    borderWidth: 1,
    borderColor: "#FFFFFF",
  },
  badgeText: { color: "#FFFFFF", fontSize: 9, fontWeight: "800" },
});

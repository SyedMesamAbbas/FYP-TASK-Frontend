import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";

// ===========================================================================
// Shared empty / error state used by ChatListScreen and ChatThreadScreen
// (the private _MessageState widget from the group member's ChatScreens.dart).
// ===========================================================================

export default function ChatStateView({
  icon,
  title,
  message,
  actionLabel = "Try again",
  onAction,
}) {
  return (
    <View style={styles.wrap}>
      <Icon name={icon} size={46} color="#93A5A1" />
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
      {onAction ? (
        <TouchableOpacity
          style={styles.button}
          onPress={onAction}
          activeOpacity={0.8}
          accessibilityRole="button"
        >
          <Text style={styles.buttonText}>{actionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    paddingBottom: 40,
  },
  title: {
    marginTop: 14,
    textAlign: "center",
    color: "#1F2937",
    fontSize: 17,
    fontWeight: "800",
  },
  message: {
    marginTop: 7,
    textAlign: "center",
    color: "#607D8B",
    fontSize: 14,
    lineHeight: 20,
  },
  button: {
    marginTop: 14,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: "#168E80",
  },
  buttonText: { color: "#168E80", fontWeight: "700", fontSize: 14 },
});

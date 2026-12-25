import React from "react";
import { View, Text, StyleSheet } from "react-native";

/** RN port of replacementStatusColor() from Flutter StudentTutorReplacement.dart */
export function getReplacementStatusStyle(status) {
  switch (status) {
    case "Pending":
      return { color: "#B45309", backgroundColor: "#FEF3C7" };
    case "Under Review":
      return { color: "#1D4ED8", backgroundColor: "#DBEAFE" };
    case "Approved":
    case "Tutor Assignment Pending":
      return { color: "#0F766E", backgroundColor: "#CCFBF1" };
    case "Completed":
      return { color: "#15803D", backgroundColor: "#DCFCE7" };
    case "Rejected":
      return { color: "#B91C1C", backgroundColor: "#FEE2E2" };
    case "Cancelled":
      return { color: "#6B7280", backgroundColor: "#F3F4F6" };
    default:
      return { color: "#555555", backgroundColor: "#EEEEEE" };
  }
}

const ReplacementStatusBadge = ({ status, style }) => {
  const s = getReplacementStatusStyle(status);
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: s.backgroundColor },
        style,
      ]}
    >
      <Text style={[styles.text, { color: s.color }]}>{status || "-"}</Text>
    </View>
  );
};

export default ReplacementStatusBadge;

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 20,
    alignSelf: "flex-start",
  },
  text: { fontSize: 10.5, fontWeight: "700" },
});

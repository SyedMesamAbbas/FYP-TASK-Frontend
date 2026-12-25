import React from "react";
import { View, Text, StyleSheet } from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import { isUrgentTutor, urgentLabel } from "../services/extendedRadiusApi";

/**
 * "Urgent Tutor / Double Fee" chip.
 * Reuse anywhere a tutor fee is shown, e.g. StudentFindTutor cards:
 *
 *   <ExtendedRadiusBadge tutor={item} />
 *
 * Renders nothing for normal-radius matches.
 */
const ExtendedRadiusBadge = ({ tutor, style }) => {
  if (!isUrgentTutor(tutor)) return null;
  return (
    <View style={[styles.badge, style]}>
      <Icon name="bolt" size={13} color="#C2410C" />
      <Text style={styles.text}>{urgentLabel(tutor)}</Text>
    </View>
  );
};

export default ExtendedRadiusBadge;

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "#FFEDD5",
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  text: { fontSize: 10.5, fontWeight: "700", color: "#C2410C", marginLeft: 3 },
});

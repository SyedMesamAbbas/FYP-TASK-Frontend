import React, { useState } from "react";
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from "react-native";
import colors from "../screens/utils/colors";
import { api, niceDate } from "../screens/Attendance/api";

// The classes charged in one fee, loaded when the line is opened.
export const FeeClasses = ({ feeId }) => {
  const [open, setOpen] = useState(false);
  const [classes, setClasses] = useState(null);
  const [error, setError] = useState(null);

  const toggle = async () => {
    if (open) return setOpen(false);
    setOpen(true);
    setError(null);
    try {
      setClasses(await api(`Attendance/fee-classes/${feeId}`));
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <View style={styles.box}>
      <TouchableOpacity onPress={toggle} accessibilityRole="button">
        <Text style={styles.link}>{open ? "Hide classes" : "Show charged classes"}</Text>
      </TouchableOpacity>
      {!open ? null : error ? <Text style={styles.line}>{error}</Text>
        : !classes ? <ActivityIndicator color={colors.primary} />
          : classes.length === 0 ? <Text style={styles.line}>No classes charged yet.</Text>
            : classes.map((c, index) => (
              <Text key={index} style={styles.line}>
                {niceDate(c.classDate)} · {c.time}{c.makeup ? " · Make-up" : ""}
              </Text>
            ))}
    </View>
  );
};

const styles = StyleSheet.create({
  box: { marginTop: 8 },
  link: { color: colors.primary, fontWeight: "700", fontSize: 13 },
  line: { color: colors.muted, fontSize: 13, marginTop: 4 },
});

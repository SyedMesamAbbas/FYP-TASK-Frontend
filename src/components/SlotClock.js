// A clock face that offers only the 14 class slots. No time can be typed.
import React, { useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Tabs } from "../screens/Attendance/ui";
import colors from "../screens/utils/colors";

const pad = n => String(n).padStart(2, "0");
const clock = hour => hour % 12 || 12;

// 8 am to 9 pm, one hour each. `start` and `end` are what the API reads.
export const SLOTS = Array.from({ length: 14 }, (_, i) => {
  const hour = 8 + i;
  return {
    hour,
    start: `${pad(hour)}:00:00`,
    end: `${pad(hour + 1)}:00:00`,
    label: `${clock(hour)}:00-${clock(hour + 1)}:00 ${hour + 1 < 12 ? "am" : "pm"}`,
  };
});

export const slotOf = start => SLOTS.find(s => s.start === start);

const SIZE = 250;
const DOT = 44;
const RADIUS = (SIZE - DOT) / 2 - 4;
const periodOf = hour => (hour < 12 ? "AM" : "PM");

export default function SlotClock({ label = "Time slot", value, onChange }) {
  const chosen = slotOf(value);
  const [period, setPeriod] = useState(chosen ? periodOf(chosen.hour) : "AM");

  // A time set from outside, such as a suggested one, turns the dial to it.
  useEffect(() => {
    const slot = slotOf(value);
    if (slot) setPeriod(periodOf(slot.hour));
  }, [value]);

  return (
    <View style={styles.box}>
      <Text style={styles.label}>{label}</Text>
      <Tabs options={["AM", "PM"]} value={period} onChange={setPeriod} />
      <View style={styles.dial}>
        <View style={styles.centre}>
          <Text style={chosen ? styles.chosen : styles.hint}>{chosen ? chosen.label : "Tap a start hour"}</Text>
        </View>
        {SLOTS.filter(s => periodOf(s.hour) === period).map(s => {
          const angle = ((s.hour % 12) * Math.PI) / 6;
          const selected = s.start === value;
          return (
            <TouchableOpacity
              key={s.start}
              accessibilityRole="button"
              accessibilityLabel={s.label}
              accessibilityState={{ selected }}
              onPress={() => onChange(s.start)}
              style={[
                styles.dot,
                selected && styles.selected,
                {
                  left: SIZE / 2 + RADIUS * Math.sin(angle) - DOT / 2,
                  top: SIZE / 2 - RADIUS * Math.cos(angle) - DOT / 2,
                },
              ]}>
              <Text style={selected ? styles.selectedText : styles.dotText}>{clock(s.hour)}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginBottom: 10, alignSelf: "stretch" },
  label: { fontSize: 13, color: colors.muted, marginBottom: 4 },
  dial: {
    width: SIZE, height: SIZE, borderRadius: SIZE / 2, alignSelf: "center",
    backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border,
  },
  centre: {
    position: "absolute", top: 0, right: 0, bottom: 0, left: 0,
    alignItems: "center", justifyContent: "center",
  },
  chosen: { fontSize: 16, fontWeight: "700", color: colors.primary },
  hint: { fontSize: 13, color: colors.placeholder },
  dot: {
    position: "absolute", width: DOT, height: DOT, borderRadius: DOT / 2,
    alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.primary,
    backgroundColor: colors.white,
  },
  selected: { backgroundColor: colors.primary },
  dotText: { fontSize: 16, color: colors.primary },
  selectedText: { fontSize: 16, fontWeight: "700", color: colors.white },
});

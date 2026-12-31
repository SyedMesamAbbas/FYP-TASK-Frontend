// All of one tutor's search result slots, shown as tappable chips inside the tutor's card.
import React, { useContext } from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";

import { formatSlot } from "../screens/utils/formatSlot";
import TutorLeaveInfo from "./TutorLeaveInfo";
import TopicStudyBooking, { TopicContext } from "./TopicStudyBooking";

/** One array of slot rows per tutor, keeping the order in which tutors and slots arrive. */
export function groupByTutor(rows) {
  const tutors = new Map();
  rows.forEach((row) => {
    if (!tutors.has(row.tutor_id)) tutors.set(row.tutor_id, []);
    tutors.get(row.tutor_id).push(row);
  });
  return [...tutors.values()];
}

const TutorSlotChips = ({ rows, requiredSlots, selectedCount, isSlotSelected, onToggleSlot, detail }) => {
  // Opened for one topic: sessions are picked by date instead of weekly slots.
  const topic = useContext(TopicContext);
  if (topic) return <TopicStudyBooking tutorId={rows[0].tutor_id} tutorName={rows[0].tutor_name} />;
  const slots = rows.filter((row) => row.day && row.time);
  const unavailable = rows.filter((row) => row.is_available === false);

  const renderGroup = (title, group) =>
    group.length > 0 && (
      <View>
        <Text style={styles.title}>{title}</Text>
        <View style={styles.chips}>
          {group.map((slot) => {
            const off = slot.is_available === false;
            const selected = !off && isSlotSelected(slot);
            const extra = detail ? detail(slot) : "";
            return (
              <TouchableOpacity
                key={slot.id}
                style={[styles.chip, selected && styles.chipSelected, off && styles.chipOff]}
                disabled={off}
                onPress={() => onToggleSlot(slot)}
                accessibilityRole="button"
                accessibilityState={{ selected, disabled: off }}
              >
                <Text style={[styles.chipText, selected && styles.textSelected, off && styles.textOff]}>
                  {formatSlot(slot.day, slot.time)}
                </Text>
                {extra ? (
                  <Text style={[styles.detail, selected && styles.textSelected]}>{extra}</Text>
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    );

  return (
    <View style={styles.container}>
      {renderGroup("Matches your schedule", slots.filter((slot) => slot.in_my_schedule !== false))}
      {renderGroup("Tutor's other free slots", slots.filter((slot) => slot.in_my_schedule === false))}

      {unavailable.map((slot) => (
        <Text key={slot.id} style={styles.warning}>
          {slot.day ? `${formatSlot(slot.day, slot.time)}: ` : ""}
          {slot.availability_message || "Tutor unavailable for this slot."}
        </Text>
      ))}

      <TutorLeaveInfo tutorId={rows[0].tutor_id} slots={slots} />

      <Text style={styles.count}>
        Selected slots: {selectedCount} / {requiredSlots} per week
      </Text>
    </View>
  );
};

export default TutorSlotChips;

// The same look as the chips on PreviousTutorCard.
const styles = StyleSheet.create({
  container: { marginTop: 6 },
  title: { marginTop: 8, fontSize: 12.5, fontWeight: "800", color: "#334155" },
  chips: { flexDirection: "row", flexWrap: "wrap" },
  chip: {
    borderWidth: 1,
    borderColor: "#BBF7D0",
    backgroundColor: "#F0FDF4",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 7,
    marginRight: 7,
  },
  chipSelected: { backgroundColor: "#15803D", borderColor: "#15803D" },
  chipOff: { backgroundColor: "#F1F5F9", borderColor: "#E2E8F0" },
  chipText: { fontSize: 12, fontWeight: "700", color: "#14532D" },
  detail: { marginTop: 2, fontSize: 10.5, color: "#475569" },
  textSelected: { color: "#FFFFFF" },
  textOff: { color: "#94A3B8" },
  warning: { marginTop: 7, fontSize: 12, color: "#B45309" },
  count: { marginTop: 10, marginBottom: 2, fontSize: 12.5, color: "#475569" },
});

import React, { useContext } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Alert } from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";

import colors from "../screens/utils/colors";
import { formatSlot } from "../screens/utils/formatSlot";
import { compareSelectionStore } from "../services/compareSelectionStore";
import FavouriteHeartButton from "./FavouriteHeartButton";
import ExtendedRadiusBadge from "./ExtendedRadiusBadge";
import { RecommendedByLine } from "./Recommendations";
import { ExtraSkillsLink } from "./ExtraSkills";
import { SubjectRecordLine } from "./SubjectRecord";
import TopicStudyBooking, { TopicContext } from "./TopicStudyBooking";

const PRIMARY_COLOR = colors?.primary || "#249688";

/**
 * Splits the flattened (one row per slot) search results into previous tutors,
 * one entry per tutor with all their slots, and the rows of everyone else.
 */
export function splitPreviousTutors(rows) {
  const previous = new Map();
  const others = [];

  rows.forEach((row) => {
    if (!row.is_previous_tutor) {
      others.push(row);
      return;
    }
    if (!previous.has(row.tutor_id)) previous.set(row.tutor_id, []);
    previous.get(row.tutor_id).push(row);
  });

  return { previous: [...previous.values()], others };
}

/**
 * Asks before slots outside the student's schedule are requested.
 * Resolves true when there are none, or when the student agrees to add them.
 */
export function confirmAddToSchedule(selectedTutors) {
  const outside = selectedTutors.flatMap((tutor) =>
    (tutor.slots || [])
      .filter((slot) => slot.in_my_schedule === false)
      .map((slot) => `${formatSlot(slot.day, slot.time)} (${tutor.tutor_name})`)
  );

  if (outside.length === 0) return Promise.resolve(true);

  return new Promise((resolve) => {
    Alert.alert(
      "Add to your schedule?",
      `These slots are not in your schedule:\n\n${outside.join("\n")}\n\nAdd them and send the request?`,
      [
        { text: "No", style: "cancel", onPress: () => resolve(false) },
        { text: "Yes, add and send", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });
}

/** A tutor the student already studied with and rated well. */
const PreviousTutorCard = ({
  rows,
  requiredSlots,
  selectedCount,
  isSlotSelected,
  onToggleSlot,
  onToggleCompare,
  courseName,
  courseId,
}) => {
  const tutor = rows[0];
  const topic = useContext(TopicContext);
  const distance = Number(tutor.distance_km);
  const comparing = compareSelectionStore.contains(tutor.tutor_id);

  const renderSlots = (title, slots) =>
    slots.length > 0 && (
      <View>
        <Text style={styles.groupTitle}>{title}</Text>
        <View style={styles.chips}>
          {slots.map((slot) => {
            const selected = isSlotSelected(slot);
            return (
              <TouchableOpacity
                key={slot.id}
                style={[styles.chip, selected && styles.chipSelected]}
                onPress={() => onToggleSlot(slot)}
              >
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                  {formatSlot(slot.day, slot.time)}
                  {slot.lt_room_name ? ` · ${slot.lt_room_name}` : ""}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    );

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text style={styles.name}>{tutor.tutor_name || "Tutor"}</Text>
        <FavouriteHeartButton tutorId={tutor.tutor_id} tutorName={tutor.tutor_name} />
      </View>

      <View style={styles.row}>
        <Icon name="star" size={16} color="#F59E0B" />
        <Text style={styles.rated}>
          You rated them {tutor.my_rating}★
          {tutor.my_rated_course ? ` in ${tutor.my_rated_course}` : ""}
        </Text>
      </View>

      <RecommendedByLine list={tutor.recommended_by} courseName={courseName} />

      <Text style={styles.info}>
        Rs. {tutor.hourly_rate} / hour
        {Number.isFinite(distance) && tutor.distance_km != null
          ? ` · ${distance.toFixed(2)} km away`
          : ""}
      </Text>
      <ExtendedRadiusBadge tutor={tutor} />

      <View style={styles.row}>
        <TouchableOpacity onPress={() => onToggleCompare(tutor)} style={styles.compare}>
          <Text style={styles.compareText}>
            {comparing ? "✓ Added to compare" : "＋ Compare"}
          </Text>
        </TouchableOpacity>
        <ExtraSkillsLink skills={tutor.extra_skills} tutorName={tutor.tutor_name} />
      </View>
      <SubjectRecordLine tutorId={tutor.tutor_id} courseId={courseId} />

      {topic ? <TopicStudyBooking tutorId={tutor.tutor_id} tutorName={tutor.tutor_name} /> : <>
      {renderSlots(
        "Matches your schedule",
        rows.filter((slot) => slot.in_my_schedule !== false)
      )}
      {renderSlots(
        "Tutor's other free slots",
        rows.filter((slot) => slot.in_my_schedule === false)
      )}

      <Text style={styles.info}>
        Selected slots: {selectedCount} / {requiredSlots} per week
      </Text></>}
    </View>
  );
};

export default PreviousTutorCard;

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "#F59E0B",
    padding: 14,
    marginBottom: 12,
  },
  row: { flexDirection: "row", alignItems: "center" },
  name: { flex: 1, fontSize: 16, fontWeight: "800", color: "#0F172A" },
  rated: { marginLeft: 5, fontSize: 12.5, fontWeight: "700", color: "#B45309" },
  info: { marginTop: 6, marginBottom: 4, fontSize: 12.5, color: "#475569" },
  compare: { flex: 1, paddingVertical: 8 },
  compareText: { color: PRIMARY_COLOR, fontWeight: "700" },
  groupTitle: { marginTop: 8, fontSize: 12.5, fontWeight: "800", color: "#334155" },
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
  chipText: { fontSize: 12, fontWeight: "700", color: "#14532D" },
  chipTextSelected: { color: "#FFFFFF" },
});

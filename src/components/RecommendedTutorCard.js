import React from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import Avatar from "./Avatar";
import Icon from "react-native-vector-icons/MaterialIcons";
import ExtendedRadiusBadge from "./ExtendedRadiusBadge";
import {
  isUrgentTutor,
  feeMultiplier,
} from "../services/extendedRadiusApi";
import { formatMoney } from "../services/tutorReplacementApi";
import colors from "../screens/utils/colors";

/**
 * RN port of Flutter RecommendedTutorCard (shared Student + Admin).
 *
 * Tutor shape comes from GET /TutorReplacement/recommendations:
 *   tutor_id, tutor_name, qualification, experience, teaching_mode,
 *   average_rating, total_reviews, hourly_rate (effective fee for THIS
 *   student), normal_hourly_rate, fee_multiplier, is_urgent_tutor,
 *   urgent_label, distance_km, radius_match, available_slots[{day,time}],
 *   active_class_load, recommendation_score, subjects_offered[]
 *
 * Props: tutor, selected (bool), onSelect (optional callback)
 */
const RecommendedTutorCard = ({ tutor, selected = false, onSelect = null }) => {
  if (!tutor) return null;

  const tutorId = tutor.tutor_id ?? tutor.tutorId;
  const name = tutor.tutor_name ?? tutor.tutorName ?? "Tutor";
  const qualification = tutor.qualification ?? "Not provided";
  const experience =
    tutor.experience === null || tutor.experience === undefined
      ? "Not provided"
      : `${tutor.experience} years`;
  const rating = Number(tutor.average_rating ?? 0) || 0;
  const reviews = Number(tutor.total_reviews ?? 0) || 0;
  const score = Number(tutor.recommendation_score ?? 0) || 0;
  const fee = tutor.hourly_rate ?? tutor.hourlyRate;
  const normalFee = tutor.normal_hourly_rate ?? tutor.normalHourlyRate;
  const multiplier = feeMultiplier(tutor);
  const urgent = isUrgentTutor(tutor);
  const mode = tutor.teaching_mode ?? tutor.teachingMode ?? "-";
  const distanceKm = tutor.distance_km ?? tutor.distanceKm;
  const subjects = Array.isArray(tutor.subjects_offered)
    ? tutor.subjects_offered
    : [];
  const slots = Array.isArray(tutor.available_slots)
    ? tutor.available_slots
    : [];

  const content = (
    <>
      <View style={styles.headerRow}>
        {tutor.profile_picture_url ? (
          <Avatar url={tutor.profile_picture_url} name={name} size={44} />
        ) : (
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {name ? name.charAt(0).toUpperCase() : "T"}
            </Text>
          </View>
        )}
        <View style={{ flex: 1, marginHorizontal: 10 }}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {qualification} • {experience}
          </Text>
        </View>
        <View style={styles.scoreChip}>
          <Text style={styles.scoreText}>Score {score.toFixed(1)}</Text>
        </View>
        {onSelect ? (
          <Icon
            name={selected ? "radio-button-checked" : "radio-button-unchecked"}
            size={22}
            color={selected ? colors.primary : "#B8C7C4"}
            style={{ marginLeft: 6 }}
          />
        ) : null}
      </View>

      <View style={styles.chipsRow}>
        <Chip icon="star" label={`${rating.toFixed(1)} (${reviews})`} color="#B45309" />
        <Chip
          icon="payments"
          label={fee != null ? `Rs. ${formatMoney(fee)} / hr` : "Fee -"}
          color={colors.primary}
        />
        <Chip icon="school" label={String(mode)} color="#6366F1" />
        {String(mode).toLowerCase() === "visiting" && distanceKm != null && (
          <Chip icon="place" label={`${distanceKm} km`} color="#475569" />
        )}
        <Chip
          icon="schedule"
          label={`${slots.length} matching slot(s)`}
          color="#0F766E"
        />
      </View>

      {urgent && (
        <View style={{ marginTop: 6 }}>
          <ExtendedRadiusBadge tutor={tutor} />
          {multiplier > 1 && normalFee != null && (
            <Text style={styles.feeNote}>
              Double fee applies for your location (normal fee Rs.{" "}
              {formatMoney(normalFee)} / hr × {multiplier}).
            </Text>
          )}
        </View>
      )}

      {subjects.length > 0 && (
        <Text style={styles.detailText}>Subjects: {subjects.join(", ")}</Text>
      )}
      {slots.length > 0 && (
        <Text style={styles.detailText}>
          Available:{" "}
          {slots.map((s) => `${s.day ?? ""} ${s.time ?? ""}`.trim()).join(", ")}
        </Text>
      )}
      {!!tutorId && selected && (
        <Text style={styles.selectedNote}>Selected as replacement tutor</Text>
      )}
    </>
  );

  if (onSelect) {
    return (
      <TouchableOpacity
        style={[styles.card, selected && styles.cardSelected]}
        onPress={onSelect}
        activeOpacity={0.85}
      >
        {content}
      </TouchableOpacity>
    );
  }
  return <View style={styles.card}>{content}</View>;
};

function Chip({ icon, label, color }) {
  return (
    <View style={[styles.chip, { backgroundColor: `${color}14` }]}>
      <Icon name={icon} size={13} color={color} />
      <Text style={[styles.chipText, { color }]}>{label}</Text>
    </View>
  );
}

export default RecommendedTutorCard;

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 12,
    marginBottom: 10,
  },
  cardSelected: { borderColor: colors.primary, borderWidth: 1.6 },
  headerRow: { flexDirection: "row", alignItems: "center" },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.lightGreen,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: colors.primary, fontWeight: "700", fontSize: 16 },
  name: { fontSize: 14, fontWeight: "700", color: colors.text },
  sub: { fontSize: 11.5, color: colors.muted, marginTop: 2 },
  scoreChip: {
    backgroundColor: colors.lightGreen,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  scoreText: { color: "#176B60", fontWeight: "700", fontSize: 11 },
  chipsRow: { flexDirection: "row", flexWrap: "wrap", marginTop: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginRight: 6,
    marginBottom: 6,
  },
  chipText: { fontSize: 10.5, fontWeight: "600", marginLeft: 3 },
  feeNote: { fontSize: 11, color: "#C2410C", marginTop: 4 },
  detailText: { fontSize: 11.5, color: "#555555", marginTop: 6 },
  selectedNote: {
    fontSize: 11.5,
    color: colors.primary,
    fontWeight: "700",
    marginTop: 6,
  },
});

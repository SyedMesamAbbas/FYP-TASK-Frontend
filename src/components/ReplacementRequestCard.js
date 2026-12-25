import React from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import ReplacementStatusBadge from "./ReplacementStatusBadge";
import {
  formatReplacementDate,
  formatMoney,
} from "../services/tutorReplacementApi";
import colors from "../screens/utils/colors";

function Row({ label, value }) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{String(value)}</Text>
    </View>
  );
}

/**
 * Shared replacement-request card (Student list, Parent child view,
 * Admin list/detail history, Tutor history).
 *
 * Props:
 *   request           - one item from ProjectRequestsAsync (snake_case keys)
 *   onPress           - optional, opens detail
 *   showStudentName   - Admin/Tutor views show the student name
 *   footer            - optional React node (buttons) rendered at the bottom
 */
const ReplacementRequestCard = ({
  request,
  onPress,
  showStudentName = false,
  footer = null,
}) => {
  if (!request) return null;
  const r = request;
  const transferred = Number(r.transferred_classes ?? 0);

  const body = (
    <>
      <View style={styles.headerRow}>
        <Text style={styles.title} numberOfLines={2}>
          {showStudentName && r.student_name
            ? `${r.student_name} — ${r.course_title ?? "Course"}`
            : r.course_title ?? "Course"}
        </Text>
        <ReplacementStatusBadge status={r.status} />
      </View>

      <View style={{ marginTop: 8 }}>
        <Row label="Current tutor" value={r.current_tutor_name || "-"} />
        {!!r.assigned_tutor_name && (
          <Row label="New tutor" value={r.assigned_tutor_name} />
        )}
        {!r.assigned_tutor_name && !!r.preferred_tutor_name && (
          <Row label="Preferred tutor" value={r.preferred_tutor_name} />
        )}
        <Row label="Reason" value={r.reason || "-"} />
        {!!r.description && <Row label="Student note" value={r.description} />}
        {!!r.admin_remarks && <Row label="Admin remarks" value={r.admin_remarks} />}
        {!!r.tutor_response && (
          <Row label="Tutor response" value={r.tutor_response} />
        )}
        {!!r.tutor_reject_reason && (
          <Row label="Tutor reject reason" value={r.tutor_reject_reason} />
        )}
        {r.total_classes != null && (
          <Row label="Total classes" value={r.total_classes} />
        )}
        {r.completed_classes != null && (
          <Row label="Completed classes" value={r.completed_classes} />
        )}
        {r.remaining_classes != null && (
          <Row label="Remaining classes" value={r.remaining_classes} />
        )}
        {transferred > 0 && (
          <Row label="Classes transferred" value={transferred} />
        )}
        {!!r.transfer_date && (
          <Row label="Transfer date" value={formatReplacementDate(r.transfer_date)} />
        )}
        {!!r.financial_status && r.financial_status !== "None" && (
          <Row
            label="Fee adjustment"
            value={`${r.financial_status}${
              r.fee_difference !== null && r.fee_difference !== undefined
                ? ` (Rs. ${formatMoney(r.fee_difference)})`
                : ""
            }`}
          />
        )}
      </View>

      {r.status === "Completed" && (
        <Text style={styles.note}>
          Previous completed classes and attendance remain in the original
          records. The new tutor continues with the remaining classes.
        </Text>
      )}

      {footer}
    </>
  );

  if (onPress) {
    return (
      <TouchableOpacity
        style={styles.card}
        onPress={onPress}
        activeOpacity={0.85}
      >
        {body}
      </TouchableOpacity>
    );
  }
  return <View style={styles.card}>{body}</View>;
};

export default ReplacementRequestCard;

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 14,
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  title: { flex: 1, fontSize: 14.5, fontWeight: "700", color: colors.text, marginRight: 8 },
  row: { flexDirection: "row", marginBottom: 5 },
  rowLabel: { width: 150, fontSize: 12.5, color: colors.muted },
  rowValue: { flex: 1, fontSize: 12.5, fontWeight: "600", color: colors.text },
  note: { fontSize: 11.5, color: "#777777", fontStyle: "italic", marginTop: 6, lineHeight: 17 },
});

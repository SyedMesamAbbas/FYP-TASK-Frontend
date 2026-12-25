import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import colors from "../utils/colors";
import { showToast } from "../utils/toast";
import ReplacementStatusBadge from "../../components/ReplacementStatusBadge";
import RecommendedTutorCard from "../../components/RecommendedTutorCard";
import ReplacementRequestCard from "../../components/ReplacementRequestCard";
import {
  tutorReplacementApi,
  formatReplacementDate,
  formatMoney,
} from "../../services/tutorReplacementApi";

/**
 * ADMIN: Replacement request detail + review + financial review.
 * RN port of Flutter AdminReplacementDetailScreen.
 *
 *   GET /TutorReplacement/admin/request/{id}
 *       -> { request, assignment_summary, completed_class_history,
 *            future_classes, recommendations, previous_requests }
 *   PUT /TutorReplacement/admin/review/{id}
 *       { decision: "Under Review" | "Approved" | "Rejected",
 *         adminRemarks, assignedTutorId }
 *   PUT /TutorReplacement/admin/financial/{id} { approve, remarks }
 *
 * Params: { replacementRequestId }
 * Navigation: AdminStack screen name "AdminReplacementDetail".
 */

function InfoRow({ label, value }) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{String(value)}</Text>
    </View>
  );
}

function SectionCard({ title, right, children }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>{title}</Text>
        {right}
      </View>
      <View style={styles.divider} />
      {children}
    </View>
  );
}

const AdminReplacementDetail = ({ navigation, route }) => {
  const params = route?.params || {};
  const replacementRequestId =
    params.replacementRequestId ?? params.replacement_request_id ?? params.id;

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [request, setRequest] = useState(null);
  const [summary, setSummary] = useState(null);
  const [recommendations, setRecommendations] = useState([]);
  const [previousRequests, setPreviousRequests] = useState([]);
  const [completedHistory, setCompletedHistory] = useState([]);
  const [futureClasses, setFutureClasses] = useState([]);

  const [selectedTutorId, setSelectedTutorId] = useState(null);
  const [rejectVisible, setRejectVisible] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  const fetchDetail = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMessage("");
      const data = await tutorReplacementApi.adminRequest(
        replacementRequestId
      );
      const req = data?.request || null;
      setRequest(req);
      setSummary(data?.assignment_summary || null);
      setRecommendations(
        Array.isArray(data?.recommendations) ? data.recommendations : []
      );
      setPreviousRequests(
        Array.isArray(data?.previous_requests) ? data.previous_requests : []
      );
      setCompletedHistory(
        Array.isArray(data?.completed_class_history)
          ? data.completed_class_history
          : []
      );
      setFutureClasses(
        Array.isArray(data?.future_classes) ? data.future_classes : []
      );
      if (req?.preferred_tutor_id != null) {
        setSelectedTutorId(req.preferred_tutor_id);
      } else if (req?.assigned_tutor_id != null) {
        setSelectedTutorId(req.assigned_tutor_id);
      }
    } catch (e) {
      setErrorMessage(e?.message || "Failed to load details.");
    } finally {
      setLoading(false);
    }
  }, [replacementRequestId]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  const review = async (decision, { remarks = null, tutorId = null } = {}) => {
    try {
      setBusy(true);
      const data = await tutorReplacementApi.adminReview(
        replacementRequestId,
        {
          decision,
          adminRemarks: remarks,
          assignedTutorId: tutorId,
        }
      );
      showToast(data?.message || "Done.");
      await fetchDetail();
    } catch (e) {
      Alert.alert("Error", e?.message || "Unable to complete this action.");
    } finally {
      setBusy(false);
    }
  };

  const financialReview = async (approve) => {
    try {
      setBusy(true);
      const data = await tutorReplacementApi.adminFinancial(
        replacementRequestId,
        approve,
        null
      );
      showToast(data?.message || "Done.");
      await fetchDetail();
    } catch (e) {
      Alert.alert("Error", e?.message || "Unable to review the fee adjustment.");
    } finally {
      setBusy(false);
    }
  };

  const showApproveDialog = () => {
    if (!selectedTutorId) {
      Alert.alert(
        "Select Tutor",
        "Select a replacement tutor from the recommendations first."
      );
      return;
    }
    const tutor = recommendations.find(
      (t) => (t.tutor_id ?? t.tutorId) === selectedTutorId
    );
    const tutorName = tutor?.tutor_name || tutor?.tutorName || "the selected tutor";
    Alert.alert(
      "Approve Request",
      `Approve this replacement and send the assignment request to ${tutorName}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Approve",
          onPress: () => review("Approved", { tutorId: selectedTutorId }),
        },
      ]
    );
  };

  const submitReject = () => {
    if (!rejectReason.trim()) {
      Alert.alert("Reason Required", "An explanation is required when rejecting a request.");
      return;
    }
    setRejectVisible(false);
    review("Rejected", { remarks: rejectReason.trim() }).then(() =>
      setRejectReason("")
    );
  };

  const status = request?.status || "";

  // Assigned tutor rejected -> status stays "Tutor Assignment Pending" with no
  // assigned tutor. Admin can approve again with another tutor, so the
  // action bar must stay visible in that case too (same rule as Flutter).
  const tutorRejected =
    !!request &&
    status === "Tutor Assignment Pending" &&
    !request.assigned_tutor_id;

  const reviewable =
    status === "Pending" || status === "Under Review" || tutorRejected;

  const classLine = (c) => {
    const date = c.classDate ?? c.ClassDate;
    const day = c.day ?? c.Day ?? "";
    const time = c.time ?? c.Time ?? "";
    const st = c.status ?? c.Status ?? "";
    return [formatReplacementDate(date), day, time, st]
      .filter(Boolean)
      .join(" · ");
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.headerBtn}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Icon name="arrow-back" size={22} color={colors.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          Request #{replacementRequestId}
        </Text>
        <View style={styles.headerBtn} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : errorMessage ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{errorMessage}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={fetchDetail}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : !request ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>Request not found.</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Request information */}
          <SectionCard
            title="Request Information"
            right={<ReplacementStatusBadge status={status} />}
          >
            <InfoRow label="Student" value={request.student_name || "-"} />
            <InfoRow label="Course" value={request.course_title || "-"} />
            <InfoRow label="Current tutor" value={request.current_tutor_name || "-"} />
            {!!request.preferred_tutor_name && (
              <InfoRow label="Preferred tutor" value={request.preferred_tutor_name} />
            )}
            {!!request.assigned_tutor_name && (
              <InfoRow label="Assigned tutor" value={request.assigned_tutor_name} />
            )}
            <InfoRow label="Reason" value={request.reason || "-"} />
            {!!request.description && (
              <InfoRow label="Student note" value={request.description} />
            )}
            {!!request.admin_remarks && (
              <InfoRow label="Admin remarks" value={request.admin_remarks} />
            )}
            {!!request.tutor_response && (
              <InfoRow label="Tutor response" value={request.tutor_response} />
            )}
            {!!request.tutor_reject_reason && (
              <InfoRow label="Tutor reject reason" value={request.tutor_reject_reason} />
            )}
            <InfoRow label="Requested on" value={formatReplacementDate(request.request_date)} />
          </SectionCard>

          {/* Assignment summary */}
          {summary && (
            <SectionCard title="Assignment Summary">
              <InfoRow label="Total classes" value={summary.total_classes} />
              <InfoRow label="Completed classes" value={summary.completed_classes} />
              <InfoRow label="Remaining classes" value={summary.remaining_classes} />
              <InfoRow label="Future class rows" value={summary.future_class_rows} />
              {request.transferred_classes != null && (
                <InfoRow label="Transferred classes" value={request.transferred_classes} />
              )}
              {!!request.transfer_date && (
                <InfoRow label="Transfer date" value={formatReplacementDate(request.transfer_date)} />
              )}
            </SectionCard>
          )}

          {/* Financial review */}
          {request.financial_status === "Pending Approval" && (
            <SectionCard title="Fee Adjustment — Review Required">
              <InfoRow
                label="Previous tutor fee"
                value={
                  request.previous_hourly_rate != null
                    ? `Rs. ${formatMoney(request.previous_hourly_rate)} / hr`
                    : "-"
                }
              />
              <InfoRow
                label="New tutor fee"
                value={
                  request.new_hourly_rate != null
                    ? `Rs. ${formatMoney(request.new_hourly_rate)} / hr`
                    : "-"
                }
              />
              <InfoRow
                label="Fee difference"
                value={`Rs. ${formatMoney(request.fee_difference)} (total, for ${
                  request.remaining_classes ?? "-"
                } remaining classes)`}
              />
              <Text style={styles.feeHint}>
                Approving applies the difference through the student&apos;s
                existing course fee record only. No existing payment is changed
                and nothing is charged automatically. Rejecting means no
                additional charge or refund will be applied.
              </Text>
              <View style={styles.financialActions}>
                <TouchableOpacity
                  style={styles.financialRejectBtn}
                  onPress={() => financialReview(false)}
                  disabled={busy}
                  activeOpacity={0.85}
                >
                  <Text style={styles.financialRejectText}>Reject Fee</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.financialApproveBtn}
                  onPress={() => financialReview(true)}
                  disabled={busy}
                  activeOpacity={0.85}
                >
                  {busy ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.financialApproveText}>Approve Fee</Text>
                  )}
                </TouchableOpacity>
              </View>
            </SectionCard>
          )}

          {/* Recommendations */}
          <SectionCard title="Recommended Tutors">
            {recommendations.length === 0 ? (
              <Text style={styles.mutedText}>
                No suitable replacement tutor is currently available.
              </Text>
            ) : (
              <>
                <Text style={styles.mutedText}>
                  {reviewable
                    ? "Select the replacement tutor, then tap Approve."
                    : "Smart recommendations for this student (score considers rating, fee, distance/radius, experience, matching slots and workload)."}
                </Text>
                {recommendations.map((tutor) => {
                  const tid = tutor.tutor_id ?? tutor.tutorId;
                  return (
                    <RecommendedTutorCard
                      key={String(tid)}
                      tutor={tutor}
                      selected={selectedTutorId === tid}
                      onSelect={
                        reviewable
                          ? () => setSelectedTutorId(tid)
                          : null
                      }
                    />
                  );
                })}
              </>
            )}
          </SectionCard>

          {/* Previous requests */}
          {previousRequests.length > 0 && (
            <View>
              <Text style={styles.sectionHeading}>PREVIOUS REQUESTS OF THIS STUDENT</Text>
              {previousRequests.map((r) => (
                <ReplacementRequestCard
                  key={String(r.replacement_request_id)}
                  request={r}
                />
              ))}
            </View>
          )}

          {/* Class history */}
          {(completedHistory.length > 0 || futureClasses.length > 0) && (
            <SectionCard title="Class History">
              {completedHistory.length > 0 && (
                <>
                  <Text style={styles.subHeading}>
                    Completed (stays with previous tutor)
                  </Text>
                  {completedHistory.slice(0, 20).map((c, i) => (
                    <Text key={i} style={styles.classLine}>
                      • {classLine(c)}
                    </Text>
                  ))}
                </>
              )}
              {futureClasses.length > 0 && (
                <>
                  <Text style={[styles.subHeading, { marginTop: 10 }]}>
                    Future classes (transferred on acceptance)
                  </Text>
                  {futureClasses.slice(0, 20).map((c, i) => (
                    <Text key={i} style={styles.classLine}>
                      • {classLine(c)}
                    </Text>
                  ))}
                </>
              )}
            </SectionCard>
          )}

          <View style={{ height: reviewable ? 110 : 24 }} />
        </ScrollView>
      )}

      {/* Bottom review actions */}
      {reviewable && !loading && request && (
        <View style={styles.actionBar}>
          <TouchableOpacity
            style={styles.rejectAction}
            onPress={() => setRejectVisible(true)}
            disabled={busy}
            activeOpacity={0.85}
          >
            <Text style={styles.rejectActionText}>Reject</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.underReviewAction}
            onPress={() => review("Under Review")}
            disabled={busy}
            activeOpacity={0.85}
          >
            <Text style={styles.underReviewActionText}>Under Review</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.approveAction}
            onPress={showApproveDialog}
            disabled={busy}
            activeOpacity={0.85}
          >
            {busy ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.approveActionText}>Approve</Text>
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* Reject reason modal */}
      <Modal
        visible={rejectVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setRejectVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Reject Request</Text>
            <Text style={styles.modalSub}>
              An explanation is required. It will be shown to the student.
            </Text>
            <TextInput
              value={rejectReason}
              onChangeText={setRejectReason}
              placeholder="Reason for rejection"
              placeholderTextColor={colors.placeholder}
              multiline
              maxLength={1000}
              autoFocus
              style={styles.modalInput}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setRejectVisible(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalRejectBtn}
                onPress={submitReject}
              >
                <Text style={styles.modalRejectText}>Reject</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};

export default AdminReplacementDetail;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.white,
    paddingHorizontal: 10,
    paddingVertical: 12,
  },
  headerBtn: { width: 38, alignItems: "center" },
  headerTitle: { fontSize: 16, fontWeight: "700", color: "#176B60", flex: 1, textAlign: "center" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  errorText: { color: colors.text, textAlign: "center", marginBottom: 12 },
  retryBtn: {
    backgroundColor: colors.primary,
    borderRadius: 8,
    paddingHorizontal: 22,
    paddingVertical: 10,
  },
  retryText: { color: "#FFFFFF", fontWeight: "700" },
  content: { padding: 14 },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 14,
    marginBottom: 14,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  cardTitle: { fontSize: 15, fontWeight: "700", color: colors.text },
  divider: { height: 1, backgroundColor: "#EEEEEE", marginVertical: 12 },
  row: { flexDirection: "row", marginBottom: 7 },
  rowLabel: { width: 160, fontSize: 12.5, color: colors.muted },
  rowValue: { flex: 1, fontSize: 12.5, fontWeight: "600", color: colors.text },
  mutedText: { color: colors.muted, fontSize: 12.5, lineHeight: 19, marginBottom: 8 },
  feeHint: { fontSize: 11.5, color: colors.muted, lineHeight: 17, marginTop: 4 },
  financialActions: { flexDirection: "row", marginTop: 12 },
  financialRejectBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: "center",
    marginRight: 5,
  },
  financialRejectText: { color: colors.danger, fontWeight: "700" },
  financialApproveBtn: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: "center",
    marginLeft: 5,
  },
  financialApproveText: { color: "#FFFFFF", fontWeight: "700" },
  sectionHeading: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1.1,
    color: "#176B60",
    marginBottom: 8,
  },
  subHeading: { fontSize: 12.5, fontWeight: "700", color: colors.text, marginBottom: 6 },
  classLine: { fontSize: 12, color: "#555555", marginBottom: 4 },
  actionBar: {
    flexDirection: "row",
    backgroundColor: colors.white,
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: "#EEEEEE",
  },
  rejectAction: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    marginRight: 4,
  },
  rejectActionText: { color: colors.danger, fontWeight: "700" },
  underReviewAction: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#93C5FD",
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    marginHorizontal: 4,
  },
  underReviewActionText: { color: "#2563EB", fontWeight: "700" },
  approveAction: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 4,
  },
  approveActionText: { color: "#FFFFFF", fontWeight: "700" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: { backgroundColor: colors.white, borderRadius: 16, padding: 18 },
  modalTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  modalSub: { fontSize: 12.5, color: colors.muted, marginTop: 4, marginBottom: 12 },
  modalInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    minHeight: 84,
    textAlignVertical: "top",
    fontSize: 14,
    color: colors.text,
  },
  modalActions: { flexDirection: "row", marginTop: 14 },
  modalCancelBtn: { flex: 1, alignItems: "center", paddingVertical: 12, marginRight: 6 },
  modalCancelText: { color: colors.primary, fontWeight: "700" },
  modalRejectBtn: {
    flex: 1,
    backgroundColor: colors.danger,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    marginLeft: 6,
  },
  modalRejectText: { color: "#FFFFFF", fontWeight: "700" },
});

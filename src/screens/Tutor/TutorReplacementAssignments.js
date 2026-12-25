import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import colors from "../utils/colors";
import { showToast } from "../utils/toast";
import ReplacementRequestCard from "../../components/ReplacementRequestCard";
import { tutorReplacementApi } from "../../services/tutorReplacementApi";

/**
 * TUTOR: Replacement assignment requests + replacement history.
 * RN port of Flutter TutorReplacementAssignmentsScreen.
 *
 *   GET /TutorReplacement/tutor/assignments
 *       -> { pending_assignments[], assignment_history[] }
 *   PUT /TutorReplacement/tutor/respond/{id} { accept, reason }
 *       Accept  -> remaining (future) classes transfer to this tutor;
 *                  completed classes/history stay with the previous tutor.
 *       Reject  -> student is asked to select another tutor.
 *   GET /TutorReplacement/tutor/replacement-info
 *       -> { as_previous_tutor[], as_replacement_tutor[] }
 *
 * Navigation: TutorStack screen name "TutorReplacementAssignments".
 */

function HistoryRow({ label, value }) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{String(value)}</Text>
    </View>
  );
}

const TutorReplacementAssignments = ({ navigation }) => {
  const [activeTab, setActiveTab] = useState("assignments"); // assignments | history
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  const [pendingAssignments, setPendingAssignments] = useState([]);
  const [assignmentHistory, setAssignmentHistory] = useState([]);
  const [asPreviousTutor, setAsPreviousTutor] = useState([]);
  const [asReplacementTutor, setAsReplacementTutor] = useState([]);

  const [busyId, setBusyId] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState("");

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");

    // Load both endpoints independently: one failing must not hide the other.
    const [assignmentsResult, infoResult] = await Promise.allSettled([
      tutorReplacementApi.tutorAssignments(),
      tutorReplacementApi.tutorReplacementInfo(),
    ]);

    if (assignmentsResult.status === "fulfilled") {
      const data = assignmentsResult.value;
      setPendingAssignments(
        data?.pending_assignments || data?.pending || []
      );
      setAssignmentHistory(
        data?.assignment_history || data?.history || []
      );
    } else {
      setErrorMessage(
        assignmentsResult.reason?.message || "Unable to load assignments."
      );
    }

    if (infoResult.status === "fulfilled") {
      const data = infoResult.value;
      setAsPreviousTutor(
        Array.isArray(data?.as_previous_tutor) ? data.as_previous_tutor : []
      );
      setAsReplacementTutor(
        Array.isArray(data?.as_replacement_tutor)
          ? data.as_replacement_tutor
          : []
      );
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const respond = async (id, accept, reason = null) => {
    try {
      setBusyId(id);
      const data = await tutorReplacementApi.tutorRespond(id, accept, reason);
      showToast(data?.message || "Done.");
      if (!accept) {
        setRejectTarget(null);
        setRejectReason("");
      }
      await fetchAll();
    } catch (e) {
      Alert.alert("Error", e?.message || "Unable to process the assignment.");
    } finally {
      setBusyId(null);
    }
  };

  const confirmAccept = (item) => {
    Alert.alert(
      "Accept Assignment",
      `Accept this student for ${item.course_title ?? "this course"}?\n\nYour remaining (future) classes will be transferred to you. Completed classes stay with the previous tutor.`,
      [
        { text: "Not Now", style: "cancel" },
        {
          text: "Accept",
          onPress: () =>
            respond(item.replacement_request_id, true),
        },
      ]
    );
  };

  const renderPendingCard = (a) => {
    const busy = busyId === a.replacement_request_id;
    return (
      <View key={String(a.replacement_request_id)} style={styles.pendingCard}>
        <Text style={styles.cardTitle} numberOfLines={2}>
          {a.student_name ?? "Student"}
          {a.course_title ? ` — ${a.course_title}` : ""}
        </Text>
        <View style={{ marginTop: 6 }}>
          <HistoryRow label="Current tutor" value={a.current_tutor_name || "-"} />
          <HistoryRow label="Reason" value={a.reason || "-"} />
          {a.remaining_classes != null && (
            <HistoryRow label="Remaining classes" value={a.remaining_classes} />
          )}
          {!!a.description && (
            <HistoryRow label="Student note" value={a.description} />
          )}
        </View>
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={styles.rejectBtn}
            onPress={() => {
              setRejectTarget(a);
              setRejectReason("");
            }}
            disabled={busy}
            activeOpacity={0.85}
          >
            <Text style={styles.rejectBtnText}>Reject</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.acceptBtn}
            onPress={() => confirmAccept(a)}
            disabled={busy}
            activeOpacity={0.85}
          >
            {busy ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.acceptBtnText}>Accept</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const renderAssignmentsTab = () => (
    <ScrollView
      contentContainerStyle={styles.tabContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={loading}
          onRefresh={fetchAll}
          colors={[colors.primary]}
        />
      }
    >
      {pendingAssignments.length > 0 ? (
        <>
          <Text style={styles.sectionTitle}>PENDING — ACTION REQUIRED</Text>
          {pendingAssignments.map(renderPendingCard)}
        </>
      ) : (
        <View style={styles.emptyCard}>
          <Text style={styles.mutedText}>
            No pending replacement assignment requests.
          </Text>
        </View>
      )}

      {assignmentHistory.length > 0 && (
        <>
          <Text style={[styles.sectionTitle, { marginTop: 16 }]}>
            PREVIOUS ASSIGNMENT REQUESTS
          </Text>
          {assignmentHistory.map((a) => (
            <ReplacementRequestCard
              key={String(a.replacement_request_id)}
              request={a}
              showStudentName
            />
          ))}
        </>
      )}
    </ScrollView>
  );

  const renderHistoryTab = () => {
    if (asPreviousTutor.length === 0 && asReplacementTutor.length === 0) {
      return (
        <View style={styles.centerTab}>
          <Text style={styles.mutedText}>No replacement history.</Text>
        </View>
      );
    }
    return (
      <ScrollView
        contentContainerStyle={styles.tabContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={fetchAll}
            colors={[colors.primary]}
          />
        }
      >
        {asPreviousTutor.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>
              YOUR STUDENTS WHO REQUESTED REPLACEMENT
            </Text>
            {asPreviousTutor.map((r) => (
              <ReplacementRequestCard
                key={String(r.replacement_request_id)}
                request={r}
                showStudentName
                footer={
                  r.status === "Completed" ? (
                    <Text style={styles.historyNote}>
                      Completed classes and attendance records remain in your
                      history.
                    </Text>
                  ) : null
                }
              />
            ))}
          </>
        )}
        {asReplacementTutor.length > 0 && (
          <>
            <Text style={[styles.sectionTitle, { marginTop: 16 }]}>
              STUDENTS TRANSFERRED TO YOU
            </Text>
            {asReplacementTutor.map((r) => (
              <ReplacementRequestCard
                key={String(r.replacement_request_id)}
                request={r}
                showStudentName
              />
            ))}
          </>
        )}
      </ScrollView>
    );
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
        <Text style={styles.headerTitle}>Replacement Assignments</Text>
        <View style={styles.headerBtn} />
      </View>

      {/* Tabs */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tab, activeTab === "assignments" && styles.tabActive]}
          onPress={() => setActiveTab("assignments")}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === "assignments" && styles.tabTextActive,
            ]}
          >
            Assignments
            {pendingAssignments.length > 0
              ? ` (${pendingAssignments.length})`
              : ""}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === "history" && styles.tabActive]}
          onPress={() => setActiveTab("history")}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === "history" && styles.tabTextActive,
            ]}
          >
            History
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : errorMessage && activeTab === "assignments" ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{errorMessage}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={fetchAll}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : activeTab === "assignments" ? (
        renderAssignmentsTab()
      ) : (
        renderHistoryTab()
      )}

      {/* Reject reason modal */}
      <Modal
        visible={!!rejectTarget}
        transparent
        animationType="fade"
        onRequestClose={() => setRejectTarget(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Reject Assignment</Text>
            <Text style={styles.modalSub}>
              The student will be asked to select another tutor.
            </Text>
            <TextInput
              value={rejectReason}
              onChangeText={setRejectReason}
              placeholder="Reason (optional)"
              placeholderTextColor={colors.placeholder}
              multiline
              maxLength={500}
              style={styles.modalInput}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setRejectTarget(null)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalRejectBtn}
                onPress={() =>
                  rejectTarget &&
                  respond(
                    rejectTarget.replacement_request_id,
                    false,
                    rejectReason || null
                  )
                }
                disabled={busyId === rejectTarget?.replacement_request_id}
              >
                {busyId === rejectTarget?.replacement_request_id ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalRejectText}>Reject</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
};

export default TutorReplacementAssignments;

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
  headerTitle: { fontSize: 17, fontWeight: "700", color: "#176B60" },
  tabBar: {
    flexDirection: "row",
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    paddingBottom: 10,
    gap: 8,
  },
  tab: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: "center",
    backgroundColor: colors.white,
  },
  tabActive: {
    backgroundColor: colors.selectedBackground,
    borderColor: colors.primary,
  },
  tabText: { fontSize: 13, fontWeight: "600", color: colors.muted },
  tabTextActive: { color: "#176B60", fontWeight: "700" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  centerTab: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  errorText: { color: colors.text, textAlign: "center", marginBottom: 12 },
  retryBtn: {
    backgroundColor: colors.primary,
    borderRadius: 8,
    paddingHorizontal: 22,
    paddingVertical: 10,
  },
  retryText: { color: "#FFFFFF", fontWeight: "700" },
  tabContent: { padding: 14 },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1.1,
    color: "#176B60",
    marginBottom: 8,
  },
  pendingCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1.4,
    borderColor: colors.primary,
    padding: 14,
    marginBottom: 12,
  },
  cardTitle: { fontSize: 14.5, fontWeight: "700", color: colors.text },
  row: { flexDirection: "row", marginBottom: 5 },
  rowLabel: { width: 140, fontSize: 12.5, color: colors.muted },
  rowValue: { flex: 1, fontSize: 12.5, fontWeight: "600", color: colors.text },
  actionRow: { flexDirection: "row", marginTop: 12 },
  rejectBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    marginRight: 5,
  },
  rejectBtnText: { color: colors.danger, fontWeight: "700" },
  acceptBtn: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    marginLeft: 5,
  },
  acceptBtnText: { color: "#FFFFFF", fontWeight: "700" },
  emptyCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 18,
  },
  mutedText: { color: colors.muted, textAlign: "center", fontSize: 13 },
  historyNote: {
    fontSize: 11.5,
    color: "#777777",
    fontStyle: "italic",
    marginTop: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 18,
  },
  modalTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  modalSub: { fontSize: 12.5, color: colors.muted, marginTop: 4, marginBottom: 12 },
  modalInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    minHeight: 76,
    textAlignVertical: "top",
    fontSize: 14,
    color: colors.text,
  },
  modalActions: { flexDirection: "row", marginTop: 14 },
  modalCancelBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 12,
    marginRight: 6,
  },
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

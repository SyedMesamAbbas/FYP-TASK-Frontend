import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
  ScrollView,
  Alert,
} from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import { useFocusEffect } from "@react-navigation/native";
import colors from "../utils/colors";
import { showToast } from "../utils/toast";
import ReplacementRequestCard from "../../components/ReplacementRequestCard";
import ReplacementStatusBadge from "../../components/ReplacementStatusBadge";
import {
  tutorReplacementApi,
  needsNewTutorSelection,
  formatReplacementDate,
  formatMoney,
} from "../../services/tutorReplacementApi";

/**
 * STUDENT: My tutor replacement requests (status list + detail + cancel).
 * RN port of Flutter StudentTutorReplacementScreen.
 *
 *   GET /TutorReplacement/my-requests
 *   PUT /TutorReplacement/cancel/{id}          (Pending only)
 *   -> SelectAnotherTutor when the assigned tutor rejected the assignment
 *
 * Navigation: StudentStack screen name "StudentTutorReplacement".
 */

function DetailRow({ label, value }) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{String(value)}</Text>
    </View>
  );
}

const StudentTutorReplacement = ({ navigation }) => {
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [requests, setRequests] = useState([]);
  const [selected, setSelected] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const fetchRequests = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMessage("");
      const data = await tutorReplacementApi.myRequests();
      setRequests(Array.isArray(data?.requests) ? data.requests : []);
    } catch (e) {
      setErrorMessage(e?.message || "Failed to load requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  // Refresh every time the student comes back to this screen
  // (e.g. after submitting a new request or selecting another tutor).
  useFocusEffect(
    useCallback(() => {
      fetchRequests();
    }, [fetchRequests])
  );

  const cancelRequest = (item) => {
    Alert.alert(
      "Cancel Request",
      "Cancel this pending tutor replacement request?",
      [
        { text: "No", style: "cancel" },
        {
          text: "Yes, Cancel",
          style: "destructive",
          onPress: async () => {
            try {
              setBusyId(item.replacement_request_id);
              const data = await tutorReplacementApi.cancel(
                item.replacement_request_id
              );
              showToast(data?.message || "Request cancelled.");
              setSelected(null);
              await fetchRequests();
            } catch (e) {
              Alert.alert("Error", e?.message || "Unable to cancel the request.");
            } finally {
              setBusyId(null);
            }
          },
        },
      ]
    );
  };

  const openSelectAnother = (item) => {
    setSelected(null);
    navigation.navigate("SelectAnotherTutor", {
      replacementRequestId: item.replacement_request_id,
      courseId: item.course_id,
      currentTutorId: item.current_tutor_id,
    });
  };

  const renderFooter = (item) => {
    const busy = busyId === item.replacement_request_id;
    if (needsNewTutorSelection(item)) {
      return (
        <TouchableOpacity
          style={styles.selectAnotherBtn}
          onPress={() => openSelectAnother(item)}
          activeOpacity={0.85}
        >
          <Icon name="person-search" size={16} color="#FFFFFF" />
          <Text style={styles.selectAnotherText}>Select Another Tutor</Text>
        </TouchableOpacity>
      );
    }
    if (item.status === "Pending") {
      return (
        <TouchableOpacity
          style={styles.cancelBtn}
          onPress={() => cancelRequest(item)}
          disabled={busy}
          activeOpacity={0.85}
        >
          {busy ? (
            <ActivityIndicator size="small" color={colors.danger} />
          ) : (
            <>
              <Icon name="cancel" size={16} color={colors.danger} />
              <Text style={styles.cancelText}>Cancel Request</Text>
            </>
          )}
        </TouchableOpacity>
      );
    }
    return null;
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.headerBtn}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Icon name="arrow-back" size={22} color={colors.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Tutor Replacement</Text>
        <TouchableOpacity
          style={styles.headerBtn}
          onPress={fetchRequests}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Icon name="refresh" size={22} color={colors.primary} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : errorMessage ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{errorMessage}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={fetchRequests}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={requests}
          keyExtractor={(item) =>
            String(item.replacement_request_id ?? Math.random())
          }
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={false}
              onRefresh={fetchRequests}
              colors={[colors.primary]}
            />
          }
          renderItem={({ item }) => (
            <ReplacementRequestCard
              request={item}
              onPress={() => setSelected(item)}
              footer={renderFooter(item)}
            />
          )}
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                No tutor replacement requests yet. Tap “Request New Replacement”
                below to request a replacement for an active tutor.
              </Text>
            </View>
          }
        />
      )}

      {/* New request button */}
      <TouchableOpacity
        style={styles.newBtn}
        onPress={() => navigation.navigate("RequestTutorReplacement")}
        activeOpacity={0.9}
      >
        <Icon name="swap-horiz" size={20} color="#FFFFFF" />
        <Text style={styles.newBtnText}>Request New Replacement</Text>
      </TouchableOpacity>

      {/* Detail bottom sheet (Modal) */}
      <Modal
        visible={!!selected}
        transparent
        animationType="slide"
        onRequestClose={() => setSelected(null)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={1}
            onPress={() => setSelected(null)}
          />
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>
                  Replacement Request Details
                </Text>
                <ReplacementStatusBadge status={selected?.status} />
              </View>

              <DetailRow label="Course" value={selected?.course_title || "-"} />
              <DetailRow
                label="Current tutor"
                value={selected?.current_tutor_name || "-"}
              />
              <DetailRow label="Reason" value={selected?.reason || "-"} />
              <DetailRow label="Your note" value={selected?.description} />
              {!!selected?.preferred_tutor_name && (
                <DetailRow
                  label="Preferred tutor"
                  value={selected.preferred_tutor_name}
                />
              )}
              {!!selected?.assigned_tutor_name && (
                <DetailRow
                  label="Assigned tutor"
                  value={selected.assigned_tutor_name}
                />
              )}
              {!!selected?.tutor_response && (
                <DetailRow label="Tutor response" value={selected.tutor_response} />
              )}
              {!!selected?.tutor_reject_reason && (
                <DetailRow
                  label="Tutor reject reason"
                  value={selected.tutor_reject_reason}
                />
              )}
              {!!selected?.admin_remarks && (
                <DetailRow label="Admin remarks" value={selected.admin_remarks} />
              )}
              <DetailRow label="Status" value={selected?.status || "-"} />
              {selected?.total_classes != null && (
                <DetailRow label="Total classes" value={selected.total_classes} />
              )}
              {selected?.completed_classes != null && (
                <DetailRow
                  label="Completed classes"
                  value={selected.completed_classes}
                />
              )}
              {selected?.remaining_classes != null && (
                <DetailRow
                  label="Remaining classes"
                  value={selected.remaining_classes}
                />
              )}
              {Number(selected?.transferred_classes ?? 0) > 0 && (
                <DetailRow
                  label="Classes transferred"
                  value={selected.transferred_classes}
                />
              )}
              {!!selected?.transfer_date && (
                <DetailRow
                  label="Transfer date"
                  value={formatReplacementDate(selected.transfer_date)}
                />
              )}
              {!!selected?.financial_status &&
                selected.financial_status !== "None" && (
                  <DetailRow
                    label="Fee adjustment"
                    value={`${selected.financial_status}${
                      selected.fee_difference !== null &&
                      selected.fee_difference !== undefined
                        ? ` (Rs. ${formatMoney(selected.fee_difference)})`
                        : ""
                    }`}
                  />
                )}
              <DetailRow
                label="Requested on"
                value={formatReplacementDate(selected?.request_date)}
              />

              {selected && needsNewTutorSelection(selected) && (
                <TouchableOpacity
                  style={styles.sheetActionPrimary}
                  onPress={() => openSelectAnother(selected)}
                  activeOpacity={0.9}
                >
                  <Text style={styles.sheetActionPrimaryText}>
                    Select Another Tutor
                  </Text>
                </TouchableOpacity>
              )}
              {selected?.status === "Pending" && (
                <TouchableOpacity
                  style={styles.sheetActionDanger}
                  onPress={() => cancelRequest(selected)}
                  disabled={busyId === selected.replacement_request_id}
                  activeOpacity={0.9}
                >
                  <Text style={styles.sheetActionDangerText}>
                    Cancel Request
                  </Text>
                </TouchableOpacity>
              )}
              <View style={{ height: 12 }} />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default StudentTutorReplacement;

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
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  errorText: { color: colors.text, textAlign: "center", marginBottom: 12 },
  retryBtn: {
    backgroundColor: colors.primary,
    borderRadius: 8,
    paddingHorizontal: 22,
    paddingVertical: 10,
  },
  retryText: { color: "#FFFFFF", fontWeight: "700" },
  list: { padding: 14, paddingBottom: 90 },
  emptyCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 18,
  },
  emptyText: { color: colors.muted, textAlign: "center", lineHeight: 20 },
  newBtn: {
    position: "absolute",
    left: 14,
    right: 14,
    bottom: 16,
    backgroundColor: colors.primary,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
  },
  newBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 15, marginLeft: 8 },
  cancelBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 10,
  },
  cancelText: { color: colors.danger, fontWeight: "600", marginLeft: 5 },
  selectAnotherBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "#EA580C",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginTop: 10,
  },
  selectAnotherText: { color: "#FFFFFF", fontWeight: "700", marginLeft: 5 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 8,
    maxHeight: "88%",
  },
  sheetHandle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#D8D8D8",
    alignSelf: "center",
    marginBottom: 12,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
  },
  sheetTitle: { fontSize: 17, fontWeight: "700", color: colors.text, flex: 1 },
  detailRow: { flexDirection: "row", marginBottom: 9 },
  detailLabel: { width: 140, fontSize: 12.5, color: colors.muted },
  detailValue: { flex: 1, fontSize: 12.5, fontWeight: "600", color: colors.text },
  sheetActionPrimary: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 12,
  },
  sheetActionPrimaryText: { color: "#FFFFFF", fontWeight: "700" },
  sheetActionDanger: {
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 10,
  },
  sheetActionDangerText: { color: colors.danger, fontWeight: "700" },
});

import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { classCancellationApi } from "../../services/classCancellationApi";

const PALETTE = {
  teal: "#168779",
  tealDark: "#0F665B",
  tealSoft: "#E3F4F1",
  tealBorder: "#B4DFD7",
  bg: "#F3F7F6",
  surface: "#FFFFFF",
  surfaceAlt: "#F8FBFA",
  border: "#E2ECE9",
  text: "#17312E",
  textSecondary: "#546864",
  textMuted: "#7B8D89",
  approved: "#15803D",
  approvedBg: "#DCFCE7",
  rejected: "#B91C1C",
  rejectedBg: "#FEE2E2",
  pending: "#B45309",
  pendingBg: "#FEF3C7",
  backdrop: "rgba(13, 30, 27, 0.56)",
};

const FILTERS = ["All", "Pending", "Approved", "Rejected"];
const MAX_RESPONSE_LENGTH = 1000;

const getStatusMeta = (status) => {
  switch (String(status || "Pending").toLowerCase()) {
    case "approved":
      return { color: PALETTE.approved, bg: PALETTE.approvedBg, label: "Approved" };
    case "rejected":
      return { color: PALETTE.rejected, bg: PALETTE.rejectedBg, label: "Rejected" };
    default:
      return { color: PALETTE.pending, bg: PALETTE.pendingBg, label: "Pending" };
  }
};

const cleanDate = (value) => (value ? String(value).slice(0, 10) : "Date not set");
const displayTime = (value) => (value ? String(value) : "Time not set");
const prettyRequested = (value) =>
  value ? String(value).replace("T", " ").slice(0, 16) : "—";

export default function ClassCancellationRequestsScreen({
  navigation,
  route,
  role: roleProp,
}) {
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const role = (roleProp || route?.params?.role) === "Tutor" ? "Tutor" : "Student";

  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [decision, setDecision] = useState(null);
  const [responseText, setResponseText] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError("");

      try {
        const result = await classCancellationApi.list(role);
        if (!Array.isArray(result)) {
          throw new Error("Unexpected response from cancellation requests API.");
        }
        setItems(result);
      } catch (e) {
        setError(e?.message || "Unable to load cancellation requests.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [role]
  );

  useFocusEffect(
    useCallback(() => {
      load(true);
    }, [load])
  );

  const counts = useMemo(() => {
    const map = { All: items.length, Pending: 0, Approved: 0, Rejected: 0 };
    for (const item of items) {
      const key = String(item.status || "Pending").toLowerCase();
      if (key === "approved") map.Approved += 1;
      else if (key === "rejected") map.Rejected += 1;
      else map.Pending += 1;
    }
    return map;
  }, [items]);

  const visible = useMemo(
    () =>
      items.filter(
        (item) =>
          filter === "All" ||
          String(item.status || "Pending").toLowerCase() === filter.toLowerCase()
      ),
    [items, filter]
  );

  const openDecisionModal = (item, approve) => {
    setResponseText("");
    setDecision({ ...item, _approve: approve });
  };

  const closeDecisionModal = () => {
    if (saving) return;
    setDecision(null);
    setResponseText("");
  };

  const submitDecision = async (approve) => {
    if (!decision || saving) return;
    const id = decision.cancellationId ?? decision.cancellation_id;
    setSaving(true);

    try {
      const result = await classCancellationApi.decide(
        id,
        approve ? "Approved" : "Rejected",
        responseText.trim()
      );
      setDecision(null);
      setResponseText("");
      Alert.alert(
        approve ? "Cancellation approved" : "Cancellation rejected",
        result?.message ||
          (approve
            ? "The class has been cancelled."
            : "The class remains scheduled.")
      );
      await load(true);
    } catch (e) {
      Alert.alert(
        "Unable to save decision",
        e?.message || "Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  const renderItem = ({ item }) => {
    const statusMeta = getStatusMeta(item.status);
    const isPending = statusMeta.label === "Pending";
    const isApproved = statusMeta.label === "Approved";
    // API authorizes the decision endpoint to tutors only.
    const canDecide = role === "Tutor" && isPending;

    const nameLabel = role === "Tutor" ? "Student" : "Tutor";
    const otherName = role === "Tutor" ? item.studentName : item.tutorName;
    const fee = Number(item.cancellationFee || 0);
    const currency = item.currency || "PKR";

    return (
      <View
        style={[
          styles.card,
          isTablet && styles.responsiveContainer,
          { borderLeftColor: statusMeta.color },
        ]}
      >
        <View style={styles.cardHeader}>
          <View style={styles.cardTitleBlock}>
            <Text style={styles.course} numberOfLines={2}>
              {item.courseName || "Class"}
            </Text>
            <Text style={styles.personSubtitle} numberOfLines={1}>
              {nameLabel}: <Text style={styles.personStrong}>{otherName || "—"}</Text>
            </Text>
          </View>

          <View style={[styles.badge, { backgroundColor: statusMeta.bg }]}>
            <View style={[styles.badgeDot, { backgroundColor: statusMeta.color }]} />
            <Text style={[styles.badgeText, { color: statusMeta.color }]}>
              {statusMeta.label}
            </Text>
          </View>
        </View>

        <View style={styles.metaStrip}>
          <MetaChip icon="📅" text={cleanDate(item.classDate)} />
          <MetaChip icon="🕒" text={displayTime(item.time)} />
          {!!item.day && <MetaChip icon="🗓" text={item.day} />}
        </View>

        <View style={styles.detailsBox}>
          <DetailRow label="Reason" value={item.reason || "—"} />
          <DetailRow
            label="Late leave"
            value={item.isLate ? "Yes" : "No"}
            valueStyle={item.isLate ? styles.warnValue : undefined}
          />
          <DetailRow
            label="Fee"
            value={`${currency} ${fee.toFixed(2)}`}
            tabular
          />
          <DetailRow
            label="Requested"
            value={prettyRequested(item.requestedAt)}
            tabular
          />
          {!!item.tutorResponse && (
            <DetailRow label="Response" value={item.tutorResponse} />
          )}
          {isApproved && !!item.classStatus && (
            <DetailRow label="Class status" value={item.classStatus} />
          )}
        </View>

        {canDecide ? (
          <View style={styles.decisionBlock}>
            <Text style={styles.explanation}>
              Approving cancels this class; rejecting keeps it on the schedule.
            </Text>
            <View style={styles.actionRow}>
              <TouchableOpacity
                style={styles.rejectButton}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="Reject cancellation request"
                onPress={() => openDecisionModal(item, false)}
              >
                <Text style={styles.rejectText}>Reject</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.approveButton}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="Approve cancellation request"
                onPress={() => openDecisionModal(item, true)}
              >
                <Text style={styles.approveText}>Approve</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : isPending ? (
          <View style={styles.waitingBanner}>
            <Text style={styles.waitingText}>
              Waiting for the tutor’s decision. The class remains scheduled until then.
            </Text>
          </View>
        ) : null}
      </View>
    );
  };

  const approveModal = !!decision?._approve;

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle="dark-content" backgroundColor={PALETTE.surface} />

      {/* Header */}
      <View style={styles.header}>
        <View style={[styles.headerInner, isTablet && styles.responsiveContainer]}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.iconBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Text style={styles.backIcon}>‹</Text>
          </TouchableOpacity>

          <View style={styles.headerText}>
            <Text style={styles.title} numberOfLines={1}>
              {role === "Tutor" ? "Student Leave" : "My Leave"}
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {role === "Tutor"
                ? "Review and manage student cancellation requests"
                : "Track your class cancellation requests"}
            </Text>
          </View>

          <TouchableOpacity
            onPress={() => load(true)}
            style={styles.iconBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="Refresh requests"
          >
            <Text style={styles.refreshIcon}>↻</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Filter Pills */}
      <View style={styles.filtersWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[
            styles.filters,
            isTablet && styles.filtersTablet,
          ]}
        >
          {FILTERS.map((value) => {
            const active = filter === value;
            return (
              <TouchableOpacity
                key={value}
                onPress={() => setFilter(value)}
                activeOpacity={0.8}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[styles.filterPill, active && styles.filterPillActive]}
              >
                <Text
                  style={[styles.filterText, active && styles.filterTextActive]}
                >
                  {value}
                </Text>
                <View
                  style={[
                    styles.countBadge,
                    active && styles.countBadgeActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.countText,
                      active && styles.countTextActive,
                    ]}
                  >
                    {counts[value]}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Body */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={PALETTE.teal} />
          <Text style={styles.muted}>Loading cancellation requests…</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <View style={styles.stateCard}>
            <Text style={styles.errorTitle}>Could not load requests</Text>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity
              style={styles.retryBtn}
              activeOpacity={0.8}
              onPress={() => load()}
            >
              <Text style={styles.retryText}>Try Again</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(item, index) =>
            String(item.cancellationId ?? item.cancellation_id ?? index)
          }
          renderItem={renderItem}
          contentContainerStyle={[
            visible.length ? styles.list : styles.emptyList,
            isTablet && styles.listTablet,
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => load(true)}
              tintColor={PALETTE.teal}
              colors={[PALETTE.teal]}
            />
          }
          ListEmptyComponent={
            <View style={styles.center}>
              <View style={styles.stateCard}>
                <Text style={styles.emptyTitle}>
                  {filter === "All"
                    ? "No cancellation requests yet"
                    : `No ${filter.toLowerCase()} requests`}
                </Text>
                <Text style={styles.muted}>
                  {filter === "All"
                    ? "New requests will show up here as soon as they are submitted."
                    : "Switch to another status tab to view more requests."}
                </Text>
              </View>
            </View>
          }
        />
      )}

      {/* Decision Modal */}
      <Modal
        visible={!!decision}
        transparent
        animationType="fade"
        onRequestClose={closeDecisionModal}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.modalBackdrop}
        >
          <View style={[styles.modal, isTablet && styles.modalTablet]}>
            <View
              style={[
                styles.modalTag,
                {
                  backgroundColor: approveModal
                    ? PALETTE.approvedBg
                    : PALETTE.rejectedBg,
                },
              ]}
            >
              <Text
                style={[
                  styles.modalTagText,
                  {
                    color: approveModal ? PALETTE.approved : PALETTE.rejected,
                  },
                ]}
              >
                {approveModal ? "APPROVE REQUEST" : "REJECT REQUEST"}
              </Text>
            </View>

            <Text style={styles.modalTitle}>
              {approveModal ? "Approve cancellation?" : "Reject cancellation?"}
            </Text>
            <Text style={styles.modalBody}>
              {approveModal
                ? "This class will be marked as Cancelled."
                : "This class will remain scheduled as normal."}
            </Text>

            {!!decision?.courseName && (
              <Text style={styles.modalContext} numberOfLines={1}>
                {decision.courseName} · {cleanDate(decision.classDate)}
              </Text>
            )}

            <TextInput
              value={responseText}
              onChangeText={setResponseText}
              maxLength={MAX_RESPONSE_LENGTH}
              multiline
              numberOfLines={3}
              editable={!saving}
              placeholder="Add a note for the student (optional)"
              placeholderTextColor={PALETTE.textMuted}
              style={styles.input}
            />
            <Text style={styles.charCount}>
              {responseText.length}/{MAX_RESPONSE_LENGTH}
            </Text>

            <View style={styles.modalActions}>
              <TouchableOpacity
                disabled={saving}
                onPress={closeDecisionModal}
                style={styles.cancelModal}
              >
                <Text style={styles.cancelText}>Back</Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={saving}
                onPress={() => submitDecision(approveModal)}
                style={[
                  styles.confirmBtn,
                  !approveModal && styles.confirmRejectBtn,
                  saving && styles.disabledBtn,
                ]}
              >
                <Text style={styles.confirmText}>
                  {saving
                    ? "Saving…"
                    : approveModal
                    ? "Approve"
                    : "Reject"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function MetaChip({ icon, text }) {
  return (
    <View style={styles.metaChip}>
      <Text style={styles.metaIcon}>{icon}</Text>
      <Text style={styles.metaText} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

function DetailRow({ label, value, valueStyle, tabular }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text
        style={[
          styles.detailValue,
          tabular && styles.tabular,
          valueStyle,
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: PALETTE.bg,
  },
  responsiveContainer: {
    width: "100%",
    maxWidth: 740,
    alignSelf: "center",
  },
  header: {
    backgroundColor: PALETTE.surface,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.border,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerInner: {
    flexDirection: "row",
    alignItems: "center",
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: PALETTE.surfaceAlt,
    borderWidth: 1,
    borderColor: PALETTE.border,
    alignItems: "center",
    justifyContent: "center",
  },
  backIcon: {
    fontSize: 26,
    lineHeight: 28,
    color: PALETTE.text,
    marginTop: -2,
  },
  refreshIcon: {
    fontSize: 20,
    color: PALETTE.teal,
    fontWeight: "700",
  },
  headerText: {
    flex: 1,
    marginHorizontal: 12,
  },
  title: {
    fontSize: 19,
    fontWeight: "800",
    color: PALETTE.text,
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 12,
    color: PALETTE.textMuted,
    marginTop: 2,
  },
  filtersWrap: {
    backgroundColor: PALETTE.surface,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.border,
  },
  filters: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  filtersTablet: {
    flexGrow: 1,
    justifyContent: "center",
  },
  filterPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: PALETTE.surfaceAlt,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  filterPillActive: {
    backgroundColor: PALETTE.tealSoft,
    borderColor: PALETTE.tealBorder,
  },
  filterText: {
    fontSize: 13,
    fontWeight: "600",
    color: PALETTE.textSecondary,
  },
  filterTextActive: {
    color: PALETTE.tealDark,
    fontWeight: "700",
  },
  countBadge: {
    minWidth: 20,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 999,
    backgroundColor: PALETTE.border,
    alignItems: "center",
  },
  countBadgeActive: {
    backgroundColor: PALETTE.teal,
  },
  countText: {
    fontSize: 11,
    fontWeight: "700",
    color: PALETTE.textSecondary,
    fontVariant: ["tabular-nums"],
  },
  countTextActive: {
    color: PALETTE.surface,
  },
  list: {
    padding: 16,
    paddingBottom: 28,
  },
  listTablet: {
    alignItems: "center",
  },
  emptyList: {
    flexGrow: 1,
    padding: 20,
  },
  card: {
    backgroundColor: PALETTE.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: PALETTE.border,
    borderLeftWidth: 4,
    padding: 16,
    marginBottom: 12,
    shadowColor: "#0F2925",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  cardTitleBlock: {
    flex: 1,
  },
  course: {
    fontSize: 16,
    fontWeight: "800",
    color: PALETTE.text,
    lineHeight: 22,
  },
  personSubtitle: {
    fontSize: 12.5,
    color: PALETTE.textMuted,
    marginTop: 3,
  },
  personStrong: {
    color: PALETTE.textSecondary,
    fontWeight: "700",
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  badgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: "700",
  },
  metaStrip: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 12,
  },
  metaChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: PALETTE.surfaceAlt,
    borderWidth: 1,
    borderColor: PALETTE.border,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  metaIcon: {
    fontSize: 11,
  },
  metaText: {
    fontSize: 12,
    color: PALETTE.textSecondary,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  detailsBox: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: PALETTE.border,
    gap: 6,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  detailLabel: {
    width: 96,
    fontSize: 12,
    fontWeight: "600",
    color: PALETTE.textMuted,
  },
  detailValue: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    color: PALETTE.text,
  },
  warnValue: {
    color: PALETTE.pending,
    fontWeight: "700",
  },
  tabular: {
    fontVariant: ["tabular-nums"],
  },
  decisionBlock: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: PALETTE.border,
  },
  explanation: {
    fontSize: 12,
    lineHeight: 17,
    color: PALETTE.textMuted,
    marginBottom: 10,
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
  },
  rejectButton: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: "#FCA5A5",
    backgroundColor: "#FEF2F2",
    alignItems: "center",
  },
  rejectText: {
    color: PALETTE.rejected,
    fontWeight: "700",
    fontSize: 14,
  },
  approveButton: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: PALETTE.teal,
    alignItems: "center",
  },
  approveText: {
    color: PALETTE.surface,
    fontWeight: "700",
    fontSize: 14,
  },
  waitingBanner: {
    marginTop: 12,
    padding: 10,
    borderRadius: 10,
    backgroundColor: PALETTE.surfaceAlt,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  waitingText: {
    fontSize: 12,
    lineHeight: 17,
    color: PALETTE.textSecondary,
    fontStyle: "italic",
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  stateCard: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: PALETTE.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: PALETTE.border,
    padding: 24,
    alignItems: "center",
  },
  muted: {
    fontSize: 13,
    color: PALETTE.textMuted,
    marginTop: 8,
    textAlign: "center",
    lineHeight: 19,
  },
  errorTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: PALETTE.text,
  },
  errorText: {
    fontSize: 13,
    color: PALETTE.textSecondary,
    marginTop: 6,
    textAlign: "center",
    lineHeight: 19,
  },
  retryBtn: {
    marginTop: 16,
    backgroundColor: PALETTE.teal,
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retryText: {
    color: PALETTE.surface,
    fontWeight: "700",
    fontSize: 14,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: PALETTE.text,
    textAlign: "center",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: PALETTE.backdrop,
    justifyContent: "center",
    padding: 20,
  },
  modal: {
    backgroundColor: PALETTE.surface,
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  modalTablet: {
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
  },
  modalTag: {
    alignSelf: "flex-start",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
    marginBottom: 10,
  },
  modalTagText: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: PALETTE.text,
  },
  modalBody: {
    fontSize: 13.5,
    color: PALETTE.textSecondary,
    marginTop: 6,
    lineHeight: 19,
  },
  modalContext: {
    fontSize: 12.5,
    fontWeight: "700",
    color: PALETTE.tealDark,
    marginTop: 8,
  },
  input: {
    minHeight: 92,
    maxHeight: 150,
    borderWidth: 1,
    borderColor: PALETTE.border,
    backgroundColor: PALETTE.surfaceAlt,
    borderRadius: 12,
    padding: 12,
    textAlignVertical: "top",
    marginTop: 14,
    fontSize: 14,
    color: PALETTE.text,
  },
  charCount: {
    fontSize: 11,
    color: PALETTE.textMuted,
    alignSelf: "flex-end",
    marginTop: 5,
    fontVariant: ["tabular-nums"],
  },
  modalActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    gap: 10,
    marginTop: 14,
  },
  cancelModal: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
  },
  cancelText: {
    color: PALETTE.textSecondary,
    fontWeight: "700",
    fontSize: 14,
  },
  confirmBtn: {
    backgroundColor: PALETTE.teal,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 10,
  },
  confirmRejectBtn: {
    backgroundColor: PALETTE.rejected,
  },
  disabledBtn: {
    opacity: 0.6,
  },
  confirmText: {
    color: PALETTE.surface,
    fontWeight: "700",
    fontSize: 14,
  },
});
















































// import React, {useCallback, useMemo, useState} from "react";
// import {ActivityIndicator, Alert, FlatList, Modal, RefreshControl, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View} from "react-native";
// import {useFocusEffect} from "@react-navigation/native";
// import {classCancellationApi} from "../../services/classCancellationApi";

// const TEAL = "#168779";
// const FILTERS = ["All", "Pending", "Approved", "Rejected"];
// const statusColor = (status) => ({approved: "#16834A", rejected: "#C0392B", pending: "#C47A08"}[String(status || "Pending").toLowerCase()] || "#687574");
// const cleanDate = (value) => value ? String(value).slice(0, 10) : "Date not set";
// const displayTime = (value) => value ? String(value) : "Time not set";
// const prettyRequested = (value) => value ? String(value).replace("T", " ").slice(0, 16) : "—";

// export default function ClassCancellationRequestsScreen({navigation, route, role: roleProp}) {
//   const role = (roleProp || route?.params?.role) === "Tutor" ? "Tutor" : "Student";
//   const [items, setItems] = useState([]);
//   const [filter, setFilter] = useState("All");
//   const [loading, setLoading] = useState(true);
//   const [refreshing, setRefreshing] = useState(false);
//   const [error, setError] = useState("");
//   const [decision, setDecision] = useState(null);
//   const [responseText, setResponseText] = useState("");
//   const [saving, setSaving] = useState(false);

//   const load = useCallback(async (isRefresh = false) => {
//     if (isRefresh) setRefreshing(true); else setLoading(true);
//     setError("");
//     try {
//       const result = await classCancellationApi.list(role);
//       if (!Array.isArray(result)) throw new Error("Unexpected response from cancellation requests API.");
//       setItems(result);
//     } catch (e) { setError(e?.message || "Unable to load cancellation requests."); }
//     finally { setLoading(false); setRefreshing(false); }
//   }, [role]);

//   useFocusEffect(useCallback(() => { load(true); }, [load]));

//   const visible = useMemo(() => items.filter((item) => filter === "All" || String(item.status || "Pending").toLowerCase() === filter.toLowerCase()), [items, filter]);

//   const submitDecision = async (approve) => {
//     if (!decision || saving) return;
//     const id = decision.cancellationId ?? decision.cancellation_id;
//     setSaving(true);
//     try {
//       const result = await classCancellationApi.decide(id, approve ? "Approved" : "Rejected", responseText);
//       setDecision(null); setResponseText("");
//       Alert.alert(approve ? "Cancellation approved" : "Cancellation rejected", result?.message || (approve ? "The class has been cancelled." : "The class remains scheduled."));
//       await load(true);
//     } catch (e) { Alert.alert("Unable to save decision", e?.message || "Please try again."); }
//     finally { setSaving(false); }
//   };

//   const renderItem = ({item}) => {
//     const status = item.status || "Pending";
//     const pending = String(status).toLowerCase() === "pending";
//     // The current ASP.NET API authorizes the decision endpoint to tutors only.
//     // Student requests remain read-only until the tutor decides.
//     const canDecide = role === "Tutor" && pending;
//     const nameLabel = role === "Tutor" ? "Student" : "Tutor";
//     const otherName = role === "Tutor" ? item.studentName : item.tutorName;
//     const fee = Number(item.cancellationFee || 0);
//     const currency = item.currency || "PKR";
//     return <View style={styles.card}>
//       <View style={styles.cardTitleRow}>
//         <Text style={styles.course} numberOfLines={2}>{item.courseName || "Class"}</Text>
//         <View style={[styles.badge, {backgroundColor: `${statusColor(status)}18`}]}><Text style={[styles.badgeText, {color: statusColor(status)}]}>{status}</Text></View>
//       </View>
//       <View style={styles.details}>
//         <Detail label={nameLabel} value={otherName || "—"}/>
//         <Detail label="Class" value={`${cleanDate(item.classDate)}  ·  ${displayTime(item.time)}`}/>
//         <Detail label="Day" value={item.day || "—"}/>
//         <Detail label="Reason" value={item.reason || "—"}/>
//         <Detail label="Late cancellation" value={item.isLate ? "Yes" : "No"}/>
//         <Detail label="Fee" value={`${currency} ${fee.toFixed(2)}`}/>
//         <Detail label="Requested" value={prettyRequested(item.requestedAt)}/>
//         {!!item.tutorResponse && <Detail label="Response" value={item.tutorResponse}/>}
//         {String(status).toLowerCase() === "approved" && !!item.classStatus && <Detail label="Class status" value={item.classStatus}/>}
//       </View>
//       {canDecide ? <>
//         <Text style={styles.explanation}>The student requested this cancellation. Approving cancels the class; rejecting keeps it scheduled.</Text>
//         <View style={styles.actionRow}>
//           <TouchableOpacity style={styles.rejectButton} onPress={() => {setResponseText(""); setDecision({...item, _approve: false});}}><Text style={styles.rejectText}>Reject</Text></TouchableOpacity>
//           <TouchableOpacity style={styles.approveButton} onPress={() => {setResponseText(""); setDecision({...item, _approve: true});}}><Text style={styles.approveText}>Approve</Text></TouchableOpacity>
//         </View>
//       </> : pending ? <Text style={styles.waiting}>Waiting for the tutor to decide. The class remains scheduled until then.</Text> : null}
//     </View>;
//   };

//   return <SafeAreaView style={styles.screen}>
//     <StatusBar barStyle="dark-content" backgroundColor="#F6F9F8"/>
//     <View style={styles.header}>
//       <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back} accessibilityRole="button"><Text style={styles.backText}>‹</Text></TouchableOpacity>
//       <View style={styles.headerText}><Text style={styles.title}>{role === "Tutor" ? "Student Leave" : "My Leave"}</Text><Text style={styles.subtitle}>{role === "Tutor" ? "Classes your students took leave from" : "Classes you took leave from"}</Text></View>
//       <TouchableOpacity onPress={() => load(true)} style={styles.refresh} accessibilityRole="button"><Text style={styles.refreshText}>↻</Text></TouchableOpacity>
//     </View>
//     <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
//       {FILTERS.map((value) => <TouchableOpacity key={value} onPress={() => setFilter(value)} style={[styles.filter, filter === value && styles.activeFilter]}><Text style={[styles.filterText, filter === value && styles.activeFilterText]}>{value}</Text></TouchableOpacity>)}
//     </ScrollView>
//     {loading ? <View style={styles.center}><ActivityIndicator size="large" color={TEAL}/><Text style={styles.muted}>Loading cancellation requests…</Text></View>
//       : error ? <View style={styles.center}><Text style={styles.errorTitle}>Could not load requests</Text><Text style={styles.errorText}>{error}</Text><TouchableOpacity style={styles.retry} onPress={() => load()}><Text style={styles.retryText}>Retry</Text></TouchableOpacity></View>
//       : <FlatList data={visible} keyExtractor={(item, index) => String(item.cancellationId ?? item.cancellation_id ?? index)} renderItem={renderItem} contentContainerStyle={visible.length ? styles.list : styles.emptyList} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={TEAL}/>} ListEmptyComponent={<View style={styles.center}><Text style={styles.emptyTitle}>{filter === "All" ? "No cancellation requests yet" : `No ${filter.toLowerCase()} requests`}</Text><Text style={styles.muted}>{filter === "All" ? "New requests will appear here." : "Try another status filter."}</Text></View>}/>}
//     <Modal visible={!!decision} transparent animationType="fade" onRequestClose={() => !saving && setDecision(null)}>
//       <View style={styles.modalBackdrop}><View style={styles.modal}>
//         <Text style={styles.modalTitle}>{decision?._approve ? "Approve cancellation?" : "Reject cancellation?"}</Text>
//         <Text style={styles.modalBody}>{decision?._approve ? "The class will be marked Cancelled." : "The class will remain scheduled."}</Text>
//         <TextInput value={responseText} onChangeText={setResponseText} maxLength={1000} multiline numberOfLines={3} placeholder="Response to student (optional)" placeholderTextColor="#8A9997" style={styles.input}/>
//         <View style={styles.modalActions}><TouchableOpacity disabled={saving} onPress={() => setDecision(null)} style={styles.cancelModal}><Text style={styles.cancelText}>Back</Text></TouchableOpacity><TouchableOpacity disabled={saving} onPress={() => submitDecision(!!decision?._approve)} style={styles.confirm}><Text style={styles.confirmText}>{saving ? "Saving…" : decision?._approve ? "Approve" : "Reject"}</Text></TouchableOpacity></View>
//       </View></View>
//     </Modal>
//   </SafeAreaView>;
// }

// function Detail({label, value}) { return <View style={styles.detail}><Text style={styles.detailLabel}>{label}</Text><Text style={styles.detailValue}>{value}</Text></View>; }

// const styles = StyleSheet.create({screen:{flex:1,backgroundColor:"#F6F9F8"},header:{flexDirection:"row",alignItems:"center",paddingHorizontal:16,paddingVertical:12,backgroundColor:"white",borderBottomColor:"#E7EFED",borderBottomWidth:1},back:{width:38,height:42,alignItems:"flex-start",justifyContent:"center"},backText:{fontSize:36,lineHeight:40,color:TEAL},headerText:{flex:1},title:{fontSize:20,fontWeight:"800",color:"#1C3835"},subtitle:{fontSize:12,color:"#73827F",marginTop:3},refresh:{width:38,height:40,alignItems:"center",justifyContent:"center"},refreshText:{fontSize:28,color:TEAL},filters:{paddingHorizontal:14,paddingVertical:12,gap:8},filter:{paddingHorizontal:15,paddingVertical:8,borderRadius:20,backgroundColor:"white",borderColor:"#E3EBE9",borderWidth:1},activeFilter:{backgroundColor:"#DDF2EE",borderColor:"#A9D8CF"},filterText:{fontSize:13,color:"#647370",fontWeight:"600"},activeFilterText:{color:TEAL,fontWeight:"800"},list:{paddingHorizontal:14,paddingBottom:24},emptyList:{flexGrow:1,padding:20},card:{backgroundColor:"white",borderRadius:16,padding:16,marginBottom:12,borderColor:"#E9EFED",borderWidth:1,elevation:1},cardTitleRow:{flexDirection:"row",alignItems:"flex-start",gap:8},course:{flex:1,fontWeight:"800",fontSize:17,color:"#213C38"},badge:{paddingHorizontal:10,paddingVertical:5,borderRadius:20},badgeText:{fontSize:12,fontWeight:"800"},details:{marginTop:8},detail:{flexDirection:"row",alignItems:"flex-start",paddingTop:8},detailLabel:{width:112,fontSize:12,color:"#7A8885",fontWeight:"600"},detailValue:{flex:1,color:"#30433F",fontSize:13,lineHeight:19},explanation:{color:"#74817E",fontSize:12,lineHeight:18,marginTop:14},actionRow:{flexDirection:"row",gap:10,marginTop:10},rejectButton:{flex:1,borderColor:"#D66A63",borderWidth:1,borderRadius:10,paddingVertical:11,alignItems:"center"},rejectText:{color:"#B13E38",fontWeight:"800"},approveButton:{flex:1,backgroundColor:TEAL,borderRadius:10,paddingVertical:12,alignItems:"center"},approveText:{color:"white",fontWeight:"800"},waiting:{paddingTop:12,color:"#72817E",fontSize:12,fontStyle:"italic",lineHeight:18},center:{flex:1,justifyContent:"center",alignItems:"center",padding:28},muted:{color:"#7A8885",marginTop:7,textAlign:"center"},errorTitle:{color:"#263E3A",fontSize:17,fontWeight:"800"},errorText:{color:"#7A8885",marginTop:8,textAlign:"center"},retry:{backgroundColor:TEAL,paddingHorizontal:22,paddingVertical:11,borderRadius:9,marginTop:16},retryText:{color:"white",fontWeight:"800"},emptyTitle:{fontSize:17,fontWeight:"800",color:"#344541"},modalBackdrop:{flex:1,backgroundColor:"rgba(12,28,25,0.48)",justifyContent:"center",padding:22},modal:{backgroundColor:"white",borderRadius:18,padding:20},modalTitle:{fontSize:19,fontWeight:"800",color:"#243B37"},modalBody:{color:"#71807D",marginTop:8,lineHeight:20},input:{minHeight:88,maxHeight:140,borderWidth:1,borderColor:"#DCE6E3",borderRadius:10,padding:12,textAlignVertical:"top",marginTop:16,color:"#233B37"},modalActions:{flexDirection:"row",justifyContent:"flex-end",gap:10,marginTop:16},cancelModal:{paddingHorizontal:16,paddingVertical:11},cancelText:{color:"#667572",fontWeight:"700"},confirm:{backgroundColor:TEAL,paddingHorizontal:18,paddingVertical:11,borderRadius:9},confirmText:{color:"white",fontWeight:"800"}});

// =========================================================
// AdminPaymentsScreen.js
// Admin payment management (mirrors the Flutter AdminPayments.dart
// and ASP.NET AdminPaymentsController).
//
//   GET /api/AdminPayments/overview
//   GET /api/AdminPayments/transactions   (from,to,status,search,page)
//   GET /api/AdminPayments/report          (file download)
//   POST /api/AdminPayments/transactions/{id}/confirm
//
// NOTE: Add this screen to AdminStack.js (see instructions):
//   1) import AdminPaymentsScreen from "../screens/Admin/AdminPaymentsScreen";
//   2) <Stack.Screen name="AdminPayments" component={AdminPaymentsScreen} />
// =========================================================

import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
  TextInput,
  Alert,
  StyleSheet,
} from "react-native";
import Icon from "react-native-vector-icons/Ionicons";
import colors from "../utils/colors";
import { download } from "../Assessment/academicApi";
import AppButton from "../../components/AppButton";
import {
  getAdminPaymentsOverview,
  getAdminTransactions,
  confirmAdminPayment,
  formatCurrency,
  responseMessage,
} from "../../services/paymentService";

const PRIMARY = colors.primary;
const DANGER = colors.danger;
const SUCCESS = colors.success;
const WARNING = "#E69A28";

const read = (item, keys) => {
  for (const k of keys) {
    if (item && Object.prototype.hasOwnProperty.call(item, k) && item[k] != null)
      return item[k];
  }
  return null;
};
const toDouble = (v) => {
  if (v == null) return 0;
  if (typeof v === "number") return v;
  return parseFloat(String(v).replace(/,/g, "").trim()) || 0;
};

const STATUSES = ["Processing", "Paid", "Failed", "Cancelled"];

const Stat = ({ label, value, color }) => (
  <View style={styles.statBox}>
    <Text style={[styles.statVal, { color: color || colors.text }]}>{value}</Text>
    <Text style={styles.statLabel}>{label}</Text>
  </View>
);

const statusColor = (s) => {
  switch (String(s || "").toLowerCase()) {
    case "paid":
      return SUCCESS;
    case "processing":
      return WARNING;
    case "failed":
    case "cancelled":
      return DANGER;
    default:
      return colors.muted;
  }
};

// =========================================================
const AdminPaymentsScreen = () => {
  const [tab, setTab] = useState("overview");

  return (
    <View style={styles.screen}>
      <View style={styles.tabBar}>
        {[
          ["overview", "Overview"],
          ["transactions", "Transactions"],
        ].map(([key, label]) => (
          <TouchableOpacity
            key={key}
            style={[styles.tab, tab === key && styles.tabActive]}
            onPress={() => setTab(key)}
          >
            <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>
              {label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      {tab === "overview" ? <OverviewTab /> : <TransactionsTab />}
    </View>
  );
};

// ---------- Overview --------------------------------------
const OverviewTab = () => {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setData(await getAdminPaymentsOverview());
    } catch (e) {
      setError(responseMessage(e, "Unable to load payments overview."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={PRIMARY} />
      </View>
    );
  }
  if (error) {
    return (
      <View style={styles.center}>
        <Icon name="cloud-offline-outline" size={56} color={DANGER} />
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={[styles.payBtn, { marginTop: 14 }]} onPress={load}>
          <Text style={{ color: "#fff", fontWeight: "600" }}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const tutors = Array.isArray(read(data, ["tutors", "Tutors"]))
    ? read(data, ["tutors", "Tutors"])
    : [];

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            load();
          }}
        />
      }
    >
      <View style={styles.statGrid}>
        <Stat
          label="Tutor earnings"
          value={formatCurrency(toDouble(read(data, ["totalTutorEarnings", "TotalTutorEarnings"])))}
          color={PRIMARY}
        />
        <Stat
          label="Pending to tutors"
          value={formatCurrency(toDouble(read(data, ["pendingTutorPayments", "PendingTutorPayments"])))}
          color={WARNING}
        />
        <Stat
          label={`Completed (${read(data, ["completedCount", "CompletedCount"]) || 0})`}
          value={formatCurrency(toDouble(read(data, ["completedAmount", "CompletedAmount"])))}
          color={SUCCESS}
        />
        <Stat
          label={`Awaiting check (${read(data, ["awaitingConfirmationCount", "AwaitingConfirmationCount"]) || 0})`}
          value={formatCurrency(toDouble(read(data, ["awaitingConfirmationAmount", "AwaitingConfirmationAmount"])))}
          color="#3B82F6"
        />
      </View>

      <Text style={styles.note}>
        The platform takes no commission. Students and parents pay tutors directly.
      </Text>

      <TouchableOpacity
        style={styles.reportBtn}
        onPress={() => download("AdminPayments/report", "platform-payments.pdf")}
      >
        <Icon name="download-outline" size={18} color="#fff" />
        <Text style={{ color: "#fff", marginLeft: 8, fontWeight: "600" }}>
          Download Platform Report
        </Text>
      </TouchableOpacity>

      <Text style={styles.sectionHead}>Per-tutor breakdown</Text>
      {tutors.length === 0 ? (
        <Text style={styles.note}>No tutor earnings yet.</Text>
      ) : (
        tutors.map((t) => (
          <View key={read(t, ["tutorId", "TutorId"])} style={styles.card}>
            <Text style={styles.cardTitle}>{read(t, ["name", "Name"]) || "Tutor"}</Text>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Earnings</Text>
              <Text style={styles.detailVal}>
                {formatCurrency(toDouble(read(t, ["totalEarnings", "TotalEarnings"])))}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Received</Text>
              <Text style={[styles.detailVal, { color: SUCCESS }]}>
                {formatCurrency(toDouble(read(t, ["received", "Received"])))}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Pending</Text>
              <Text style={[styles.detailVal, { color: WARNING }]}>
                {formatCurrency(toDouble(read(t, ["pending", "Pending"])))}
              </Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Completed classes</Text>
              <Text style={styles.detailVal}>
                {read(t, ["completedClasses", "CompletedClasses"]) || 0}
              </Text>
            </View>
          </View>
        ))
      )}
      <View style={{ height: 30 }} />
    </ScrollView>
  );
};

// ---------- Transactions ----------------------------------
const TransactionsTab = () => {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(null);
  const [confirming, setConfirming] = useState(null); // paymentId being confirmed
  const [ref, setRef] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    try {
      setError(null);
      const d = await getAdminTransactions({
        search: search.trim() || undefined,
        status: status || undefined,
        page: 1,
        pageSize: 30,
      });
      setItems(Array.isArray(read(d, ["items", "Items"])) ? read(d, ["items", "Items"]) : []);
    } catch (e) {
      setError(responseMessage(e, "Unable to load transactions."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search, status]);

  useEffect(() => {
    load();
  }, [load]);

  const openConfirm = (item) => {
    setConfirming(read(item, ["paymentId", "PaymentId"]));
    setRef("");
    setNote("");
  };

  const submitConfirm = async () => {
    if (ref.trim().length < 4) {
      Alert.alert("Reference required", "Enter 4-100 characters.");
      return;
    }
    try {
      await confirmAdminPayment(confirming, ref.trim(), note.trim());
      Alert.alert("Confirmed", "Payment marked as completed.");
      setConfirming(null);
      load();
    } catch (e) {
      Alert.alert("Failed", responseMessage(e, "Unable to confirm payment."));
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={PRIMARY} />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.filters}>
        <TextInput
          style={styles.search}
          placeholder="Search tutor or transaction ID"
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={load}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.statusRow}>
          <TouchableOpacity
            style={[styles.chip, !status && styles.chipActive]}
            onPress={() => setStatus(null)}
          >
            <Text style={[styles.chipText, !status && styles.chipTextActive]}>All</Text>
          </TouchableOpacity>
          {STATUSES.map((s) => (
            <TouchableOpacity
              key={s}
              style={[styles.chip, status === s && styles.chipActive]}
              onPress={() => setStatus(s)}
            >
              <Text style={[styles.chipText, status === s && styles.chipTextActive]}>{s}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {error ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />
          }
        >
          {items.length === 0 ? (
            <Text style={styles.note}>No transactions match these filters.</Text>
          ) : (
            items.map((t) => {
              const id = read(t, ["paymentId", "PaymentId"]);
              const st = read(t, ["status", "Status"]);
              return (
                <View key={id} style={styles.card}>
                  <View style={styles.payTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.payAmount}>
                        {formatCurrency(toDouble(read(t, ["amount", "Amount"])))}
                      </Text>
                      <Text style={styles.payMeta}>
                        {read(t, ["tutor", "Tutor"]) || read(t, ["tutorName", "TutorName"]) || ""}
                      </Text>
                      <Text style={styles.payMeta}>
                        TXN: {id}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.statusPill,
                        { backgroundColor: statusColor(st) + "22" },
                      ]}
                    >
                      <Text style={[styles.statusPillText, { color: statusColor(st) }]}>
                        {st}
                      </Text>
                    </View>
                  </View>

                  {String(st || "").toLowerCase() === "processing" ? (
                    <TouchableOpacity
                      style={[styles.payBtn, { marginTop: 10 }]}
                      onPress={() => openConfirm(t)}
                    >
                      <Text style={{ color: "#fff", fontWeight: "600" }}>
                        Mark as completed
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              );
            })
          )}
          <View style={{ height: 30 }} />
        </ScrollView>
      )}

      {/* Confirm dialog */}
      <Modal visible={confirming !== null} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Confirm payment</Text>
            <Text style={styles.modalSub}>
              Only continue if you verified the money reached the tutor. This cannot be undone.
            </Text>
            <Text style={styles.inputLabel}>Bank / wallet confirmation reference</Text>
            <TextInput
              style={styles.input}
              value={ref}
              onChangeText={setRef}
              placeholder="Reference (4-100 chars)"
            />
            <Text style={styles.inputLabel}>Note (optional)</Text>
            <TextInput
              style={[styles.input, styles.noteInput]}
              value={note}
              onChangeText={setNote}
              placeholder="Note"
              multiline
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalCancel]}
                onPress={() => setConfirming(null)}
              >
                <Text style={{ color: "#fff" }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalSubmit]}
                onPress={submitConfirm}
              >
                <Text style={{ color: "#fff" }}>Confirm</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

// =========================================================
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    backgroundColor: colors.background,
  },
  scroll: { padding: 14 },
  tabBar: {
    flexDirection: "row",
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  tab: { flex: 1, paddingVertical: 14, alignItems: "center" },
  tabActive: { borderBottomWidth: 3, borderColor: PRIMARY },
  tabText: { color: colors.muted, fontWeight: "600" },
  tabTextActive: { color: PRIMARY },
  statGrid: { flexDirection: "row", flexWrap: "wrap" },
  statBox: {
    width: "48%",
    margin: 4,
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 14,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    elevation: 2,
  },
  statVal: { fontSize: 18, fontWeight: "bold" },
  statLabel: { fontSize: 11, color: colors.muted, marginTop: 4 },
  note: { fontSize: 12, color: colors.muted, textAlign: "center", marginVertical: 10 },
  reportBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: PRIMARY,
    borderRadius: 10,
    paddingVertical: 12,
    marginVertical: 8,
  },
  sectionHead: { fontSize: 14, fontWeight: "700", color: colors.text, marginVertical: 10 },
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    elevation: 2,
  },
  cardTitle: { fontSize: 15, fontWeight: "bold", color: colors.text, marginBottom: 6 },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 3,
  },
  detailLabel: { fontSize: 13, color: colors.muted },
  detailVal: { fontSize: 13, fontWeight: "600", color: colors.text },
  errorText: { color: DANGER, marginTop: 10, textAlign: "center" },
  filters: { padding: 12, backgroundColor: "#fff", borderBottomWidth: 1, borderColor: colors.border },
  search: {
    backgroundColor: "#EEF1F0",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  statusRow: { flexDirection: "row", marginTop: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: colors.lightGray,
    marginRight: 8,
  },
  chipActive: { backgroundColor: PRIMARY },
  chipText: { color: colors.muted, fontWeight: "600", fontSize: 12 },
  chipTextActive: { color: "#fff" },
  payTop: { flexDirection: "row", justifyContent: "space-between" },
  payAmount: { fontSize: 17, fontWeight: "bold", color: colors.text },
  payMeta: { fontSize: 12, color: colors.muted, marginTop: 2 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  statusPillText: { fontSize: 12, fontWeight: "700" },
  payBtn: {
    backgroundColor: PRIMARY,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
  },
  modalTitle: { fontSize: 20, fontWeight: "bold", color: colors.text },
  modalSub: { color: colors.muted, marginBottom: 12 },
  inputLabel: { fontSize: 13, fontWeight: "600", color: colors.text, marginTop: 12 },
  input: {
    backgroundColor: "#EEF1F0",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    marginTop: 6,
  },
  noteInput: { height: 70, textAlignVertical: "top" },
  modalActions: { flexDirection: "row", marginTop: 16 },
  modalBtn: { flex: 1, paddingVertical: 13, borderRadius: 10, alignItems: "center" },
  modalCancel: { backgroundColor: "#9AA5A0", marginRight: 8 },
  modalSubmit: { backgroundColor: PRIMARY, marginLeft: 8 },
});

export default AdminPaymentsScreen;

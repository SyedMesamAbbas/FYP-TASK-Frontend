// =========================================================
// TutorPaymentScreen.js
// Tutor side of the Payment Flow. Combines three views:
//   1) Payments  - review & accept/reject student payments
//   2) Earnings  - read-only ledger (mirrors TutorEarningsDashboard)
//   3) Account   - add / update / deactivate payout account
//
// Backend (TutorController + EarningsController):
//   GET  /api/Tutor/payment-list
//   GET  /api/Tutor/payment-account
//   POST /api/Tutor/payment-account
//   PUT  /api/Tutor/payment-account/{id}
//   DELETE /api/Tutor/payment-account/{id}
//   PUT  /api/Tutor/payment-verify/{id}
//   PUT  /api/Tutor/payment-reject/{id}
//   GET  /api/Earnings/summary | /breakdown | /transactions
//
// TutorStack.js already registers this file as the
// "PaymentScreen" screen, so no navigation change is needed.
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
  Image,
  StyleSheet,
  TextInput as RNTextInput,
} from "react-native";
import Icon from "react-native-vector-icons/Ionicons";
import colors from "../utils/colors";
import ProtectedImage from "../../components/ProtectedImage";
import AppButton from "../../components/AppButton";
import {
  getTutorPayments,
  getTutorPaymentAccount,
  createTutorAccount,
  updateTutorAccount,
  deleteTutorAccount,
  verifyTutorPayment,
  rejectTutorPayment,
  getEarningsSummary,
  getEarningsTransactions,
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

const statusOf = (raw) => {
  const paymentStatus = String(
    read(raw, ["paymentStatus", "PaymentStatus"]) || ""
  ).toLowerCase();
  const tutorStatus = String(
    read(raw, ["tutorStatus", "TutorStatus"]) || ""
  ).toLowerCase();
  if (paymentStatus === "accepted" || tutorStatus === "received") return "accepted";
  if (paymentStatus === "rejected" || tutorStatus === "notreceived")
    return "rejected";
  return "pending";
};

const isPending = (raw) => statusOf(raw) === "pending";

const StatusBadge = ({ status }) => {
  let bg = "#FEF3E0";
  let fg = WARNING;
  let label = "Pending";
  if (status === "accepted") {
    bg = "#E6F4EA";
    fg = SUCCESS;
    label = "Accepted";
  } else if (status === "rejected") {
    bg = "#FCE8E6";
    fg = DANGER;
    label = "Rejected";
  }
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.badgeText, { color: fg }]}>{label}</Text>
    </View>
  );
};

// =========================================================
const TutorPaymentScreen = ({ route }) => {
  // An earnings notification opens the earnings tab.
  const [tab, setTab] = useState(route?.params?.tab || "payments");

  return (
    <View style={styles.screen}>
      <View style={styles.tabBar}>
        {[
          ["payments", "Payments"],
          ["earnings", "Earnings"],
          ["account", "Account"],
        ].map(([key, label]) => (
          <TouchableOpacity
            key={key}
            style={[styles.tab, tab === key && styles.tabActive]}
            onPress={() => setTab(key)}
          >
            <Text
              style={[styles.tabText, tab === key && styles.tabTextActive]}
            >
              {label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {tab === "payments" && <PaymentsTab />}
      {tab === "earnings" && <EarningsTab />}
      {tab === "account" && <AccountTab />}
    </View>
  );
};

// ---------- Payments tab ---------------------------------
const PaymentsTab = () => {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [list, setList] = useState([]);
  const [collected, setCollected] = useState(0);
  const [pendingClearance, setPendingClearance] = useState(0);
  const [showHistory, setShowHistory] = useState(false);
  const [reviewingId, setReviewingId] = useState(null);

  const [proofVisible, setProofVisible] = useState(false);
  const [proofPath, setProofPath] = useState("");

  const load = useCallback(async () => {
    try {
      setError(null);
      const data = await getTutorPayments();
      const pending = Array.isArray(read(data, ["payments", "Payments"]))
        ? read(data, ["payments", "Payments"])
        : [];
      const history = Array.isArray(read(data, ["history", "History"]))
        ? read(data, ["history", "History"])
        : [];
      setList([...pending, ...history]);
      setCollected(toDouble(read(data, ["totalCollected", "TotalCollected"])));
      setPendingClearance(
        toDouble(read(data, ["totalPendingAmount", "TotalPendingAmount"]))
      );
    } catch (e) {
      setError(responseMessage(e, "Unable to load payments."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = list.filter((p) => isPending(p) !== showHistory);

  const confirmAccept = (id) => {
    Alert.alert(
      "Accept Payment",
      "Have you verified the payment and its submitted proof?",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Accept", onPress: () => review(id, "accept") },
      ]
    );
  };

  const reject = (id) => {
    Alert.prompt(
      "Reject Payment",
      "Enter a rejection reason",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reject",
          onPress: (reason) => {
            if (!reason || !reason.trim()) {
              Alert.alert("Reason required", "Please enter a rejection reason.");
              return;
            }
            review(id, "reject", reason.trim());
          },
        },
      ],
      "plain-text"
    );
  };

  const review = async (id, action, reason) => {
    setReviewingId(id);
    try {
      if (action === "accept") await verifyTutorPayment(id);
      else await rejectTutorPayment(id, reason);
      Alert.alert(
        "Done",
        action === "accept"
          ? "Payment accepted."
          : "Payment rejected."
      );
      load();
    } catch (e) {
      Alert.alert("Failed", responseMessage(e, "Unable to review payment."));
    } finally {
      setReviewingId(null);
    }
  };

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

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />
      }
    >
      <View style={styles.earnRow}>
        <View style={styles.earnCard}>
          <Text style={styles.earnLabel}>Collected</Text>
          <Text style={[styles.earnVal, { color: SUCCESS }]}>
            {formatCurrency(collected)}
          </Text>
        </View>
        <View style={styles.earnCard}>
          <Text style={styles.earnLabel}>Pending Clearance</Text>
          <Text style={[styles.earnVal, { color: WARNING }]}>
            {formatCurrency(pendingClearance)}
          </Text>
        </View>
      </View>

      <TouchableOpacity
        style={styles.historyToggle}
        onPress={() => setShowHistory(!showHistory)}
      >
        <Text style={{ color: PRIMARY, fontWeight: "600" }}>
          {showHistory ? "Show pending payments" : "Show payment history"}
        </Text>
      </TouchableOpacity>

      {visible.length === 0 ? (
        <View style={styles.empty}>
          <Icon name="receipt-outline" size={50} color={colors.muted} />
          <Text style={styles.emptyText}>
            {showHistory ? "No payment history." : "No pending payments."}
          </Text>
        </View>
      ) : (
        visible.map((p) => {
          const id = read(p, ["paymentId", "PaymentId"]);
          const path = read(p, ["paymentProofPath", "PaymentProofPath"]);
          const st = statusOf(p);
          return (
            <View key={id} style={styles.payCard}>
              <View style={styles.payTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.payAmount}>
                    {formatCurrency(toDouble(read(p, ["amount", "Amount"])))}
                  </Text>
                  <Text style={styles.payMeta}>
                    {read(p, ["student", "Student"]) || read(p, ["studentName", "StudentName"]) || "Student"}
                  </Text>
                  <Text style={styles.payMeta}>
                    {read(p, ["course", "Course"]) || read(p, ["subject", "Subject"]) || ""}
                  </Text>
                  <Text style={styles.payMeta}>
                    Ref: {read(p, ["transactionReference", "TransactionReference"]) || "—"}
                  </Text>
                </View>
                <StatusBadge status={st} />
              </View>

              {path ? (
                <TouchableOpacity
                  style={styles.proofBtn}
                  onPress={() => {
                    setProofPath(path);
                    setProofVisible(true);
                  }}
                >
                  <Icon name="image-outline" size={16} color={PRIMARY} />
                  <Text style={{ color: PRIMARY, marginLeft: 6 }}>View proof</Text>
                </TouchableOpacity>
              ) : null}

              {st === "pending" ? (
                <View style={styles.rowActions}>
                  <TouchableOpacity
                    style={[styles.actBtn, styles.actAccept]}
                    disabled={reviewingId === id}
                    onPress={() => confirmAccept(id)}
                  >
                    <Text style={{ color: "#fff" }}>
                      {reviewingId === id ? "..." : "Accept"}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.actBtn, styles.actReject]}
                    disabled={reviewingId === id}
                    onPress={() => reject(id)}
                  >
                    <Text style={{ color: "#fff" }}>Reject</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          );
        })
      )}

      <Modal visible={proofVisible} transparent animationType="fade">
        <View style={styles.proofBackdrop}>
          <TouchableOpacity
            style={styles.proofClose}
            onPress={() => setProofVisible(false)}
          >
            <Icon name="close-circle" size={36} color="#fff" />
          </TouchableOpacity>
          <ProtectedImage path={proofPath} style={styles.proofImage} />
        </View>
      </Modal>
    </ScrollView>
  );
};

// ---------- Earnings tab ---------------------------------
const EarningsTab = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [summary, setSummary] = useState(null);
  const [txns, setTxns] = useState([]);
  const [showTxns, setShowTxns] = useState(false);

  const loadSummary = useCallback(async () => {
    try {
      setError(null);
      const d = await getEarningsSummary();
      setSummary(d);
      // subjects map for labelling transactions
    } catch (e) {
      setError(responseMessage(e, "Unable to load earnings."));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadTxns = async () => {
    try {
      const d = await getEarningsTransactions({ page: 1, pageSize: 30 });
      setTxns(Array.isArray(read(d, ["items", "Items"])) ? read(d, ["items", "Items"]) : []);
    } catch (e) {
      Alert.alert("Error", responseMessage(e, "Unable to load transactions."));
    }
  };

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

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
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={[styles.payBtn, { marginTop: 14 }]} onPress={loadSummary}>
          <Text style={{ color: "#fff", fontWeight: "600" }}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const stat = (label, value, color) => (
    <View style={styles.statBox}>
      <Text style={[styles.statVal, { color: color || colors.text }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.statGrid}>
        {stat("Total earnings", formatCurrency(toDouble(read(summary, ["totalEarnings", "TotalEarnings"]))), PRIMARY)}
        {stat("Received", formatCurrency(toDouble(read(summary, ["receivedPayments", "ReceivedPayments"]))), SUCCESS)}
        {stat("Pending", formatCurrency(toDouble(read(summary, ["pendingPayments", "PendingPayments"]))), WARNING)}
        {stat("This month", formatCurrency(toDouble(read(summary, ["thisMonthEarnings", "ThisMonthEarnings"]))), "#3B82F6")}
        {stat("Prev month", formatCurrency(toDouble(read(summary, ["previousMonthEarnings", "PreviousMonthEarnings"]))), "#6366F1")}
        {stat("Completed classes", String(read(summary, ["completedClasses", "CompletedClasses"]) || "0"), "#0EA5A4")}
      </View>

      <Text style={styles.sectionHead}>No platform commission — students pay you directly.</Text>

      <TouchableOpacity
        style={styles.historyToggle}
        onPress={() => {
          if (!showTxns) loadTxns();
          setShowTxns(!showTxns);
        }}
      >
        <Text style={{ color: PRIMARY, fontWeight: "600" }}>
          {showTxns ? "Hide transactions" : "View transactions"}
        </Text>
      </TouchableOpacity>

      {showTxns
        ? txns.map((t) => (
            <View key={read(t, ["paymentId", "PaymentId"])} style={styles.payCard}>
              <View style={styles.payTop}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.payAmount}>
                    {formatCurrency(toDouble(read(t, ["amount", "Amount"])))}
                  </Text>
                  <Text style={styles.payMeta}>
                    {read(t, ["student", "Student"]) || read(t, ["studentName", "StudentName"]) || ""}
                  </Text>
                  <Text style={styles.payMeta}>
                    Ref: {read(t, ["transactionReference", "TransactionReference"]) || "—"}
                  </Text>
                </View>
                <StatusBadge status={statusOf(t)} />
              </View>
            </View>
          ))
        : null}
      <View style={{ height: 30 }} />
    </ScrollView>
  );
};

// ---------- Account tab ----------------------------------
const AccountTab = () => {
  const [loading, setLoading] = useState(true);
  const [account, setAccount] = useState(null);
  const [bankName, setBankName] = useState("");
  const [holder, setHolder] = useState("");
  const [number, setNumber] = useState("");
  const [type, setType] = useState("Bank");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await getTutorPaymentAccount();
      const acc = read(d, ["account", "Account"]);
      if (acc) {
        setAccount(acc);
        setBankName(String(read(acc, ["bankName", "BankName"]) || ""));
        setHolder(String(read(acc, ["accountHolderName", "AccountHolderName"]) || ""));
        setNumber(String(read(acc, ["accountNumber", "AccountNumber"]) || ""));
        setType(String(read(acc, ["accountType", "AccountType"]) || "Bank"));
      } else {
        setAccount(null);
      }
    } catch (e) {
      // 404 = no account yet -> treat as none
      setAccount(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    if (!bankName.trim() || !holder.trim() || !number.trim()) {
      Alert.alert("Missing fields", "Please fill all account fields.");
      return;
    }
    setSaving(true);
    const body = {
      bankName: bankName.trim(),
      accountHolderName: holder.trim(),
      accountNumber: number.trim(),
      accountType: type,
    };
    try {
      if (account) {
        const id = read(account, ["accountId", "AccountId"]);
        await updateTutorAccount(id, body);
      } else {
        await createTutorAccount(body);
      }
      Alert.alert("Saved", "Payment account saved.");
      load();
    } catch (e) {
      Alert.alert("Failed", responseMessage(e, "Unable to save account."));
    } finally {
      setSaving(false);
    }
  };

  const deactivate = () => {
    Alert.alert(
      "Deactivate",
      "Are you sure you want to deactivate your payment account?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Deactivate",
          style: "destructive",
          onPress: async () => {
            const id = read(account, ["accountId", "AccountId"]);
            setDeleting(true);
            try {
              await deleteTutorAccount(id);
              Alert.alert("Done", "Payment account deactivated.");
              load();
            } catch (e) {
              Alert.alert("Failed", responseMessage(e, "Unable to deactivate."));
            } finally {
              setDeleting(false);
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={PRIMARY} />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <Text style={styles.sectionHead}>
        {account ? "Update Payment Account" : "Add Payment Account"}
      </Text>

      <Field label="Bank / Wallet Name" value={bankName} onChange={setBankName} />
      <Field label="Account Holder Name" value={holder} onChange={setHolder} />
      <Field
        label="Account Number"
        value={number}
        onChange={setNumber}
        keyboardType="numeric"
      />

      <Text style={styles.inputLabel}>Account Type</Text>
      <View style={styles.typeRow}>
        {["Bank", "MobileWallet"].map((t) => (
          <TouchableOpacity
            key={t}
            style={[styles.typeBtn, type === t && styles.typeActive]}
            onPress={() => setType(t)}
          >
            <Text
              style={[styles.typeText, type === t && styles.typeTextActive]}
            >
              {t === "MobileWallet" ? "Mobile Wallet" : "Bank"}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {saving ? (
        <ActivityIndicator style={{ marginVertical: 16 }} color={PRIMARY} />
      ) : (
        <AppButton
          title={account ? "Update Account" : "Save Account"}
          onPress={save}
        />
      )}

      {account ? (
        <TouchableOpacity
          style={styles.deactivateBtn}
          disabled={deleting}
          onPress={deactivate}
        >
          <Text style={{ color: "#fff", textAlign: "center", fontWeight: "600" }}>
            {deleting ? "Deactivating..." : "Deactivate Account"}
          </Text>
        </TouchableOpacity>
      ) : null}
      <View style={{ height: 30 }} />
    </ScrollView>
  );
};

const Field = ({ label, value, onChange, keyboardType = "default" }) => (
  <View>
    <Text style={styles.inputLabel}>{label}</Text>
    <RNTextInput
      style={styles.input}
      value={value}
      onChangeText={onChange}
      keyboardType={keyboardType}
      placeholder={label}
    />
  </View>
);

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
  earnRow: { flexDirection: "row" },
  earnCard: {
    flex: 1,
    margin: 4,
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 14,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    elevation: 2,
  },
  earnLabel: { fontSize: 12, color: colors.muted },
  earnVal: { fontSize: 18, fontWeight: "bold" },
  historyToggle: { paddingVertical: 12, alignItems: "center" },
  payCard: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    elevation: 2,
  },
  payTop: { flexDirection: "row", justifyContent: "space-between" },
  payAmount: { fontSize: 17, fontWeight: "bold", color: colors.text },
  payMeta: { fontSize: 12, color: colors.muted, marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  badgeText: { fontSize: 11, fontWeight: "700" },
  proofBtn: { flexDirection: "row", alignItems: "center", marginTop: 10 },
  rowActions: { flexDirection: "row", marginTop: 12 },
  actBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: "center",
    marginHorizontal: 4,
  },
  actAccept: { backgroundColor: SUCCESS },
  actReject: { backgroundColor: DANGER },
  empty: { alignItems: "center", marginTop: 50 },
  emptyText: { marginTop: 10, color: colors.muted },
  errorText: { color: DANGER, marginTop: 10, textAlign: "center" },
  payBtn: {
    backgroundColor: PRIMARY,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  sectionHead: {
    fontSize: 12,
    color: colors.muted,
    marginVertical: 10,
    textAlign: "center",
  },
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
  inputLabel: { fontSize: 13, fontWeight: "600", color: colors.text, marginTop: 12 },
  input: {
    backgroundColor: "#EEF1F0",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    marginTop: 6,
  },
  typeRow: { flexDirection: "row", marginTop: 6 },
  typeBtn: {
    flex: 1,
    marginRight: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  typeActive: { borderColor: PRIMARY, backgroundColor: colors.lightGreen },
  typeText: { color: colors.muted, fontWeight: "600" },
  typeTextActive: { color: PRIMARY },
  deactivateBtn: {
    marginTop: 16,
    backgroundColor: DANGER,
    paddingVertical: 13,
    borderRadius: 8,
  },
  proofBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.9)",
    justifyContent: "center",
    alignItems: "center",
  },
  proofImage: { width: "90%", height: "70%" },
  proofClose: { position: "absolute", top: 40, right: 20 },
});

export default TutorPaymentScreen;







































// import React, { useEffect, useState, useCallback, useMemo } from "react";
// import {
//   View,
//   Text,
//   StyleSheet,
//   SafeAreaView,
//   FlatList,
//   TouchableOpacity,
//   ActivityIndicator,
//   RefreshControl,
//   Alert,
//   Image,
//   StatusBar,
//   Modal,
//   TextInput,
//   ScrollView,
// } from "react-native";

// import AsyncStorage from "@react-native-async-storage/async-storage";
// import axios from "axios";
// import Icon from "react-native-vector-icons/MaterialCommunityIcons";
// import colors from "../utils/colors";
// import { BASE_URL } from "../../config/api";

// // =========================================================
// // PAYMENT SCREEN (TUTOR)
// //
// // - Manage own bank account details (add / edit / delete)
// // - Pending payment verification list
// // - Payment screenshot preview
// // - Accept payment / Reject payment with reason
// // - Reviewed payment history
// //
// // Endpoints:
// //   GET    /Tutor/payment-account
// //   POST   /Tutor/payment-account
// //   PUT    /Tutor/payment-account/{id}
// //   DELETE /Tutor/payment-account/{id}
// //   GET    /Tutor/payment-list
// //   PUT    /Tutor/payment-verify/{paymentId}
// //   PUT    /Tutor/payment-reject/{paymentId}
// // =========================================================

// // Origin of the API (BASE_URL minus "/api") for static files
// // such as /PaymentProofs/xxx.png
// const API_ORIGIN = BASE_URL.replace(/\/api\/?$/, "");

// const fileUrl = (path) => {
//   if (!path) return null;
//   if (/^https?:\/\//i.test(path)) return path;
//   return `${API_ORIGIN}${path.startsWith("/") ? "" : "/"}${path}`;
// };

// export default function TutorPaymentScreen({ navigation }) {
//   // =========================================================
//   // PAYMENT STATES
//   // =========================================================

//   const [payments, setPayments] = useState([]); // pending verification
//   const [history, setHistory] = useState([]); // accepted / rejected
//   const [totalCollected, setTotalCollected] = useState(0);
//   const [totalPendingAmount, setTotalPendingAmount] = useState(0);

//   const [tab, setTab] = useState("pending");

//   const [loading, setLoading] = useState(true);
//   const [refreshing, setRefreshing] = useState(false);

//   // paymentId currently being accepted / rejected
//   const [actionLoading, setActionLoading] = useState(null);

//   // =========================================================
//   // BANK ACCOUNT STATES
//   // =========================================================

//   const [account, setAccount] = useState(null);

//   const [accountModalVisible, setAccountModalVisible] = useState(false);
//   const [accountEditing, setAccountEditing] = useState(false);
//   const [accountSaving, setAccountSaving] = useState(false);

//   const [accountForm, setAccountForm] = useState({
//     bankName: "",
//     accountHolderName: "",
//     accountNumber: "",
//     accountType: "Bank",
//   });

//   // =========================================================
//   // SCREENSHOT PREVIEW STATES
//   // =========================================================

//   const [previewVisible, setPreviewVisible] = useState(false);
//   const [previewUrl, setPreviewUrl] = useState(null);
//   const [previewLoading, setPreviewLoading] = useState(true);
//   const [previewError, setPreviewError] = useState(false);

//   // =========================================================
//   // REJECT STATES
//   // =========================================================

//   const [rejectVisible, setRejectVisible] = useState(false);
//   const [rejectTarget, setRejectTarget] = useState(null);
//   const [rejectReason, setRejectReason] = useState("");
//   const [rejectSaving, setRejectSaving] = useState(false);

//   // =========================================================
//   // GET TOKEN
//   // =========================================================

//   const getToken = async () => {
//     const token = await AsyncStorage.getItem("token");
//     return token;
//   };

//   // =========================================================
//   // LOAD PAYMENT LIST + BANK ACCOUNT
//   // =========================================================

//   const loadData = async (showLoader = true) => {
//     try {
//       if (showLoader) setLoading(true);

//       const token = await getToken();
//       if (!token) {
//         Alert.alert("Error", "Login token not found.");
//         return;
//       }

//       const headers = { Authorization: `Bearer ${token}` };

//       const [paymentRes, accountRes] = await Promise.all([
//         axios.get(`${BASE_URL}/Tutor/payment-list`, { headers }),
//         axios
//           .get(`${BASE_URL}/Tutor/payment-account`, { headers })
//           .catch(() => ({ data: { account: null } })),
//       ]);

//       setPayments(paymentRes.data?.payments || []);
//       setHistory(paymentRes.data?.history || []);
//       setTotalCollected(Number(paymentRes.data?.totalCollected || 0));
//       setTotalPendingAmount(
//         Number(
//           paymentRes.data?.totalPendingAmount ||
//             (paymentRes.data?.payments || []).reduce(
//               (sum, p) => sum + (Number(p.amount) || 0),
//               0
//             )
//         )
//       );
//       setAccount(accountRes.data?.account || null);
//     } catch (error) {
//       console.log(
//         "Payment List Error:",
//         error.response?.data || error.message
//       );
//       Alert.alert(
//         "Error",
//         error.response?.data?.message ||
//           "Unable to load payments."
//       );
//     } finally {
//       setLoading(false);
//       setRefreshing(false);
//     }
//   };

//   useEffect(() => {
//     loadData();
//   }, []);

//   const onRefresh = useCallback(() => {
//     setRefreshing(true);
//     loadData(false);
//   }, []);

//   // =========================================================
//   // BANK ACCOUNT: ADD / EDIT / DELETE
//   // =========================================================

//   const openAddAccount = () => {
//     setAccountEditing(false);
//     setAccountForm({
//       bankName: "",
//       accountHolderName: "",
//       accountNumber: "",
//       accountType: "Bank",
//     });
//     setAccountModalVisible(true);
//   };

//   const openEditAccount = () => {
//     if (!account) return;
//     setAccountEditing(true);
//     setAccountForm({
//       bankName: account.bankName || "",
//       accountHolderName: account.accountHolderName || "",
//       accountNumber: account.accountNumber || "",
//       accountType: account.accountType || "Bank",
//     });
//     setAccountModalVisible(true);
//   };

//   const saveAccount = async () => {
//     const bankName = accountForm.bankName.trim();
//     const accountHolderName = accountForm.accountHolderName.trim();
//     const accountNumber = accountForm.accountNumber.trim();

//     if (!bankName) {
//       Alert.alert("Required", "Please enter the bank name.");
//       return;
//     }
//     if (!accountHolderName) {
//       Alert.alert("Required", "Please enter the account holder name.");
//       return;
//     }
//     if (!accountNumber) {
//       Alert.alert("Required", "Please enter the account number.");
//       return;
//     }
//     if (accountNumber.length > 50) {
//       Alert.alert("Invalid", "Account number cannot exceed 50 characters.");
//       return;
//     }

//     try {
//       setAccountSaving(true);

//       const token = await getToken();
//       if (!token) {
//         Alert.alert("Error", "Login token not found.");
//         return;
//       }

//       const headers = {
//         Authorization: `Bearer ${token}`,
//         "Content-Type": "application/json",
//       };

//       const body = {
//         bankName,
//         accountHolderName,
//         accountNumber,
//         accountType: accountForm.accountType || "Bank",
//       };

//       if (accountEditing && account?.accountId) {
//         await axios.put(
//           `${BASE_URL}/Tutor/payment-account/${account.accountId}`,
//           body,
//           { headers }
//         );
//       } else {
//         await axios.post(`${BASE_URL}/Tutor/payment-account`, body, {
//           headers,
//         });
//       }

//       Alert.alert(
//         "Success",
//         accountEditing
//           ? "Bank account details updated successfully."
//           : "Bank account details saved successfully."
//       );

//       setAccountModalVisible(false);
//       await loadData(false);
//     } catch (error) {
//       console.log(
//         "Save Account Error:",
//         error.response?.data || error.message
//       );
//       Alert.alert(
//         "Error",
//         error.response?.data?.message ||
//           "Unable to save bank account details."
//       );
//     } finally {
//       setAccountSaving(false);
//     }
//   };

//   const deleteAccount = () => {
//     if (!account) return;

//     Alert.alert(
//       "Delete Bank Account",
//       "Are you sure you want to delete your saved bank account details?",
//       [
//         { text: "Cancel", style: "cancel" },
//         {
//           text: "Delete",
//           style: "destructive",
//           onPress: async () => {
//             try {
//               const token = await getToken();
//               if (!token) {
//                 Alert.alert("Error", "Login token not found.");
//                 return;
//               }

//               await axios.delete(
//                 `${BASE_URL}/Tutor/payment-account/${account.accountId}`,
//                 { headers: { Authorization: `Bearer ${token}` } }
//               );

//               Alert.alert("Success", "Bank account details deleted.");
//               await loadData(false);
//             } catch (error) {
//               console.log(
//                 "Delete Account Error:",
//                 error.response?.data || error.message
//               );
//               Alert.alert(
//                 "Error",
//                 error.response?.data?.message ||
//                   "Unable to delete bank account details."
//               );
//             }
//           },
//         },
//       ]
//     );
//   };

//   // =========================================================
//   // SCREENSHOT PREVIEW
//   // =========================================================

//   const openPreview = (path) => {
//     const url = fileUrl(path);
//     if (!url) {
//       Alert.alert("No Screenshot", "No payment screenshot was uploaded.");
//       return;
//     }
//     setPreviewUrl(url);
//     setPreviewLoading(true);
//     setPreviewError(false);
//     setPreviewVisible(true);
//   };

//   // =========================================================
//   // ACCEPT PAYMENT
//   // =========================================================

//   const acceptPayment = (payment) => {
//     Alert.alert(
//       "Accept Payment",
//       `Accept Rs. ${Number(payment.amount || 0).toLocaleString()} from ${
//         payment.student || "student"
//       } for ${payment.course || "course"}?\n\nThis will mark the payment as received and update the outstanding balance.`,
//       [
//         { text: "Cancel", style: "cancel" },
//         {
//           text: "Accept",
//           onPress: async () => {
//             try {
//               setActionLoading(payment.paymentId);

//               const token = await getToken();
//               if (!token) {
//                 Alert.alert("Error", "Login token not found.");
//                 return;
//               }

//               const res = await axios.put(
//                 `${BASE_URL}/Tutor/payment-verify/${payment.paymentId}`,
//                 {},
//                 { headers: { Authorization: `Bearer ${token}` } }
//               );

//               Alert.alert(
//                 "Success",
//                 res.data?.message || "Payment accepted."
//               );

//               await loadData(false);
//             } catch (error) {
//               console.log(
//                 "Accept Payment Error:",
//                 error.response?.data || error.message
//               );
//               Alert.alert(
//                 "Error",
//                 error.response?.data?.message ||
//                   "Unable to accept payment."
//               );
//             } finally {
//               setActionLoading(null);
//             }
//           },
//         },
//       ]
//     );
//   };

//   // =========================================================
//   // REJECT PAYMENT (reason required)
//   // =========================================================

//   const openReject = (payment) => {
//     setRejectTarget(payment);
//     setRejectReason("");
//     setRejectVisible(true);
//   };

//   const confirmReject = async () => {
//     const reason = rejectReason.trim();

//     if (!reason) {
//       Alert.alert("Reason Required", "Please enter a rejection reason.");
//       return;
//     }
//     if (reason.length > 500) {
//       Alert.alert(
//         "Invalid",
//         "Rejection reason cannot exceed 500 characters."
//       );
//       return;
//     }
//     if (!rejectTarget) return;

//     try {
//       setRejectSaving(true);

//       const token = await getToken();
//       if (!token) {
//         Alert.alert("Error", "Login token not found.");
//         return;
//       }

//       const res = await axios.put(
//         `${BASE_URL}/Tutor/payment-reject/${rejectTarget.paymentId}`,
//         { reason },
//         { headers: { Authorization: `Bearer ${token}` } }
//       );

//       Alert.alert("Success", res.data?.message || "Payment rejected.");

//       setRejectVisible(false);
//       setRejectTarget(null);
//       setRejectReason("");

//       await loadData(false);
//     } catch (error) {
//       console.log(
//         "Reject Payment Error:",
//         error.response?.data || error.message
//       );
//       Alert.alert(
//         "Error",
//         error.response?.data?.message || "Unable to reject payment."
//       );
//     } finally {
//       setRejectSaving(false);
//     }
//   };

//   // =========================================================
//   // SUMMARY METRICS
//   // =========================================================

//   const metrics = useMemo(
//     () => ({
//       totalCollected,
//       totalPending: totalPendingAmount,
//       pendingCount: payments.length,
//       historyCount: history.length,
//     }),
//     [totalCollected, totalPendingAmount, payments, history]
//   );

//   // =========================================================
//   // SMALL COMPONENTS
//   // =========================================================

//   const InfoRow = ({ icon, iconColor, label, value }) => (
//     <View style={styles.infoRow}>
//       <View style={[styles.iconWrap, { backgroundColor: `${iconColor}15` }]}>
//         <Icon name={icon} size={16} color={iconColor} />
//       </View>
//       <Text style={styles.infoLabel}>{label}</Text>
//       <Text style={styles.infoValue} numberOfLines={1}>
//         {value || "-"}
//       </Text>
//     </View>
//   );

//   const StatusPill = ({ text, positive, warning }) => {
//     const bg = warning ? "#FEF3C7" : positive ? "#ECFDF5" : "#FEF2F2";
//     const border = warning ? "#FDE68A" : positive ? "#A7F3D0" : "#FCA5A5";
//     const dot = warning ? "#F59E0B" : positive ? "#10B981" : "#EF4444";
//     const fg = warning ? "#B45309" : positive ? "#047857" : "#B91C1C";

//     return (
//       <View style={[styles.pill, { backgroundColor: bg, borderColor: border }]}>
//         <View style={[styles.pillDot, { backgroundColor: dot }]} />
//         <Text style={[styles.pillText, { color: fg }]}>{text || "Pending"}</Text>
//       </View>
//     );
//   };

//   // Payment verification status -> pill text + color
//   const verificationStatus = (item) => {
//     const status = item.paymentStatus || "Pending";
//     if (status === "Accepted" || item.tutorStatus === "Received")
//       return { text: "Accepted", positive: true, warning: false };
//     if (status === "Rejected" || item.tutorStatus === "NotReceived")
//       return { text: "Rejected", positive: false, warning: false };
//     return { text: "Pending Verification", positive: false, warning: true };
//   };

//   // =========================================================
//   // BANK ACCOUNT CARD
//   // =========================================================

//   const renderAccountCard = () => (
//     <View style={styles.accountCard}>
//       <View style={styles.accountHeader}>
//         <View style={styles.accountHeaderLeft}>
//           <View style={styles.accountIconCircle}>
//             <Icon name="bank" size={18} color="#FFFFFF" />
//           </View>
//           <View>
//             <Text style={styles.accountTitle}>My Payment Account</Text>
//             <Text style={styles.accountSubtitle}>
//               Students transfer the course fee here
//             </Text>
//           </View>
//         </View>

//         {account && (
//           <View style={styles.accountActions}>
//             <TouchableOpacity
//               style={styles.iconButton}
//               activeOpacity={0.7}
//               onPress={openEditAccount}
//             >
//               <Icon name="pencil" size={16} color={colors.primary || "#4F46E5"} />
//             </TouchableOpacity>

//             <TouchableOpacity
//               style={[styles.iconButton, styles.iconButtonDanger]}
//               activeOpacity={0.7}
//               onPress={deleteAccount}
//             >
//               <Icon name="trash-can-outline" size={16} color="#EF4444" />
//             </TouchableOpacity>
//           </View>
//         )}
//       </View>

//       {account ? (
//         <View style={styles.accountDetails}>
//           <InfoRow
//             icon="bank-outline"
//             iconColor="#3B82F6"
//             label="Bank"
//             value={account.bankName}
//           />
//           <InfoRow
//             icon="account-outline"
//             iconColor="#8B5CF6"
//             label="Account Holder"
//             value={account.accountHolderName}
//           />
//           <InfoRow
//             icon="card-account-number-outline"
//             iconColor="#F59E0B"
//             label="Account No."
//             value={account.accountNumber}
//           />
//           <InfoRow
//             icon="wallet-outline"
//             iconColor="#10B981"
//             label="Type"
//             value={account.accountType || "Bank"}
//           />
//         </View>
//       ) : (
//         <TouchableOpacity
//           style={styles.addAccountButton}
//           activeOpacity={0.8}
//           onPress={openAddAccount}
//         >
//           <Icon name="plus-circle-outline" size={18} color="#FFFFFF" />
//           <Text style={styles.addAccountButtonText}>Add Bank Account Details</Text>
//         </TouchableOpacity>
//       )}
//     </View>
//   );

//   // =========================================================
//   // PAYMENT CARD
//   // =========================================================

//   const renderItem = ({ item, showActions }) => {
//     const status = verificationStatus(item);
//     const proofUrl = fileUrl(item.paymentProofPath);
//     const isBusy = actionLoading === item.paymentId;

//     return (
//       <View style={styles.card}>
//         {/* STUDENT + AMOUNT */}
//         <View style={styles.cardHeader}>
//           <View style={styles.studentBlock}>
//             <View style={styles.avatarCircle}>
//               <Icon name="account" size={22} color="#FFFFFF" />
//             </View>

//             <View style={styles.studentTextGroup}>
//               <Text style={styles.studentName}>
//                 {item.student || "Unknown Student"}
//               </Text>
//               <Text style={styles.courseName}>
//                 {item.course || "Unknown Course"}
//               </Text>
//             </View>
//           </View>

//           <View style={styles.amountContainer}>
//             <Text style={styles.amountLabel}>AMOUNT</Text>
//             <Text style={styles.amountText}>
//               Rs. {Number(item.amount || 0).toLocaleString()}
//             </Text>
//           </View>
//         </View>

//         <View style={styles.divider} />

//         {/* PAYMENT INFORMATION */}
//         <View style={styles.metaContainer}>
//           <InfoRow
//             icon="credit-card-outline"
//             iconColor="#F59E0B"
//             label="Payment Type"
//             value={item.paymentType}
//           />

//           <InfoRow
//             icon="calendar-month-outline"
//             iconColor="#3B82F6"
//             label="Submitted On"
//             value={
//               item.paymentDate
//                 ? new Date(item.paymentDate).toLocaleDateString(undefined, {
//                     year: "numeric",
//                     month: "short",
//                     day: "numeric",
//                   })
//                 : "-"
//             }
//           />

//           {item.transactionReference ? (
//             <InfoRow
//               icon="swap-horizontal"
//               iconColor="#64748B"
//               label="Transaction Ref"
//               value={item.transactionReference}
//             />
//           ) : null}

//           {item.paidToBankName ? (
//             <InfoRow
//               icon="bank-transfer-out"
//               iconColor="#10B981"
//               label="Paid To"
//               value={`${item.paidToBankName} • ${item.paidToAccountNumber || ""}`}
//             />
//           ) : null}
//         </View>

//         {/* SCREENSHOT */}
//         {proofUrl ? (
//           <TouchableOpacity
//             style={styles.screenshotRow}
//             activeOpacity={0.8}
//             onPress={() => openPreview(item.paymentProofPath)}
//           >
//             <Image
//               source={{ uri: proofUrl }}
//               style={styles.screenshotThumb}
//               resizeMode="cover"
//             />
//             <View style={styles.screenshotInfo}>
//               <Text style={styles.screenshotTitle}>Payment Screenshot</Text>
//               <Text style={styles.screenshotSubtitle}>Tap to view full proof</Text>
//             </View>
//             <Icon name="eye-outline" size={20} color={colors.primary || "#4F46E5"} />
//           </TouchableOpacity>
//         ) : (
//           <View style={[styles.screenshotRow, styles.screenshotRowMissing]}>
//             <Icon name="image-off-outline" size={20} color="#94A3B8" />
//             <Text style={styles.screenshotMissingText}>
//               No screenshot uploaded
//             </Text>
//           </View>
//         )}

//         {/* STATUS */}
//         <View style={styles.statusSection}>
//           <View style={styles.statusBlock}>
//             <Text style={styles.statusLabel}>Verification Status</Text>
//             <StatusPill
//               text={status.text}
//               positive={status.positive}
//               warning={status.warning}
//             />
//           </View>

//           <View style={styles.statusBlock}>
//             <Text style={styles.statusLabel}>Parent/Student</Text>
//             <StatusPill
//               text={item.parentStatus || "Sent"}
//               positive={item.parentStatus === "Paid"}
//             />
//           </View>
//         </View>

//         {/* REJECTION REASON (history) */}
//         {item.paymentStatus === "Rejected" && item.rejectionReason ? (
//           <View style={styles.rejectionBox}>
//             <Icon name="alert-circle-outline" size={16} color="#EF4444" />
//             <Text style={styles.rejectionText}>{item.rejectionReason}</Text>
//           </View>
//         ) : null}

//         {/* REVIEWED INFO (history) */}
//         {!showActions && item.reviewedAt ? (
//           <Text style={styles.reviewedText}>
//             Reviewed on{" "}
//             {new Date(item.reviewedAt).toLocaleDateString(undefined, {
//               year: "numeric",
//               month: "short",
//               day: "numeric",
//             })}
//           </Text>
//         ) : null}

//         {/* ACTION BUTTONS (pending only) */}
//         {showActions ? (
//           <View style={styles.buttonRow}>
//             <TouchableOpacity
//               activeOpacity={0.8}
//               disabled={isBusy}
//               style={[styles.button, styles.receivedButton, isBusy && styles.buttonDisabled]}
//               onPress={() => acceptPayment(item)}
//             >
//               {isBusy ? (
//                 <ActivityIndicator size="small" color="#FFFFFF" />
//               ) : (
//                 <Icon name="check-circle" size={18} color="#FFFFFF" />
//               )}
//               <Text style={styles.receivedButtonText}>Accept Payment</Text>
//             </TouchableOpacity>

//             <TouchableOpacity
//               activeOpacity={0.8}
//               disabled={isBusy}
//               style={[styles.button, styles.notReceivedButton, isBusy && styles.buttonDisabled]}
//               onPress={() => openReject(item)}
//             >
//               <Icon name="close-circle-outline" size={18} color="#EF4444" />
//               <Text style={styles.notReceivedButtonText}>Reject</Text>
//             </TouchableOpacity>
//           </View>
//         ) : null}
//       </View>
//     );
//   };

//   // =========================================================
//   // LOADING SCREEN
//   // =========================================================

//   if (loading) {
//     return (
//       <SafeAreaView style={styles.loadingContainer}>
//         <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
//         <ActivityIndicator size="large" color={colors.primary || "#4F46E5"} />
//         <Text style={styles.loadingText}>Fetching payment history...</Text>
//       </SafeAreaView>
//     );
//   }

//   const activeData = tab === "pending" ? payments : history;

//   // =========================================================
//   // MAIN SCREEN
//   // =========================================================

//   return (
//     <SafeAreaView style={styles.container}>
//       <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

//       {/* TOP HEADER */}
//       <View style={styles.topHeader}>
//         <TouchableOpacity
//           style={styles.backButton}
//           onPress={() => navigation.goBack()}
//           hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
//         >
//           <Icon name="arrow-left" size={22} color="#1E293B" />
//         </TouchableOpacity>

//         <View style={styles.headerCenter}>
//           <Image
//             source={require("../../../assets/images/logo.png")}
//             style={styles.logoImage}
//           />
//           <Text style={styles.logoText}>House of Tutor</Text>
//         </View>

//         <View style={styles.headerSpacer} />
//       </View>

//       <FlatList
//         data={activeData}
//         keyExtractor={(item) => item.paymentId.toString()}
//         renderItem={({ item }) => renderItem({ item, showActions: tab === "pending" })}
//         contentContainerStyle={
//           activeData.length === 0 ? styles.flexGrow : styles.listContent
//         }
//         showsVerticalScrollIndicator={false}
//         refreshControl={
//           <RefreshControl
//             refreshing={refreshing}
//             onRefresh={onRefresh}
//             tintColor={colors.primary || "#4F46E5"}
//           />
//         }
//         ListHeaderComponent={
//           <View style={styles.headerContainer}>
//             {/* TITLE */}
//             <View style={styles.titleRow}>
//               <Text style={styles.screenTitle}>Payment Overview</Text>
//               <Text style={styles.recordCount}>
//                 {activeData.length} {activeData.length === 1 ? "Record" : "Records"}
//               </Text>
//             </View>

//             {/* FINANCIAL SUMMARY */}
//             <View style={styles.summaryCard}>
//               <View style={styles.summaryItem}>
//                 <Text style={styles.summaryLabel}>Total Collected</Text>
//                 <Text style={[styles.summaryValue, { color: "#10B981" }]}>
//                   Rs. {Number(metrics.totalCollected).toLocaleString()}
//                 </Text>
//               </View>

//               <View style={styles.summaryDivider} />

//               <View style={styles.summaryItem}>
//                 <Text style={styles.summaryLabel}>Pending Clearance</Text>
//                 <Text style={[styles.summaryValue, { color: "#F59E0B" }]}>
//                   Rs. {Number(metrics.totalPending).toLocaleString()}
//                 </Text>
//               </View>
//             </View>

//             {/* BANK ACCOUNT */}
//             {renderAccountCard()}

//             {/* TABS */}
//             <View style={styles.tabRow}>
//               <TouchableOpacity
//                 style={[styles.tabButton, tab === "pending" && styles.tabButtonActive]}
//                 activeOpacity={0.8}
//                 onPress={() => setTab("pending")}
//               >
//                 <Text
//                   style={[
//                     styles.tabText,
//                     tab === "pending" && styles.tabTextActive,
//                   ]}
//                 >
//                   Pending ({payments.length})
//                 </Text>
//               </TouchableOpacity>

//               <TouchableOpacity
//                 style={[styles.tabButton, tab === "history" && styles.tabButtonActive]}
//                 activeOpacity={0.8}
//                 onPress={() => setTab("history")}
//               >
//                 <Text
//                   style={[
//                     styles.tabText,
//                     tab === "history" && styles.tabTextActive,
//                   ]}
//                 >
//                   History ({history.length})
//                 </Text>
//               </TouchableOpacity>
//             </View>
//           </View>
//         }
//         ListEmptyComponent={
//           <View style={styles.emptyContainer}>
//             <View style={styles.emptyIconCircle}>
//               <Icon
//                 name={tab === "pending" ? "cash-multiple" : "history"}
//                 size={36}
//                 color="#94A3B8"
//               />
//             </View>

//             <Text style={styles.emptyTitle}>
//               {tab === "pending"
//                 ? "No Pending Payment Records Found"
//                 : "No Payment History Yet"}
//             </Text>

//             <Text style={styles.emptySubtitle}>
//               {tab === "pending"
//                 ? "There are currently no payments waiting for your action."
//                 : "Accepted and rejected payments will appear here."}
//             </Text>
//           </View>
//         }
//       />

//       {/* ===================================================
//           BANK ACCOUNT MODAL (add / edit)
//       =================================================== */}
//       <Modal
//         visible={accountModalVisible}
//         animationType="fade"
//         transparent
//         onRequestClose={() => {
//           if (!accountSaving) setAccountModalVisible(false);
//         }}
//       >
//         <View style={styles.modalBg}>
//           <View style={styles.modalSheet}>
//             <ScrollView showsVerticalScrollIndicator={false}>
//               <Text style={styles.modalHeaderTitle}>
//                 {accountEditing ? "Edit Bank Account" : "Add Bank Account"}
//               </Text>
//               <Text style={styles.modalSubtitle}>
//                 Students will transfer the course fee to this account
//               </Text>

//               <Text style={styles.inputTitle}>Bank Name</Text>
//               <TextInput
//                 style={styles.modalInput}
//                 value={accountForm.bankName}
//                 editable={!accountSaving}
//                 maxLength={100}
//                 placeholder="e.g. HBL, Meezan Bank"
//                 placeholderTextColor="#94A3B8"
//                 onChangeText={(v) =>
//                   setAccountForm((f) => ({ ...f, bankName: v }))
//                 }
//               />

//               <Text style={styles.inputTitle}>Account Holder Name</Text>
//               <TextInput
//                 style={styles.modalInput}
//                 value={accountForm.accountHolderName}
//                 editable={!accountSaving}
//                 maxLength={150}
//                 placeholder="Full name on account"
//                 placeholderTextColor="#94A3B8"
//                 onChangeText={(v) =>
//                   setAccountForm((f) => ({ ...f, accountHolderName: v }))
//                 }
//               />

//               <Text style={styles.inputTitle}>Account Number / IBAN</Text>
//               <TextInput
//                 style={styles.modalInput}
//                 value={accountForm.accountNumber}
//                 editable={!accountSaving}
//                 maxLength={50}
//                 autoCapitalize="characters"
//                 placeholder="Account number"
//                 placeholderTextColor="#94A3B8"
//                 onChangeText={(v) =>
//                   setAccountForm((f) => ({ ...f, accountNumber: v }))
//                 }
//               />

//               <Text style={styles.inputTitle}>Account Type</Text>
//               <View style={styles.typeRow}>
//                 {["Bank", "MobileWallet"].map((type) => (
//                   <TouchableOpacity
//                     key={type}
//                     style={[
//                       styles.typeChip,
//                       accountForm.accountType === type && styles.typeChipActive,
//                     ]}
//                     activeOpacity={0.8}
//                     disabled={accountSaving}
//                     onPress={() =>
//                       setAccountForm((f) => ({ ...f, accountType: type }))
//                     }
//                   >
//                     <Text
//                       style={[
//                         styles.typeChipText,
//                         accountForm.accountType === type &&
//                           styles.typeChipTextActive,
//                       ]}
//                     >
//                       {type === "Bank" ? "Bank Account" : "Mobile Wallet"}
//                     </Text>
//                   </TouchableOpacity>
//                 ))}
//               </View>

//               <View style={styles.modalActions}>
//                 <TouchableOpacity
//                   style={styles.cancelBtn}
//                   activeOpacity={0.8}
//                   disabled={accountSaving}
//                   onPress={() => setAccountModalVisible(false)}
//                 >
//                   <Text style={styles.cancelBtnText}>Cancel</Text>
//                 </TouchableOpacity>

//                 <TouchableOpacity
//                   style={styles.submitBtn}
//                   activeOpacity={0.8}
//                   disabled={accountSaving}
//                   onPress={saveAccount}
//                 >
//                   {accountSaving ? (
//                     <ActivityIndicator color="#FFFFFF" size="small" />
//                   ) : (
//                     <Text style={styles.submitBtnText}>
//                       {accountEditing ? "Update" : "Save"}
//                     </Text>
//                   )}
//                 </TouchableOpacity>
//               </View>
//             </ScrollView>
//           </View>
//         </View>
//       </Modal>

//       {/* ===================================================
//           REJECT MODAL (reason required)
//       =================================================== */}
//       <Modal
//         visible={rejectVisible}
//         animationType="fade"
//         transparent
//         onRequestClose={() => {
//           if (!rejectSaving) setRejectVisible(false);
//         }}
//       >
//         <View style={styles.modalBg}>
//           <View style={styles.modalSheet}>
//             <Text style={styles.modalHeaderTitle}>Reject Payment</Text>

//             {rejectTarget ? (
//               <View style={styles.rejectSummary}>
//                 <Text style={styles.rejectSummaryStudent}>
//                   {rejectTarget.student || "Student"} •{" "}
//                   {rejectTarget.course || "Course"}
//                 </Text>
//                 <Text style={styles.rejectSummaryAmount}>
//                   Rs. {Number(rejectTarget.amount || 0).toLocaleString()}
//                 </Text>
//               </View>
//             ) : null}

//             <Text style={styles.inputTitle}>Rejection Reason *</Text>
//             <TextInput
//               style={[styles.modalInput, styles.textArea]}
//               value={rejectReason}
//               editable={!rejectSaving}
//               multiline
//               numberOfLines={4}
//               maxLength={500}
//               placeholder="e.g. Amount does not match the transaction screenshot"
//               placeholderTextColor="#94A3B8"
//               onChangeText={setRejectReason}
//             />

//             <Text style={styles.reasonHint}>
//               The student/parent will be notified and can submit corrected
//               payment proof.
//             </Text>

//             <View style={styles.modalActions}>
//               <TouchableOpacity
//                 style={styles.cancelBtn}
//                 activeOpacity={0.8}
//                 disabled={rejectSaving}
//                 onPress={() => setRejectVisible(false)}
//               >
//                 <Text style={styles.cancelBtnText}>Cancel</Text>
//               </TouchableOpacity>

//               <TouchableOpacity
//                 style={[styles.submitBtn, styles.rejectBtn]}
//                 activeOpacity={0.8}
//                 disabled={rejectSaving}
//                 onPress={confirmReject}
//               >
//                 {rejectSaving ? (
//                   <ActivityIndicator color="#FFFFFF" size="small" />
//                 ) : (
//                   <Text style={styles.submitBtnText}>Reject Payment</Text>
//                 )}
//               </TouchableOpacity>
//             </View>
//           </View>
//         </View>
//       </Modal>

//       {/* ===================================================
//           SCREENSHOT PREVIEW MODAL
//       =================================================== */}
//       <Modal
//         visible={previewVisible}
//         animationType="fade"
//         transparent
//         onRequestClose={() => setPreviewVisible(false)}
//       >
//         <View style={styles.previewBg}>
//           <View style={styles.previewHeader}>
//             <Text style={styles.previewTitle}>Payment Screenshot</Text>
//             <TouchableOpacity
//               style={styles.previewClose}
//               activeOpacity={0.7}
//               onPress={() => setPreviewVisible(false)}
//             >
//               <Icon name="close" size={22} color="#1E293B" />
//             </TouchableOpacity>
//           </View>

//           <View style={styles.previewImageWrap}>
//             {previewLoading && !previewError ? (
//               <ActivityIndicator
//                 size="large"
//                 color={colors.primary || "#4F46E5"}
//               />
//             ) : null}

//             {previewUrl ? (
//               <Image
//                 source={{ uri: previewUrl }}
//                 style={styles.previewImage}
//                 resizeMode="contain"
//                 onLoad={() => setPreviewLoading(false)}
//                 onError={() => {
//                   setPreviewLoading(false);
//                   setPreviewError(true);
//                 }}
//               />
//             ) : null}

//             {previewError ? (
//               <View style={styles.previewErrorWrap}>
//                 <Icon name="image-off-outline" size={48} color="#94A3B8" />
//                 <Text style={styles.previewErrorText}>
//                   Screenshot could not be loaded.
//                 </Text>
//               </View>
//             ) : null}
//           </View>
//         </View>
//       </Modal>
//     </SafeAreaView>
//   );
// }

// // =============================================================
// // STYLES
// // =============================================================

// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     backgroundColor: "#F8FAFC",
//   },

//   loadingContainer: {
//     flex: 1,
//     justifyContent: "center",
//     alignItems: "center",
//     backgroundColor: "#F8FAFC",
//   },

//   loadingText: {
//     marginTop: 12,
//     fontSize: 14,
//     color: "#64748B",
//     fontWeight: "500",
//   },

//   // ===========================================================
//   // TOP HEADER
//   // ===========================================================

//   topHeader: {
//     height: 56,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     paddingHorizontal: 16,
//     backgroundColor: "#FFFFFF",
//     borderBottomWidth: 1,
//     borderBottomColor: "#F1F5F9",
//   },

//   backButton: {
//     width: 36,
//     height: 36,
//     borderRadius: 18,
//     alignItems: "center",
//     justifyContent: "center",
//     backgroundColor: "#F8FAFC",
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//   },

//   headerCenter: {
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   logoImage: {
//     width: 26,
//     height: 26,
//     resizeMode: "contain",
//     marginRight: 8,
//   },

//   logoText: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: colors.primary || "#4F46E5",
//     letterSpacing: -0.2,
//   },

//   headerSpacer: {
//     width: 36,
//   },

//   // ===========================================================
//   // LIST HEADER
//   // ===========================================================

//   headerContainer: {
//     paddingHorizontal: 16,
//     paddingTop: 16,
//     paddingBottom: 8,
//   },

//   titleRow: {
//     flexDirection: "row",
//     alignItems: "baseline",
//     justifyContent: "space-between",
//     marginBottom: 12,
//   },

//   screenTitle: {
//     fontSize: 22,
//     fontWeight: "800",
//     color: "#0F172A",
//     letterSpacing: -0.3,
//   },

//   recordCount: {
//     fontSize: 13,
//     fontWeight: "600",
//     color: "#64748B",
//   },

//   // ===========================================================
//   // SUMMARY CARD
//   // ===========================================================

//   summaryCard: {
//     flexDirection: "row",
//     backgroundColor: "#FFFFFF",
//     borderRadius: 14,
//     padding: 14,
//     marginBottom: 12,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     shadowColor: "#0F172A",
//     shadowOffset: { width: 0, height: 2 },
//     shadowOpacity: 0.03,
//     shadowRadius: 6,
//     elevation: 1,
//   },

//   summaryItem: {
//     flex: 1,
//     alignItems: "center",
//   },

//   summaryLabel: {
//     fontSize: 11,
//     fontWeight: "600",
//     color: "#64748B",
//     textTransform: "uppercase",
//     letterSpacing: 0.4,
//     marginBottom: 4,
//   },

//   summaryValue: {
//     fontSize: 16,
//     fontWeight: "800",
//   },

//   summaryDivider: {
//     width: 1,
//     backgroundColor: "#E2E8F0",
//     marginVertical: 2,
//   },

//   // ===========================================================
//   // BANK ACCOUNT CARD
//   // ===========================================================

//   accountCard: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 14,
//     padding: 14,
//     marginBottom: 12,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     shadowColor: "#0F172A",
//     shadowOffset: { width: 0, height: 2 },
//     shadowOpacity: 0.03,
//     shadowRadius: 6,
//     elevation: 1,
//   },

//   accountHeader: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     marginBottom: 4,
//   },

//   accountHeaderLeft: {
//     flexDirection: "row",
//     alignItems: "center",
//     flex: 1,
//     marginRight: 8,
//   },

//   accountIconCircle: {
//     width: 36,
//     height: 36,
//     borderRadius: 10,
//     backgroundColor: colors.primary || "#4F46E5",
//     alignItems: "center",
//     justifyContent: "center",
//     marginRight: 10,
//   },

//   accountTitle: {
//     fontSize: 14,
//     fontWeight: "700",
//     color: "#0F172A",
//   },

//   accountSubtitle: {
//     fontSize: 11,
//     color: "#64748B",
//     marginTop: 1,
//   },

//   accountActions: {
//     flexDirection: "row",
//     gap: 8,
//   },

//   iconButton: {
//     width: 32,
//     height: 32,
//     borderRadius: 8,
//     alignItems: "center",
//     justifyContent: "center",
//     backgroundColor: "#F1F5F9",
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//   },

//   iconButtonDanger: {
//     backgroundColor: "#FEF2F2",
//     borderColor: "#FECACA",
//   },

//   accountDetails: {
//     marginTop: 10,
//     gap: 8,
//     backgroundColor: "#F8FAFC",
//     padding: 10,
//     borderRadius: 10,
//   },

//   addAccountButton: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     gap: 8,
//     marginTop: 12,
//     backgroundColor: colors.primary || "#4F46E5",
//     paddingVertical: 12,
//     borderRadius: 10,
//   },

//   addAccountButtonText: {
//     color: "#FFFFFF",
//     fontWeight: "700",
//     fontSize: 13,
//   },

//   // ===========================================================
//   // TABS
//   // ===========================================================

//   tabRow: {
//     flexDirection: "row",
//     backgroundColor: "#F1F5F9",
//     borderRadius: 12,
//     padding: 4,
//     marginBottom: 8,
//   },

//   tabButton: {
//     flex: 1,
//     paddingVertical: 9,
//     borderRadius: 9,
//     alignItems: "center",
//   },

//   tabButtonActive: {
//     backgroundColor: "#FFFFFF",
//     shadowColor: "#0F172A",
//     shadowOffset: { width: 0, height: 1 },
//     shadowOpacity: 0.06,
//     shadowRadius: 3,
//     elevation: 1,
//   },

//   tabText: {
//     fontSize: 13,
//     fontWeight: "600",
//     color: "#64748B",
//   },

//   tabTextActive: {
//     color: "#0F172A",
//     fontWeight: "700",
//   },

//   // ===========================================================
//   // FLAT LIST
//   // ===========================================================

//   listContent: {
//     paddingBottom: 24,
//   },

//   flexGrow: {
//     flexGrow: 1,
//   },

//   // ===========================================================
//   // PAYMENT CARD
//   // ===========================================================

//   card: {
//     backgroundColor: "#FFFFFF",
//     marginHorizontal: 16,
//     marginVertical: 6,
//     padding: 16,
//     borderRadius: 16,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     shadowColor: "#0F172A",
//     shadowOffset: { width: 0, height: 3 },
//     shadowOpacity: 0.04,
//     shadowRadius: 8,
//     elevation: 2,
//   },

//   cardHeader: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//   },

//   studentBlock: {
//     flexDirection: "row",
//     alignItems: "center",
//     flex: 1,
//     marginRight: 10,
//   },

//   avatarCircle: {
//     width: 42,
//     height: 42,
//     borderRadius: 21,
//     backgroundColor: colors.primary || "#4F46E5",
//     alignItems: "center",
//     justifyContent: "center",
//     marginRight: 12,
//   },

//   studentTextGroup: {
//     flex: 1,
//   },

//   studentName: {
//     fontSize: 15,
//     fontWeight: "700",
//     color: "#0F172A",
//   },

//   courseName: {
//     fontSize: 13,
//     color: "#64748B",
//     marginTop: 2,
//     fontWeight: "500",
//   },

//   // ===========================================================
//   // AMOUNT
//   // ===========================================================

//   amountContainer: {
//     alignItems: "flex-end",
//   },

//   amountLabel: {
//     fontSize: 10,
//     fontWeight: "700",
//     color: "#94A3B8",
//     letterSpacing: 0.5,
//   },

//   amountText: {
//     fontSize: 16,
//     fontWeight: "800",
//     color: "#10B981",
//     marginTop: 2,
//   },

//   divider: {
//     height: 1,
//     backgroundColor: "#F1F5F9",
//     marginVertical: 14,
//   },

//   // ===========================================================
//   // META INFORMATION
//   // ===========================================================

//   metaContainer: {
//     gap: 8,
//     backgroundColor: "#F8FAFC",
//     padding: 10,
//     borderRadius: 10,
//     marginBottom: 12,
//   },

//   infoRow: {
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   iconWrap: {
//     width: 26,
//     height: 26,
//     borderRadius: 7,
//     alignItems: "center",
//     justifyContent: "center",
//     marginRight: 10,
//   },

//   infoLabel: {
//     fontSize: 12,
//     fontWeight: "500",
//     color: "#64748B",
//     width: 110,
//   },

//   infoValue: {
//     fontSize: 13,
//     fontWeight: "600",
//     color: "#1E293B",
//     flex: 1,
//     textAlign: "right",
//   },

//   // ===========================================================
//   // SCREENSHOT
//   // ===========================================================

//   screenshotRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#F8FAFC",
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     borderRadius: 10,
//     padding: 8,
//     marginBottom: 14,
//     gap: 10,
//   },

//   screenshotRowMissing: {
//     justifyContent: "center",
//     borderStyle: "dashed",
//   },

//   screenshotThumb: {
//     width: 46,
//     height: 46,
//     borderRadius: 8,
//     backgroundColor: "#E2E8F0",
//   },

//   screenshotInfo: {
//     flex: 1,
//   },

//   screenshotTitle: {
//     fontSize: 13,
//     fontWeight: "600",
//     color: "#1E293B",
//   },

//   screenshotSubtitle: {
//     fontSize: 11,
//     color: "#64748B",
//     marginTop: 1,
//   },

//   screenshotMissingText: {
//     fontSize: 12,
//     color: "#94A3B8",
//     fontWeight: "500",
//   },

//   // ===========================================================
//   // STATUS
//   // ===========================================================

//   statusSection: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     marginBottom: 14,
//     gap: 12,
//   },

//   statusBlock: {
//     flex: 1,
//   },

//   statusLabel: {
//     fontSize: 11,
//     fontWeight: "600",
//     color: "#64748B",
//     marginBottom: 6,
//     textTransform: "uppercase",
//     letterSpacing: 0.3,
//   },

//   pill: {
//     flexDirection: "row",
//     alignItems: "center",
//     alignSelf: "flex-start",
//     paddingVertical: 4,
//     paddingHorizontal: 10,
//     borderRadius: 20,
//     borderWidth: 1,
//   },

//   pillDot: {
//     width: 6,
//     height: 6,
//     borderRadius: 3,
//     marginRight: 6,
//   },

//   pillText: {
//     fontSize: 12,
//     fontWeight: "700",
//   },

//   rejectionBox: {
//     flexDirection: "row",
//     alignItems: "flex-start",
//     gap: 8,
//     backgroundColor: "#FEF2F2",
//     borderWidth: 1,
//     borderColor: "#FECACA",
//     borderRadius: 10,
//     padding: 10,
//     marginBottom: 12,
//   },

//   rejectionText: {
//     flex: 1,
//     fontSize: 12,
//     color: "#B91C1C",
//     lineHeight: 17,
//   },

//   reviewedText: {
//     fontSize: 11,
//     color: "#94A3B8",
//     marginBottom: 10,
//     textAlign: "right",
//   },

//   // ===========================================================
//   // BUTTONS
//   // ===========================================================

//   buttonRow: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     gap: 10,
//   },

//   button: {
//     flex: 1,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     paddingVertical: 10,
//     borderRadius: 10,
//     gap: 6,
//   },

//   buttonDisabled: {
//     opacity: 0.6,
//   },

//   receivedButton: {
//     backgroundColor: "#10B981",
//     shadowColor: "#10B981",
//     shadowOffset: { width: 0, height: 2 },
//     shadowOpacity: 0.15,
//     shadowRadius: 4,
//     elevation: 2,
//   },

//   notReceivedButton: {
//     backgroundColor: "#FFFFFF",
//     borderWidth: 1,
//     borderColor: "#FECACA",
//   },

//   receivedButtonText: {
//     color: "#FFFFFF",
//     fontWeight: "700",
//     fontSize: 13,
//   },

//   notReceivedButtonText: {
//     color: "#EF4444",
//     fontWeight: "700",
//     fontSize: 13,
//   },

//   // ===========================================================
//   // EMPTY STATE
//   // ===========================================================

//   emptyContainer: {
//     flex: 1,
//     alignItems: "center",
//     justifyContent: "center",
//     paddingHorizontal: 32,
//     paddingVertical: 60,
//   },

//   emptyIconCircle: {
//     width: 72,
//     height: 72,
//     borderRadius: 36,
//     backgroundColor: "#F1F5F9",
//     alignItems: "center",
//     justifyContent: "center",
//     marginBottom: 16,
//   },

//   emptyTitle: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: "#1E293B",
//     marginBottom: 6,
//     textAlign: "center",
//   },

//   emptySubtitle: {
//     fontSize: 13,
//     color: "#64748B",
//     textAlign: "center",
//     lineHeight: 18,
//   },

//   // ===========================================================
//   // MODALS
//   // ===========================================================

//   modalBg: {
//     flex: 1,
//     backgroundColor: "rgba(15, 23, 42, 0.6)",
//     justifyContent: "flex-end",
//   },

//   modalSheet: {
//     backgroundColor: "#FFFFFF",
//     borderTopLeftRadius: 24,
//     borderTopRightRadius: 24,
//     padding: 24,
//     maxHeight: "88%",
//   },

//   modalHeaderTitle: {
//     fontSize: 18,
//     fontWeight: "700",
//     color: "#0F172A",
//     textAlign: "center",
//   },

//   modalSubtitle: {
//     fontSize: 12,
//     color: "#64748B",
//     textAlign: "center",
//     marginTop: 4,
//     marginBottom: 16,
//   },

//   inputTitle: {
//     fontSize: 12,
//     fontWeight: "600",
//     color: "#475569",
//     marginBottom: 6,
//     marginTop: 8,
//   },

//   modalInput: {
//     backgroundColor: "#F8FAFC",
//     borderWidth: 1,
//     borderColor: "#CBD5E1",
//     borderRadius: 12,
//     paddingHorizontal: 16,
//     height: 48,
//     fontSize: 15,
//     fontWeight: "600",
//     color: "#0F172A",
//     marginBottom: 8,
//   },

//   textArea: {
//     height: 110,
//     textAlignVertical: "top",
//     paddingTop: 12,
//     fontWeight: "400",
//   },

//   reasonHint: {
//     fontSize: 11,
//     color: "#94A3B8",
//     lineHeight: 16,
//     marginBottom: 14,
//   },

//   typeRow: {
//     flexDirection: "row",
//     gap: 10,
//     marginBottom: 16,
//   },

//   typeChip: {
//     flex: 1,
//     paddingVertical: 10,
//     borderRadius: 10,
//     borderWidth: 1,
//     borderColor: "#CBD5E1",
//     backgroundColor: "#F8FAFC",
//     alignItems: "center",
//   },

//   typeChipActive: {
//     backgroundColor: "#EEF2FF",
//     borderColor: colors.primary || "#4F46E5",
//   },

//   typeChipText: {
//     fontSize: 13,
//     fontWeight: "600",
//     color: "#64748B",
//   },

//   typeChipTextActive: {
//     color: colors.primary || "#4F46E5",
//   },

//   modalActions: {
//     flexDirection: "row",
//     gap: 12,
//     marginTop: 8,
//   },

//   cancelBtn: {
//     flex: 1,
//     paddingVertical: 12,
//     borderRadius: 12,
//     backgroundColor: "#F1F5F9",
//     alignItems: "center",
//   },

//   cancelBtnText: {
//     color: "#475569",
//     fontWeight: "600",
//     fontSize: 14,
//   },

//   submitBtn: {
//     flex: 1,
//     paddingVertical: 12,
//     borderRadius: 12,
//     backgroundColor: "#16A34A",
//     alignItems: "center",
//   },

//   rejectBtn: {
//     backgroundColor: "#EF4444",
//   },

//   submitBtnText: {
//     color: "#FFFFFF",
//     fontWeight: "600",
//     fontSize: 14,
//   },

//   rejectSummary: {
//     backgroundColor: "#F8FAFC",
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     borderRadius: 12,
//     padding: 12,
//     alignItems: "center",
//     marginVertical: 14,
//   },

//   rejectSummaryStudent: {
//     fontSize: 13,
//     color: "#475569",
//     fontWeight: "600",
//   },

//   rejectSummaryAmount: {
//     fontSize: 20,
//     fontWeight: "800",
//     color: "#0F172A",
//     marginTop: 4,
//   },

//   // ===========================================================
//   // SCREENSHOT PREVIEW
//   // ===========================================================

//   previewBg: {
//     flex: 1,
//     backgroundColor: "rgba(2, 6, 23, 0.92)",
//   },

//   previewHeader: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     paddingHorizontal: 16,
//     paddingTop: 50,
//     paddingBottom: 12,
//   },

//   previewTitle: {
//     color: "#FFFFFF",
//     fontSize: 16,
//     fontWeight: "700",
//   },

//   previewClose: {
//     width: 36,
//     height: 36,
//     borderRadius: 18,
//     backgroundColor: "rgba(255,255,255,0.12)",
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   previewImageWrap: {
//     flex: 1,
//     alignItems: "center",
//     justifyContent: "center",
//     paddingHorizontal: 12,
//   },

//   previewImage: {
//     width: "100%",
//     height: "100%",
//   },

//   previewErrorWrap: {
//     alignItems: "center",
//     gap: 12,
//   },

//   previewErrorText: {
//     color: "#94A3B8",
//     fontSize: 14,
//   },
// });

















































// // import React, { useEffect, useState, useCallback, useMemo } from "react";
// // import {
// //   View,
// //   Text,
// //   StyleSheet,
// //   SafeAreaView,
// //   FlatList,
// //   TouchableOpacity,
// //   ActivityIndicator,
// //   RefreshControl,
// //   Alert,
// //   Image,
// //   StatusBar,
// // } from "react-native";

// // import AsyncStorage from "@react-native-async-storage/async-storage";
// // import axios from "axios";
// // import Icon from "react-native-vector-icons/MaterialCommunityIcons";
// // import colors from "../utils/colors";
// // import { BASE_URL } from "../../config/api";

// // export default function TutorPaymentScreen({ navigation }) {
// //   // =========================================================
// //   // STATES
// //   // =========================================================

// //   // Payment records returned by backend
// //   const [payments, setPayments] = useState([]);

// //   // Total collected returned separately by backend
// //   const [totalCollected, setTotalCollected] = useState(0);

// //   const [loading, setLoading] = useState(true);
// //   const [refreshing, setRefreshing] = useState(false);


// //   // =========================================================
// //   // LOAD PAYMENTS WHEN SCREEN OPENS
// //   // =========================================================

// //   useEffect(() => {
// //     loadPayments();
// //   }, []);


// //   // =========================================================
// //   // LOAD PAYMENT LIST
// //   // =========================================================

// //   const loadPayments = async () => {
// //     try {
// //       const token = await AsyncStorage.getItem("token");

// //       if (!token) {
// //         Alert.alert("Error", "Login token not found.");
// //         return;
// //       }

// //       const res = await axios.get(
// //         `${BASE_URL}/Tutor/payment-list`,
// //         {
// //           headers: {
// //             Authorization: `Bearer ${token}`,
// //           },
// //         }
// //       );


// //       // =====================================================
// //       // BACKEND RESPONSE
// //       //
// //       // {
// //       //   payments: [...],
// //       //   totalCollected: 15000
// //       // }
// //       // =====================================================

// //       console.log("Payment API Response:", res.data);


// //       // =====================================================
// //       // SET PAYMENT LIST
// //       //
// //       // Backend already removes Received payments.
// //       // =====================================================

// //       setPayments(res.data?.payments || []);


// //       // =====================================================
// //       // SET TOTAL COLLECTED
// //       //
// //       // This value comes directly from backend.
// //       // Do NOT calculate it from payments.
// //       // =====================================================

// //       setTotalCollected(
// //         Number(res.data?.totalCollected || 0)
// //       );

// //     } catch (error) {
// //       console.log(
// //         "Payment List Error:",
// //         error.response?.data || error.message
// //       );

// //       Alert.alert(
// //         "Error",
// //         error.response?.data?.message ||
// //           "Unable to load payments."
// //       );
// //     } finally {
// //       setLoading(false);
// //       setRefreshing(false);
// //     }
// //   };


// //   // =========================================================
// //   // REFRESH
// //   // =========================================================

// //   const onRefresh = useCallback(() => {
// //     setRefreshing(true);
// //     loadPayments();
// //   }, []);


// //   // =========================================================
// //   // UPDATE PAYMENT STATUS
// //   // =========================================================

// //   const updateStatus = async (paymentId, status) => {
// //     try {
// //       const token = await AsyncStorage.getItem("token");

// //       if (!token) {
// //         Alert.alert("Error", "Login token not found.");
// //         return;
// //       }

// //       await axios.put(
// //         `${BASE_URL}/Tutor/payment-status`,
// //         {
// //           paymentId: paymentId,
// //           status: status,
// //         },
// //         {
// //           headers: {
// //             Authorization: `Bearer ${token}`,
// //           },
// //         }
// //       );

// //       Alert.alert(
// //         "Success",
// //         "Payment status updated."
// //       );

// //       // Reload list and total collected
// //       loadPayments();

// //     } catch (error) {
// //       console.log(
// //         "Update Payment Error:",
// //         error.response?.data || error.message
// //       );

// //       Alert.alert(
// //         "Error",
// //         error.response?.data?.message ||
// //           "Unable to update payment."
// //       );
// //     }
// //   };


// //   // =========================================================
// //   // SUMMARY METRICS
// //   // =========================================================
// //   //
// //   // IMPORTANT:
// //   //
// //   // totalCollected comes from backend.
// //   //
// //   // payments only contains payments where:
// //   //
// //   // TutorStatus != "Received"
// //   //
// //   // Therefore we should NOT calculate totalReceived
// //   // from payments.
// //   // =========================================================

// //   const metrics = useMemo(() => {
// //     let totalPending = 0;

// //     payments.forEach((p) => {
// //       const amount = Number(p.amount) || 0;

// //       totalPending += amount;
// //     });

// //     return {
// //       totalCollected: totalCollected,
// //       totalPending: totalPending,
// //       totalCount: payments.length,
// //     };
// //   }, [payments, totalCollected]);


// //   // =========================================================
// //   // INFO ROW COMPONENT
// //   // =========================================================

// //   const InfoRow = ({
// //     icon,
// //     iconColor,
// //     label,
// //     value,
// //   }) => (
// //     <View style={styles.infoRow}>

// //       <View
// //         style={[
// //           styles.iconWrap,
// //           {
// //             backgroundColor: `${iconColor}15`,
// //           },
// //         ]}
// //       >
// //         <Icon
// //           name={icon}
// //           size={16}
// //           color={iconColor}
// //         />
// //       </View>

// //       <Text style={styles.infoLabel}>
// //         {label}
// //       </Text>

// //       <Text
// //         style={styles.infoValue}
// //         numberOfLines={1}
// //       >
// //         {value || "-"}
// //       </Text>

// //     </View>
// //   );


// //   // =========================================================
// //   // STATUS PILL COMPONENT
// //   // =========================================================

// //   const StatusPill = ({
// //     text,
// //     positive,
// //   }) => (
// //     <View
// //       style={[
// //         styles.pill,
// //         {
// //           backgroundColor: positive
// //             ? "#ECFDF5"
// //             : "#FEF2F2",

// //           borderColor: positive
// //             ? "#A7F3D0"
// //             : "#FCA5A5",
// //         },
// //       ]}
// //     >

// //       <View
// //         style={[
// //           styles.pillDot,
// //           {
// //             backgroundColor: positive
// //               ? "#10B981"
// //               : "#EF4444",
// //           },
// //         ]}
// //       />

// //       <Text
// //         style={[
// //           styles.pillText,
// //           {
// //             color: positive
// //               ? "#047857"
// //               : "#B91C1C",
// //           },
// //         ]}
// //       >
// //         {text || "Pending"}
// //       </Text>

// //     </View>
// //   );


// //   // =========================================================
// //   // RENDER PAYMENT CARD
// //   // =========================================================

// //   const renderItem = ({ item }) => (
// //     <View style={styles.card}>

// //       {/* ===================================================
// //           STUDENT + AMOUNT
// //       =================================================== */}

// //       <View style={styles.cardHeader}>

// //         <View style={styles.studentBlock}>

// //           <View style={styles.avatarCircle}>
// //             <Icon
// //               name="account"
// //               size={22}
// //               color="#FFFFFF"
// //             />
// //           </View>

// //           <View style={styles.studentTextGroup}>

// //             <Text style={styles.studentName}>
// //               {item.student || "Unknown Student"}
// //             </Text>

// //             <Text style={styles.courseName}>
// //               {item.course || "Unknown Course"}
// //             </Text>

// //           </View>

// //         </View>


// //         {/* Amount */}

// //         <View style={styles.amountContainer}>

// //           <Text style={styles.amountLabel}>
// //             AMOUNT
// //           </Text>

// //           <Text style={styles.amountText}>
// //             Rs.{" "}
// //             {Number(item.amount || 0).toLocaleString()}
// //           </Text>

// //         </View>

// //       </View>


// //       <View style={styles.divider} />


// //       {/* ===================================================
// //           PAYMENT INFORMATION
// //       =================================================== */}

// //       <View style={styles.metaContainer}>

// //         <InfoRow
// //           icon="credit-card-outline"
// //           iconColor="#F59E0B"
// //           label="Payment Method"
// //           value={item.paymentType}
// //         />

// //         <InfoRow
// //           icon="calendar-month-outline"
// //           iconColor="#3B82F6"
// //           label="Transaction Date"
// //           value={
// //             item.paymentDate
// //               ? new Date(
// //                   item.paymentDate
// //                 ).toLocaleDateString(undefined, {
// //                   year: "numeric",
// //                   month: "short",
// //                   day: "numeric",
// //                 })
// //               : "-"
// //           }
// //         />

// //       </View>


// //       {/* ===================================================
// //           STATUS
// //       =================================================== */}

// //       <View style={styles.statusSection}>

// //         {/* Parent Status */}

// //         <View style={styles.statusBlock}>

// //           <Text style={styles.statusLabel}>
// //             Parent Status
// //           </Text>

// //           <StatusPill
// //             text={item.parentStatus}
// //             positive={
// //               item.parentStatus === "Paid"
// //             }
// //           />

// //         </View>


// //         {/* Tutor Status */}

// //         <View style={styles.statusBlock}>

// //           <Text style={styles.statusLabel}>
// //             Tutor Status
// //           </Text>

// //           <StatusPill
// //             text={item.tutorStatus}
// //             positive={
// //               item.tutorStatus === "Received"
// //             }
// //           />

// //         </View>

// //       </View>


// //       {/* ===================================================
// //           ACTION BUTTONS
// //       =================================================== */}

// //       <View style={styles.buttonRow}>

// //         {/* Mark Received */}

// //         <TouchableOpacity
// //           activeOpacity={0.8}
// //           style={[
// //             styles.button,
// //             styles.receivedButton,
// //           ]}
// //           onPress={() =>
// //             updateStatus(
// //               item.paymentId,
// //               "Received"
// //             )
// //           }
// //         >

// //           <Icon
// //             name="check-circle"
// //             size={18}
// //             color="#FFFFFF"
// //           />

// //           <Text style={styles.receivedButtonText}>
// //             Mark Received
// //           </Text>

// //         </TouchableOpacity>


// //         {/* Not Received */}

// //         <TouchableOpacity
// //           activeOpacity={0.8}
// //           style={[
// //             styles.button,
// //             styles.notReceivedButton,
// //           ]}
// //           onPress={() =>
// //             updateStatus(
// //               item.paymentId,
// //               "NotReceived"
// //             )
// //           }
// //         >

// //           <Icon
// //             name="close-circle-outline"
// //             size={18}
// //             color="#EF4444"
// //           />

// //           <Text style={styles.notReceivedButtonText}>
// //             Not Received
// //           </Text>

// //         </TouchableOpacity>

// //       </View>

// //     </View>
// //   );


// //   // =========================================================
// //   // LOADING SCREEN
// //   // =========================================================

// //   if (loading) {
// //     return (
// //       <SafeAreaView
// //         style={styles.loadingContainer}
// //       >

// //         <StatusBar
// //           barStyle="dark-content"
// //           backgroundColor="#FFFFFF"
// //         />

// //         <ActivityIndicator
// //           size="large"
// //           color={
// //             colors.primary || "#4F46E5"
// //           }
// //         />

// //         <Text style={styles.loadingText}>
// //           Fetching payment history...
// //         </Text>

// //       </SafeAreaView>
// //     );
// //   }


// //   // =========================================================
// //   // MAIN SCREEN
// //   // =========================================================

// //   return (
// //     <SafeAreaView style={styles.container}>

// //       <StatusBar
// //         barStyle="dark-content"
// //         backgroundColor="#FFFFFF"
// //       />


// //       {/* ===================================================
// //           TOP HEADER
// //       =================================================== */}

// //       <View style={styles.topHeader}>

// //         {/* Back Button */}

// //         <TouchableOpacity
// //           style={styles.backButton}
// //           onPress={() => navigation.goBack()}
// //           hitSlop={{
// //             top: 10,
// //             bottom: 10,
// //             left: 10,
// //             right: 10,
// //           }}
// //         >

// //           <Icon
// //             name="arrow-left"
// //             size={22}
// //             color="#1E293B"
// //           />

// //         </TouchableOpacity>


// //         {/* Logo */}

// //         <View style={styles.headerCenter}>

// //           <Image
// //             source={require(
// //               "../../../assets/images/logo.png"
// //             )}
// //             style={styles.logoImage}
// //           />

// //           <Text style={styles.logoText}>
// //             House of Tutor
// //           </Text>

// //         </View>


// //         <View style={styles.headerSpacer} />

// //       </View>


// //       {/* ===================================================
// //           PAYMENT LIST
// //       =================================================== */}

// //       <FlatList
// //         data={payments}

// //         keyExtractor={(item) =>
// //           item.paymentId.toString()
// //         }

// //         renderItem={renderItem}

// //         contentContainerStyle={
// //           payments.length === 0
// //             ? styles.flexGrow
// //             : styles.listContent
// //         }

// //         showsVerticalScrollIndicator={false}

// //         refreshControl={
// //           <RefreshControl
// //             refreshing={refreshing}
// //             onRefresh={onRefresh}
// //             tintColor={
// //               colors.primary || "#4F46E5"
// //             }
// //           />
// //         }


// //         //=================================================
// //         //    HEADER / SUMMARY
// //         //================================================= 

// //         ListHeaderComponent={
// //           <View style={styles.headerContainer}>

// //             <View style={styles.titleRow}>

// //               <Text style={styles.screenTitle}>
// //                 Payment Overview
// //               </Text>

// //               <Text style={styles.recordCount}>
// //                 {payments.length}{" "}
// //                 {payments.length === 1
// //                   ? "Record"
// //                   : "Records"}
// //               </Text>

// //             </View>


// //             {/* =================================================
// //                 FINANCIAL SUMMARY
// //             ================================================= */}

// //             <View style={styles.summaryCard}>

// //               {/* Total Collected */}

// //               <View style={styles.summaryItem}>

// //                 <Text style={styles.summaryLabel}>
// //                   Total Collected
// //                 </Text>

// //                 <Text
// //                   style={[
// //                     styles.summaryValue,
// //                     {
// //                       color: "#10B981",
// //                     },
// //                   ]}
// //                 >
// //                   Rs.{" "}
// //                   {Number(
// //                     metrics.totalCollected
// //                   ).toLocaleString()}
// //                 </Text>

// //               </View>


// //               <View style={styles.summaryDivider} />


// //               {/* Pending Clearance */}

// //               <View style={styles.summaryItem}>

// //                 <Text style={styles.summaryLabel}>
// //                   Pending Clearance
// //                 </Text>

// //                 <Text
// //                   style={[
// //                     styles.summaryValue,
// //                     {
// //                       color: "#F59E0B",
// //                     },
// //                   ]}
// //                 >
// //                   Rs.{" "}
// //                   {Number(
// //                     metrics.totalPending
// //                   ).toLocaleString()}
// //                 </Text>

// //               </View>

// //             </View>

// //           </View>
// //         }


// //         //  ===================================================
// //         //     EMPTY STATE
// //         // =================================================== 

// //         ListEmptyComponent={
// //           <View style={styles.emptyContainer}>

// //             <View style={styles.emptyIconCircle}>

// //               <Icon
// //                 name="cash-multiple"
// //                 size={36}
// //                 color="#94A3B8"
// //               />

// //             </View>

// //             <Text style={styles.emptyTitle}>
// //               No Pending Payment Records Found
// //             </Text>

// //             <Text style={styles.emptySubtitle}>
// //               There are currently no payments
// //               waiting for your action.
// //             </Text>

// //           </View>
// //         }
// //       />

// //     </SafeAreaView>
// //   );
// // }


// // // =============================================================
// // // STYLES
// // // =============================================================

// // const styles = StyleSheet.create({

// //   container: {
// //     flex: 1,
// //     backgroundColor: "#F8FAFC",
// //   },

// //   loadingContainer: {
// //     flex: 1,
// //     justifyContent: "center",
// //     alignItems: "center",
// //     backgroundColor: "#F8FAFC",
// //   },

// //   loadingText: {
// //     marginTop: 12,
// //     fontSize: 14,
// //     color: "#64748B",
// //     fontWeight: "500",
// //   },


// //   // ===========================================================
// //   // TOP HEADER
// //   // ===========================================================

// //   topHeader: {
// //     height: 56,
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "space-between",
// //     paddingHorizontal: 16,
// //     backgroundColor: "#FFFFFF",
// //     borderBottomWidth: 1,
// //     borderBottomColor: "#F1F5F9",
// //   },

// //   backButton: {
// //     width: 36,
// //     height: 36,
// //     borderRadius: 18,
// //     alignItems: "center",
// //     justifyContent: "center",
// //     backgroundColor: "#F8FAFC",
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //   },

// //   headerCenter: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //   },

// //   logoImage: {
// //     width: 26,
// //     height: 26,
// //     resizeMode: "contain",
// //     marginRight: 8,
// //   },

// //   logoText: {
// //     fontSize: 16,
// //     fontWeight: "700",
// //     color: colors.primary || "#4F46E5",
// //     letterSpacing: -0.2,
// //   },

// //   headerSpacer: {
// //     width: 36,
// //   },


// //   // ===========================================================
// //   // LIST HEADER
// //   // ===========================================================

// //   headerContainer: {
// //     paddingHorizontal: 16,
// //     paddingTop: 16,
// //     paddingBottom: 8,
// //   },

// //   titleRow: {
// //     flexDirection: "row",
// //     alignItems: "baseline",
// //     justifyContent: "space-between",
// //     marginBottom: 12,
// //   },

// //   screenTitle: {
// //     fontSize: 22,
// //     fontWeight: "800",
// //     color: "#0F172A",
// //     letterSpacing: -0.3,
// //   },

// //   recordCount: {
// //     fontSize: 13,
// //     fontWeight: "600",
// //     color: "#64748B",
// //   },


// //   // ===========================================================
// //   // SUMMARY CARD
// //   // ===========================================================

// //   summaryCard: {
// //     flexDirection: "row",
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 14,
// //     padding: 14,
// //     marginBottom: 8,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     shadowColor: "#0F172A",
// //     shadowOffset: {
// //       width: 0,
// //       height: 2,
// //     },
// //     shadowOpacity: 0.03,
// //     shadowRadius: 6,
// //     elevation: 1,
// //   },

// //   summaryItem: {
// //     flex: 1,
// //     alignItems: "center",
// //   },

// //   summaryLabel: {
// //     fontSize: 11,
// //     fontWeight: "600",
// //     color: "#64748B",
// //     textTransform: "uppercase",
// //     letterSpacing: 0.4,
// //     marginBottom: 4,
// //   },

// //   summaryValue: {
// //     fontSize: 16,
// //     fontWeight: "800",
// //   },

// //   summaryDivider: {
// //     width: 1,
// //     backgroundColor: "#E2E8F0",
// //     marginVertical: 2,
// //   },


// //   // ===========================================================
// //   // FLAT LIST
// //   // ===========================================================

// //   listContent: {
// //     paddingBottom: 24,
// //   },

// //   flexGrow: {
// //     flexGrow: 1,
// //   },


// //   // ===========================================================
// //   // PAYMENT CARD
// //   // ===========================================================

// //   card: {
// //     backgroundColor: "#FFFFFF",
// //     marginHorizontal: 16,
// //     marginVertical: 6,
// //     padding: 16,
// //     borderRadius: 16,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     shadowColor: "#0F172A",
// //     shadowOffset: {
// //       width: 0,
// //       height: 3,
// //     },
// //     shadowOpacity: 0.04,
// //     shadowRadius: 8,
// //     elevation: 2,
// //   },

// //   cardHeader: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "space-between",
// //   },

// //   studentBlock: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     flex: 1,
// //     marginRight: 10,
// //   },

// //   avatarCircle: {
// //     width: 42,
// //     height: 42,
// //     borderRadius: 21,
// //     backgroundColor:
// //       colors.primary || "#4F46E5",
// //     alignItems: "center",

// //     // FIXED:
// //     // It was "justifycontent"
// //     justifyContent: "center",

// //     marginRight: 12,
// //   },

// //   studentTextGroup: {
// //     flex: 1,
// //   },

// //   studentName: {
// //     fontSize: 15,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //   },

// //   courseName: {
// //     fontSize: 13,
// //     color: "#64748B",
// //     marginTop: 2,
// //     fontWeight: "500",
// //   },


// //   // ===========================================================
// //   // AMOUNT
// //   // ===========================================================

// //   amountContainer: {
// //     alignItems: "flex-end",
// //   },

// //   amountLabel: {
// //     fontSize: 10,
// //     fontWeight: "700",
// //     color: "#94A3B8",
// //     letterSpacing: 0.5,
// //   },

// //   amountText: {
// //     fontSize: 16,
// //     fontWeight: "800",
// //     color: "#10B981",
// //     marginTop: 2,
// //   },


// //   divider: {
// //     height: 1,
// //     backgroundColor: "#F1F5F9",
// //     marginVertical: 14,
// //   },


// //   // ===========================================================
// //   // META INFORMATION
// //   // ===========================================================

// //   metaContainer: {
// //     gap: 8,
// //     backgroundColor: "#F8FAFC",
// //     padding: 10,
// //     borderRadius: 10,
// //     marginBottom: 14,
// //   },

// //   infoRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //   },

// //   iconWrap: {
// //     width: 26,
// //     height: 26,
// //     borderRadius: 7,
// //     alignItems: "center",
// //     justifyContent: "center",
// //     marginRight: 10,
// //   },

// //   infoLabel: {
// //     fontSize: 12,
// //     fontWeight: "500",
// //     color: "#64748B",
// //     width: 110,
// //   },

// //   infoValue: {
// //     fontSize: 13,
// //     fontWeight: "600",
// //     color: "#1E293B",
// //     flex: 1,
// //     textAlign: "right",
// //   },


// //   // ===========================================================
// //   // STATUS
// //   // ===========================================================

// //   statusSection: {
// //     flexDirection: "row",
// //     justifyContent: "space-between",
// //     marginBottom: 16,
// //     gap: 12,
// //   },

// //   statusBlock: {
// //     flex: 1,
// //   },

// //   statusLabel: {
// //     fontSize: 11,
// //     fontWeight: "600",
// //     color: "#64748B",
// //     marginBottom: 6,
// //     textTransform: "uppercase",
// //     letterSpacing: 0.3,
// //   },

// //   pill: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     alignSelf: "flex-start",
// //     paddingVertical: 4,
// //     paddingHorizontal: 10,
// //     borderRadius: 20,
// //     borderWidth: 1,
// //   },

// //   pillDot: {
// //     width: 6,
// //     height: 6,
// //     borderRadius: 3,
// //     marginRight: 6,
// //   },

// //   pillText: {
// //     fontSize: 12,
// //     fontWeight: "700",
// //   },


// //   // ===========================================================
// //   // BUTTONS
// //   // ===========================================================

// //   buttonRow: {
// //     flexDirection: "row",
// //     justifyContent: "space-between",
// //     gap: 10,
// //   },

// //   button: {
// //     flex: 1,
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "center",
// //     paddingVertical: 10,
// //     borderRadius: 10,
// //     gap: 6,
// //   },

// //   receivedButton: {
// //     backgroundColor: "#10B981",
// //     shadowColor: "#10B981",
// //     shadowOffset: {
// //       width: 0,
// //       height: 2,
// //     },
// //     shadowOpacity: 0.15,
// //     shadowRadius: 4,
// //     elevation: 2,
// //   },

// //   notReceivedButton: {
// //     backgroundColor: "#FFFFFF",
// //     borderWidth: 1,
// //     borderColor: "#FECACA",
// //   },

// //   receivedButtonText: {
// //     color: "#FFFFFF",
// //     fontWeight: "700",
// //     fontSize: 13,
// //   },

// //   notReceivedButtonText: {
// //     color: "#EF4444",
// //     fontWeight: "700",
// //     fontSize: 13,
// //   },


// //   // ===========================================================
// //   // EMPTY STATE
// //   // ===========================================================

// //   emptyContainer: {
// //     flex: 1,
// //     alignItems: "center",
// //     justifyContent: "center",
// //     paddingHorizontal: 32,
// //     paddingVertical: 60,
// //   },

// //   emptyIconCircle: {
// //     width: 72,
// //     height: 72,
// //     borderRadius: 36,
// //     backgroundColor: "#F1F5F9",
// //     alignItems: "center",
// //     justifyContent: "center",
// //     marginBottom: 16,
// //   },

// //   emptyTitle: {
// //     fontSize: 16,
// //     fontWeight: "700",
// //     color: "#1E293B",
// //     marginBottom: 6,
// //     textAlign: "center",
// //   },

// //   emptySubtitle: {
// //     fontSize: 13,
// //     color: "#64748B",
// //     textAlign: "center",
// //     lineHeight: 18,
// //   },

// // });

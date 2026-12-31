// =========================================================
// StudentMyFee.js
// Student pays HIS/HER OWN tuition fee (feeResponsibility = ByMe).
// Mirrors the Flutter StudentMyFee.dart.
//
//   GET  /api/Student/student-fee
//   POST /api/Student/student-send-payment  (multipart)
//
// OPTIONAL: not in your original structure. If you want students
// to pay their own fees, wire it into StudentStack.js:
//   import StudentMyFee from "../screens/Student/StudentMyFee";
//   <Stack.Screen name="StudentMyFee" component={StudentMyFee} />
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
} from "react-native";
import Icon from "react-native-vector-icons/Ionicons";
import { launchImageLibrary } from "react-native-image-picker";
import colors from "../utils/colors";
import ProtectedImage from "../../components/ProtectedImage";
import AppButton from "../../components/AppButton";
import ReceiptButton from "../../components/ReceiptButton";
import { GroupFeesSoFar, isGroupFee, groupFeeLine } from "../Attendance/GroupFeesSoFar";
import { FeeChoices } from "../Attendance/Punctuality";
import { FeeClasses } from "../../components/FeeClasses";
import {
  getStudentFee,
  sendStudentPayment,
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
const paymentStatusOf = (p) =>
  String(
    read(p, ["paymentStatus", "PaymentStatus", "tutorStatus", "TutorStatus"]) || ""
  ).toLowerCase();
const hasPending = (course) => {
  const raw = read(course, ["payments", "Payments"]);
  return Array.isArray(raw) && raw.some((p) => paymentStatusOf(p) === "pending");
};

const StatusBadge = ({ status }) => {
  const s = String(status || "").toLowerCase();
  let bg = "#EEEEEE", fg = "#555", label = status || "Unknown";
  if (s === "accepted" || s === "received" || s === "paid") { bg = "#E6F4EA"; fg = SUCCESS; label = "Accepted"; }
  else if (s === "rejected" || s === "notreceived") { bg = "#FCE8E6"; fg = DANGER; label = "Rejected"; }
  else if (s === "pending" || s === "processing") { bg = "#FEF3E0"; fg = WARNING; label = "Pending"; }
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.badgeText, { color: fg }]}>{label}</Text>
    </View>
  );
};

const StudentMyFee = () => {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [activeCourse, setActiveCourse] = useState(null);
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [screenshot, setScreenshot] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [proofVisible, setProofVisible] = useState(false);
  const [proofPath, setProofPath] = useState("");

  const load = useCallback(async () => {
    try {
      setError(null);
      setData(await getStudentFee());
    } catch (e) {
      setError(responseMessage(e, "Unable to load your fee."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openPay = (course) => {
    if (toDouble(read(course, ["remaining", "Remaining"])) <= 0) {
      Alert.alert("No balance", "This course fee is already fully paid.");
      return;
    }
    if (hasPending(course)) {
      Alert.alert("Pending", "A payment is already awaiting tutor verification.");
      return;
    }
    setActiveCourse(course);
    setAmount(String(toDouble(read(course, ["remaining", "Remaining"]))));
    setReference("");
    setScreenshot(null);
    setModalVisible(true);
  };

  const pick = () => {
    launchImageLibrary({ mediaType: "photo", quality: 0.7 }, (res) => {
      if (res.didCancel || res.errorCode) return;
      const a = res.assets && res.assets[0];
      if (a) setScreenshot(a);
    });
  };

  const submit = async () => {
    const amt = parseFloat(amount);
    const remaining = toDouble(read(activeCourse, ["remaining", "Remaining"]));
    if (!amt || amt <= 0) return Alert.alert("Invalid", "Enter a valid amount.");
    if (amt > remaining) return Alert.alert("Too much", "Exceeds remaining balance.");
    if (!screenshot) return Alert.alert("Screenshot required", "Upload proof.");
    setSubmitting(true);
    try {
      await sendStudentPayment({
        feeId: read(activeCourse, ["feeId", "FeeId"]),
        amount: amt.toFixed(2),
        transactionReference: reference.trim(),
        fileUri: screenshot.uri,
        fileName: screenshot.fileName || `payment_${Date.now()}.jpg`,
        fileType: screenshot.type || "image/jpeg",
      });
      Alert.alert("Submitted", "Payment submitted. Waiting for tutor verification.");
      setModalVisible(false);
      load();
    } catch (e) {
      Alert.alert("Failed", responseMessage(e, "Unable to submit payment."));
    } finally {
      setSubmitting(false);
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

  // ByParent -> fee is managed by the parent
  const responsibility = String(read(data, ["feeResponsibility", "FeeResponsibility"]) || "")
    .toLowerCase()
    .replace(/\s/g, "");
  if (responsibility === "byparent") {
    return (
      <View style={styles.center}>
        <Icon name="family-restroom" size={56} color={WARNING} />
        <Text style={styles.emptyText}>Fee Managed By Parent</Text>
        <Text style={[styles.emptyText, { fontSize: 13 }]}>
          Your fee is handled by your parent.
        </Text>
      </View>
    );
  }

  const courses = Array.isArray(read(data, ["courses", "Courses"]))
    ? read(data, ["courses", "Courses"])
    : [];

  const courseFees = courses.filter((fee) => !isGroupFee(fee));
  const groupFees = courses.filter(isGroupFee);

  const renderPayments = (course) => {
    const raw = read(course, ["payments", "Payments"]);
    if (!Array.isArray(raw) || raw.length === 0) return null;
    return (
      <View style={{ marginTop: 10 }}>
        <Text style={styles.payHead}>Payment history</Text>
        {raw.map((p) => (
          <View key={read(p, ["paymentId", "PaymentId"])} style={styles.payRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.payAmount}>
                {formatCurrency(toDouble(read(p, ["amount", "Amount"])))}
              </Text>
              <Text style={styles.payMeta}>
                Ref: {read(p, ["transactionReference", "TransactionReference"]) || "—"}
              </Text>
              {read(p, ["rejectionReason", "RejectionReason"]) ? (
                <Text style={[styles.payMeta, { color: DANGER }]}>
                  Reason: {read(p, ["rejectionReason", "RejectionReason"])}
                </Text>
              ) : null}
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <StatusBadge status={paymentStatusOf(p)} />
              <ReceiptButton
                paymentId={read(p, ["paymentId", "PaymentId"])}
                status={paymentStatusOf(p)}
              />
              {read(p, ["paymentProofPath", "PaymentProofPath"]) ? (
                <TouchableOpacity
                  style={{ marginTop: 6 }}
                  onPress={() => {
                    setProofPath(read(p, ["paymentProofPath", "PaymentProofPath"]));
                    setProofVisible(true);
                  }}
                >
                  <Text style={{ color: PRIMARY, fontSize: 12 }}>View proof</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        ))}
      </View>
    );
  };

  const renderCourse = (course) => {
    const total = toDouble(read(course, ["totalFee", "TotalFee"]));
    const paid = toDouble(read(course, ["paid", "Paid"]));
    const remaining = toDouble(read(course, ["remaining", "Remaining"]));
    const account = read(course, ["tutorAccount", "TutorAccount"]);
    return (
      <View key={read(course, ["feeId", "FeeId"])} style={styles.courseCard}>
        <Text style={styles.courseTitle}>
          {isGroupFee(course) ? course.groupName : read(course, ["course", "Course"]) || "Course"}
        </Text>
        {isGroupFee(course) ? <Text style={styles.courseTutor}>{groupFeeLine(course)}</Text> : null}
        <Text style={styles.courseTutor}>Tutor: {read(course, ["tutor", "Tutor"]) || "—"}</Text>
        <View style={styles.amountRow}>
          <View style={styles.amountCol}>
            <Text style={styles.amountLabel}>Total</Text>
            <Text style={styles.amountVal}>{formatCurrency(total)}</Text>
          </View>
          <View style={styles.amountCol}>
            <Text style={styles.amountLabel}>Paid</Text>
            <Text style={[styles.amountVal, { color: SUCCESS }]}>{formatCurrency(paid)}</Text>
          </View>
          <View style={styles.amountCol}>
            <Text style={styles.amountLabel}>Remaining</Text>
            <Text style={[styles.amountVal, { color: remaining > 0 ? DANGER : SUCCESS }]}>
              {formatCurrency(remaining)}
            </Text>
          </View>
        </View>
        {account ? (
          <View style={styles.accountBox}>
            <Text style={styles.accountHead}>Pay to (tutor account)</Text>
            <Text style={styles.accountLine}>
              {read(account, ["bankName", "BankName"])} ({read(account, ["accountType", "AccountType"]) || "Bank"})
            </Text>
            <Text style={styles.accountLine}>
              {read(account, ["accountHolderName", "AccountHolderName"])}
            </Text>
            <Text style={styles.accountLine}>
              A/C: {read(account, ["accountNumber", "AccountNumber"])}
            </Text>
          </View>
        ) : (
          <Text style={styles.noAccount}>Tutor has not added a payout account yet.</Text>
        )}
        {renderPayments(course)}
        <FeeClasses feeId={read(course, ["feeId", "FeeId"])} />
        {remaining > 0 ? (
          <AppButton title="Pay Fee" onPress={() => openPay(course)} style={styles.payBtn} />
        ) : (
          <View style={[styles.payBtn, styles.paidBtn]}>
            <Text style={{ color: "#fff", textAlign: "center", fontWeight: "600" }}>Fully Paid</Text>
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <View style={styles.summaryCard}>
        <Text style={styles.summaryLabel}>MY FEE STATEMENT</Text>
        <Text style={styles.summaryTotal}>
          {formatCurrency(toDouble(read(data, ["totalFee", "TotalFee"])))}
        </Text>
        <View style={styles.summaryRow}>
          <View style={styles.summaryCol}>
            <Text style={styles.summarySmall}>Paid</Text>
            <Text style={[styles.summaryVal, { color: SUCCESS }]}>
              {formatCurrency(toDouble(read(data, ["totalPaid", "TotalPaid"])))}
            </Text>
          </View>
          <View style={styles.summaryCol}>
            <Text style={styles.summarySmall}>Remaining</Text>
            <Text
              style={[
                styles.summaryVal,
                { color: toDouble(read(data, ["totalRemaining", "TotalRemaining"])) > 0 ? DANGER : SUCCESS },
              ]}
            >
              {formatCurrency(toDouble(read(data, ["totalRemaining", "TotalRemaining"])))}
            </Text>
          </View>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />
        }
      >
        <FeeChoices showSettled onChanged={load} />
        <Text style={styles.sectionHead}>Course Fees</Text>
        {courseFees.length === 0 ? (
          <Text style={styles.emptyText}>No fee records found.</Text>
        ) : (
          courseFees.map(renderCourse)
        )}
        {groupFees.length > 0 ? <Text style={styles.sectionHead}>Study group fees</Text> : null}
        {groupFees.map(renderCourse)}
        <GroupFeesSoFar refreshing={refreshing} />
        <View style={{ height: 30 }} />
      </ScrollView>

      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Pay Fee</Text>
            <Text style={styles.modalSub}>
              Remaining: {formatCurrency(toDouble(read(activeCourse, ["remaining", "Remaining"])))}
            </Text>
            <Text style={styles.inputLabel}>Amount (Rs.)</Text>
            <TextInput style={styles.input} keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />
            <Text style={styles.inputLabel}>Transaction Reference</Text>
            <TextInput
              style={styles.input}
              value={reference}
              onChangeText={setReference}
              placeholder="e.g. JazzCash / bank trx ID"
            />
            <TouchableOpacity style={styles.pickerBtn} onPress={pick}>
              <Icon name="image-outline" size={18} color={PRIMARY} />
              <Text style={{ color: PRIMARY, marginLeft: 8 }}>
                {screenshot ? "Change screenshot" : "Upload payment screenshot"}
              </Text>
            </TouchableOpacity>
            {screenshot ? <Image source={{ uri: screenshot.uri }} style={styles.thumb} resizeMode="cover" /> : null}
            {submitting ? (
              <ActivityIndicator style={{ marginVertical: 14 }} color={PRIMARY} />
            ) : (
              <View style={styles.modalActions}>
                <TouchableOpacity style={[styles.modalBtn, styles.modalCancel]} onPress={() => setModalVisible(false)}>
                  <Text style={{ color: "#fff" }}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.modalBtn, styles.modalSubmit]} onPress={submit}>
                  <Text style={{ color: "#fff" }}>Submit</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>

      <Modal visible={proofVisible} transparent animationType="fade">
        <View style={styles.proofBackdrop}>
          <TouchableOpacity style={styles.proofClose} onPress={() => setProofVisible(false)}>
            <Icon name="close-circle" size={36} color="#fff" />
          </TouchableOpacity>
          <ProtectedImage path={proofPath} style={styles.proofImage} />
        </View>
      </Modal>
    </View>
  );
};

export default StudentMyFee;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24, backgroundColor: colors.background },
  scroll: { padding: 14 },
  summaryCard: { margin: 14, padding: 18, borderRadius: 16, backgroundColor: "#10192E" },
  summaryLabel: { color: "#9FB3C8", fontSize: 11, letterSpacing: 1, fontWeight: "600" },
  summaryTotal: { color: "#fff", fontSize: 32, fontWeight: "bold", marginVertical: 6 },
  summaryRow: { flexDirection: "row", borderTopWidth: 1, borderColor: "#22304A", paddingTop: 12 },
  summaryCol: { flex: 1 },
  summarySmall: { color: "#9FB3C8", fontSize: 12 },
  summaryVal: { color: "#fff", fontWeight: "bold", fontSize: 16 },
  sectionHead: { fontSize: 18, fontWeight: "bold", color: colors.text, marginVertical: 6 },
  courseCard: { backgroundColor: "#fff", borderRadius: 12, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: colors.cardBorder },
  courseTitle: { fontSize: 15, fontWeight: "700", color: colors.text },
  courseTutor: { fontSize: 12, color: colors.muted, marginTop: 2 },
  amountRow: { flexDirection: "row", marginTop: 10 },
  amountCol: { flex: 1 },
  amountLabel: { fontSize: 11, color: colors.muted },
  amountVal: { fontSize: 15, fontWeight: "700", color: colors.text },
  accountBox: { backgroundColor: colors.lightGray, borderRadius: 10, padding: 10, marginTop: 10 },
  accountHead: { fontSize: 12, fontWeight: "600", color: PRIMARY, marginBottom: 4 },
  accountLine: { fontSize: 13, color: colors.text },
  noAccount: { fontSize: 12, color: colors.muted, fontStyle: "italic", marginTop: 8 },
  payHead: { fontSize: 13, fontWeight: "600", color: colors.text, marginBottom: 6 },
  payRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderTopWidth: 1, borderColor: colors.border, paddingVertical: 8 },
  payAmount: { fontSize: 14, fontWeight: "700", color: colors.text },
  payMeta: { fontSize: 11, color: colors.muted },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  badgeText: { fontSize: 11, fontWeight: "700" },
  payBtn: { marginTop: 12 },
  paidBtn: { backgroundColor: SUCCESS, paddingVertical: 12, borderRadius: 8 },
  errorText: { color: DANGER, marginTop: 10, textAlign: "center" },
  emptyText: { marginTop: 10, color: colors.muted, textAlign: "center" },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: "#fff", borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, maxHeight: "85%" },
  modalTitle: { fontSize: 20, fontWeight: "bold", color: colors.text },
  modalSub: { color: colors.muted, marginBottom: 12 },
  inputLabel: { fontSize: 13, fontWeight: "600", color: colors.text, marginTop: 12 },
  input: { backgroundColor: "#EEF1F0", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, marginTop: 6 },
  pickerBtn: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: PRIMARY, borderRadius: 10, padding: 12, marginTop: 12 },
  thumb: { width: "100%", height: 140, borderRadius: 10, marginTop: 10 },
  modalActions: { flexDirection: "row", marginTop: 16 },
  modalBtn: { flex: 1, paddingVertical: 13, borderRadius: 10, alignItems: "center" },
  modalCancel: { backgroundColor: "#9AA5A0", marginRight: 8 },
  modalSubmit: { backgroundColor: PRIMARY, marginLeft: 8 },
  proofBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.9)", justifyContent: "center", alignItems: "center" },
  proofImage: { width: "90%", height: "70%" },
  proofClose: { position: "absolute", top: 40, right: 20 },
});











































// import React, { useEffect, useState } from "react";

// import {
//   View,
//   Text,
//   StyleSheet,
//   ScrollView,
//   SafeAreaView,
//   TouchableOpacity,
//   TextInput,
//   Alert,
//   ActivityIndicator,
//   RefreshControl,
//   StatusBar,
//   Image,
//   Modal,
// } from "react-native";

// import AsyncStorage from "@react-native-async-storage/async-storage";
// import axios from "axios";
// import {
//   launchImageLibrary,
//   keepLocalCopy,
// } from "react-native-image-picker";
// import Icon from "react-native-vector-icons/MaterialCommunityIcons";

// import {
//   BASE_URL,
//   checkServerReachable,
//   uploadPaymentProof,
// } from "../../config/api";

// // =====================================================
// // PAYMENT SCREENSHOT HELPERS
// // =====================================================

// // Origin of the API (BASE_URL minus "/api") for static
// // files such as /PaymentProofs/xxx.png
// const API_ORIGIN = BASE_URL.replace(/\/api\/?$/, "");

// const fileUrl = (path) => {
//   if (!path) return null;
//   if (/^https?:\/\//i.test(path)) return path;
//   return `${API_ORIGIN}${path.startsWith("/") ? "" : "/"}${path}`;
// };

// // =====================================================
// // STUDENT FEE SCREEN
// // =====================================================

// const StudentFee = ({ navigation }) => {
//   // =====================================================
//   // STUDENT INFORMATION
//   // =====================================================

//   const [studentId, setStudentId] = useState(null);
//   const [studentName, setStudentName] = useState("");

//   // =====================================================
//   // FEE RESPONSIBILITY
//   // ByMe / ByParent
//   // =====================================================

//   const [feeResponsibility, setFeeResponsibility] = useState("");

//   // =====================================================
//   // COURSE FEES
//   // =====================================================

//   const [fees, setFees] = useState([]);

//   // =====================================================
//   // TOTALS
//   // =====================================================

//   const [totalFee, setTotalFee] = useState(0);
//   const [totalPaid, setTotalPaid] = useState(0);
//   const [totalRemaining, setTotalRemaining] = useState(0);

//   // =====================================================
//   // LOADING
//   // =====================================================

//   const [loading, setLoading] = useState(true);
//   const [refreshing, setRefreshing] = useState(false);

//   // =====================================================
//   // PAYMENT LOADING
//   // =====================================================

//   const [paymentLoading, setPaymentLoading] = useState(null);

//   // =====================================================
//   // PAYMENT SUBMISSION MODAL
//   // (payable amount + tutor bank details + screenshot)
//   // =====================================================

//   const [payModalOpen, setPayModalOpen] = useState(false);
//   const [payMode, setPayMode] = useState("Full"); // Full / Partial
//   const [payFeeId, setPayFeeId] = useState(null); // selected fee (partial)
//   const [payAmount, setPayAmount] = useState("");
//   const [payScreenshot, setPayScreenshot] = useState(null); // {uri,name,type}
//   const [payReference, setPayReference] = useState("");
//   const [paySubmitting, setPaySubmitting] = useState(false);

//   // Screenshot full-screen preview
//   const [previewVisible, setPreviewVisible] = useState(false);
//   const [previewUrl, setPreviewUrl] = useState(null);
//   const [previewLoading, setPreviewLoading] = useState(true);
//   const [previewError, setPreviewError] = useState(false);

//   // =====================================================
//   // GET TOKEN
//   // =====================================================

//   const getToken = async () => {
//     const token = await AsyncStorage.getItem("token");
//     return token;
//   };

//   // =====================================================
//   // GET STUDENT FEE
//   //
//   // GET /api/Student/student-fee
//   // =====================================================

//   const getStudentFee = async (showLoader = true) => {
//     try {
//       if (showLoader) {
//         setLoading(true);
//       }

//       const token = await getToken();

//       if (!token) {
//         Alert.alert(
//           "Login Required",
//           "Your login session has expired. Please login again."
//         );
//         return;
//       }

//       const response = await axios.get(
//         `${BASE_URL}/Student/student-fee`,
//         {
//           headers: {
//             Authorization: `Bearer ${token}`,
//           },
//         }
//       );

//       const data = response.data;

//       console.log("=================================");
//       console.log("Student Fee Response:");
//       console.log(data);
//       console.log("=================================");

//       setStudentId(data.studentId ?? null);

//       setStudentName(
//         data.studentName || "Student"
//       );

//       setFeeResponsibility(
//         data.feeResponsibility || ""
//       );

//       setTotalFee(
//         Number(data.totalFee) || 0
//       );

//       setTotalPaid(
//         Number(data.totalPaid) || 0
//       );

//       setTotalRemaining(
//         Number(data.totalRemaining) || 0
//       );

//       setFees(
//         Array.isArray(data.courses)
//           ? data.courses
//           : []
//       );
//     } catch (error) {
//       console.log(
//         "Get Student Fee Error:",
//         error?.response?.data || error.message
//       );

//       let message =
//         error?.response?.data?.message ||
//         error?.response?.data ||
//         "Unable to load your course fee.";

//       if (typeof message !== "string") {
//         message = "Unable to load your course fee.";
//       }

//       Alert.alert("Error", message);
//     } finally {
//       setLoading(false);
//     }
//   };

//   // =====================================================
//   // REFRESH
//   // =====================================================

//   const onRefresh = async () => {
//     setRefreshing(true);

//     await getStudentFee(false);

//     setRefreshing(false);
//   };

//   // =====================================================
//   // LOAD SCREEN
//   // =====================================================

//   useEffect(() => {
//     getStudentFee();
//   }, []);

//   // =====================================================
//   // FORMAT MONEY
//   // =====================================================

//   const money = (value) => {
//     return Number(value || 0).toLocaleString();
//   };

//   // =====================================================
//   // GET UNPAID COURSES
//   // =====================================================

//   const getUnpaidFees = () => {
//     return fees.filter(
//       (fee) => Number(fee.remaining) > 0
//     );
//   };

//   // =====================================================
//   // PAYMENT HISTORY (all submissions across courses)
//   // =====================================================

//   const getPaymentHistory = () => {
//     const rows = [];

//     fees.forEach((fee) => {
//       const list = Array.isArray(fee.payments)
//         ? fee.payments
//         : [];

//       list.forEach((p) => {
//         rows.push({
//           ...p,
//           course: fee.course,
//           tutor: fee.tutor,
//           feeId: fee.feeId,
//           remaining: fee.remaining,
//         });
//       });
//     });

//     rows.sort(
//       (a, b) =>
//         new Date(b.paymentDate || 0) -
//         new Date(a.paymentDate || 0)
//     );

//     return rows;
//   };

//   const paymentStatusOf = (p) => {
//     const status = p.paymentStatus || "Pending";

//     if (status === "Accepted" || p.tutorStatus === "Received")
//       return "Accepted";

//     if (status === "Rejected" || p.tutorStatus === "NotReceived")
//       return "Rejected";

//     return "Pending";
//   };

//   const hasPendingVerification = (fee) =>
//     (Array.isArray(fee.payments) ? fee.payments : []).some(
//       (p) =>
//         (p.paymentStatus || "Pending") === "Pending" &&
//         (p.tutorStatus || "Pending") === "Pending"
//     );

//   // =====================================================
//   // OPEN PAYMENT MODAL
//   // mode: "Full" (all unpaid courses) or "Partial"
//   // =====================================================

//   const openPayModal = (mode, fee = null) => {
//     if (feeResponsibility !== "ByMe") return;

//     const unpaid = getUnpaidFees();

//     if (unpaid.length === 0) {
//       Alert.alert(
//         "Already Paid",
//         "All course fees have already been fully paid."
//       );
//       return;
//     }

//     if (mode === "Partial") {
//       const target =
//         fee ||
//         unpaid.find((f) => !hasPendingVerification(f)) ||
//         unpaid[0];

//       if (hasPendingVerification(target)) {
//         Alert.alert(
//           "Verification Pending",
//           "A payment for this course is already awaiting tutor verification. Please wait until the tutor accepts or rejects it."
//         );
//         return;
//       }

//       setPayFeeId(target.feeId);
//       setPayAmount("");
//     } else {
//       const payable = unpaid.filter(
//         (f) => !hasPendingVerification(f)
//       );

//       if (payable.length === 0) {
//         Alert.alert(
//           "Verification Pending",
//           "Your latest payment submission is already awaiting tutor verification. Please wait until the tutor accepts or rejects it."
//         );
//         return;
//       }

//       if (payable.length < unpaid.length) {
//         Alert.alert(
//           "Some Courses Skipped",
//           `${
//             unpaid.length - payable.length
//           } course(s) already have a payment awaiting verification and will be skipped.`
//         );
//       }

//       setPayFeeId(null);
//       setPayAmount("");
//     }

//     setPayMode(mode);
//     setPayReference("");
//     setPayScreenshot(null);
//     setPayModalOpen(true);
//   };

//   // =====================================================
//   // PICK PAYMENT SCREENSHOT
//   // =====================================================

//   const pickScreenshot = () => {
//     launchImageLibrary(
//       {
//         mediaType: "photo",
//         maxWidth: 1600,
//         maxHeight: 1600,
//         quality: 0.8,
//       },
//       async (res) => {
//         if (res.didCancel) return;

//         const asset =
//           res.assets && res.assets[0];

//         if (!asset || !asset.uri) {
//           Alert.alert(
//             "Error",
//             "Could not read the selected image."
//           );
//           return;
//         }

//         const fileName =
//           asset.fileName ||
//           `payment_${Date.now()}.jpg`;

//         // Android gallery apps often return content:// URIs,
//         // which the network layer CANNOT read when uploading
//         // (the request fails before it is sent and axios shows
//         // "Network Error"). Copy the image to a local file://
//         // first - same pattern as StudentAddCourses.
//         let localUri = asset.uri;

//         try {
//           const copies = await keepLocalCopy({
//             files: [
//               { uri: asset.uri, fileName },
//             ],
//             destination: "cachesDirectory",
//           });

//           const copy = copies && copies[0];

//           if (
//             copy &&
//             copy.status === "success" &&
//             copy.localUri
//           ) {
//             localUri = copy.localUri;
//           }
//         } catch (copyError) {
//           console.log(
//             "keepLocalCopy failed, using original uri:",
//             copyError?.message
//           );
//         }

//         setPayScreenshot({
//           uri: localUri,
//           name: fileName,
//           type: asset.type || "image/jpeg",
//         });
//       }
//     );
//   };

//   // =====================================================
//   // VIEW UPLOADED PROOF (payment history)
//   // =====================================================

//   const openProofPreview = (path) => {
//     const url = fileUrl(path);

//     if (!url) {
//       Alert.alert(
//         "No Screenshot",
//         "No payment screenshot was uploaded."
//       );
//       return;
//     }

//     setPreviewUrl(url);
//     setPreviewLoading(true);
//     setPreviewError(false);
//     setPreviewVisible(true);
//   };

//   // =====================================================
//   // SUBMIT PAYMENT + SCREENSHOT
//   //
//   // POST /api/Student/student-send-payment (multipart)
//   // Validations:
//   //   - screenshot required
//   //   - amount > 0
//   //   - amount <= outstanding (accepted payments only)
//   //   - no duplicate while pending verification
//   // =====================================================

//   const submitPayment = async () => {
//     let targets = [];

//     if (payMode === "Full") {
//       targets = getUnpaidFees().filter(
//         (f) => !hasPendingVerification(f)
//       );

//       if (targets.length === 0) {
//         Alert.alert(
//           "Nothing to Pay",
//           "No course fee is currently payable."
//         );
//         return;
//       }
//     } else {
//       const fee = fees.find(
//         (f) => f.feeId === payFeeId
//       );

//       if (!fee) {
//         Alert.alert(
//           "Select Course",
//           "Please select a course first."
//         );
//         return;
//       }

//       targets = [fee];
//     }

//     if (!payScreenshot) {
//       Alert.alert(
//         "Screenshot Required",
//         "Please upload the payment transaction screenshot as proof."
//       );
//       return;
//     }

//     if (payMode === "Partial") {
//       const amount = Number(payAmount);
//       const remaining =
//         Number(targets[0].remaining) || 0;

//       if (!payAmount || isNaN(amount) || amount <= 0) {
//         Alert.alert(
//           "Invalid Amount",
//           "Please enter a valid payment amount."
//         );
//         return;
//       }

//       if (amount > remaining) {
//         Alert.alert(
//           "Invalid Amount",
//           "Payment amount cannot be greater than the remaining fee."
//         );
//         return;
//       }
//     }

//     const token = await getToken();

//     if (!token) {
//       Alert.alert(
//         "Login Required",
//         "Your login session has expired. Please login again."
//       );
//       return;
//     }

//     const totalPayable = targets.reduce(
//       (sum, f) => sum + (Number(f.remaining) || 0),
//       0
//     );

//     Alert.alert(
//       "Confirm Payment",
//       payMode === "Full"
//         ? `Submit payment proof for ${targets.length} course(s)?\n\nTotal Payable: Rs. ${money(
//             totalPayable
//           )}`
//         : `Submit payment of Rs. ${money(
//             Number(payAmount)
//           )} for ${targets[0].course || "course"}?`,
//       [
//         { text: "Cancel", style: "cancel" },
//         {
//           text: "Submit",
//           onPress: async () => {
//             try {
//               setPaySubmitting(true);

//               // Pre-flight: can the phone reach the backend at
//               // all? Separates "backend down / wrong IP" from
//               // "upload failed" so the alert is accurate.
//               const reachable =
//                 await checkServerReachable();

//               if (!reachable) {
//                 Alert.alert(
//                   "Backend Not Reachable",
//                   `Cannot reach the server at ${BASE_URL}.\n\n` +
//                     "1. Start the backend: dotnet run\n" +
//                     "2. Keep this phone on the same Wi-Fi or hotspot as the PC\n" +
//                     "3. Make sure BASE_URL in src/config/api.js matches the PC's IP (ipconfig)"
//                 );
//                 return;
//               }

//               let submitted = 0;

//               for (const fee of targets) {
//                 const amount =
//                   payMode === "Full"
//                     ? Number(fee.remaining)
//                     : Number(payAmount);

//                 // Multipart upload via ReactNativeBlobUtil -
//                 // the same proven uploader the app uses for
//                 // course content (StudentAddCourses).
//                 await uploadPaymentProof(
//                   `${BASE_URL}/Student/student-send-payment`,
//                   {
//                     feeId: fee.feeId,
//                     amount,
//                     transactionReference:
//                       payReference.trim() || null,
//                     fileUri: payScreenshot.uri,
//                     fileName: payScreenshot.name,
//                     fileType: payScreenshot.type,
//                   },
//                   token
//                 );

//                 submitted++;
//               }

//               if (submitted > 0) {
//                 setPayModalOpen(false);
//                 setPayScreenshot(null);
//                 setPayAmount("");
//                 setPayReference("");
//                 setPayFeeId(null);

//                 Alert.alert(
//                   "Payment Submitted",
//                   "Your payment proof has been submitted and is awaiting tutor verification.",
//                   [
//                     {
//                       text: "OK",
//                       onPress: async () => {
//                         await getStudentFee(false);
//                       },
//                     },
//                   ]
//                 );
//               }
//             } catch (error) {
//               // Full diagnostics: response present?
//               // status? axios code? URL?
//               console.log("Submit Payment Error:", {
//                 message: error?.message,
//                 code: error?.code,
//                 status: error?.response?.status,
//                 data: error?.response?.data,
//                 url: error?.config?.url,
//               });

//               let message;

//               if (error?.response) {
//                 message =
//                   error.response.data?.message ||
//                   (typeof error.response.data ===
//                   "string"
//                     ? error.response.data
//                     : null) ||
//                   `Server error (${error.response.status}). Please try again.`;
//               } else if (
//                 error?.code === "ECONNABORTED" ||
//                 /timeout/i.test(error?.message || "")
//               ) {
//                 message =
//                   "The server took too long to respond. Please try again.";
//               } else {
//                 message = `Connection to the backend was lost while sending the payment. Confirm the backend is still running (${BASE_URL}) and try again.`;
//               }

//               Alert.alert("Payment Error", message);
//             } finally {
//               setPaySubmitting(false);
//             }
//           },
//         },
//       ]
//     );
//   };

//   // =====================================================
//   // COURSE CARD
//   //
//   // NO PAYMENT BUTTONS HERE
//   // =====================================================

//   const renderFeeCard = (fee) => {
//     const total =
//       Number(fee.totalFee) || 0;

//     const paid =
//       Number(fee.paid) || 0;

//     const remaining =
//       Number(fee.remaining) || 0;

//     const isFullyPaid =
//       remaining <= 0;

//     return (
//       <View
//         key={fee.feeId}
//         style={styles.courseCard}
//       >
//         {/* COURSE HEADER */}

//         <View style={styles.courseHeader}>
//           <View style={styles.courseTitleArea}>
//             <Text
//               style={styles.courseTitle}
//               numberOfLines={1}
//             >
//               {fee.course || "Course"}
//             </Text>

//             <View style={styles.tutorRow}>
//               <View
//                 style={styles.tutorIconCircle}
//               >
//                 <Text
//                   style={styles.tutorIcon}
//                 >
//                   T
//                 </Text>
//               </View>

//               <Text
//                 style={styles.tutorName}
//                 numberOfLines={1}
//               >
//                 {fee.tutor ||
//                   "Unknown Tutor"}
//               </Text>
//             </View>
//           </View>

//           {/* STATUS */}

//           <View
//             style={
//               isFullyPaid
//                 ? styles.paidBadge
//                 : styles.pendingBadge
//             }
//           >
//             <View
//               style={
//                 isFullyPaid
//                   ? styles.paidDot
//                   : styles.pendingDot
//               }
//             />

//             <Text
//               style={
//                 isFullyPaid
//                   ? styles.paidBadgeText
//                   : styles.pendingBadgeText
//               }
//             >
//               {isFullyPaid
//                 ? "Paid"
//                 : "Pending"}
//             </Text>
//           </View>
//         </View>

//         {/* DIVIDER */}

//         <View style={styles.courseDivider} />

//         {/* COURSE FEE VALUES */}

//         <View style={styles.courseFeeRow}>
//           {/* TOTAL */}

//           <View style={styles.courseFeeColumn}>
//             <Text style={styles.courseFeeLabel}>
//               Total
//             </Text>

//             <Text style={styles.courseTotal}>
//               Rs. {money(total)}
//             </Text>
//           </View>

//           {/* PAID */}

//           <View style={styles.courseFeeColumn}>
//             <Text style={styles.courseFeeLabel}>
//               Paid
//             </Text>

//             <Text style={styles.coursePaid}>
//               Rs. {money(paid)}
//             </Text>
//           </View>

//           {/* REMAINING */}

//           <View style={styles.courseFeeColumn}>
//             <Text style={styles.courseFeeLabel}>
//               Remaining
//             </Text>

//             <Text
//               style={
//                 isFullyPaid
//                   ? styles.coursePaid
//                   : styles.courseRemaining
//               }
//             >
//               Rs. {money(remaining)}
//             </Text>
//           </View>
//         </View>

//         {/* FULLY PAID MESSAGE */}

//         {isFullyPaid && (
//           <View style={styles.fullyPaidBox}>
//             <View style={styles.successCircle}>
//               <Text
//                 style={styles.successCheck}
//               >
//                 ✓
//               </Text>
//             </View>

//             <Text
//               style={styles.fullyPaidText}
//             >
//               Fee Fully Paid
//             </Text>
//           </View>
//         )}

//         {/* AWAITING VERIFICATION CHIP */}

//         {!isFullyPaid &&
//           feeResponsibility === "ByMe" &&
//           hasPendingVerification(fee) && (
//             <View style={styles.verificationPendingBox}>
//               <Icon
//                 name="clock-outline"
//                 size={14}
//                 color="#B45309"
//               />
//               <Text style={styles.verificationPendingText}>
//                 Payment proof awaiting tutor verification
//               </Text>
//             </View>
//           )}

//         {/* PAY THIS COURSE */}

//         {!isFullyPaid && feeResponsibility === "ByMe" && (
//           <TouchableOpacity
//             style={styles.coursePayButton}
//             activeOpacity={0.8}
//             disabled={paymentLoading !== null}
//             onPress={() => openPayModal("Partial", fee)}
//           >
//             <Icon
//               name="bank-transfer-in"
//               size={16}
//               color="#FFFFFF"
//             />
//             <Text style={styles.coursePayButtonText}>
//               Pay This Course
//             </Text>
//           </TouchableOpacity>
//         )}
//       </View>
//     );
//   };

//   // =====================================================
//   // LOADING SCREEN
//   // =====================================================

//   if (loading) {
//     return (
//       <SafeAreaView
//         style={styles.container}
//       >
//         <StatusBar
//           barStyle="dark-content"
//           backgroundColor="#FFFFFF"
//         />

//         <View style={styles.header}>
//           <TouchableOpacity
//             onPress={() =>
//               navigation?.goBack()
//             }
//             style={styles.backButton}
//             activeOpacity={0.7}
//           >
//             <Text style={styles.backArrow}>
//               ‹
//             </Text>
//           </TouchableOpacity>

//           <View style={styles.headerCenter}>
//             <Image
//               source={require("../../../assets/images/logo.png")}
//               style={styles.headerLogo}
//               resizeMode="contain"
//             />

//             <Text style={styles.headerTitle}>
//               House of Tutor
//             </Text>
//           </View>

//           <View style={styles.headerRight} />
//         </View>

//         <View
//           style={styles.loadingContainer}
//         >
//           <ActivityIndicator
//             size="large"
//             color="#249688"
//           />

//           <Text style={styles.loadingText}>
//             Loading your fees...
//           </Text>
//         </View>
//       </SafeAreaView>
//     );
//   }

//   // =====================================================
//   // MAIN SCREEN
//   // =====================================================
//   // =====================================================
//   // PAYMENT MODAL DERIVED VALUES
//   // =====================================================

//   const payFee =
//     fees.find((f) => f.feeId === payFeeId) || null;

//   const payTargets =
//     payMode === "Full"
//       ? getUnpaidFees().filter(
//           (f) => !hasPendingVerification(f)
//         )
//       : payFee
//       ? [payFee]
//       : [];

//   const payTotal = payTargets.reduce(
//     (sum, f) => sum + (Number(f.remaining) || 0),
//     0
//   );

//   // Unique tutor bank accounts across payable courses
//   const payTutorAccounts = (() => {
//     const seen = {};
//     const out = [];

//     payTargets.forEach((f) => {
//       const key = f.tutorId || f.tutor || f.feeId;

//       if (seen[key]) return;

//       seen[key] = true;

//       out.push({
//         key,
//         tutor: f.tutor,
//         account: f.tutorAccount || null,
//       });
//     });

//     return out;
//   })();


//   return (
//     <SafeAreaView
//       style={styles.container}
//     >
//       <StatusBar
//         barStyle="dark-content"
//         backgroundColor="#FFFFFF"
//       />

//       {/* =================================================
//           HEADER
//       ================================================= */}

//       <View style={styles.header}>
//         <TouchableOpacity
//           onPress={() =>
//             navigation?.goBack()
//           }
//           style={styles.backButton}
//           activeOpacity={0.7}
//         >
//           <Text style={styles.backArrow}>
//             ‹
//           </Text>
//         </TouchableOpacity>

//         <View style={styles.headerCenter}>
//           <Image
//             source={require("../../../assets/images/logo.png")}
//             style={styles.headerLogo}
//             resizeMode="contain"
//           />

//           <Text style={styles.headerTitle}>
//             House of Tutor
//           </Text>
//         </View>

//         <View style={styles.headerRight} />
//       </View>

//       {/* =================================================
//           MAIN SCROLL
//       ================================================= */}

//       <ScrollView
//         showsVerticalScrollIndicator={false}
//         contentContainerStyle={
//           styles.scrollContent
//         }
//         refreshControl={
//           <RefreshControl
//             refreshing={refreshing}
//             onRefresh={onRefresh}
//             colors={["#249688"]}
//             tintColor="#249688"
//           />
//         }
//       >
//         {/* PAGE TITLE */}

//         <View style={styles.pageTitleRow}>
//           <View>
//             <Text style={styles.pageTitle}>
//               My Fee Statement
//             </Text>

//             <Text
//               style={styles.pageSubtitle}
//             >
//               Manage and track your course fees
//             </Text>
//           </View>
//         </View>

//         {/* =================================================
//             OVERALL STATEMENT CARD
//         ================================================= */}

//         <View style={styles.statementCard}>
//           {/* TOP */}

//           <View style={styles.statementTop}>
//             <View
//               style={styles.statementTitleArea}
//             >
//               <Text
//                 style={styles.overallLabel}
//               >
//                 OVERALL STATEMENT
//               </Text>

//               <Text
//                 style={styles.statementTitle}
//               >
//                 Total Balance
//               </Text>
//             </View>
//           </View>

//           {/* TOTAL */}

//           <View
//             style={styles.totalBalanceRow}
//           >
//             <Text style={styles.rsText}>
//               Rs.
//             </Text>

//             <Text
//               style={styles.totalBalance}
//             >
//               {money(totalFee)}
//             </Text>
//           </View>

//           {/* PAID / REMAINING */}

//           <View style={styles.balanceBox}>
//             {/* PAID */}

//             <View style={styles.balanceColumn}>
//               <Text
//                 style={styles.balanceLabel}
//               >
//                 Paid
//               </Text>

//               <Text
//                 style={styles.balancePaid}
//               >
//                 Rs. {money(totalPaid)}
//               </Text>
//             </View>

//             <View
//               style={styles.balanceDivider}
//             />

//             {/* REMAINING */}

//             <View style={styles.balanceColumn}>
//               <Text
//                 style={styles.balanceLabel}
//               >
//                 Remaining
//               </Text>

//               <Text
//                 style={styles.balanceRemaining}
//               >
//                 Rs. {money(totalRemaining)}
//               </Text>
//             </View>
//           </View>

//           {/* =================================================
//               FEE RESPONSIBILITY
//           ================================================= */}

//           {feeResponsibility !== "" && (
//             <View
//               style={
//                 styles.responsibilitySmall
//               }
//             >
//               <Text
//                 style={
//                   styles.responsibilitySmallLabel
//                 }
//               >
//                 Fee Responsibility
//               </Text>

//               <View
//                 style={
//                   styles.responsibilityBadge
//                 }
//               >
//                 <Text
//                   style={
//                     styles.responsibilitySmallValue
//                   }
//                 >
//                   {feeResponsibility ===
//                   "ByMe"
//                     ? "By Me"
//                     : feeResponsibility ===
//                       "ByParent"
//                     ? "By Parent"
//                     : feeResponsibility}
//                 </Text>
//               </View>
//             </View>
//           )}

//           {/* =================================================
//               PAYMENT BUTTONS
//               THESE ARE NOW HERE
//               AFTER FEE RESPONSIBILITY
//           ================================================= */}

//           {feeResponsibility === "ByMe" &&
//             totalRemaining > 0 && (
//               <View
//                 style={
//                   styles.topPaymentArea
//                 }
//               >
//                 {/* PAY FULL */}

//                 <TouchableOpacity
//                   style={
//                     styles.topFullButton
//                   }
//                   onPress={
//                     () => openPayModal("Full")
//                   }
//                   disabled={
//                     paymentLoading !== null
//                   }
//                   activeOpacity={0.8}
//                 >
//                   {paymentLoading ===
//                   "ALL" ? (
//                     <ActivityIndicator
//                       size="small"
//                       color="#FFFFFF"
//                     />
//                   ) : (
//                     <>
//                       <Text
//                         style={
//                           styles.topFullIcon
//                         }
//                       >
//                         ✓
//                       </Text>

//                       <Text
//                         style={
//                           styles.topFullButtonText
//                         }
//                       >
//                         Pay Full
//                       </Text>
//                     </>
//                   )}
//                 </TouchableOpacity>

//                 {/* PAY PARTIAL */}

//                 <TouchableOpacity
//                   style={
//                     styles.topPartialButton
//                   }
//                   onPress={
//                     () => openPayModal("Partial")
//                   }
//                   disabled={
//                     paymentLoading !== null
//                   }
//                   activeOpacity={0.8}
//                 >
//                   <Text
//                     style={
//                       styles.topPartialIcon
//                     }
//                   >
//                     +
//                   </Text>

//                   <Text
//                     style={
//                       styles.topPartialButtonText
//                     }
//                   >
//                     Pay Partial
//                   </Text>
//                 </TouchableOpacity>
//               </View>
//             )}

//         </View>

//         {/* =================================================
//             BY PARENT MESSAGE
//         ================================================= */}

//         {feeResponsibility ===
//           "ByParent" && (
//           <View
//             style={
//               styles.parentMessageBox
//             }
//           >
//             <View
//               style={
//                 styles.parentMessageIcon
//               }
//             >
//               <Text
//                 style={
//                   styles.parentMessageIconText
//                 }
//               >
//                 i
//               </Text>
//             </View>

//             <View
//               style={
//                 styles.parentMessageContent
//               }
//             >
//               <Text
//                 style={
//                   styles.parentMessageTitle
//                 }
//               >
//                 Fee Payment Managed by Parent
//               </Text>

//               <Text
//                 style={
//                   styles.parentMessageText
//                 }
//               >
//                 Fee concerns are discussed
//                 with your parent because
//                 you selected By Parent.
//               </Text>
//             </View>
//           </View>
//         )}

//         {/* =================================================
//             COURSE FEES
//         ================================================= */}

//         <View
//           style={styles.sectionHeaderRow}
//         >
//           <View>
//             <Text
//               style={styles.sectionTitle}
//             >
//               Course Fees
//             </Text>

//             <Text
//               style={styles.sectionSubtitle}
//             >
//               Your enrolled course payments
//             </Text>
//           </View>

//           <View
//             style={styles.courseCountBadge}
//           >
//             <Text
//               style={styles.courseCountText}
//             >
//               {fees.length}
//             </Text>
//           </View>
//         </View>

//         {/* NO COURSE */}

//         {fees.length === 0 && (
//           <View style={styles.noFeeBox}>
//             <View style={styles.noFeeIcon}>
//               <Text
//                 style={styles.noFeeIconText}
//               >
//                 ₨
//               </Text>
//             </View>

//             <Text
//               style={styles.noFeeTitle}
//             >
//               No Course Fee Found
//             </Text>

//             <Text
//               style={styles.noFeeText}
//             >
//               You currently do not have any
//               course fee.
//             </Text>
//           </View>
//         )}

//         {/* COURSE LIST */}

//         {fees.map((fee) =>
//           renderFeeCard(fee)
//         )}
//         {/* =================================================
//             PAYMENT HISTORY
//         ================================================= */}

//         {getPaymentHistory().length > 0 && (
//           <View style={styles.historySection}>
//             <View style={styles.sectionHeaderRow}>
//               <View>
//                 <Text style={styles.sectionTitle}>
//                   Payment History
//                 </Text>

//                 <Text style={styles.sectionSubtitle}>
//                   Submitted proofs and verification status
//                 </Text>
//               </View>

//               <View style={styles.courseCountBadge}>
//                 <Text style={styles.courseCountText}>
//                   {getPaymentHistory().length}
//                 </Text>
//               </View>
//             </View>

//             {getPaymentHistory().map((p) => {
//               const status = paymentStatusOf(p);
//               const proofUrl = fileUrl(p.paymentProofPath);

//               return (
//                 <View
//                   key={p.paymentId}
//                   style={styles.historyCard}
//                 >
//                   <View style={styles.historyTopRow}>
//                     <View style={{ flex: 1 }}>
//                       <Text
//                         style={styles.historyCourse}
//                         numberOfLines={1}
//                       >
//                         {p.course || "Course"}
//                       </Text>

//                       <Text style={styles.historyDate}>
//                         {p.paymentDate
//                           ? new Date(
//                               p.paymentDate
//                             ).toLocaleDateString(undefined, {
//                               year: "numeric",
//                               month: "short",
//                               day: "numeric",
//                             })
//                           : "-"}
//                         {p.paymentType
//                           ? ` • ${p.paymentType}`
//                           : ""}
//                       </Text>
//                     </View>

//                     <Text style={styles.historyAmount}>
//                       Rs. {money(p.amount)}
//                     </Text>
//                   </View>

//                   <View style={styles.historyStatusRow}>
//                     <View
//                       style={[
//                         styles.historyStatusPill,
//                         status === "Accepted" &&
//                           styles.historyStatusAccepted,
//                         status === "Rejected" &&
//                           styles.historyStatusRejected,
//                         status === "Pending" &&
//                           styles.historyStatusPending,
//                       ]}
//                     >
//                       <Text
//                         style={[
//                           styles.historyStatusText,
//                           status === "Accepted" &&
//                             styles.historyStatusTextAccepted,
//                           status === "Rejected" &&
//                             styles.historyStatusTextRejected,
//                           status === "Pending" &&
//                             styles.historyStatusTextPending,
//                         ]}
//                       >
//                         {status === "Pending"
//                           ? "Pending Verification"
//                           : status}
//                       </Text>
//                     </View>

//                     {proofUrl ? (
//                       <TouchableOpacity
//                         style={styles.historyProofButton}
//                         activeOpacity={0.8}
//                         onPress={() =>
//                           openProofPreview(p.paymentProofPath)
//                         }
//                       >
//                         <Icon
//                           name="image-outline"
//                           size={14}
//                           color="#249688"
//                         />
//                         <Text style={styles.historyProofText}>
//                           View Screenshot
//                         </Text>
//                       </TouchableOpacity>
//                     ) : null}
//                   </View>

//                   {status === "Rejected" &&
//                   p.rejectionReason ? (
//                     <View style={styles.historyRejectionBox}>
//                       <Icon
//                         name="alert-circle-outline"
//                         size={14}
//                         color="#EF4444"
//                       />
//                       <Text style={styles.historyRejectionText}>
//                         {p.rejectionReason}
//                       </Text>
//                     </View>
//                   ) : null}

//                   {status === "Rejected" &&
//                   Number(p.remaining) > 0 ? (
//                     <TouchableOpacity
//                       style={styles.resubmitButton}
//                       activeOpacity={0.8}
//                       onPress={() => {
//                         const fee = fees.find(
//                           (f) => f.feeId === p.feeId
//                         );
//                         openPayModal("Partial", fee);
//                       }}
//                     >
//                       <Text style={styles.resubmitButtonText}>
//                         Resubmit Payment Proof
//                       </Text>
//                     </TouchableOpacity>
//                   ) : null}
//                 </View>
//               );
//             })}
//           </View>
//         )}
//       </ScrollView>

//       {/* =================================================
//           PAYMENT SUBMISSION MODAL
//           (payable amount + tutor bank details + screenshot)
//       ================================================= */}
//       <Modal
//         visible={payModalOpen}
//         animationType="slide"
//         transparent
//         onRequestClose={() => {
//           if (!paySubmitting) setPayModalOpen(false);
//         }}
//       >
//         <View style={styles.payModalBg}>
//           <View style={styles.payModalSheet}>
//             <ScrollView
//               showsVerticalScrollIndicator={false}
//               keyboardShouldPersistTaps="handled"
//             >
//               <Text style={styles.payModalTitle}>
//                 {payMode === "Full"
//                   ? "Pay Full Fee"
//                   : "Submit Partial Payment"}
//               </Text>

//               <Text style={styles.payModalSubtitle}>
//                 Transfer the fee to the tutor's account below,
//                 then upload the transaction screenshot as proof
//               </Text>

//               {/* PAYABLE AMOUNT */}

//               <View style={styles.payableBox}>
//                 {payTargets.map((f) => (
//                   <View
//                     key={`amt-${f.feeId}`}
//                     style={styles.payableRow}
//                   >
//                     <Text
//                       style={styles.payableCourse}
//                       numberOfLines={1}
//                     >
//                       {f.course || "Course"}
//                     </Text>
//                     <Text style={styles.payableAmount}>
//                       Rs. {money(f.remaining)}
//                     </Text>
//                   </View>
//                 ))}

//                 <View style={styles.payableTotalRow}>
//                   <Text style={styles.payableTotalLabel}>
//                     {payMode === "Full"
//                       ? "Total Payable"
//                       : "Outstanding"}
//                   </Text>
//                   <Text style={styles.payableTotalValue}>
//                     Rs. {money(payTotal)}
//                   </Text>
//                 </View>
//               </View>

//               {/* TUTOR BANK ACCOUNT DETAILS */}

//               <Text style={styles.paySectionLabel}>
//                 Tutor Bank Account Details
//               </Text>

//               {payTutorAccounts.length === 0 ? (
//                 <View style={styles.bankMissing}>
//                   <Text style={styles.bankMissingText}>
//                     {payTargets[0]?.tutor || "This tutor"} has
//                     not added bank account details yet. Ask
//                     them to open their Payment screen and add
//                     their account.
//                   </Text>
//                 </View>
//               ) : (
//                 payTutorAccounts.map((entry) => (
//                   <View
//                     key={`bank-${entry.key}`}
//                     style={styles.bankBox}
//                   >
//                     <Text style={styles.bankTutorTag}>
//                       {entry.tutor || "Tutor"}
//                     </Text>

//                     {entry.account ? (
//                       <>
//                         <View style={styles.bankRow}>
//                           <Text style={styles.bankLabel}>
//                             Bank
//                           </Text>
//                           <Text style={styles.bankValue}>
//                             {entry.account.bankName}
//                           </Text>
//                         </View>

//                         <View style={styles.bankRow}>
//                           <Text style={styles.bankLabel}>
//                             Account Holder
//                           </Text>
//                           <Text style={styles.bankValue}>
//                             {entry.account.accountHolderName}
//                           </Text>
//                         </View>

//                         <View style={styles.bankRow}>
//                           <Text style={styles.bankLabel}>
//                             Account No.
//                           </Text>
//                           <Text style={styles.bankValue}>
//                             {entry.account.accountNumber}
//                           </Text>
//                         </View>
//                       </>
//                     ) : (
//                       <Text style={styles.bankMissingText}>
//                         {entry.tutor || "This tutor"} has not
//                         added bank account details yet.
//                       </Text>
//                     )}
//                   </View>
//                 ))
//               )}

//               {/* AMOUNT (partial only) */}

//               {payMode === "Partial" && (
//                 <>
//                   <Text style={styles.paySectionLabel}>
//                     Payment Amount *
//                   </Text>

//                   <TextInput
//                     style={styles.payAmountInput}
//                     placeholder="Enter amount"
//                     placeholderTextColor="#94A3B8"
//                     keyboardType="numeric"
//                     value={payAmount}
//                     editable={!paySubmitting}
//                     onChangeText={setPayAmount}
//                   />
//                 </>
//               )}

//               {/* TRANSACTION REFERENCE (optional) */}

//               <Text style={styles.paySectionLabel}>
//                 Transaction Reference (optional)
//               </Text>

//               <TextInput
//                 style={styles.payReferenceInput}
//                 placeholder="e.g. bank transaction ID"
//                 placeholderTextColor="#94A3B8"
//                 value={payReference}
//                 editable={!paySubmitting}
//                 maxLength={100}
//                 onChangeText={setPayReference}
//               />

//               {/* SCREENSHOT */}

//               <Text style={styles.paySectionLabel}>
//                 Payment Screenshot *
//               </Text>

//               {payScreenshot ? (
//                 <View style={styles.screenshotPreviewRow}>
//                   <Image
//                     source={{ uri: payScreenshot.uri }}
//                     style={styles.screenshotPreviewThumb}
//                     resizeMode="cover"
//                   />

//                   <View style={{ flex: 1 }}>
//                     <Text style={styles.screenshotName}>
//                       Screenshot selected
//                     </Text>
//                     <Text style={styles.screenshotHint}>
//                       Tap change to replace it
//                     </Text>
//                   </View>

//                   <TouchableOpacity
//                     style={styles.screenshotChangeButton}
//                     activeOpacity={0.8}
//                     disabled={paySubmitting}
//                     onPress={pickScreenshot}
//                   >
//                     <Text style={styles.screenshotChangeText}>
//                       Change
//                     </Text>
//                   </TouchableOpacity>
//                 </View>
//               ) : (
//                 <TouchableOpacity
//                   style={styles.screenshotPickerButton}
//                   activeOpacity={0.8}
//                   disabled={paySubmitting}
//                   onPress={pickScreenshot}
//                 >
//                   <Icon
//                     name="camera-outline"
//                     size={20}
//                     color="#249688"
//                   />
//                   <Text style={styles.screenshotPickerText}>
//                     Upload Transaction Screenshot
//                   </Text>
//                 </TouchableOpacity>
//               )}

//               {/* ACTIONS */}

//               <View style={styles.payModalActions}>
//                 <TouchableOpacity
//                   style={styles.payCancelBtn}
//                   activeOpacity={0.8}
//                   disabled={paySubmitting}
//                   onPress={() => setPayModalOpen(false)}
//                 >
//                   <Text style={styles.payCancelText}>
//                     Cancel
//                   </Text>
//                 </TouchableOpacity>

//                 <TouchableOpacity
//                   style={styles.paySubmitBtn}
//                   activeOpacity={0.8}
//                   disabled={paySubmitting}
//                   onPress={submitPayment}
//                 >
//                   {paySubmitting ? (
//                     <ActivityIndicator
//                       size="small"
//                       color="#FFFFFF"
//                     />
//                   ) : (
//                     <Text style={styles.paySubmitText}>
//                       Submit Payment
//                     </Text>
//                   )}
//                 </TouchableOpacity>
//               </View>
//             </ScrollView>
//           </View>
//         </View>
//       </Modal>

//       {/* =================================================
//           SCREENSHOT PREVIEW MODAL (history)
//       ================================================= */}
//       <Modal
//         visible={previewVisible}
//         animationType="fade"
//         transparent
//         onRequestClose={() => setPreviewVisible(false)}
//       >
//         <View style={styles.previewBg}>
//           <View style={styles.previewHeader}>
//             <Text style={styles.previewTitle}>
//               Payment Screenshot
//             </Text>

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
//                 color="#249688"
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
//                 <Icon
//                   name="image-off-outline"
//                   size={48}
//                   color="#94A3B8"
//                 />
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
// };

// export default StudentFee;

// // =====================================================
// // STYLES
// // =====================================================

// const styles = StyleSheet.create({
//   // =====================================================
//   // MAIN
//   // =====================================================

//   container: {
//     flex: 1,
//     backgroundColor: "#F8FAFC",
//   },

//   // =====================================================
//   // HEADER
//   // =====================================================

//   header: {
//     height: 68,
//     backgroundColor: "#FFFFFF",
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     paddingHorizontal: 16,
//     borderBottomWidth: 1,
//     borderBottomColor: "#E5E7EB",
//   },

//   backButton: {
//     width: 40,
//     height: 40,
//     borderRadius: 12,
//     backgroundColor: "#F1F5F9",
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   backArrow: {
//     color: "#07152E",
//     fontSize: 35,
//     lineHeight: 36,
//     marginTop: -4,
//   },

//   headerCenter: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   headerLogo: {
//     width: 31,
//     height: 31,
//     marginRight: 7,
//   },

//   headerTitle: {
//     color: "#07152E",
//     fontSize: 15,
//     fontWeight: "800",
//   },

//   headerRight: {
//     width: 40,
//   },

//   // =====================================================
//   // LOADING
//   // =====================================================

//   loadingContainer: {
//     flex: 1,
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   loadingText: {
//     marginTop: 10,
//     color: "#64748B",
//     fontSize: 14,
//   },

//   // =====================================================
//   // SCROLL
//   // =====================================================

//   scrollContent: {
//     paddingHorizontal: 16,
//     paddingTop: 18,
//     paddingBottom: 40,
//   },

//   // =====================================================
//   // PAGE TITLE
//   // =====================================================

//   pageTitleRow: {
//     marginBottom: 16,
//   },

//   pageTitle: {
//     color: "#07152E",
//     fontSize: 24,
//     fontWeight: "800",
//     marginBottom: 4,
//   },

//   pageSubtitle: {
//     color: "#64748B",
//     fontSize: 13,
//   },

//   // =====================================================
//   // OVERALL STATEMENT CARD
//   // =====================================================

//   statementCard: {
//     backgroundColor: "#0E172B",
//     borderRadius: 20,
//     padding: 18,
//     marginBottom: 20,
//     elevation: 4,
//     shadowColor: "#000",
//     shadowOffset: {
//       width: 0,
//       height: 3,
//     },
//     shadowOpacity: 0.15,
//     shadowRadius: 6,
//   },

//   statementTop: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//   },

//   statementTitleArea: {
//     flex: 1,
//   },

//   overallLabel: {
//     color: "#94A3B8",
//     fontSize: 10,
//     fontWeight: "800",
//     letterSpacing: 1.1,
//     marginBottom: 4,
//   },

//   statementTitle: {
//     color: "#FFFFFF",
//     fontSize: 20,
//     fontWeight: "800",
//   },

//   // =====================================================
//   // TOTAL BALANCE
//   // =====================================================

//   totalBalanceRow: {
//     flexDirection: "row",
//     alignItems: "baseline",
//     marginTop: 20,
//     marginBottom: 16,
//   },

//   rsText: {
//     color: "#94A3B8",
//     fontSize: 17,
//     marginRight: 6,
//   },

//   totalBalance: {
//     color: "#FFFFFF",
//     fontSize: 32,
//     fontWeight: "800",
//   },

//   // =====================================================
//   // BALANCE BOX
//   // =====================================================

//   balanceBox: {
//     backgroundColor: "#1C263B",
//     borderRadius: 14,
//     minHeight: 72,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-around",
//     paddingVertical: 12,
//   },

//   balanceColumn: {
//     flex: 1,
//     alignItems: "center",
//   },

//   balanceLabel: {
//     color: "#A8B2C3",
//     fontSize: 12,
//     marginBottom: 4,
//   },

//   balancePaid: {
//     color: "#4ADE80",
//     fontSize: 15,
//     fontWeight: "800",
//   },

//   balanceRemaining: {
//     color: "#F87171",
//     fontSize: 15,
//     fontWeight: "800",
//   },

//   balanceDivider: {
//     width: 1,
//     height: 34,
//     backgroundColor: "#475166",
//   },

//   // =====================================================
//   // RESPONSIBILITY
//   // =====================================================

//   responsibilitySmall: {
//     marginTop: 12,
//     backgroundColor: "#172238",
//     borderRadius: 10,
//     paddingHorizontal: 11,
//     paddingVertical: 9,
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//   },

//   responsibilitySmallLabel: {
//     color: "#A8B2C3",
//     fontSize: 11,
//   },

//   responsibilityBadge: {
//     backgroundColor: "#20354A",
//     borderRadius: 7,
//     paddingHorizontal: 9,
//     paddingVertical: 4,
//   },

//   responsibilitySmallValue: {
//     color: "#5EEAD4",
//     fontSize: 11,
//     fontWeight: "800",
//   },

//   // =====================================================
//   // TOP PAYMENT BUTTONS
//   // =====================================================

//   topPaymentArea: {
//     flexDirection: "row",
//     marginTop: 13,
//   },

//   topFullButton: {
//     flex: 1,
//     height: 44,
//     borderRadius: 10,
//     backgroundColor: "#249688",
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     marginRight: 5,
//   },

//   topFullIcon: {
//     color: "#FFFFFF",
//     fontSize: 16,
//     fontWeight: "900",
//     marginRight: 6,
//   },

//   topFullButtonText: {
//     color: "#FFFFFF",
//     fontSize: 13,
//     fontWeight: "800",
//   },

//   topPartialButton: {
//     flex: 1,
//     height: 44,
//     borderRadius: 10,
//     backgroundColor: "#FFFFFF",
//     borderWidth: 1,
//     borderColor: "#CBD5E1",
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     marginLeft: 5,
//   },

//   topPartialIcon: {
//     color: "#249688",
//     fontSize: 18,
//     fontWeight: "700",
//     marginRight: 6,
//   },

//   topPartialButtonText: {
//     color: "#FFFFFF",
//     fontSize: 13,
//     fontWeight: "800",
//     color: "#07152E",
//   },

//   // =====================================================
//   // PARTIAL PAYMENT PANEL
//   // =====================================================

//   partialPaymentPanel: {
//     marginTop: 12,
//     backgroundColor: "#F8FAFC",
//     borderRadius: 13,
//     padding: 13,
//     borderWidth: 1,
//     borderColor: "#334155",
//   },

//   partialPanelHeader: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "flex-start",
//     marginBottom: 12,
//   },

//   partialPanelTitle: {
//     color: "#FFFFFF",
//     fontSize: 14,
//     fontWeight: "800",
//   },

//   partialPanelSubtitle: {
//     color: "#94A3B8",
//     fontSize: 11,
//     marginTop: 3,
//   },

//   closePartialButton: {
//     width: 28,
//     height: 28,
//     borderRadius: 8,
//     backgroundColor: "#E2E8F0",
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   closePartialText: {
//     color: "#475569",
//     fontSize: 22,
//     lineHeight: 23,
//   },

//   selectCourseLabel: {
//     color: "#07152E",
//     fontSize: 11,
//     fontWeight: "800",
//     marginBottom: 7,
//   },

//   partialCourseList: {
//     marginBottom: 11,
//   },

//   partialCourseItem: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 9,
//     padding: 10,
//     marginBottom: 7,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//   },

//   partialCourseItemSelected: {
//     borderColor: "#249688",
//     backgroundColor: "#E8F7F5",
//   },

//   partialCourseLeft: {
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   courseSelectCircle: {
//     width: 21,
//     height: 21,
//     borderRadius: 11,
//     borderWidth: 1.5,
//     borderColor: "#CBD5E1",
//     justifyContent: "center",
//     alignItems: "center",
//     marginRight: 9,
//   },

//   courseSelectCircleSelected: {
//     backgroundColor: "#249688",
//     borderColor: "#249688",
//   },

//   courseSelectCheck: {
//     color: "#FFFFFF",
//     fontSize: 12,
//     fontWeight: "900",
//   },

//   partialCourseInfo: {
//     flex: 1,
//   },

//   partialCourseName: {
//     color: "#07152E",
//     fontSize: 12,
//     fontWeight: "800",
//     marginBottom: 2,
//   },

//   partialCourseRemaining: {
//     color: "#64748B",
//     fontSize: 10,
//   },

//   partialAmountLabel: {
//     color: "#07152E",
//     fontSize: 11,
//     fontWeight: "800",
//     marginBottom: 7,
//   },

//   partialAmountInput: {
//     height: 43,
//     backgroundColor: "#FFFFFF",
//     borderWidth: 1,
//     borderColor: "#CBD5E1",
//     borderRadius: 9,
//     paddingHorizontal: 12,
//     color: "#07152E",
//     fontSize: 13,
//     marginBottom: 9,
//   },

//   submitPartialButton: {
//     height: 43,
//     backgroundColor: "#07152E",
//     borderRadius: 9,
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   submitPartialText: {
//     color: "#FFFFFF",
//     fontSize: 13,
//     fontWeight: "800",
//   },

//   // =====================================================
//   // PARENT MESSAGE
//   // =====================================================

//   parentMessageBox: {
//     backgroundColor: "#FFF7ED",
//     borderRadius: 14,
//     padding: 13,
//     marginBottom: 20,
//     borderWidth: 1,
//     borderColor: "#FED7AA",
//     flexDirection: "row",
//     alignItems: "flex-start",
//   },

//   parentMessageIcon: {
//     width: 28,
//     height: 28,
//     borderRadius: 14,
//     backgroundColor: "#FFEDD5",
//     justifyContent: "center",
//     alignItems: "center",
//     marginRight: 10,
//   },

//   parentMessageIconText: {
//     color: "#C2410C",
//     fontSize: 15,
//     fontWeight: "800",
//   },

//   parentMessageContent: {
//     flex: 1,
//   },

//   parentMessageTitle: {
//     color: "#9A3412",
//     fontSize: 13,
//     fontWeight: "800",
//     marginBottom: 3,
//   },

//   parentMessageText: {
//     color: "#7C2D12",
//     fontSize: 12,
//     lineHeight: 18,
//   },

//   // =====================================================
//   // SECTION HEADER
//   // =====================================================

//   sectionHeaderRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     marginBottom: 12,
//   },

//   sectionTitle: {
//     color: "#07152E",
//     fontSize: 20,
//     fontWeight: "800",
//     marginBottom: 2,
//   },

//   sectionSubtitle: {
//     color: "#64748B",
//     fontSize: 12,
//   },

//   courseCountBadge: {
//     minWidth: 30,
//     height: 30,
//     borderRadius: 10,
//     backgroundColor: "#E6F7F4",
//     justifyContent: "center",
//     alignItems: "center",
//     paddingHorizontal: 8,
//   },

//   courseCountText: {
//     color: "#249688",
//     fontSize: 13,
//     fontWeight: "800",
//   },

//   // =====================================================
//   // COURSE CARD
//   // =====================================================

//   courseCard: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 18,
//     padding: 16,
//     marginBottom: 14,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     elevation: 2,
//     shadowColor: "#000",
//     shadowOffset: {
//       width: 0,
//       height: 2,
//     },
//     shadowOpacity: 0.05,
//     shadowRadius: 4,
//   },

//   courseHeader: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "flex-start",
//   },

//   courseTitleArea: {
//     flex: 1,
//     paddingRight: 8,
//   },

//   courseTitle: {
//     color: "#07152E",
//     fontSize: 17,
//     fontWeight: "800",
//     marginBottom: 7,
//   },

//   tutorRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     flex: 1,
//   },

//   tutorIconCircle: {
//     width: 24,
//     height: 24,
//     borderRadius: 12,
//     backgroundColor: "#E8F7F5",
//     justifyContent: "center",
//     alignItems: "center",
//     marginRight: 7,
//   },

//   tutorIcon: {
//     color: "#249688",
//     fontSize: 11,
//     fontWeight: "800",
//   },

//   tutorName: {
//     color: "#64748B",
//     fontSize: 12,
//     flex: 1,
//   },

//   // =====================================================
//   // PENDING
//   // =====================================================

//   pendingBadge: {
//     backgroundColor: "#FEF3C7",
//     borderRadius: 15,
//     paddingHorizontal: 9,
//     paddingVertical: 5,
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   pendingDot: {
//     width: 6,
//     height: 6,
//     borderRadius: 3,
//     backgroundColor: "#D97706",
//     marginRight: 5,
//   },

//   pendingBadgeText: {
//     color: "#B45309",
//     fontSize: 10,
//     fontWeight: "800",
//   },

//   // =====================================================
//   // PAID
//   // =====================================================

//   paidBadge: {
//     backgroundColor: "#DCFCE7",
//     borderRadius: 15,
//     paddingHorizontal: 9,
//     paddingVertical: 5,
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   paidDot: {
//     width: 6,
//     height: 6,
//     borderRadius: 3,
//     backgroundColor: "#16A34A",
//     marginRight: 5,
//   },

//   paidBadgeText: {
//     color: "#15803D",
//     fontSize: 10,
//     fontWeight: "800",
//   },

//   // =====================================================
//   // DIVIDER
//   // =====================================================

//   courseDivider: {
//     height: 1,
//     backgroundColor: "#E5E7EB",
//     marginVertical: 14,
//   },

//   // =====================================================
//   // COURSE FEES
//   // =====================================================

//   courseFeeRow: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//   },

//   courseFeeColumn: {
//     flex: 1,
//   },

//   courseFeeLabel: {
//     color: "#64748B",
//     fontSize: 11,
//     marginBottom: 4,
//   },

//   courseTotal: {
//     color: "#07152E",
//     fontSize: 14,
//     fontWeight: "800",
//   },

//   coursePaid: {
//     color: "#16A34A",
//     fontSize: 14,
//     fontWeight: "800",
//   },

//   courseRemaining: {
//     color: "#DC2626",
//     fontSize: 14,
//     fontWeight: "800",
//   },

//   // =====================================================
//   // FULLY PAID
//   // =====================================================

//   fullyPaidBox: {
//     marginTop: 14,
//     backgroundColor: "#F0FDF4",
//     borderRadius: 10,
//     paddingVertical: 9,
//     paddingHorizontal: 11,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     borderWidth: 1,
//     borderColor: "#DCFCE7",
//   },

//   successCircle: {
//     width: 21,
//     height: 21,
//     borderRadius: 11,
//     backgroundColor: "#16A34A",
//     justifyContent: "center",
//     alignItems: "center",
//     marginRight: 7,
//   },

//   successCheck: {
//     color: "#FFFFFF",
//     fontSize: 12,
//     fontWeight: "900",
//   },

//   fullyPaidText: {
//     color: "#15803D",
//     fontSize: 12,
//     fontWeight: "800",
//   },

//   // =====================================================
//   // NO FEE
//   // =====================================================

//   noFeeBox: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 16,
//     paddingVertical: 28,
//     paddingHorizontal: 20,
//     alignItems: "center",
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//   },

//   noFeeIcon: {
//     width: 46,
//     height: 46,
//     borderRadius: 14,
//     backgroundColor: "#E8F7F5",
//     justifyContent: "center",
//     alignItems: "center",
//     marginBottom: 10,
//   },

//   noFeeIconText: {
//     color: "#249688",
//     fontSize: 21,
//     fontWeight: "800",
//   },

//   noFeeTitle: {
//     color: "#07152E",
//     fontSize: 16,
//     fontWeight: "800",
//     marginBottom: 5,
//   },

//   noFeeText: {
//     color: "#64748B",
//     fontSize: 12,
//     textAlign: "center",
//     lineHeight: 18,
//   },

//   // =====================================================
//   // PER-COURSE PAY + VERIFICATION CHIP
//   // =====================================================

//   verificationPendingBox: {
//     flexDirection: "row",
//     alignItems: "center",
//     gap: 6,
//     backgroundColor: "#FEF3C7",
//     borderWidth: 1,
//     borderColor: "#FDE68A",
//     borderRadius: 8,
//     paddingHorizontal: 10,
//     paddingVertical: 7,
//     marginTop: 10,
//   },

//   verificationPendingText: {
//     fontSize: 11,
//     fontWeight: "600",
//     color: "#B45309",
//     flex: 1,
//   },

//   coursePayButton: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     gap: 6,
//     backgroundColor: "#249688",
//     borderRadius: 10,
//     paddingVertical: 11,
//     marginTop: 10,
//   },

//   coursePayButtonText: {
//     color: "#FFFFFF",
//     fontSize: 13,
//     fontWeight: "800",
//   },

//   // =====================================================
//   // PAYMENT HISTORY
//   // =====================================================

//   historySection: {
//     marginTop: 22,
//   },

//   historyCard: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 14,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     padding: 14,
//     marginBottom: 10,
//   },

//   historyTopRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//   },

//   historyCourse: {
//     fontSize: 14,
//     fontWeight: "700",
//     color: "#0F172A",
//   },

//   historyDate: {
//     fontSize: 11,
//     color: "#94A3B8",
//     marginTop: 2,
//   },

//   historyAmount: {
//     fontSize: 15,
//     fontWeight: "800",
//     color: "#0F172A",
//   },

//   historyStatusRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     marginTop: 10,
//   },

//   historyStatusPill: {
//     paddingHorizontal: 10,
//     paddingVertical: 4,
//     borderRadius: 12,
//     borderWidth: 1,
//   },

//   historyStatusAccepted: {
//     backgroundColor: "#ECFDF5",
//     borderColor: "#A7F3D0",
//   },

//   historyStatusRejected: {
//     backgroundColor: "#FEF2F2",
//     borderColor: "#FECACA",
//   },

//   historyStatusPending: {
//     backgroundColor: "#FEF3C7",
//     borderColor: "#FDE68A",
//   },

//   historyStatusText: {
//     fontSize: 11,
//     fontWeight: "700",
//   },

//   historyStatusTextAccepted: {
//     color: "#047857",
//   },

//   historyStatusTextRejected: {
//     color: "#B91C1C",
//   },

//   historyStatusTextPending: {
//     color: "#B45309",
//   },

//   historyProofButton: {
//     flexDirection: "row",
//     alignItems: "center",
//     gap: 4,
//   },

//   historyProofText: {
//     fontSize: 12,
//     fontWeight: "600",
//     color: "#249688",
//   },

//   historyRejectionBox: {
//     flexDirection: "row",
//     alignItems: "flex-start",
//     gap: 6,
//     backgroundColor: "#FEF2F2",
//     borderWidth: 1,
//     borderColor: "#FECACA",
//     borderRadius: 8,
//     padding: 9,
//     marginTop: 10,
//   },

//   historyRejectionText: {
//     flex: 1,
//     fontSize: 12,
//     color: "#B91C1C",
//     lineHeight: 17,
//   },

//   resubmitButton: {
//     marginTop: 10,
//     backgroundColor: "#249688",
//     borderRadius: 9,
//     paddingVertical: 9,
//     alignItems: "center",
//   },

//   resubmitButtonText: {
//     color: "#FFFFFF",
//     fontSize: 12,
//     fontWeight: "800",
//   },

//   // =====================================================
//   // PAYMENT SUBMISSION MODAL
//   // =====================================================

//   payModalBg: {
//     flex: 1,
//     backgroundColor: "rgba(15, 23, 42, 0.6)",
//     justifyContent: "flex-end",
//   },

//   payModalSheet: {
//     backgroundColor: "#FFFFFF",
//     borderTopLeftRadius: 24,
//     borderTopRightRadius: 24,
//     padding: 22,
//     maxHeight: "92%",
//   },

//   payModalTitle: {
//     fontSize: 18,
//     fontWeight: "800",
//     color: "#0F172A",
//     textAlign: "center",
//   },

//   payModalSubtitle: {
//     fontSize: 12,
//     color: "#64748B",
//     textAlign: "center",
//     marginTop: 5,
//     marginBottom: 16,
//     lineHeight: 17,
//   },

//   payableBox: {
//     backgroundColor: "#F8FAFC",
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     borderRadius: 12,
//     padding: 12,
//     marginBottom: 14,
//   },

//   payableRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     paddingVertical: 3,
//   },

//   payableCourse: {
//     flex: 1,
//     fontSize: 13,
//     color: "#334155",
//     fontWeight: "600",
//     marginRight: 8,
//   },

//   payableAmount: {
//     fontSize: 13,
//     color: "#64748B",
//     fontWeight: "700",
//   },

//   payableTotalRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     borderTopWidth: 1,
//     borderTopColor: "#E2E8F0",
//     marginTop: 8,
//     paddingTop: 9,
//   },

//   payableTotalLabel: {
//     fontSize: 13,
//     fontWeight: "700",
//     color: "#0F172A",
//   },

//   payableTotalValue: {
//     fontSize: 16,
//     fontWeight: "800",
//     color: "#249688",
//   },

//   paySectionLabel: {
//     fontSize: 12,
//     fontWeight: "700",
//     color: "#475569",
//     marginBottom: 7,
//     marginTop: 4,
//   },

//   bankBox: {
//     backgroundColor: "#FFFFFF",
//     borderWidth: 1,
//     borderColor: "#CBD5E1",
//     borderRadius: 12,
//     padding: 12,
//     marginBottom: 10,
//   },

//   bankTutorTag: {
//     fontSize: 12,
//     fontWeight: "800",
//     color: "#249688",
//     marginBottom: 8,
//   },

//   bankRow: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     paddingVertical: 3,
//   },

//   bankLabel: {
//     fontSize: 12,
//     color: "#64748B",
//     fontWeight: "500",
//   },

//   bankValue: {
//     fontSize: 12,
//     color: "#0F172A",
//     fontWeight: "700",
//     maxWidth: "62%",
//     textAlign: "right",
//   },

//   bankMissing: {
//     backgroundColor: "#FFFBEB",
//     borderWidth: 1,
//     borderColor: "#FDE68A",
//     borderRadius: 12,
//     padding: 12,
//     marginBottom: 10,
//   },

//   bankMissingText: {
//     fontSize: 12,
//     color: "#92400E",
//     lineHeight: 17,
//   },

//   payAmountInput: {
//     backgroundColor: "#F8FAFC",
//     borderWidth: 1,
//     borderColor: "#CBD5E1",
//     borderRadius: 12,
//     paddingHorizontal: 16,
//     height: 48,
//     fontSize: 16,
//     fontWeight: "700",
//     color: "#0F172A",
//     marginBottom: 6,
//   },

//   payReferenceInput: {
//     backgroundColor: "#F8FAFC",
//     borderWidth: 1,
//     borderColor: "#CBD5E1",
//     borderRadius: 12,
//     paddingHorizontal: 16,
//     height: 46,
//     fontSize: 14,
//     color: "#0F172A",
//     marginBottom: 6,
//   },

//   screenshotPickerButton: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     gap: 8,
//     borderWidth: 1.5,
//     borderStyle: "dashed",
//     borderColor: "#249688",
//     backgroundColor: "#F0FDFA",
//     borderRadius: 12,
//     paddingVertical: 14,
//     marginBottom: 8,
//   },

//   screenshotPickerText: {
//     fontSize: 13,
//     fontWeight: "700",
//     color: "#249688",
//   },

//   screenshotPreviewRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     gap: 10,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     backgroundColor: "#F8FAFC",
//     borderRadius: 12,
//     padding: 10,
//     marginBottom: 8,
//   },

//   screenshotPreviewThumb: {
//     width: 52,
//     height: 52,
//     borderRadius: 8,
//     backgroundColor: "#E2E8F0",
//   },

//   screenshotName: {
//     fontSize: 13,
//     fontWeight: "700",
//     color: "#0F172A",
//   },

//   screenshotHint: {
//     fontSize: 11,
//     color: "#94A3B8",
//     marginTop: 2,
//   },

//   screenshotChangeButton: {
//     paddingHorizontal: 12,
//     paddingVertical: 7,
//     borderRadius: 8,
//     borderWidth: 1,
//     borderColor: "#CBD5E1",
//     backgroundColor: "#FFFFFF",
//   },

//   screenshotChangeText: {
//     fontSize: 12,
//     fontWeight: "700",
//     color: "#475569",
//   },

//   payModalActions: {
//     flexDirection: "row",
//     gap: 12,
//     marginTop: 12,
//     marginBottom: 8,
//   },

//   payCancelBtn: {
//     flex: 1,
//     paddingVertical: 13,
//     borderRadius: 12,
//     backgroundColor: "#F1F5F9",
//     alignItems: "center",
//   },

//   payCancelText: {
//     color: "#475569",
//     fontWeight: "700",
//     fontSize: 14,
//   },

//   paySubmitBtn: {
//     flex: 1.4,
//     paddingVertical: 13,
//     borderRadius: 12,
//     backgroundColor: "#249688",
//     alignItems: "center",
//   },

//   paySubmitText: {
//     color: "#FFFFFF",
//     fontWeight: "800",
//     fontSize: 14,
//   },

//   // =====================================================
//   // SCREENSHOT PREVIEW (full screen)
//   // =====================================================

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
















































// // import React, { useEffect, useState } from "react";

// // import {
// //   View,
// //   Text,
// //   StyleSheet,
// //   ScrollView,
// //   SafeAreaView,
// //   TouchableOpacity,
// //   TextInput,
// //   Alert,
// //   ActivityIndicator,
// //   RefreshControl,
// //   StatusBar,
// //   Image,
// // } from "react-native";

// // import AsyncStorage from "@react-native-async-storage/async-storage";
// // import axios from "axios";

// // import { BASE_URL } from "../../config/api";

// // // =====================================================
// // // STUDENT FEE SCREEN
// // // =====================================================

// // const StudentFee = ({ navigation }) => {
// //   // =====================================================
// //   // STUDENT INFORMATION
// //   // =====================================================

// //   const [studentId, setStudentId] = useState(null);
// //   const [studentName, setStudentName] = useState("");

// //   // =====================================================
// //   // FEE RESPONSIBILITY
// //   // ByMe / ByParent
// //   // =====================================================

// //   const [feeResponsibility, setFeeResponsibility] = useState("");

// //   // =====================================================
// //   // COURSE FEES
// //   // =====================================================

// //   const [fees, setFees] = useState([]);

// //   // =====================================================
// //   // TOTALS
// //   // =====================================================

// //   const [totalFee, setTotalFee] = useState(0);
// //   const [totalPaid, setTotalPaid] = useState(0);
// //   const [totalRemaining, setTotalRemaining] = useState(0);

// //   // =====================================================
// //   // LOADING
// //   // =====================================================

// //   const [loading, setLoading] = useState(true);
// //   const [refreshing, setRefreshing] = useState(false);

// //   // =====================================================
// //   // PAYMENT LOADING
// //   // =====================================================

// //   const [paymentLoading, setPaymentLoading] = useState(null);

// //   // =====================================================
// //   // PARTIAL PAYMENT
// //   // =====================================================

// //   const [partialAmount, setPartialAmount] = useState("");
// //   const [partialPaymentOpen, setPartialPaymentOpen] = useState(false);

// //   // Selected course for partial payment
// //   const [selectedPartialFeeId, setSelectedPartialFeeId] = useState(null);

// //   // =====================================================
// //   // GET TOKEN
// //   // =====================================================

// //   const getToken = async () => {
// //     const token = await AsyncStorage.getItem("token");
// //     return token;
// //   };

// //   // =====================================================
// //   // GET STUDENT FEE
// //   //
// //   // GET /api/Student/student-fee
// //   // =====================================================

// //   const getStudentFee = async (showLoader = true) => {
// //     try {
// //       if (showLoader) {
// //         setLoading(true);
// //       }

// //       const token = await getToken();

// //       if (!token) {
// //         Alert.alert(
// //           "Login Required",
// //           "Your login session has expired. Please login again."
// //         );
// //         return;
// //       }

// //       const response = await axios.get(
// //         `${BASE_URL}/Student/student-fee`,
// //         {
// //           headers: {
// //             Authorization: `Bearer ${token}`,
// //           },
// //         }
// //       );

// //       const data = response.data;

// //       console.log("=================================");
// //       console.log("Student Fee Response:");
// //       console.log(data);
// //       console.log("=================================");

// //       setStudentId(data.studentId ?? null);

// //       setStudentName(
// //         data.studentName || "Student"
// //       );

// //       setFeeResponsibility(
// //         data.feeResponsibility || ""
// //       );

// //       setTotalFee(
// //         Number(data.totalFee) || 0
// //       );

// //       setTotalPaid(
// //         Number(data.totalPaid) || 0
// //       );

// //       setTotalRemaining(
// //         Number(data.totalRemaining) || 0
// //       );

// //       setFees(
// //         Array.isArray(data.courses)
// //           ? data.courses
// //           : []
// //       );
// //     } catch (error) {
// //       console.log(
// //         "Get Student Fee Error:",
// //         error?.response?.data || error.message
// //       );

// //       let message =
// //         error?.response?.data?.message ||
// //         error?.response?.data ||
// //         "Unable to load your course fee.";

// //       if (typeof message !== "string") {
// //         message = "Unable to load your course fee.";
// //       }

// //       Alert.alert("Error", message);
// //     } finally {
// //       setLoading(false);
// //     }
// //   };

// //   // =====================================================
// //   // REFRESH
// //   // =====================================================

// //   const onRefresh = async () => {
// //     setRefreshing(true);

// //     await getStudentFee(false);

// //     setRefreshing(false);
// //   };

// //   // =====================================================
// //   // LOAD SCREEN
// //   // =====================================================

// //   useEffect(() => {
// //     getStudentFee();
// //   }, []);

// //   // =====================================================
// //   // FORMAT MONEY
// //   // =====================================================

// //   const money = (value) => {
// //     return Number(value || 0).toLocaleString();
// //   };

// //   // =====================================================
// //   // GET UNPAID COURSES
// //   // =====================================================

// //   const getUnpaidFees = () => {
// //     return fees.filter(
// //       (fee) => Number(fee.remaining) > 0
// //     );
// //   };

// //   // =====================================================
// //   // SEND STUDENT PAYMENT
// //   //
// //   // POST /api/Student/student-send-payment
// //   //
// //   // API REMAINS EXACTLY THE SAME
// //   // =====================================================

// //   const sendStudentPayment = async (
// //     fee,
// //     amount
// //   ) => {
// //     try {
// //       if (!amount || Number(amount) <= 0) {
// //         Alert.alert(
// //           "Invalid Amount",
// //           "Please enter a valid payment amount."
// //         );
// //         return false;
// //       }

// //       const remaining =
// //         Number(fee.remaining) || 0;

// //       if (Number(amount) > remaining) {
// //         Alert.alert(
// //           "Invalid Amount",
// //           "Payment amount cannot be greater than remaining fee."
// //         );
// //         return false;
// //       }

// //       const token = await getToken();

// //       if (!token) {
// //         Alert.alert(
// //           "Login Required",
// //           "Your login session has expired. Please login again."
// //         );
// //         return false;
// //       }

// //       setPaymentLoading(fee.feeId);

// //       const response = await axios.post(
// //         `${BASE_URL}/Student/student-send-payment`,
// //         {
// //           feeId: fee.feeId,
// //           amount: Number(amount),
// //         },
// //         {
// //           headers: {
// //             Authorization: `Bearer ${token}`,
// //             "Content-Type": "application/json",
// //           },
// //         }
// //       );

// //       console.log(
// //         "Student Payment Response:",
// //         response.data
// //       );

// //       return true;
// //     } catch (error) {
// //       console.log(
// //         "Student Payment Error:",
// //         error?.response?.data || error.message
// //       );

// //       let message =
// //         error?.response?.data?.message ||
// //         error?.response?.data ||
// //         "Payment could not be processed.";

// //       if (typeof message !== "string") {
// //         message =
// //           "Payment could not be processed.";
// //       }

// //       Alert.alert(
// //         "Payment Error",
// //         message
// //       );

// //       return false;
// //     } finally {
// //       setPaymentLoading(null);
// //     }
// //   };

// //   // =====================================================
// //   // PAY FULL
// //   //
// //   // Pays remaining amount of ALL unpaid courses.
// //   // Uses the SAME existing API for every fee.
// //   // =====================================================

// //   const handleFullPayment = () => {
// //     const unpaidFees = getUnpaidFees();

// //     if (unpaidFees.length === 0) {
// //       Alert.alert(
// //         "Already Paid",
// //         "All course fees have already been fully paid."
// //       );
// //       return;
// //     }

// //     Alert.alert(
// //       "Confirm Full Payment",
// //       `Are you sure you want to pay the full remaining fee?\n\n` +
// //         `Total Remaining: Rs. ${money(
// //           totalRemaining
// //         )}`,
// //       [
// //         {
// //           text: "Cancel",
// //           style: "cancel",
// //         },
// //         {
// //           text: "Pay Full",
// //           onPress: async () => {
// //             try {
// //               setPaymentLoading("ALL");

// //               let successfulPayments = 0;

// //               for (const fee of unpaidFees) {
// //                 const remaining =
// //                   Number(fee.remaining) || 0;

// //                 if (remaining <= 0) {
// //                   continue;
// //                 }

// //                 const token = await getToken();

// //                 if (!token) {
// //                   Alert.alert(
// //                     "Login Required",
// //                     "Your login session has expired. Please login again."
// //                   );
// //                   return;
// //                 }

// //                 await axios.post(
// //                   `${BASE_URL}/Student/student-send-payment`,
// //                   {
// //                     feeId: fee.feeId,
// //                     amount: remaining,
// //                   },
// //                   {
// //                     headers: {
// //                       Authorization: `Bearer ${token}`,
// //                       "Content-Type":
// //                         "application/json",
// //                     },
// //                   }
// //                 );

// //                 successfulPayments++;
// //               }

// //               if (successfulPayments > 0) {
// //                 Alert.alert(
// //                   "Payment Submitted",
// //                   "Full payment has been submitted successfully.",
// //                   [
// //                     {
// //                       text: "OK",
// //                       onPress: async () => {
// //                         await getStudentFee(false);
// //                       },
// //                     },
// //                   ]
// //                 );
// //               }
// //             } catch (error) {
// //               console.log(
// //                 "Full Payment Error:",
// //                 error?.response?.data ||
// //                   error.message
// //               );

// //               let message =
// //                 error?.response?.data?.message ||
// //                 error?.response?.data ||
// //                 "Full payment could not be processed.";

// //               if (typeof message !== "string") {
// //                 message =
// //                   "Full payment could not be processed.";
// //               }

// //               Alert.alert(
// //                 "Payment Error",
// //                 message
// //               );
// //             } finally {
// //               setPaymentLoading(null);
// //             }
// //           },
// //         },
// //       ]
// //     );
// //   };

// //   // =====================================================
// //   // OPEN PARTIAL PAYMENT
// //   // =====================================================

// //   const openPartialPayment = () => {
// //     const unpaidFees = getUnpaidFees();

// //     if (unpaidFees.length === 0) {
// //       Alert.alert(
// //         "Already Paid",
// //         "All course fees have already been fully paid."
// //       );
// //       return;
// //     }

// //     setPartialPaymentOpen(
// //       !partialPaymentOpen
// //     );

// //     // Automatically select first unpaid course
// //     if (
// //       !partialPaymentOpen &&
// //       !selectedPartialFeeId
// //     ) {
// //       setSelectedPartialFeeId(
// //         unpaidFees[0].feeId
// //       );
// //     }
// //   };

// //   // =====================================================
// //   // SELECT COURSE FOR PARTIAL PAYMENT
// //   // =====================================================

// //   const selectPartialCourse = (fee) => {
// //     setSelectedPartialFeeId(
// //       fee.feeId
// //     );

// //     setPartialAmount("");
// //   };

// //   // =====================================================
// //   // SUBMIT PARTIAL PAYMENT
// //   // =====================================================

// //   const handlePartialPayment = () => {
// //     const fee = fees.find(
// //       (item) =>
// //         item.feeId === selectedPartialFeeId
// //     );

// //     if (!fee) {
// //       Alert.alert(
// //         "Select Course",
// //         "Please select a course first."
// //       );
// //       return;
// //     }

// //     const amount =
// //       Number(partialAmount);

// //     const remaining =
// //       Number(fee.remaining) || 0;

// //     if (
// //       !partialAmount ||
// //       amount <= 0
// //     ) {
// //       Alert.alert(
// //         "Invalid Amount",
// //         "Please enter a valid payment amount."
// //       );
// //       return;
// //     }

// //     if (amount > remaining) {
// //       Alert.alert(
// //         "Invalid Amount",
// //         "Payment amount cannot be greater than the remaining fee."
// //       );
// //       return;
// //     }

// //     Alert.alert(
// //       "Confirm Partial Payment",
// //       `Are you sure you want to submit this payment?\n\n` +
// //         `Course: ${
// //           fee.course || "Course"
// //         }\n` +
// //         `Amount: Rs. ${money(amount)}\n` +
// //         `Remaining After Payment: Rs. ${money(
// //           remaining - amount
// //         )}`,
// //       [
// //         {
// //           text: "Cancel",
// //           style: "cancel",
// //         },
// //         {
// //           text: "Pay",
// //           onPress: async () => {
// //             const success =
// //               await sendStudentPayment(
// //                 fee,
// //                 amount
// //               );

// //             if (success) {
// //               setPartialAmount("");
// //               setSelectedPartialFeeId(null);
// //               setPartialPaymentOpen(false);

// //               Alert.alert(
// //                 "Payment Submitted",
// //                 "Partial payment has been submitted successfully.",
// //                 [
// //                   {
// //                     text: "OK",
// //                     onPress: async () => {
// //                       await getStudentFee(false);
// //                     },
// //                   },
// //                 ]
// //               );
// //             }
// //           },
// //         },
// //       ]
// //     );
// //   };

// //   // =====================================================
// //   // COURSE CARD
// //   //
// //   // NO PAYMENT BUTTONS HERE
// //   // =====================================================

// //   const renderFeeCard = (fee) => {
// //     const total =
// //       Number(fee.totalFee) || 0;

// //     const paid =
// //       Number(fee.paid) || 0;

// //     const remaining =
// //       Number(fee.remaining) || 0;

// //     const isFullyPaid =
// //       remaining <= 0;

// //     return (
// //       <View
// //         key={fee.feeId}
// //         style={styles.courseCard}
// //       >
// //         {/* COURSE HEADER */}

// //         <View style={styles.courseHeader}>
// //           <View style={styles.courseTitleArea}>
// //             <Text
// //               style={styles.courseTitle}
// //               numberOfLines={1}
// //             >
// //               {fee.course || "Course"}
// //             </Text>

// //             <View style={styles.tutorRow}>
// //               <View
// //                 style={styles.tutorIconCircle}
// //               >
// //                 <Text
// //                   style={styles.tutorIcon}
// //                 >
// //                   T
// //                 </Text>
// //               </View>

// //               <Text
// //                 style={styles.tutorName}
// //                 numberOfLines={1}
// //               >
// //                 {fee.tutor ||
// //                   "Unknown Tutor"}
// //               </Text>
// //             </View>
// //           </View>

// //           {/* STATUS */}

// //           <View
// //             style={
// //               isFullyPaid
// //                 ? styles.paidBadge
// //                 : styles.pendingBadge
// //             }
// //           >
// //             <View
// //               style={
// //                 isFullyPaid
// //                   ? styles.paidDot
// //                   : styles.pendingDot
// //               }
// //             />

// //             <Text
// //               style={
// //                 isFullyPaid
// //                   ? styles.paidBadgeText
// //                   : styles.pendingBadgeText
// //               }
// //             >
// //               {isFullyPaid
// //                 ? "Paid"
// //                 : "Pending"}
// //             </Text>
// //           </View>
// //         </View>

// //         {/* DIVIDER */}

// //         <View style={styles.courseDivider} />

// //         {/* COURSE FEE VALUES */}

// //         <View style={styles.courseFeeRow}>
// //           {/* TOTAL */}

// //           <View style={styles.courseFeeColumn}>
// //             <Text style={styles.courseFeeLabel}>
// //               Total
// //             </Text>

// //             <Text style={styles.courseTotal}>
// //               Rs. {money(total)}
// //             </Text>
// //           </View>

// //           {/* PAID */}

// //           <View style={styles.courseFeeColumn}>
// //             <Text style={styles.courseFeeLabel}>
// //               Paid
// //             </Text>

// //             <Text style={styles.coursePaid}>
// //               Rs. {money(paid)}
// //             </Text>
// //           </View>

// //           {/* REMAINING */}

// //           <View style={styles.courseFeeColumn}>
// //             <Text style={styles.courseFeeLabel}>
// //               Remaining
// //             </Text>

// //             <Text
// //               style={
// //                 isFullyPaid
// //                   ? styles.coursePaid
// //                   : styles.courseRemaining
// //               }
// //             >
// //               Rs. {money(remaining)}
// //             </Text>
// //           </View>
// //         </View>

// //         {/* FULLY PAID MESSAGE */}

// //         {isFullyPaid && (
// //           <View style={styles.fullyPaidBox}>
// //             <View style={styles.successCircle}>
// //               <Text
// //                 style={styles.successCheck}
// //               >
// //                 ✓
// //               </Text>
// //             </View>

// //             <Text
// //               style={styles.fullyPaidText}
// //             >
// //               Fee Fully Paid
// //             </Text>
// //           </View>
// //         )}
// //       </View>
// //     );
// //   };

// //   // =====================================================
// //   // LOADING SCREEN
// //   // =====================================================

// //   if (loading) {
// //     return (
// //       <SafeAreaView
// //         style={styles.container}
// //       >
// //         <StatusBar
// //           barStyle="dark-content"
// //           backgroundColor="#FFFFFF"
// //         />

// //         <View style={styles.header}>
// //           <TouchableOpacity
// //             onPress={() =>
// //               navigation?.goBack()
// //             }
// //             style={styles.backButton}
// //             activeOpacity={0.7}
// //           >
// //             <Text style={styles.backArrow}>
// //               ‹
// //             </Text>
// //           </TouchableOpacity>

// //           <View style={styles.headerCenter}>
// //             <Image
// //               source={require("../../../assets/images/logo.png")}
// //               style={styles.headerLogo}
// //               resizeMode="contain"
// //             />

// //             <Text style={styles.headerTitle}>
// //               House of Tutor
// //             </Text>
// //           </View>

// //           <View style={styles.headerRight} />
// //         </View>

// //         <View
// //           style={styles.loadingContainer}
// //         >
// //           <ActivityIndicator
// //             size="large"
// //             color="#249688"
// //           />

// //           <Text style={styles.loadingText}>
// //             Loading your fees...
// //           </Text>
// //         </View>
// //       </SafeAreaView>
// //     );
// //   }

// //   // =====================================================
// //   // MAIN SCREEN
// //   // =====================================================

// //   return (
// //     <SafeAreaView
// //       style={styles.container}
// //     >
// //       <StatusBar
// //         barStyle="dark-content"
// //         backgroundColor="#FFFFFF"
// //       />

// //       {/* =================================================
// //           HEADER
// //       ================================================= */}

// //       <View style={styles.header}>
// //         <TouchableOpacity
// //           onPress={() =>
// //             navigation?.goBack()
// //           }
// //           style={styles.backButton}
// //           activeOpacity={0.7}
// //         >
// //           <Text style={styles.backArrow}>
// //             ‹
// //           </Text>
// //         </TouchableOpacity>

// //         <View style={styles.headerCenter}>
// //           <Image
// //             source={require("../../../assets/images/logo.png")}
// //             style={styles.headerLogo}
// //             resizeMode="contain"
// //           />

// //           <Text style={styles.headerTitle}>
// //             House of Tutor
// //           </Text>
// //         </View>

// //         <View style={styles.headerRight} />
// //       </View>

// //       {/* =================================================
// //           MAIN SCROLL
// //       ================================================= */}

// //       <ScrollView
// //         showsVerticalScrollIndicator={false}
// //         contentContainerStyle={
// //           styles.scrollContent
// //         }
// //         refreshControl={
// //           <RefreshControl
// //             refreshing={refreshing}
// //             onRefresh={onRefresh}
// //             colors={["#249688"]}
// //             tintColor="#249688"
// //           />
// //         }
// //       >
// //         {/* PAGE TITLE */}

// //         <View style={styles.pageTitleRow}>
// //           <View>
// //             <Text style={styles.pageTitle}>
// //               My Fee Statement
// //             </Text>

// //             <Text
// //               style={styles.pageSubtitle}
// //             >
// //               Manage and track your course fees
// //             </Text>
// //           </View>
// //         </View>

// //         {/* =================================================
// //             OVERALL STATEMENT CARD
// //         ================================================= */}

// //         <View style={styles.statementCard}>
// //           {/* TOP */}

// //           <View style={styles.statementTop}>
// //             <View
// //               style={styles.statementTitleArea}
// //             >
// //               <Text
// //                 style={styles.overallLabel}
// //               >
// //                 OVERALL STATEMENT
// //               </Text>

// //               <Text
// //                 style={styles.statementTitle}
// //               >
// //                 Total Balance
// //               </Text>
// //             </View>
// //           </View>

// //           {/* TOTAL */}

// //           <View
// //             style={styles.totalBalanceRow}
// //           >
// //             <Text style={styles.rsText}>
// //               Rs.
// //             </Text>

// //             <Text
// //               style={styles.totalBalance}
// //             >
// //               {money(totalFee)}
// //             </Text>
// //           </View>

// //           {/* PAID / REMAINING */}

// //           <View style={styles.balanceBox}>
// //             {/* PAID */}

// //             <View style={styles.balanceColumn}>
// //               <Text
// //                 style={styles.balanceLabel}
// //               >
// //                 Paid
// //               </Text>

// //               <Text
// //                 style={styles.balancePaid}
// //               >
// //                 Rs. {money(totalPaid)}
// //               </Text>
// //             </View>

// //             <View
// //               style={styles.balanceDivider}
// //             />

// //             {/* REMAINING */}

// //             <View style={styles.balanceColumn}>
// //               <Text
// //                 style={styles.balanceLabel}
// //               >
// //                 Remaining
// //               </Text>

// //               <Text
// //                 style={styles.balanceRemaining}
// //               >
// //                 Rs. {money(totalRemaining)}
// //               </Text>
// //             </View>
// //           </View>

// //           {/* =================================================
// //               FEE RESPONSIBILITY
// //           ================================================= */}

// //           {feeResponsibility !== "" && (
// //             <View
// //               style={
// //                 styles.responsibilitySmall
// //               }
// //             >
// //               <Text
// //                 style={
// //                   styles.responsibilitySmallLabel
// //                 }
// //               >
// //                 Fee Responsibility
// //               </Text>

// //               <View
// //                 style={
// //                   styles.responsibilityBadge
// //                 }
// //               >
// //                 <Text
// //                   style={
// //                     styles.responsibilitySmallValue
// //                   }
// //                 >
// //                   {feeResponsibility ===
// //                   "ByMe"
// //                     ? "By Me"
// //                     : feeResponsibility ===
// //                       "ByParent"
// //                     ? "By Parent"
// //                     : feeResponsibility}
// //                 </Text>
// //               </View>
// //             </View>
// //           )}

// //           {/* =================================================
// //               PAYMENT BUTTONS
// //               THESE ARE NOW HERE
// //               AFTER FEE RESPONSIBILITY
// //           ================================================= */}

// //           {feeResponsibility === "ByMe" &&
// //             totalRemaining > 0 && (
// //               <View
// //                 style={
// //                   styles.topPaymentArea
// //                 }
// //               >
// //                 {/* PAY FULL */}

// //                 <TouchableOpacity
// //                   style={
// //                     styles.topFullButton
// //                   }
// //                   onPress={
// //                     handleFullPayment
// //                   }
// //                   disabled={
// //                     paymentLoading !== null
// //                   }
// //                   activeOpacity={0.8}
// //                 >
// //                   {paymentLoading ===
// //                   "ALL" ? (
// //                     <ActivityIndicator
// //                       size="small"
// //                       color="#FFFFFF"
// //                     />
// //                   ) : (
// //                     <>
// //                       <Text
// //                         style={
// //                           styles.topFullIcon
// //                         }
// //                       >
// //                         ✓
// //                       </Text>

// //                       <Text
// //                         style={
// //                           styles.topFullButtonText
// //                         }
// //                       >
// //                         Pay Full
// //                       </Text>
// //                     </>
// //                   )}
// //                 </TouchableOpacity>

// //                 {/* PAY PARTIAL */}

// //                 <TouchableOpacity
// //                   style={
// //                     styles.topPartialButton
// //                   }
// //                   onPress={
// //                     openPartialPayment
// //                   }
// //                   disabled={
// //                     paymentLoading !== null
// //                   }
// //                   activeOpacity={0.8}
// //                 >
// //                   <Text
// //                     style={
// //                       styles.topPartialIcon
// //                     }
// //                   >
// //                     +
// //                   </Text>

// //                   <Text
// //                     style={
// //                       styles.topPartialButtonText
// //                     }
// //                   >
// //                     Pay Partial
// //                   </Text>
// //                 </TouchableOpacity>
// //               </View>
// //             )}

// //           {/* =================================================
// //               PARTIAL PAYMENT PANEL
// //           ================================================= */}

// //           {feeResponsibility === "ByMe" &&
// //             partialPaymentOpen &&
// //             totalRemaining > 0 && (
// //               <View
// //                 style={
// //                   styles.partialPaymentPanel
// //                 }
// //               >
// //                 <View
// //                   style={
// //                     styles.partialPanelHeader
// //                   }
// //                 >
// //                   <View>
// //                     <Text
// //                       style={
// //                         styles.partialPanelTitle
// //                       }
// //                     >
// //                       Partial Payment
// //                     </Text>

// //                     <Text
// //                       style={
// //                         styles.partialPanelSubtitle
// //                       }
// //                     >
// //                       Select a course and enter
// //                       the amount
// //                     </Text>
// //                   </View>

// //                   <TouchableOpacity
// //                     onPress={() => {
// //                       setPartialPaymentOpen(
// //                         false
// //                       );
// //                       setPartialAmount("");
// //                     }}
// //                     style={
// //                       styles.closePartialButton
// //                     }
// //                   >
// //                     <Text
// //                       style={
// //                         styles.closePartialText
// //                       }
// //                     >
// //                       ×
// //                     </Text>
// //                   </TouchableOpacity>
// //                 </View>

// //                 {/* COURSE SELECTION */}

// //                 <Text
// //                   style={styles.selectCourseLabel}
// //                 >
// //                   Select Course
// //                 </Text>

// //                 <View
// //                   style={
// //                     styles.partialCourseList
// //                   }
// //                 >
// //                   {getUnpaidFees().map(
// //                     (fee) => {
// //                       const selected =
// //                         selectedPartialFeeId ===
// //                         fee.feeId;

// //                       return (
// //                         <TouchableOpacity
// //                           key={fee.feeId}
// //                           style={[
// //                             styles.partialCourseItem,
// //                             selected &&
// //                               styles.partialCourseItemSelected,
// //                           ]}
// //                           onPress={() =>
// //                             selectPartialCourse(
// //                               fee
// //                             )
// //                           }
// //                           activeOpacity={0.8}
// //                         >
// //                           <View
// //                             style={
// //                               styles.partialCourseLeft
// //                             }
// //                           >
// //                             <View
// //                               style={[
// //                                 styles.courseSelectCircle,
// //                                 selected &&
// //                                   styles.courseSelectCircleSelected,
// //                               ]}
// //                             >
// //                               {selected && (
// //                                 <Text
// //                                   style={
// //                                     styles.courseSelectCheck
// //                                   }
// //                                 >
// //                                   ✓
// //                                 </Text>
// //                               )}
// //                             </View>

// //                             <View
// //                               style={
// //                                 styles.partialCourseInfo
// //                               }
// //                             >
// //                               <Text
// //                                 style={
// //                                   styles.partialCourseName
// //                                 }
// //                                 numberOfLines={
// //                                   1
// //                                 }
// //                               >
// //                                 {fee.course ||
// //                                   "Course"}
// //                               </Text>

// //                               <Text
// //                                 style={
// //                                   styles.partialCourseRemaining
// //                                 }
// //                               >
// //                                 Remaining: Rs.{" "}
// //                                 {money(
// //                                   fee.remaining
// //                                 )}
// //                               </Text>
// //                             </View>
// //                           </View>
// //                         </TouchableOpacity>
// //                       );
// //                     }
// //                   )}
// //                 </View>

// //                 {/* AMOUNT */}

// //                 <Text
// //                   style={
// //                     styles.partialAmountLabel
// //                   }
// //                 >
// //                   Payment Amount
// //                 </Text>

// //                 <TextInput
// //                   style={
// //                     styles.partialAmountInput
// //                   }
// //                   placeholder="Enter amount"
// //                   placeholderTextColor="#94A3B8"
// //                   keyboardType="numeric"
// //                   value={partialAmount}
// //                   onChangeText={
// //                     setPartialAmount
// //                   }
// //                   editable={
// //                     paymentLoading === null
// //                   }
// //                 />

// //                 {/* SUBMIT */}

// //                 <TouchableOpacity
// //                   style={
// //                     styles.submitPartialButton
// //                   }
// //                   onPress={
// //                     handlePartialPayment
// //                   }
// //                   disabled={
// //                     paymentLoading !== null
// //                   }
// //                   activeOpacity={0.8}
// //                 >
// //                   {paymentLoading !== null ? (
// //                     <ActivityIndicator
// //                       size="small"
// //                       color="#FFFFFF"
// //                     />
// //                   ) : (
// //                     <Text
// //                       style={
// //                         styles.submitPartialText
// //                       }
// //                     >
// //                       Submit Partial Payment
// //                     </Text>
// //                   )}
// //                 </TouchableOpacity>
// //               </View>
// //             )}
// //         </View>

// //         {/* =================================================
// //             BY PARENT MESSAGE
// //         ================================================= */}

// //         {feeResponsibility ===
// //           "ByParent" && (
// //           <View
// //             style={
// //               styles.parentMessageBox
// //             }
// //           >
// //             <View
// //               style={
// //                 styles.parentMessageIcon
// //               }
// //             >
// //               <Text
// //                 style={
// //                   styles.parentMessageIconText
// //                 }
// //               >
// //                 i
// //               </Text>
// //             </View>

// //             <View
// //               style={
// //                 styles.parentMessageContent
// //               }
// //             >
// //               <Text
// //                 style={
// //                   styles.parentMessageTitle
// //                 }
// //               >
// //                 Fee Payment Managed by Parent
// //               </Text>

// //               <Text
// //                 style={
// //                   styles.parentMessageText
// //                 }
// //               >
// //                 Fee concerns are discussed
// //                 with your parent because
// //                 you selected By Parent.
// //               </Text>
// //             </View>
// //           </View>
// //         )}

// //         {/* =================================================
// //             COURSE FEES
// //         ================================================= */}

// //         <View
// //           style={styles.sectionHeaderRow}
// //         >
// //           <View>
// //             <Text
// //               style={styles.sectionTitle}
// //             >
// //               Course Fees
// //             </Text>

// //             <Text
// //               style={styles.sectionSubtitle}
// //             >
// //               Your enrolled course payments
// //             </Text>
// //           </View>

// //           <View
// //             style={styles.courseCountBadge}
// //           >
// //             <Text
// //               style={styles.courseCountText}
// //             >
// //               {fees.length}
// //             </Text>
// //           </View>
// //         </View>

// //         {/* NO COURSE */}

// //         {fees.length === 0 && (
// //           <View style={styles.noFeeBox}>
// //             <View style={styles.noFeeIcon}>
// //               <Text
// //                 style={styles.noFeeIconText}
// //               >
// //                 ₨
// //               </Text>
// //             </View>

// //             <Text
// //               style={styles.noFeeTitle}
// //             >
// //               No Course Fee Found
// //             </Text>

// //             <Text
// //               style={styles.noFeeText}
// //             >
// //               You currently do not have any
// //               course fee.
// //             </Text>
// //           </View>
// //         )}

// //         {/* COURSE LIST */}

// //         {fees.map((fee) =>
// //           renderFeeCard(fee)
// //         )}
// //       </ScrollView>
// //     </SafeAreaView>
// //   );
// // };

// // export default StudentFee;

// // // =====================================================
// // // STYLES
// // // =====================================================

// // const styles = StyleSheet.create({
// //   // =====================================================
// //   // MAIN
// //   // =====================================================

// //   container: {
// //     flex: 1,
// //     backgroundColor: "#F8FAFC",
// //   },

// //   // =====================================================
// //   // HEADER
// //   // =====================================================

// //   header: {
// //     height: 68,
// //     backgroundColor: "#FFFFFF",
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "space-between",
// //     paddingHorizontal: 16,
// //     borderBottomWidth: 1,
// //     borderBottomColor: "#E5E7EB",
// //   },

// //   backButton: {
// //     width: 40,
// //     height: 40,
// //     borderRadius: 12,
// //     backgroundColor: "#F1F5F9",
// //     justifyContent: "center",
// //     alignItems: "center",
// //   },

// //   backArrow: {
// //     color: "#07152E",
// //     fontSize: 35,
// //     lineHeight: 36,
// //     marginTop: -4,
// //   },

// //   headerCenter: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "center",
// //   },

// //   headerLogo: {
// //     width: 31,
// //     height: 31,
// //     marginRight: 7,
// //   },

// //   headerTitle: {
// //     color: "#07152E",
// //     fontSize: 15,
// //     fontWeight: "800",
// //   },

// //   headerRight: {
// //     width: 40,
// //   },

// //   // =====================================================
// //   // LOADING
// //   // =====================================================

// //   loadingContainer: {
// //     flex: 1,
// //     justifyContent: "center",
// //     alignItems: "center",
// //   },

// //   loadingText: {
// //     marginTop: 10,
// //     color: "#64748B",
// //     fontSize: 14,
// //   },

// //   // =====================================================
// //   // SCROLL
// //   // =====================================================

// //   scrollContent: {
// //     paddingHorizontal: 16,
// //     paddingTop: 18,
// //     paddingBottom: 40,
// //   },

// //   // =====================================================
// //   // PAGE TITLE
// //   // =====================================================

// //   pageTitleRow: {
// //     marginBottom: 16,
// //   },

// //   pageTitle: {
// //     color: "#07152E",
// //     fontSize: 24,
// //     fontWeight: "800",
// //     marginBottom: 4,
// //   },

// //   pageSubtitle: {
// //     color: "#64748B",
// //     fontSize: 13,
// //   },

// //   // =====================================================
// //   // OVERALL STATEMENT CARD
// //   // =====================================================

// //   statementCard: {
// //     backgroundColor: "#0E172B",
// //     borderRadius: 20,
// //     padding: 18,
// //     marginBottom: 20,
// //     elevation: 4,
// //     shadowColor: "#000",
// //     shadowOffset: {
// //       width: 0,
// //       height: 3,
// //     },
// //     shadowOpacity: 0.15,
// //     shadowRadius: 6,
// //   },

// //   statementTop: {
// //     flexDirection: "row",
// //     justifyContent: "space-between",
// //     alignItems: "center",
// //   },

// //   statementTitleArea: {
// //     flex: 1,
// //   },

// //   overallLabel: {
// //     color: "#94A3B8",
// //     fontSize: 10,
// //     fontWeight: "800",
// //     letterSpacing: 1.1,
// //     marginBottom: 4,
// //   },

// //   statementTitle: {
// //     color: "#FFFFFF",
// //     fontSize: 20,
// //     fontWeight: "800",
// //   },

// //   // =====================================================
// //   // TOTAL BALANCE
// //   // =====================================================

// //   totalBalanceRow: {
// //     flexDirection: "row",
// //     alignItems: "baseline",
// //     marginTop: 20,
// //     marginBottom: 16,
// //   },

// //   rsText: {
// //     color: "#94A3B8",
// //     fontSize: 17,
// //     marginRight: 6,
// //   },

// //   totalBalance: {
// //     color: "#FFFFFF",
// //     fontSize: 32,
// //     fontWeight: "800",
// //   },

// //   // =====================================================
// //   // BALANCE BOX
// //   // =====================================================

// //   balanceBox: {
// //     backgroundColor: "#1C263B",
// //     borderRadius: 14,
// //     minHeight: 72,
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "space-around",
// //     paddingVertical: 12,
// //   },

// //   balanceColumn: {
// //     flex: 1,
// //     alignItems: "center",
// //   },

// //   balanceLabel: {
// //     color: "#A8B2C3",
// //     fontSize: 12,
// //     marginBottom: 4,
// //   },

// //   balancePaid: {
// //     color: "#4ADE80",
// //     fontSize: 15,
// //     fontWeight: "800",
// //   },

// //   balanceRemaining: {
// //     color: "#F87171",
// //     fontSize: 15,
// //     fontWeight: "800",
// //   },

// //   balanceDivider: {
// //     width: 1,
// //     height: 34,
// //     backgroundColor: "#475166",
// //   },

// //   // =====================================================
// //   // RESPONSIBILITY
// //   // =====================================================

// //   responsibilitySmall: {
// //     marginTop: 12,
// //     backgroundColor: "#172238",
// //     borderRadius: 10,
// //     paddingHorizontal: 11,
// //     paddingVertical: 9,
// //     flexDirection: "row",
// //     justifyContent: "space-between",
// //     alignItems: "center",
// //   },

// //   responsibilitySmallLabel: {
// //     color: "#A8B2C3",
// //     fontSize: 11,
// //   },

// //   responsibilityBadge: {
// //     backgroundColor: "#20354A",
// //     borderRadius: 7,
// //     paddingHorizontal: 9,
// //     paddingVertical: 4,
// //   },

// //   responsibilitySmallValue: {
// //     color: "#5EEAD4",
// //     fontSize: 11,
// //     fontWeight: "800",
// //   },

// //   // =====================================================
// //   // TOP PAYMENT BUTTONS
// //   // =====================================================

// //   topPaymentArea: {
// //     flexDirection: "row",
// //     marginTop: 13,
// //   },

// //   topFullButton: {
// //     flex: 1,
// //     height: 44,
// //     borderRadius: 10,
// //     backgroundColor: "#249688",
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "center",
// //     marginRight: 5,
// //   },

// //   topFullIcon: {
// //     color: "#FFFFFF",
// //     fontSize: 16,
// //     fontWeight: "900",
// //     marginRight: 6,
// //   },

// //   topFullButtonText: {
// //     color: "#FFFFFF",
// //     fontSize: 13,
// //     fontWeight: "800",
// //   },

// //   topPartialButton: {
// //     flex: 1,
// //     height: 44,
// //     borderRadius: 10,
// //     backgroundColor: "#FFFFFF",
// //     borderWidth: 1,
// //     borderColor: "#CBD5E1",
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "center",
// //     marginLeft: 5,
// //   },

// //   topPartialIcon: {
// //     color: "#249688",
// //     fontSize: 18,
// //     fontWeight: "700",
// //     marginRight: 6,
// //   },

// //   topPartialButtonText: {
// //     color: "#FFFFFF",
// //     fontSize: 13,
// //     fontWeight: "800",
// //     color: "#07152E",
// //   },

// //   // =====================================================
// //   // PARTIAL PAYMENT PANEL
// //   // =====================================================

// //   partialPaymentPanel: {
// //     marginTop: 12,
// //     backgroundColor: "#F8FAFC",
// //     borderRadius: 13,
// //     padding: 13,
// //     borderWidth: 1,
// //     borderColor: "#334155",
// //   },

// //   partialPanelHeader: {
// //     flexDirection: "row",
// //     justifyContent: "space-between",
// //     alignItems: "flex-start",
// //     marginBottom: 12,
// //   },

// //   partialPanelTitle: {
// //     color: "#FFFFFF",
// //     fontSize: 14,
// //     fontWeight: "800",
// //   },

// //   partialPanelSubtitle: {
// //     color: "#94A3B8",
// //     fontSize: 11,
// //     marginTop: 3,
// //   },

// //   closePartialButton: {
// //     width: 28,
// //     height: 28,
// //     borderRadius: 8,
// //     backgroundColor: "#E2E8F0",
// //     justifyContent: "center",
// //     alignItems: "center",
// //   },

// //   closePartialText: {
// //     color: "#475569",
// //     fontSize: 22,
// //     lineHeight: 23,
// //   },

// //   selectCourseLabel: {
// //     color: "#07152E",
// //     fontSize: 11,
// //     fontWeight: "800",
// //     marginBottom: 7,
// //   },

// //   partialCourseList: {
// //     marginBottom: 11,
// //   },

// //   partialCourseItem: {
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 9,
// //     padding: 10,
// //     marginBottom: 7,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //   },

// //   partialCourseItemSelected: {
// //     borderColor: "#249688",
// //     backgroundColor: "#E8F7F5",
// //   },

// //   partialCourseLeft: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //   },

// //   courseSelectCircle: {
// //     width: 21,
// //     height: 21,
// //     borderRadius: 11,
// //     borderWidth: 1.5,
// //     borderColor: "#CBD5E1",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginRight: 9,
// //   },

// //   courseSelectCircleSelected: {
// //     backgroundColor: "#249688",
// //     borderColor: "#249688",
// //   },

// //   courseSelectCheck: {
// //     color: "#FFFFFF",
// //     fontSize: 12,
// //     fontWeight: "900",
// //   },

// //   partialCourseInfo: {
// //     flex: 1,
// //   },

// //   partialCourseName: {
// //     color: "#07152E",
// //     fontSize: 12,
// //     fontWeight: "800",
// //     marginBottom: 2,
// //   },

// //   partialCourseRemaining: {
// //     color: "#64748B",
// //     fontSize: 10,
// //   },

// //   partialAmountLabel: {
// //     color: "#07152E",
// //     fontSize: 11,
// //     fontWeight: "800",
// //     marginBottom: 7,
// //   },

// //   partialAmountInput: {
// //     height: 43,
// //     backgroundColor: "#FFFFFF",
// //     borderWidth: 1,
// //     borderColor: "#CBD5E1",
// //     borderRadius: 9,
// //     paddingHorizontal: 12,
// //     color: "#07152E",
// //     fontSize: 13,
// //     marginBottom: 9,
// //   },

// //   submitPartialButton: {
// //     height: 43,
// //     backgroundColor: "#07152E",
// //     borderRadius: 9,
// //     justifyContent: "center",
// //     alignItems: "center",
// //   },

// //   submitPartialText: {
// //     color: "#FFFFFF",
// //     fontSize: 13,
// //     fontWeight: "800",
// //   },

// //   // =====================================================
// //   // PARENT MESSAGE
// //   // =====================================================

// //   parentMessageBox: {
// //     backgroundColor: "#FFF7ED",
// //     borderRadius: 14,
// //     padding: 13,
// //     marginBottom: 20,
// //     borderWidth: 1,
// //     borderColor: "#FED7AA",
// //     flexDirection: "row",
// //     alignItems: "flex-start",
// //   },

// //   parentMessageIcon: {
// //     width: 28,
// //     height: 28,
// //     borderRadius: 14,
// //     backgroundColor: "#FFEDD5",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginRight: 10,
// //   },

// //   parentMessageIconText: {
// //     color: "#C2410C",
// //     fontSize: 15,
// //     fontWeight: "800",
// //   },

// //   parentMessageContent: {
// //     flex: 1,
// //   },

// //   parentMessageTitle: {
// //     color: "#9A3412",
// //     fontSize: 13,
// //     fontWeight: "800",
// //     marginBottom: 3,
// //   },

// //   parentMessageText: {
// //     color: "#7C2D12",
// //     fontSize: 12,
// //     lineHeight: 18,
// //   },

// //   // =====================================================
// //   // SECTION HEADER
// //   // =====================================================

// //   sectionHeaderRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "space-between",
// //     marginBottom: 12,
// //   },

// //   sectionTitle: {
// //     color: "#07152E",
// //     fontSize: 20,
// //     fontWeight: "800",
// //     marginBottom: 2,
// //   },

// //   sectionSubtitle: {
// //     color: "#64748B",
// //     fontSize: 12,
// //   },

// //   courseCountBadge: {
// //     minWidth: 30,
// //     height: 30,
// //     borderRadius: 10,
// //     backgroundColor: "#E6F7F4",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     paddingHorizontal: 8,
// //   },

// //   courseCountText: {
// //     color: "#249688",
// //     fontSize: 13,
// //     fontWeight: "800",
// //   },

// //   // =====================================================
// //   // COURSE CARD
// //   // =====================================================

// //   courseCard: {
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 18,
// //     padding: 16,
// //     marginBottom: 14,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     elevation: 2,
// //     shadowColor: "#000",
// //     shadowOffset: {
// //       width: 0,
// //       height: 2,
// //     },
// //     shadowOpacity: 0.05,
// //     shadowRadius: 4,
// //   },

// //   courseHeader: {
// //     flexDirection: "row",
// //     justifyContent: "space-between",
// //     alignItems: "flex-start",
// //   },

// //   courseTitleArea: {
// //     flex: 1,
// //     paddingRight: 8,
// //   },

// //   courseTitle: {
// //     color: "#07152E",
// //     fontSize: 17,
// //     fontWeight: "800",
// //     marginBottom: 7,
// //   },

// //   tutorRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     flex: 1,
// //   },

// //   tutorIconCircle: {
// //     width: 24,
// //     height: 24,
// //     borderRadius: 12,
// //     backgroundColor: "#E8F7F5",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginRight: 7,
// //   },

// //   tutorIcon: {
// //     color: "#249688",
// //     fontSize: 11,
// //     fontWeight: "800",
// //   },

// //   tutorName: {
// //     color: "#64748B",
// //     fontSize: 12,
// //     flex: 1,
// //   },

// //   // =====================================================
// //   // PENDING
// //   // =====================================================

// //   pendingBadge: {
// //     backgroundColor: "#FEF3C7",
// //     borderRadius: 15,
// //     paddingHorizontal: 9,
// //     paddingVertical: 5,
// //     flexDirection: "row",
// //     alignItems: "center",
// //   },

// //   pendingDot: {
// //     width: 6,
// //     height: 6,
// //     borderRadius: 3,
// //     backgroundColor: "#D97706",
// //     marginRight: 5,
// //   },

// //   pendingBadgeText: {
// //     color: "#B45309",
// //     fontSize: 10,
// //     fontWeight: "800",
// //   },

// //   // =====================================================
// //   // PAID
// //   // =====================================================

// //   paidBadge: {
// //     backgroundColor: "#DCFCE7",
// //     borderRadius: 15,
// //     paddingHorizontal: 9,
// //     paddingVertical: 5,
// //     flexDirection: "row",
// //     alignItems: "center",
// //   },

// //   paidDot: {
// //     width: 6,
// //     height: 6,
// //     borderRadius: 3,
// //     backgroundColor: "#16A34A",
// //     marginRight: 5,
// //   },

// //   paidBadgeText: {
// //     color: "#15803D",
// //     fontSize: 10,
// //     fontWeight: "800",
// //   },

// //   // =====================================================
// //   // DIVIDER
// //   // =====================================================

// //   courseDivider: {
// //     height: 1,
// //     backgroundColor: "#E5E7EB",
// //     marginVertical: 14,
// //   },

// //   // =====================================================
// //   // COURSE FEES
// //   // =====================================================

// //   courseFeeRow: {
// //     flexDirection: "row",
// //     justifyContent: "space-between",
// //   },

// //   courseFeeColumn: {
// //     flex: 1,
// //   },

// //   courseFeeLabel: {
// //     color: "#64748B",
// //     fontSize: 11,
// //     marginBottom: 4,
// //   },

// //   courseTotal: {
// //     color: "#07152E",
// //     fontSize: 14,
// //     fontWeight: "800",
// //   },

// //   coursePaid: {
// //     color: "#16A34A",
// //     fontSize: 14,
// //     fontWeight: "800",
// //   },

// //   courseRemaining: {
// //     color: "#DC2626",
// //     fontSize: 14,
// //     fontWeight: "800",
// //   },

// //   // =====================================================
// //   // FULLY PAID
// //   // =====================================================

// //   fullyPaidBox: {
// //     marginTop: 14,
// //     backgroundColor: "#F0FDF4",
// //     borderRadius: 10,
// //     paddingVertical: 9,
// //     paddingHorizontal: 11,
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "center",
// //     borderWidth: 1,
// //     borderColor: "#DCFCE7",
// //   },

// //   successCircle: {
// //     width: 21,
// //     height: 21,
// //     borderRadius: 11,
// //     backgroundColor: "#16A34A",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginRight: 7,
// //   },

// //   successCheck: {
// //     color: "#FFFFFF",
// //     fontSize: 12,
// //     fontWeight: "900",
// //   },

// //   fullyPaidText: {
// //     color: "#15803D",
// //     fontSize: 12,
// //     fontWeight: "800",
// //   },

// //   // =====================================================
// //   // NO FEE
// //   // =====================================================

// //   noFeeBox: {
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 16,
// //     paddingVertical: 28,
// //     paddingHorizontal: 20,
// //     alignItems: "center",
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //   },

// //   noFeeIcon: {
// //     width: 46,
// //     height: 46,
// //     borderRadius: 14,
// //     backgroundColor: "#E8F7F5",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginBottom: 10,
// //   },

// //   noFeeIconText: {
// //     color: "#249688",
// //     fontSize: 21,
// //     fontWeight: "800",
// //   },

// //   noFeeTitle: {
// //     color: "#07152E",
// //     fontSize: 16,
// //     fontWeight: "800",
// //     marginBottom: 5,
// //   },

// //   noFeeText: {
// //     color: "#64748B",
// //     fontSize: 12,
// //     textAlign: "center",
// //     lineHeight: 18,
// //   },
// // });





























































// // // import React, { useEffect, useState } from "react";

// // // import {
// // //   View,
// // //   Text,
// // //   StyleSheet,
// // //   ScrollView,
// // //   SafeAreaView,
// // //   TouchableOpacity,
// // //   TextInput,
// // //   Alert,
// // //   ActivityIndicator,
// // //   RefreshControl,
// // //   StatusBar,
// // //   Image,
// // // } from "react-native";

// // // import AsyncStorage from "@react-native-async-storage/async-storage";
// // // import axios from "axios";

// // // import { BASE_URL } from "../../config/api";

// // // // =====================================================
// // // // STUDENT FEE SCREEN
// // // // =====================================================

// // // const StudentFee = ({ navigation }) => {
// // //   // =====================================================
// // //   // STUDENT INFORMATION
// // //   // =====================================================

// // //   const [studentId, setStudentId] = useState(null);
// // //   const [studentName, setStudentName] = useState("");

// // //   // =====================================================
// // //   // FEE RESPONSIBILITY
// // //   // ByMe / ByParent
// // //   // =====================================================

// // //   const [feeResponsibility, setFeeResponsibility] = useState("");

// // //   // =====================================================
// // //   // COURSE FEES
// // //   // =====================================================

// // //   const [fees, setFees] = useState([]);

// // //   // =====================================================
// // //   // TOTALS
// // //   // =====================================================

// // //   const [totalFee, setTotalFee] = useState(0);
// // //   const [totalPaid, setTotalPaid] = useState(0);
// // //   const [totalRemaining, setTotalRemaining] = useState(0);

// // //   // =====================================================
// // //   // LOADING
// // //   // =====================================================

// // //   const [loading, setLoading] = useState(true);
// // //   const [refreshing, setRefreshing] = useState(false);

// // //   // =====================================================
// // //   // PAYMENT LOADING
// // //   // =====================================================

// // //   const [paymentLoading, setPaymentLoading] = useState(null);

// // //   // =====================================================
// // //   // PARTIAL PAYMENT AMOUNTS
// // //   // =====================================================

// // //   const [partialAmounts, setPartialAmounts] = useState({});

// // //   // =====================================================
// // //   // OPEN PARTIAL PAYMENT
// // //   // =====================================================

// // //   const [partialOpenFeeId, setPartialOpenFeeId] = useState(null);

// // //   // =====================================================
// // //   // GET TOKEN
// // //   // =====================================================

// // //   const getToken = async () => {
// // //     const token = await AsyncStorage.getItem("token");
// // //     return token;
// // //   };

// // //   // =====================================================
// // //   // GET STUDENT FEE
// // //   //
// // //   // GET /api/Student/student-fee
// // //   // =====================================================

// // //   const getStudentFee = async (showLoader = true) => {
// // //     try {
// // //       if (showLoader) {
// // //         setLoading(true);
// // //       }

// // //       const token = await getToken();

// // //       if (!token) {
// // //         Alert.alert(
// // //           "Login Required",
// // //           "Your login session has expired. Please login again."
// // //         );
// // //         return;
// // //       }

// // //       const response = await axios.get(
// // //         `${BASE_URL}/Student/student-fee`,
// // //         {
// // //           headers: {
// // //             Authorization: `Bearer ${token}`,
// // //           },
// // //         }
// // //       );

// // //       const data = response.data;

// // //       console.log("=================================");
// // //       console.log("Student Fee Response:");
// // //       console.log(data);
// // //       console.log("=================================");

// // //       // Student
// // //       setStudentId(data.studentId ?? null);

// // //       setStudentName(
// // //         data.studentName || "Student"
// // //       );

// // //       // Fee responsibility
// // //       setFeeResponsibility(
// // //         data.feeResponsibility || ""
// // //       );

// // //       // Total fee
// // //       setTotalFee(
// // //         Number(data.totalFee) || 0
// // //       );

// // //       // Total paid
// // //       setTotalPaid(
// // //         Number(data.totalPaid) || 0
// // //       );

// // //       // Total remaining
// // //       setTotalRemaining(
// // //         Number(data.totalRemaining) || 0
// // //       );

// // //       // Courses
// // //       setFees(
// // //         Array.isArray(data.courses)
// // //           ? data.courses
// // //           : []
// // //       );
// // //     } catch (error) {
// // //       console.log(
// // //         "Get Student Fee Error:",
// // //         error?.response?.data || error.message
// // //       );

// // //       let message =
// // //         error?.response?.data?.message ||
// // //         error?.response?.data ||
// // //         "Unable to load your course fee.";

// // //       if (typeof message !== "string") {
// // //         message = "Unable to load your course fee.";
// // //       }

// // //       Alert.alert("Error", message);
// // //     } finally {
// // //       setLoading(false);
// // //     }
// // //   };

// // //   // =====================================================
// // //   // REFRESH
// // //   // =====================================================

// // //   const onRefresh = async () => {
// // //     setRefreshing(true);

// // //     await getStudentFee(false);

// // //     setRefreshing(false);
// // //   };

// // //   // =====================================================
// // //   // LOAD SCREEN
// // //   // =====================================================

// // //   useEffect(() => {
// // //     getStudentFee();
// // //   }, []);

// // //   // =====================================================
// // //   // UPDATE PARTIAL AMOUNT
// // //   // =====================================================

// // //   const updatePartialAmount = (feeId, value) => {
// // //     setPartialAmounts((previous) => ({
// // //       ...previous,
// // //       [feeId]: value,
// // //     }));
// // //   };

// // //   // =====================================================
// // //   // SEND STUDENT PAYMENT
// // //   //
// // //   // POST /api/Student/student-send-payment
// // //   // =====================================================

// // //   const sendStudentPayment = async (fee, amount) => {
// // //     try {
// // //       // Check amount
// // //       if (!amount || Number(amount) <= 0) {
// // //         Alert.alert(
// // //           "Invalid Amount",
// // //           "Please enter a valid payment amount."
// // //         );
// // //         return;
// // //       }

// // //       // Remaining amount
// // //       const remaining =
// // //         Number(fee.remaining) || 0;

// // //       // Amount cannot be greater than remaining
// // //       if (Number(amount) > remaining) {
// // //         Alert.alert(
// // //           "Invalid Amount",
// // //           "Payment amount cannot be greater than remaining fee."
// // //         );
// // //         return;
// // //       }

// // //       // Token
// // //       const token = await getToken();

// // //       if (!token) {
// // //         Alert.alert(
// // //           "Login Required",
// // //           "Your login session has expired. Please login again."
// // //         );
// // //         return;
// // //       }

// // //       // Payment loading
// // //       setPaymentLoading(fee.feeId);

// // //       // Payment API
// // //       const response = await axios.post(
// // //         `${BASE_URL}/Student/student-send-payment`,
// // //         {
// // //           feeId: fee.feeId,
// // //           amount: Number(amount),
// // //         },
// // //         {
// // //           headers: {
// // //             Authorization: `Bearer ${token}`,
// // //             "Content-Type": "application/json",
// // //           },
// // //         }
// // //       );

// // //       const data = response.data;

// // //       console.log(
// // //         "Student Payment Response:",
// // //         data
// // //       );

// // //       // Clear partial amount
// // //       setPartialAmounts((previous) => ({
// // //         ...previous,
// // //         [fee.feeId]: "",
// // //       }));

// // //       // Close partial payment
// // //       setPartialOpenFeeId(null);

// // //       // Success
// // //       Alert.alert(
// // //         "Payment Submitted",
// // //         `${data.message || "Payment Sent Successfully."}\n\n` +
// // //           `Amount: Rs. ${Number(
// // //             data.amount || amount
// // //           ).toLocaleString()}\n` +
// // //           `Payment Type: ${
// // //             data.paymentType || "Partial"
// // //           }`,
// // //         [
// // //           {
// // //             text: "OK",
// // //             onPress: async () => {
// // //               await getStudentFee(false);
// // //             },
// // //           },
// // //         ]
// // //       );
// // //     } catch (error) {
// // //       console.log(
// // //         "Student Payment Error:",
// // //         error?.response?.data || error.message
// // //       );

// // //       let message =
// // //         error?.response?.data?.message ||
// // //         error?.response?.data ||
// // //         "Payment could not be processed.";

// // //       if (typeof message !== "string") {
// // //         message = "Payment could not be processed.";
// // //       }

// // //       Alert.alert(
// // //         "Payment Error",
// // //         message
// // //       );
// // //     } finally {
// // //       setPaymentLoading(null);
// // //     }
// // //   };

// // //   // =====================================================
// // //   // FULL PAYMENT
// // //   // =====================================================

// // //   const handleFullPayment = (fee) => {
// // //     const remaining =
// // //       Number(fee.remaining) || 0;

// // //     if (remaining <= 0) {
// // //       Alert.alert(
// // //         "Already Paid",
// // //         "This course fee has already been fully paid."
// // //       );
// // //       return;
// // //     }

// // //     Alert.alert(
// // //       "Confirm Full Payment",
// // //       `Are you sure you want to pay the full remaining fee?\n\n` +
// // //         `Course: ${
// // //           fee.course || "Course"
// // //         }\n` +
// // //         `Amount: Rs. ${remaining.toLocaleString()}`,
// // //       [
// // //         {
// // //           text: "Cancel",
// // //           style: "cancel",
// // //         },
// // //         {
// // //           text: "Pay Full",
// // //           onPress: () => {
// // //             sendStudentPayment(
// // //               fee,
// // //               remaining
// // //             );
// // //           },
// // //         },
// // //       ]
// // //     );
// // //   };

// // //   // =====================================================
// // //   // OPEN PARTIAL PAYMENT
// // //   // =====================================================

// // //   const openPartialPayment = (fee) => {
// // //     const remaining =
// // //       Number(fee.remaining) || 0;

// // //     if (remaining <= 0) {
// // //       Alert.alert(
// // //         "Already Paid",
// // //         "This course fee has already been fully paid."
// // //       );
// // //       return;
// // //     }

// // //     if (partialOpenFeeId === fee.feeId) {
// // //       setPartialOpenFeeId(null);
// // //     } else {
// // //       setPartialOpenFeeId(fee.feeId);
// // //     }
// // //   };

// // //   // =====================================================
// // //   // SUBMIT PARTIAL PAYMENT
// // //   // =====================================================

// // //   const handlePartialPayment = (fee) => {
// // //     const amountText =
// // //       partialAmounts[fee.feeId] || "";

// // //     const amount = Number(amountText);

// // //     if (!amountText || amount <= 0) {
// // //       Alert.alert(
// // //         "Invalid Amount",
// // //         "Please enter a valid payment amount."
// // //       );
// // //       return;
// // //     }

// // //     const remaining =
// // //       Number(fee.remaining) || 0;

// // //     if (amount > remaining) {
// // //       Alert.alert(
// // //         "Invalid Amount",
// // //         "Payment amount cannot be greater than remaining fee."
// // //       );
// // //       return;
// // //     }

// // //     Alert.alert(
// // //       "Confirm Partial Payment",
// // //       `Are you sure you want to submit this payment?\n\n` +
// // //         `Course: ${
// // //           fee.course || "Course"
// // //         }\n` +
// // //         `Amount: Rs. ${amount.toLocaleString()}\n` +
// // //         `Remaining After Payment: Rs. ${(
// // //           remaining - amount
// // //         ).toLocaleString()}`,
// // //       [
// // //         {
// // //           text: "Cancel",
// // //           style: "cancel",
// // //         },
// // //         {
// // //           text: "Pay",
// // //           onPress: () => {
// // //             sendStudentPayment(
// // //               fee,
// // //               amount
// // //             );
// // //           },
// // //         },
// // //       ]
// // //     );
// // //   };

// // //   // =====================================================
// // //   // FORMAT MONEY
// // //   // =====================================================

// // //   const money = (value) => {
// // //     return Number(
// // //       value || 0
// // //     ).toLocaleString();
// // //   };

// // //   // =====================================================
// // //   // COURSE CARD
// // //   // =====================================================

// // //   const renderFeeCard = (fee) => {
// // //     const total =
// // //       Number(fee.totalFee) || 0;

// // //     const paid =
// // //       Number(fee.paid) || 0;

// // //     const remaining =
// // //       Number(fee.remaining) || 0;

// // //     const isFullyPaid =
// // //       remaining <= 0;

// // //     const canPay =
// // //       feeResponsibility === "ByMe" &&
// // //       !isFullyPaid;

// // //     const partialOpen =
// // //       partialOpenFeeId === fee.feeId;

// // //     return (
// // //       <View
// // //         key={fee.feeId}
// // //         style={styles.courseCard}
// // //       >
// // //         {/* =================================================
// // //             COURSE HEADER
// // //         ================================================= */}

// // //         <View style={styles.courseHeader}>
// // //           <View style={styles.courseTitleArea}>
// // //             <Text
// // //               style={styles.courseTitle}
// // //               numberOfLines={1}
// // //             >
// // //               {fee.course || "Course"}
// // //             </Text>

// // //             <View style={styles.tutorRow}>
// // //               <View style={styles.tutorIconCircle}>
// // //                 <Text style={styles.tutorIcon}>
// // //                   T
// // //                 </Text>
// // //               </View>

// // //               <Text
// // //                 style={styles.tutorName}
// // //                 numberOfLines={1}
// // //               >
// // //                 {fee.tutor || "Unknown Tutor"}
// // //               </Text>
// // //             </View>
// // //           </View>

// // //           {/* STATUS */}

// // //           <View
// // //             style={
// // //               isFullyPaid
// // //                 ? styles.paidBadge
// // //                 : styles.pendingBadge
// // //             }
// // //           >
// // //             <View
// // //               style={
// // //                 isFullyPaid
// // //                   ? styles.paidDot
// // //                   : styles.pendingDot
// // //               }
// // //             />

// // //             <Text
// // //               style={
// // //                 isFullyPaid
// // //                   ? styles.paidBadgeText
// // //                   : styles.pendingBadgeText
// // //               }
// // //             >
// // //               {isFullyPaid
// // //                 ? "Paid"
// // //                 : "Pending"}
// // //             </Text>
// // //           </View>
// // //         </View>

// // //         {/* DIVIDER */}

// // //         <View style={styles.courseDivider} />

// // //         {/* =================================================
// // //             COURSE FEE VALUES
// // //         ================================================= */}

// // //         <View style={styles.courseFeeRow}>
// // //           {/* TOTAL */}

// // //           <View style={styles.courseFeeColumn}>
// // //             <Text style={styles.courseFeeLabel}>
// // //               Total
// // //             </Text>

// // //             <Text style={styles.courseTotal}>
// // //               Rs. {money(total)}
// // //             </Text>
// // //           </View>

// // //           {/* PAID */}

// // //           <View style={styles.courseFeeColumn}>
// // //             <Text style={styles.courseFeeLabel}>
// // //               Paid
// // //             </Text>

// // //             <Text style={styles.coursePaid}>
// // //               Rs. {money(paid)}
// // //             </Text>
// // //           </View>

// // //           {/* REMAINING */}

// // //           <View style={styles.courseFeeColumn}>
// // //             <Text style={styles.courseFeeLabel}>
// // //               Remaining
// // //             </Text>

// // //             <Text style={styles.courseRemaining}>
// // //               Rs. {money(remaining)}
// // //             </Text>
// // //           </View>
// // //         </View>

// // //         {/* =================================================
// // //             PAYMENT BUTTONS
// // //         ================================================= */}

// // //         {canPay && (
// // //           <View style={styles.coursePaymentArea}>
// // //             {/* FULL PAYMENT */}

// // //             <TouchableOpacity
// // //               style={styles.courseFullButton}
// // //               onPress={() =>
// // //                 handleFullPayment(fee)
// // //               }
// // //               disabled={
// // //                 paymentLoading === fee.feeId
// // //               }
// // //               activeOpacity={0.8}
// // //             >
// // //               {paymentLoading === fee.feeId ? (
// // //                 <ActivityIndicator
// // //                   size="small"
// // //                   color="#FFFFFF"
// // //                 />
// // //               ) : (
// // //                 <>
// // //                   <Text style={styles.checkIcon}>
// // //                     ✓
// // //                   </Text>

// // //                   <Text
// // //                     style={styles.courseFullButtonText}
// // //                   >
// // //                     Pay Full
// // //                   </Text>
// // //                 </>
// // //               )}
// // //             </TouchableOpacity>

// // //             {/* PARTIAL PAYMENT */}

// // //             <TouchableOpacity
// // //               style={styles.coursePartialButton}
// // //               onPress={() =>
// // //                 openPartialPayment(fee)
// // //               }
// // //               disabled={
// // //                 paymentLoading === fee.feeId
// // //               }
// // //               activeOpacity={0.8}
// // //             >
// // //               <Text style={styles.editIcon}>
// // //                 +
// // //               </Text>

// // //               <Text
// // //                 style={
// // //                   styles.coursePartialButtonText
// // //                 }
// // //               >
// // //                 Partial
// // //               </Text>
// // //             </TouchableOpacity>
// // //           </View>
// // //         )}

// // //         {/* =================================================
// // //             PARTIAL PAYMENT INPUT
// // //         ================================================= */}

// // //         {canPay && partialOpen && (
// // //           <View style={styles.partialBox}>
// // //             <Text style={styles.partialLabel}>
// // //               Enter Partial Amount
// // //             </Text>

// // //             <TextInput
// // //               style={styles.partialInput}
// // //               placeholder="Enter amount"
// // //               placeholderTextColor="#94A3B8"
// // //               keyboardType="numeric"
// // //               value={
// // //                 partialAmounts[
// // //                   fee.feeId
// // //                 ] || ""
// // //               }
// // //               onChangeText={(value) =>
// // //                 updatePartialAmount(
// // //                   fee.feeId,
// // //                   value
// // //                 )
// // //               }
// // //               editable={
// // //                 paymentLoading !== fee.feeId
// // //               }
// // //             />

// // //             <TouchableOpacity
// // //               style={styles.submitPartialButton}
// // //               onPress={() =>
// // //                 handlePartialPayment(fee)
// // //               }
// // //               disabled={
// // //                 paymentLoading === fee.feeId
// // //               }
// // //               activeOpacity={0.8}
// // //             >
// // //               {paymentLoading === fee.feeId ? (
// // //                 <ActivityIndicator
// // //                   size="small"
// // //                   color="#FFFFFF"
// // //                 />
// // //               ) : (
// // //                 <Text
// // //                   style={styles.submitPartialText}
// // //                 >
// // //                   Submit Payment
// // //                 </Text>
// // //               )}
// // //             </TouchableOpacity>
// // //           </View>
// // //         )}

// // //         {/* =================================================
// // //             FULLY PAID MESSAGE
// // //         ================================================= */}

// // //         {isFullyPaid && (
// // //           <View style={styles.fullyPaidBox}>
// // //             <View style={styles.successCircle}>
// // //               <Text style={styles.successCheck}>
// // //                 ✓
// // //               </Text>
// // //             </View>

// // //             <Text style={styles.fullyPaidText}>
// // //               Fee Fully Paid
// // //             </Text>
// // //           </View>
// // //         )}
// // //       </View>
// // //     );
// // //   };

// // //   // =====================================================
// // //   // LOADING SCREEN
// // //   // =====================================================

// // //   if (loading) {
// // //     return (
// // //       <SafeAreaView style={styles.container}>
// // //         <StatusBar
// // //           barStyle="dark-content"
// // //           backgroundColor="#FFFFFF"
// // //         />

// // //         {/* HEADER */}

// // //         <View style={styles.header}>
// // //           <TouchableOpacity
// // //             onPress={() =>
// // //               navigation?.goBack()
// // //             }
// // //             style={styles.backButton}
// // //             activeOpacity={0.7}
// // //           >
// // //             <Text style={styles.backArrow}>
// // //               ‹
// // //             </Text>
// // //           </TouchableOpacity>

// // //           <View style={styles.headerCenter}>
// // //             <Image
// // //               source={require("../../../assets/images/logo.png")}
// // //               style={styles.headerLogo}
// // //               resizeMode="contain"
// // //             />

// // //             <Text style={styles.headerTitle}>
// // //               House of Tutor
// // //             </Text>
// // //           </View>

// // //           <View style={styles.headerRight} />
// // //         </View>

// // //         {/* LOADING */}

// // //         <View style={styles.loadingContainer}>
// // //           <ActivityIndicator
// // //             size="large"
// // //             color="#249688"
// // //           />

// // //           <Text style={styles.loadingText}>
// // //             Loading your fees...
// // //           </Text>
// // //         </View>
// // //       </SafeAreaView>
// // //     );
// // //   }

// // //   // =====================================================
// // //   // MAIN SCREEN
// // //   // =====================================================

// // //   return (
// // //     <SafeAreaView style={styles.container}>
// // //       <StatusBar
// // //         barStyle="dark-content"
// // //         backgroundColor="#FFFFFF"
// // //       />

// // //       {/* =================================================
// // //           HEADER
// // //       ================================================= */}

// // //       <View style={styles.header}>
// // //         {/* BACK */}

// // //         <TouchableOpacity
// // //           onPress={() =>
// // //             navigation?.goBack()
// // //           }
// // //           style={styles.backButton}
// // //           activeOpacity={0.7}
// // //         >
// // //           <Text style={styles.backArrow}>
// // //             ‹
// // //           </Text>
// // //         </TouchableOpacity>

// // //         {/* LOGO + TITLE */}

// // //         <View style={styles.headerCenter}>
// // //           <Image
// // //             source={require("../../../assets/images/logo.png")}
// // //             style={styles.headerLogo}
// // //             resizeMode="contain"
// // //           />

// // //           <Text style={styles.headerTitle}>
// // //             House of Tutor
// // //           </Text>
// // //         </View>

// // //         {/* RIGHT SPACE */}

// // //         <View style={styles.headerRight} />
// // //       </View>

// // //       {/* =================================================
// // //           MAIN SCROLL
// // //       ================================================= */}

// // //       <ScrollView
// // //         showsVerticalScrollIndicator={false}
// // //         contentContainerStyle={
// // //           styles.scrollContent
// // //         }
// // //         refreshControl={
// // //           <RefreshControl
// // //             refreshing={refreshing}
// // //             onRefresh={onRefresh}
// // //             colors={["#249688"]}
// // //             tintColor="#249688"
// // //           />
// // //         }
// // //       >
// // //         {/* =================================================
// // //             PAGE TITLE
// // //         ================================================= */}

// // //         <View style={styles.pageTitleRow}>
// // //           <View>
// // //             <Text style={styles.pageTitle}>
// // //               My Fee Statement
// // //             </Text>

// // //             <Text style={styles.pageSubtitle}>
// // //               Manage and track your course fees
// // //             </Text>
// // //           </View>
// // //         </View>

// // //         {/* =================================================
// // //             OVERALL STATEMENT CARD
// // //         ================================================= */}

// // //         <View style={styles.statementCard}>
// // //           {/* TOP */}

// // //           <View style={styles.statementTop}>
// // //             <View style={styles.statementTitleArea}>
// // //               <Text style={styles.overallLabel}>
// // //                 OVERALL STATEMENT
// // //               </Text>

// // //               <Text style={styles.statementTitle}>
// // //                 Total Balance
// // //               </Text>
// // //             </View>
// // //           </View>

// // //           {/* TOTAL */}

// // //           <View style={styles.totalBalanceRow}>
// // //             <Text style={styles.rsText}>
// // //               Rs.
// // //             </Text>

// // //             <Text style={styles.totalBalance}>
// // //               {money(totalFee)}
// // //             </Text>
// // //           </View>

// // //           {/* PAID / REMAINING */}

// // //           <View style={styles.balanceBox}>
// // //             {/* PAID */}

// // //             <View style={styles.balanceColumn}>
// // //               <Text style={styles.balanceLabel}>
// // //                 Paid
// // //               </Text>

// // //               <Text style={styles.balancePaid}>
// // //                 Rs. {money(totalPaid)}
// // //               </Text>
// // //             </View>

// // //             <View style={styles.balanceDivider} />

// // //             {/* REMAINING */}

// // //             <View style={styles.balanceColumn}>
// // //               <Text style={styles.balanceLabel}>
// // //                 Remaining
// // //               </Text>

// // //               <Text
// // //                 style={styles.balanceRemaining}
// // //               >
// // //                 Rs. {money(totalRemaining)}
// // //               </Text>
// // //             </View>
// // //           </View>

// // //           {/* FEE RESPONSIBILITY */}

// // //           {feeResponsibility !== "" && (
// // //             <View
// // //               style={
// // //                 styles.responsibilitySmall
// // //               }
// // //             >
// // //               <Text
// // //                 style={
// // //                   styles.responsibilitySmallLabel
// // //                 }
// // //               >
// // //                 Fee Responsibility
// // //               </Text>

// // //               <View
// // //                 style={
// // //                   styles.responsibilityBadge
// // //                 }
// // //               >
// // //                 <Text
// // //                   style={
// // //                     styles.responsibilitySmallValue
// // //                   }
// // //                 >
// // //                   {feeResponsibility ===
// // //                   "ByMe"
// // //                     ? "By Me"
// // //                     : feeResponsibility ===
// // //                       "ByParent"
// // //                     ? "By Parent"
// // //                     : feeResponsibility}
// // //                 </Text>
// // //               </View>
// // //             </View>
// // //           )}
// // //         </View>

// // //         {/* =================================================
// // //             BY PARENT MESSAGE
// // //         ================================================= */}

// // //         {feeResponsibility ===
// // //           "ByParent" && (
// // //           <View
// // //             style={
// // //               styles.parentMessageBox
// // //             }
// // //           >
// // //             <View
// // //               style={
// // //                 styles.parentMessageIcon
// // //               }
// // //             >
// // //               <Text
// // //                 style={
// // //                   styles.parentMessageIconText
// // //                 }
// // //               >
// // //                 i
// // //               </Text>
// // //             </View>

// // //             <View
// // //               style={
// // //                 styles.parentMessageContent
// // //               }
// // //             >
// // //               <Text
// // //                 style={
// // //                   styles.parentMessageTitle
// // //                 }
// // //               >
// // //                 Fee Payment Managed by Parent
// // //               </Text>

// // //               <Text
// // //                 style={
// // //                   styles.parentMessageText
// // //                 }
// // //               >
// // //                 Fee concerns are discussed
// // //                 with your parent because
// // //                 you selected By Parent.
// // //               </Text>
// // //             </View>
// // //           </View>
// // //         )}

// // //         {/* =================================================
// // //             COURSE BREAKDOWN
// // //         ================================================= */}

// // //         <View style={styles.sectionHeaderRow}>
// // //           <View>
// // //             <Text style={styles.sectionTitle}>
// // //               Course Fees
// // //             </Text>

// // //             <Text style={styles.sectionSubtitle}>
// // //               Your enrolled course payments
// // //             </Text>
// // //           </View>

// // //           <View style={styles.courseCountBadge}>
// // //             <Text style={styles.courseCountText}>
// // //               {fees.length}
// // //             </Text>
// // //           </View>
// // //         </View>

// // //         {/* =================================================
// // //             NO COURSE
// // //         ================================================= */}

// // //         {fees.length === 0 && (
// // //           <View style={styles.noFeeBox}>
// // //             <View style={styles.noFeeIcon}>
// // //               <Text style={styles.noFeeIconText}>
// // //                 ₨
// // //               </Text>
// // //             </View>

// // //             <Text style={styles.noFeeTitle}>
// // //               No Course Fee Found
// // //             </Text>

// // //             <Text style={styles.noFeeText}>
// // //               You currently do not have any
// // //               course fee.
// // //             </Text>
// // //           </View>
// // //         )}

// // //         {/* =================================================
// // //             COURSE LIST
// // //         ================================================= */}

// // //         {fees.map((fee) =>
// // //           renderFeeCard(fee)
// // //         )}
// // //       </ScrollView>
// // //     </SafeAreaView>
// // //   );
// // // };

// // // export default StudentFee;

// // // // =====================================================
// // // // STYLES
// // // // =====================================================

// // // const styles = StyleSheet.create({
// // //   // =====================================================
// // //   // MAIN
// // //   // =====================================================

// // //   container: {
// // //     flex: 1,
// // //     backgroundColor: "#F8FAFC",
// // //   },

// // //   // =====================================================
// // //   // HEADER
// // //   // =====================================================

// // //   header: {
// // //     height: 68,

// // //     backgroundColor: "#FFFFFF",

// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     justifyContent: "space-between",

// // //     paddingHorizontal: 16,

// // //     borderBottomWidth: 1,
// // //     borderBottomColor: "#E5E7EB",
// // //   },

// // //   backButton: {
// // //     width: 40,
// // //     height: 40,

// // //     borderRadius: 12,

// // //     backgroundColor: "#F1F5F9",

// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //   },

// // //   backArrow: {
// // //     color: "#07152E",

// // //     fontSize: 35,

// // //     lineHeight: 36,

// // //     marginTop: -4,
// // //   },

// // //   headerCenter: {
// // //     flexDirection: "row",

// // //     alignItems: "center",

// // //     justifyContent: "center",
// // //   },

// // //   headerLogo: {
// // //     width: 31,
// // //     height: 31,

// // //     marginRight: 7,
// // //   },

// // //   headerTitle: {
// // //     color: "#07152E",

// // //     fontSize: 15,

// // //     fontWeight: "800",
// // //   },

// // //   headerRight: {
// // //     width: 40,
// // //   },

// // //   // =====================================================
// // //   // LOADING
// // //   // =====================================================

// // //   loadingContainer: {
// // //     flex: 1,

// // //     justifyContent: "center",

// // //     alignItems: "center",
// // //   },

// // //   loadingText: {
// // //     marginTop: 10,

// // //     color: "#64748B",

// // //     fontSize: 14,
// // //   },

// // //   // =====================================================
// // //   // SCROLL
// // //   // =====================================================

// // //   scrollContent: {
// // //     paddingHorizontal: 16,

// // //     paddingTop: 18,

// // //     paddingBottom: 40,
// // //   },

// // //   // =====================================================
// // //   // PAGE TITLE
// // //   // =====================================================

// // //   pageTitleRow: {
// // //     marginBottom: 16,
// // //   },

// // //   pageTitle: {
// // //     color: "#07152E",

// // //     fontSize: 24,

// // //     fontWeight: "800",

// // //     marginBottom: 4,
// // //   },

// // //   pageSubtitle: {
// // //     color: "#64748B",

// // //     fontSize: 13,
// // //   },

// // //   // =====================================================
// // //   // OVERALL STATEMENT CARD
// // //   // =====================================================

// // //   statementCard: {
// // //     backgroundColor: "#0E172B",

// // //     borderRadius: 20,

// // //     padding: 18,

// // //     marginBottom: 20,

// // //     elevation: 4,

// // //     shadowColor: "#000",

// // //     shadowOffset: {
// // //       width: 0,
// // //       height: 3,
// // //     },

// // //     shadowOpacity: 0.15,

// // //     shadowRadius: 6,
// // //   },

// // //   statementTop: {
// // //     flexDirection: "row",

// // //     justifyContent: "space-between",

// // //     alignItems: "center",
// // //   },

// // //   statementTitleArea: {
// // //     flex: 1,
// // //   },

// // //   overallLabel: {
// // //     color: "#94A3B8",

// // //     fontSize: 10,

// // //     fontWeight: "800",

// // //     letterSpacing: 1.1,

// // //     marginBottom: 4,
// // //   },

// // //   statementTitle: {
// // //     color: "#FFFFFF",

// // //     fontSize: 20,

// // //     fontWeight: "800",
// // //   },

// // //   walletCircle: {
// // //     width: 44,
// // //     height: 44,

// // //     borderRadius: 14,

// // //     backgroundColor: "#263148",

// // //     justifyContent: "center",

// // //     alignItems: "center",
// // //   },

// // //   walletIcon: {
// // //     color: "#FFFFFF",

// // //     fontSize: 21,

// // //     fontWeight: "800",
// // //   },

// // //   // =====================================================
// // //   // TOTAL BALANCE
// // //   // =====================================================

// // //   totalBalanceRow: {
// // //     flexDirection: "row",

// // //     alignItems: "baseline",

// // //     marginTop: 20,

// // //     marginBottom: 16,
// // //   },

// // //   rsText: {
// // //     color: "#94A3B8",

// // //     fontSize: 17,

// // //     marginRight: 6,
// // //   },

// // //   totalBalance: {
// // //     color: "#FFFFFF",

// // //     fontSize: 32,

// // //     fontWeight: "800",
// // //   },

// // //   // =====================================================
// // //   // BALANCE BOX
// // //   // =====================================================

// // //   balanceBox: {
// // //     backgroundColor: "#1C263B",

// // //     borderRadius: 14,

// // //     minHeight: 72,

// // //     flexDirection: "row",

// // //     alignItems: "center",

// // //     justifyContent: "space-around",

// // //     paddingVertical: 12,
// // //   },

// // //   balanceColumn: {
// // //     flex: 1,

// // //     alignItems: "center",
// // //   },

// // //   balanceLabel: {
// // //     color: "#A8B2C3",

// // //     fontSize: 12,

// // //     marginBottom: 4,
// // //   },

// // //   balancePaid: {
// // //     color: "#4ADE80",

// // //     fontSize: 15,

// // //     fontWeight: "800",
// // //   },

// // //   balanceRemaining: {
// // //     color: "#F87171",

// // //     fontSize: 15,

// // //     fontWeight: "800",
// // //   },

// // //   balanceDivider: {
// // //     width: 1,

// // //     height: 34,

// // //     backgroundColor: "#475166",
// // //   },

// // //   // =====================================================
// // //   // RESPONSIBILITY
// // //   // =====================================================

// // //   responsibilitySmall: {
// // //     marginTop: 12,

// // //     backgroundColor: "#172238",

// // //     borderRadius: 10,

// // //     paddingHorizontal: 11,

// // //     paddingVertical: 9,

// // //     flexDirection: "row",

// // //     justifyContent: "space-between",

// // //     alignItems: "center",
// // //   },

// // //   responsibilitySmallLabel: {
// // //     color: "#A8B2C3",

// // //     fontSize: 11,
// // //   },

// // //   responsibilityBadge: {
// // //     backgroundColor: "#20354A",

// // //     borderRadius: 7,

// // //     paddingHorizontal: 9,

// // //     paddingVertical: 4,
// // //   },

// // //   responsibilitySmallValue: {
// // //     color: "#5EEAD4",

// // //     fontSize: 11,

// // //     fontWeight: "800",
// // //   },

// // //   // =====================================================
// // //   // SECTION HEADER
// // //   // =====================================================

// // //   sectionHeaderRow: {
// // //     flexDirection: "row",

// // //     alignItems: "center",

// // //     justifyContent: "space-between",

// // //     marginBottom: 12,
// // //   },

// // //   sectionTitle: {
// // //     color: "#07152E",

// // //     fontSize: 20,

// // //     fontWeight: "800",

// // //     marginBottom: 2,
// // //   },

// // //   sectionSubtitle: {
// // //     color: "#64748B",

// // //     fontSize: 12,
// // //   },

// // //   courseCountBadge: {
// // //     minWidth: 30,
// // //     height: 30,

// // //     borderRadius: 10,

// // //     backgroundColor: "#E6F7F4",

// // //     justifyContent: "center",

// // //     alignItems: "center",

// // //     paddingHorizontal: 8,
// // //   },

// // //   courseCountText: {
// // //     color: "#249688",

// // //     fontSize: 13,

// // //     fontWeight: "800",
// // //   },

// // //   // =====================================================
// // //   // PARENT MESSAGE
// // //   // =====================================================

// // //   parentMessageBox: {
// // //     backgroundColor: "#FFF7ED",

// // //     borderRadius: 14,

// // //     padding: 13,

// // //     marginBottom: 20,

// // //     borderWidth: 1,

// // //     borderColor: "#FED7AA",

// // //     flexDirection: "row",

// // //     alignItems: "flex-start",
// // //   },

// // //   parentMessageIcon: {
// // //     width: 28,
// // //     height: 28,

// // //     borderRadius: 14,

// // //     backgroundColor: "#FFEDD5",

// // //     justifyContent: "center",

// // //     alignItems: "center",

// // //     marginRight: 10,
// // //   },

// // //   parentMessageIconText: {
// // //     color: "#C2410C",

// // //     fontSize: 15,

// // //     fontWeight: "800",
// // //   },

// // //   parentMessageContent: {
// // //     flex: 1,
// // //   },

// // //   parentMessageTitle: {
// // //     color: "#9A3412",

// // //     fontSize: 13,

// // //     fontWeight: "800",

// // //     marginBottom: 3,
// // //   },

// // //   parentMessageText: {
// // //     color: "#7C2D12",

// // //     fontSize: 12,

// // //     lineHeight: 18,
// // //   },

// // //   // =====================================================
// // //   // COURSE CARD
// // //   // =====================================================

// // //   courseCard: {
// // //     backgroundColor: "#FFFFFF",

// // //     borderRadius: 18,

// // //     padding: 16,

// // //     marginBottom: 14,

// // //     borderWidth: 1,

// // //     borderColor: "#E2E8F0",

// // //     elevation: 2,

// // //     shadowColor: "#000",

// // //     shadowOffset: {
// // //       width: 0,
// // //       height: 2,
// // //     },

// // //     shadowOpacity: 0.05,

// // //     shadowRadius: 4,
// // //   },

// // //   // =====================================================
// // //   // COURSE HEADER
// // //   // =====================================================

// // //   courseHeader: {
// // //     flexDirection: "row",

// // //     justifyContent: "space-between",

// // //     alignItems: "flex-start",
// // //   },

// // //   courseTitleArea: {
// // //     flex: 1,

// // //     paddingRight: 8,
// // //   },

// // //   courseTitle: {
// // //     color: "#07152E",

// // //     fontSize: 17,

// // //     fontWeight: "800",

// // //     marginBottom: 7,
// // //   },

// // //   tutorRow: {
// // //     flexDirection: "row",

// // //     alignItems: "center",

// // //     flex: 1,
// // //   },

// // //   tutorIconCircle: {
// // //     width: 24,
// // //     height: 24,

// // //     borderRadius: 12,

// // //     backgroundColor: "#E8F7F5",

// // //     justifyContent: "center",

// // //     alignItems: "center",

// // //     marginRight: 7,
// // //   },

// // //   tutorIcon: {
// // //     color: "#249688",

// // //     fontSize: 11,

// // //     fontWeight: "800",
// // //   },

// // //   tutorName: {
// // //     color: "#64748B",

// // //     fontSize: 12,

// // //     flex: 1,
// // //   },

// // //   // =====================================================
// // //   // PENDING BADGE
// // //   // =====================================================

// // //   pendingBadge: {
// // //     backgroundColor: "#FEF3C7",

// // //     borderRadius: 15,

// // //     paddingHorizontal: 9,

// // //     paddingVertical: 5,

// // //     flexDirection: "row",

// // //     alignItems: "center",
// // //   },

// // //   pendingDot: {
// // //     width: 6,
// // //     height: 6,

// // //     borderRadius: 3,

// // //     backgroundColor: "#D97706",

// // //     marginRight: 5,
// // //   },

// // //   pendingBadgeText: {
// // //     color: "#B45309",

// // //     fontSize: 10,

// // //     fontWeight: "800",
// // //   },

// // //   // =====================================================
// // //   // PAID BADGE
// // //   // =====================================================

// // //   paidBadge: {
// // //     backgroundColor: "#DCFCE7",

// // //     borderRadius: 15,

// // //     paddingHorizontal: 9,

// // //     paddingVertical: 5,

// // //     flexDirection: "row",

// // //     alignItems: "center",
// // //   },

// // //   paidDot: {
// // //     width: 6,
// // //     height: 6,

// // //     borderRadius: 3,

// // //     backgroundColor: "#16A34A",

// // //     marginRight: 5,
// // //   },

// // //   paidBadgeText: {
// // //     color: "#15803D",

// // //     fontSize: 10,

// // //     fontWeight: "800",
// // //   },

// // //   // =====================================================
// // //   // DIVIDER
// // //   // =====================================================

// // //   courseDivider: {
// // //     height: 1,

// // //     backgroundColor: "#E5E7EB",

// // //     marginVertical: 14,
// // //   },

// // //   // =====================================================
// // //   // COURSE FEES
// // //   // =====================================================

// // //   courseFeeRow: {
// // //     flexDirection: "row",

// // //     justifyContent: "space-between",
// // //   },

// // //   courseFeeColumn: {
// // //     flex: 1,
// // //   },

// // //   courseFeeLabel: {
// // //     color: "#64748B",

// // //     fontSize: 11,

// // //     marginBottom: 4,
// // //   },

// // //   courseTotal: {
// // //     color: "#07152E",

// // //     fontSize: 14,

// // //     fontWeight: "800",
// // //   },

// // //   coursePaid: {
// // //     color: "#16A34A",

// // //     fontSize: 14,

// // //     fontWeight: "800",
// // //   },

// // //   courseRemaining: {
// // //     color: "#DC2626",

// // //     fontSize: 14,

// // //     fontWeight: "800",
// // //   },

// // //   // =====================================================
// // //   // PAYMENT AREA
// // //   // =====================================================

// // //   coursePaymentArea: {
// // //     flexDirection: "row",

// // //     marginTop: 16,
// // //   },

// // //   // =====================================================
// // //   // FULL BUTTON
// // //   // =====================================================

// // //   courseFullButton: {
// // //     flex: 1,

// // //     height: 43,

// // //     borderRadius: 10,

// // //     backgroundColor: "#249688",

// // //     flexDirection: "row",

// // //     alignItems: "center",

// // //     justifyContent: "center",

// // //     marginRight: 6,
// // //   },

// // //   checkIcon: {
// // //     color: "#FFFFFF",

// // //     fontSize: 16,

// // //     fontWeight: "900",

// // //     marginRight: 5,
// // //   },

// // //   courseFullButtonText: {
// // //     color: "#FFFFFF",

// // //     fontSize: 13,

// // //     fontWeight: "800",
// // //   },

// // //   // =====================================================
// // //   // PARTIAL BUTTON
// // //   // =====================================================

// // //   coursePartialButton: {
// // //     flex: 1,

// // //     height: 43,

// // //     borderRadius: 10,

// // //     backgroundColor: "#FFFFFF",

// // //     borderWidth: 1,

// // //     borderColor: "#CBD5E1",

// // //     flexDirection: "row",

// // //     alignItems: "center",

// // //     justifyContent: "center",

// // //     marginLeft: 6,
// // //   },

// // //   editIcon: {
// // //     color: "#249688",

// // //     fontSize: 18,

// // //     fontWeight: "700",

// // //     marginRight: 5,
// // //   },

// // //   coursePartialButtonText: {
// // //     color: "#07152E",

// // //     fontSize: 13,

// // //     fontWeight: "800",
// // //   },

// // //   // =====================================================
// // //   // PARTIAL PAYMENT BOX
// // //   // =====================================================

// // //   partialBox: {
// // //     marginTop: 12,

// // //     backgroundColor: "#F8FAFC",

// // //     borderRadius: 12,

// // //     padding: 12,

// // //     borderWidth: 1,

// // //     borderColor: "#E2E8F0",
// // //   },

// // //   partialLabel: {
// // //     color: "#07152E",

// // //     fontSize: 12,

// // //     fontWeight: "700",

// // //     marginBottom: 7,
// // //   },

// // //   partialInput: {
// // //     height: 43,

// // //     backgroundColor: "#FFFFFF",

// // //     borderWidth: 1,

// // //     borderColor: "#CBD5E1",

// // //     borderRadius: 9,

// // //     paddingHorizontal: 12,

// // //     color: "#07152E",

// // //     fontSize: 13,

// // //     marginBottom: 9,
// // //   },

// // //   submitPartialButton: {
// // //     height: 43,

// // //     backgroundColor: "#07152E",

// // //     borderRadius: 9,

// // //     justifyContent: "center",

// // //     alignItems: "center",
// // //   },

// // //   submitPartialText: {
// // //     color: "#FFFFFF",

// // //     fontSize: 13,

// // //     fontWeight: "800",
// // //   },

// // //   // =====================================================
// // //   // FULLY PAID
// // //   // =====================================================

// // //   fullyPaidBox: {
// // //     marginTop: 14,

// // //     backgroundColor: "#F0FDF4",

// // //     borderRadius: 10,

// // //     paddingVertical: 9,

// // //     paddingHorizontal: 11,

// // //     flexDirection: "row",

// // //     alignItems: "center",

// // //     justifyContent: "center",

// // //     borderWidth: 1,

// // //     borderColor: "#DCFCE7",
// // //   },

// // //   successCircle: {
// // //     width: 21,
// // //     height: 21,

// // //     borderRadius: 11,

// // //     backgroundColor: "#16A34A",

// // //     justifyContent: "center",

// // //     alignItems: "center",

// // //     marginRight: 7,
// // //   },

// // //   successCheck: {
// // //     color: "#FFFFFF",

// // //     fontSize: 12,

// // //     fontWeight: "900",
// // //   },

// // //   fullyPaidText: {
// // //     color: "#15803D",

// // //     fontSize: 12,

// // //     fontWeight: "800",
// // //   },

// // //   // =====================================================
// // //   // NO FEE
// // //   // =====================================================

// // //   noFeeBox: {
// // //     backgroundColor: "#FFFFFF",

// // //     borderRadius: 16,

// // //     paddingVertical: 28,

// // //     paddingHorizontal: 20,

// // //     alignItems: "center",

// // //     borderWidth: 1,

// // //     borderColor: "#E2E8F0",
// // //   },

// // //   noFeeIcon: {
// // //     width: 46,
// // //     height: 46,

// // //     borderRadius: 14,

// // //     backgroundColor: "#E8F7F5",

// // //     justifyContent: "center",

// // //     alignItems: "center",

// // //     marginBottom: 10,
// // //   },

// // //   noFeeIconText: {
// // //     color: "#249688",

// // //     fontSize: 21,

// // //     fontWeight: "800",
// // //   },

// // //   noFeeTitle: {
// // //     color: "#07152E",

// // //     fontSize: 16,

// // //     fontWeight: "800",

// // //     marginBottom: 5,
// // //   },

// // //   noFeeText: {
// // //     color: "#64748B",

// // //     fontSize: 12,

// // //     textAlign: "center",

// // //     lineHeight: 18,
// // //   },
// // // });

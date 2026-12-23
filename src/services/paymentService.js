// =========================================================
// paymentService.js
// Central API layer for the entire Payment Flow.
// All endpoints are mirrored 1:1 from the Flutter app
// (mobile/lib/StudentMyFee.dart, TutorPayment.dart,
//  TutorEarningsDashboard.dart, AdminPayments.dart) and the
// ASP.NET backend (ParentController / TutorController /
// EarningsController / AdminPaymentsController).
//
// It relies on:
//   - axios + token interceptor (already configured in ../config/api)
//   - uploadPaymentProof()  : multipart upload helper in ../config/api
//                             (uses ReactNativeBlobUtil, same as the
//                             existing course-content uploads)
// =========================================================

import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  BASE_URL,
  uploadPaymentProof,
  checkServerReachable,
} from "../config/api";

// Build a full backend URL from a relative api path.
const API = (path) => `${BASE_URL}${path}`;

// ---------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------

export const formatCurrency = (value) => {
  const n = Number(value || 0);
  return `Rs. ${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
};

// Turn a server-relative proof path ("/uploads/...") into a
// full, openable URL. BASE_URL ends with "/api" so we strip it.
export const proofUrl = (path) => {
  if (!path) return "";
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const host = BASE_URL.replace(/\/api\/?$/, "");
  return `${host}${path.startsWith("/") ? "" : "/"}${path}`;
};

// Pull a human-readable message out of an axios error.
export const responseMessage = (err, fallback) => {
  const data = err && err.response && err.response.data;
  if (data) {
    if (typeof data === "string") return data;
    if (data.message) return data.message;
    if (data.Message) return data.Message;
    if (data.error) return data.error;
    if (data.title) return data.title;
  }
  return (err && err.message) || fallback;
};

// =========================================================
// STUDENT  (pays his/her OWN fee  -> feeResponsibility ByMe)
// =========================================================

export const getStudentFee = () =>
  axios.get(API("/Student/student-fee")).then((r) => r.data);

export const sendStudentPayment = async ({
  feeId,
  amount,
  transactionReference,
  fileUri,
  fileName,
  fileType,
}) => {
  const token = await AsyncStorage.getItem("token");
  return uploadPaymentProof(
    API("/Student/student-send-payment"),
    { feeId, amount, transactionReference, fileUri, fileName, fileType },
    token
  );
};

// =========================================================
// PARENT  (pays fee for a child -> feeResponsibility ByParent)
// =========================================================

export const getChildrenFee = () =>
  axios.get(API("/Parent/children-fee")).then((r) => r.data);

export const sendChildPayment = async ({
  feeId,
  amount,
  transactionReference,
  fileUri,
  fileName,
  fileType,
}) => {
  const token = await AsyncStorage.getItem("token");
  try {
    return await uploadPaymentProof(
      API("/Parent/send-payment"),
      { feeId, amount, transactionReference, fileUri, fileName, fileType },
      token
    );
  } catch (e) {
    // Distinguish "backend not reachable / wrong IP" from a real upload error.
    const reachable = await checkServerReachable();
    if (!reachable) {
      throw new Error(
        "Could not reach the server. Make sure the BASE_URL IP in src/config/api.js matches the phone's Wi-Fi network."
      );
    }
    throw e;
  }
};

// =========================================================
// TUTOR  (verifies payments + manages payout account)
// =========================================================

export const getTutorPayments = () =>
  axios.get(API("/Tutor/payment-list")).then((r) => r.data);

export const getTutorPaymentAccount = () =>
  axios.get(API("/Tutor/payment-account")).then((r) => r.data);

export const createTutorAccount = (body) =>
  axios
    .post(API("/Tutor/payment-account"), body)
    .then((r) => r.data);

export const updateTutorAccount = (accountId, body) =>
  axios
    .put(API(`/Tutor/payment-account/${accountId}`), body)
    .then((r) => r.data);

export const deleteTutorAccount = (accountId) =>
  axios
    .delete(API(`/Tutor/payment-account/${accountId}`))
    .then((r) => r.data);

export const verifyTutorPayment = (paymentId) =>
  axios.put(API(`/Tutor/payment-verify/${paymentId}`), {}).then((r) => r.data);

export const rejectTutorPayment = (paymentId, reason) =>
  axios
    .put(API(`/Tutor/payment-reject/${paymentId}`), { reason })
    .then((r) => r.data);

// =========================================================
// TUTOR EARNINGS  (read-only ledger / reports)
// =========================================================

export const getEarningsSummary = () =>
  axios.get(API("/Earnings/summary")).then((r) => r.data);

export const getEarningsBreakdown = (params = {}) =>
  axios.get(API("/Earnings/breakdown"), { params }).then((r) => r.data);

export const getEarningsTransactions = (params = {}) =>
  axios.get(API("/Earnings/transactions"), { params }).then((r) => r.data);

export const earningsReportUrl = (params = {}) => {
  const q = new URLSearchParams(params).toString();
  return `${API("/Earnings/report")}${q ? `?${q}` : ""}`;
};

// =========================================================
// ADMIN  (payment management + confirmation)
// =========================================================

export const getAdminPaymentsOverview = () =>
  axios.get(API("/AdminPayments/overview")).then((r) => r.data);

export const getAdminTransactions = (params = {}) =>
  axios.get(API("/AdminPayments/transactions"), { params }).then((r) => r.data);

export const confirmAdminPayment = (paymentId, confirmationReference, note) =>
  axios
    .post(API(`/AdminPayments/transactions/${paymentId}/confirm`), {
      confirmationReference,
      note,
    })
    .then((r) => r.data);

export const adminReportUrl = (params = {}) => {
  const q = new URLSearchParams(params).toString();
  return `${API("/AdminPayments/report")}${q ? `?${q}` : ""}`;
};

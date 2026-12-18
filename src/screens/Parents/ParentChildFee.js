import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Modal,
  TextInput,
  Image,
  StatusBar,
  Platform,
  ScrollView,
} from "react-native";

import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import Icon from "react-native-vector-icons/MaterialIcons";
import {
  launchImageLibrary,
  keepLocalCopy,
} from "react-native-image-picker";
import { useNavigation } from "@react-navigation/native";
import {
  BASE_URL,
  checkServerReachable,
  uploadPaymentProof,
} from "../../config/api";
import Colors from "../utils/colors";

// =========================================================
// ORIGIN OF THE API (BASE_URL minus "/api") FOR STATIC
// FILES SUCH AS /PaymentProofs/xxx.png
// =========================================================
const API_ORIGIN = BASE_URL.replace(/\/api\/?$/, "");

const fileUrl = (path) => {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_ORIGIN}${path.startsWith("/") ? "" : "/"}${path}`;
};

const ParentChildFee = () => {
  const navigation = useNavigation();

  //====================================================
  // FEE STATES
  //====================================================
  const [children, setChildren] = useState([]);
  const [parentTotalFee, setParentTotalFee] = useState(0);
  const [parentTotalPaid, setParentTotalPaid] = useState(0);
  const [parentTotalRemaining, setParentTotalRemaining] = useState(0);
  const [selectedChild, setSelectedChild] = useState(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  //====================================================
  // DROPDOWN
  //====================================================
  const [dropdownVisible, setDropdownVisible] = useState(false);

  //====================================================
  // PAYMENT DIALOG
  //====================================================
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedFeeId, setSelectedFeeId] = useState(null);
  const [remainingAmount, setRemainingAmount] = useState(0);
  const [paymentType, setPaymentType] = useState("");
  const [amount, setAmount] = useState("");
  const [sending, setSending] = useState(false);

  //====================================================
  // PAYMENT PROOF (screenshot + optional reference)
  //====================================================
  const [payScreenshot, setPayScreenshot] = useState(null);
  const [payReference, setPayReference] = useState("");

  // Screenshot full-screen preview
  const [previewVisible, setPreviewVisible] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(true);
  const [previewError, setPreviewError] = useState(false);

  //====================================================
  // FORMAT MONEY
  //====================================================
  const formatMoney = (value) => {
    const number = Number(value || 0);
    return number.toLocaleString("en-PK", {
      maximumFractionDigits: 2,
    });
  };

  //====================================================
  // LOAD ALL CHILDREN FEES
  //====================================================
  const loadFees = async () => {
    try {
      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert("Error", "Authentication token not found.");
        return;
      }

      const response = await axios.get(`${BASE_URL}/Parent/children-fee`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = response.data || {};

      setParentTotalFee(Number(data.totalFee || 0));
      setParentTotalPaid(Number(data.totalPaid || 0));
      setParentTotalRemaining(Number(data.totalRemaining || 0));

      const childrenData = Array.isArray(data.children) ? data.children : [];
      setChildren(childrenData);

      if (childrenData.length > 0) {
        setSelectedChild((previousChild) => {
          if (!previousChild) {
            return childrenData[0];
          }
          const updatedChild = childrenData.find(
            (child) => child.studentId === previousChild.studentId
          );
          return updatedChild || childrenData[0];
        });
      } else {
        setSelectedChild(null);
      }
    } catch (error) {
      console.log("Load Children Fee Error:", error);
      let message = "Unable to load fee information.";
      if (typeof error.response?.data === "string") {
        message = error.response.data;
      } else if (error.response?.data?.message) {
        message = error.response.data.message;
      } else if (error.message) {
        message = error.message;
      }
      Alert.alert("Error", message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadFees();
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadFees();
  }, []);

  const selectChild = (child) => {
    setSelectedChild(child);
    setDropdownVisible(false);
  };

  //====================================================
  // PAYMENT HISTORY (all submissions for selected child)
  //====================================================
  const getPaymentHistory = () => {
    if (!selectedChild) return [];

    const rows = [];

    (selectedChild.courses || []).forEach((course) => {
      (course.payments || []).forEach((p) => {
        rows.push({
          ...p,
          course: course.course,
          tutor: course.tutor,
          feeId: course.feeId,
          remaining: course.remaining,
        });
      });
    });

    rows.sort(
      (a, b) =>
        new Date(b.paymentDate || 0) -
        new Date(a.paymentDate || 0)
    );

    return rows;
  };

  const paymentStatusOf = (p) => {
    const status = p.paymentStatus || "Pending";

    if (status === "Accepted" || p.tutorStatus === "Received")
      return "Accepted";

    if (status === "Rejected" || p.tutorStatus === "NotReceived")
      return "Rejected";

    return "Pending";
  };

  const hasPendingVerification = (course) =>
    (course.payments || []).some(
      (p) =>
        (p.paymentStatus || "Pending") === "Pending" &&
        (p.tutorStatus || "Pending") === "Pending"
    );

  //====================================================
  // OPEN PAYMENT MODAL FOR ONE COURSE
  //====================================================
  const openPaymentDialogForFee = (type, course) => {
    if (!selectedChild) {
      Alert.alert("Error", "Please select a child first.");
      return;
    }

    if (!course || Number(course.remaining || 0) <= 0) {
      Alert.alert(
        "Paid",
        "This course fee has already been completely paid."
      );
      return;
    }

    if (hasPendingVerification(course)) {
      Alert.alert(
        "Verification Pending",
        "A payment for this course is already awaiting tutor verification. Please wait until the tutor accepts or rejects it."
      );
      return;
    }

    const courseRemaining = Number(course.remaining || 0);

    setSelectedFeeId(course.feeId);
    setRemainingAmount(courseRemaining);
    setPaymentType(type);

    if (type === "Full") {
      setAmount(courseRemaining.toString());
    } else {
      setAmount("");
    }

    setPayScreenshot(null);
    setPayReference("");
    setModalVisible(true);
  };

  const openPaymentDialog = (type) => {
    if (!selectedChild) {
      Alert.alert("Error", "Please select a child first.");
      return;
    }

    const courses = selectedChild.courses || [];
    const outstandingCourse = courses.find(
      (course) => Number(course.remaining || 0) > 0
    );

    if (!outstandingCourse) {
      Alert.alert(
        "Paid",
        "This child's fee has already been completely paid."
      );
      return;
    }

    const childRemaining = Number(
      selectedChild.totalRemaining || 0
    );

    if (childRemaining <= 0) {
      Alert.alert(
        "Paid",
        "This child's fee has already been completely paid."
      );
      return;
    }

    openPaymentDialogForFee(type, outstandingCourse);
  };

  //====================================================
  // PICK PAYMENT SCREENSHOT
  //====================================================
  const pickScreenshot = () => {
    launchImageLibrary(
      {
        mediaType: "photo",
        maxWidth: 1600,
        maxHeight: 1600,
        quality: 0.8,
      },
      async (res) => {
        if (res.didCancel) return;

        const asset = res.assets && res.assets[0];

        if (!asset || !asset.uri) {
          Alert.alert(
            "Error",
            "Could not read the selected image."
          );
          return;
        }

        const fileName =
          asset.fileName || `payment_${Date.now()}.jpg`;

        // Android gallery apps often return content:// URIs,
        // which the network layer CANNOT read when uploading
        // (the request fails before it is sent and axios shows
        // "Network Error"). Copy the image to a local file://
        // first - same pattern as StudentAddCourses.
        let localUri = asset.uri;

        try {
          const copies = await keepLocalCopy({
            files: [{ uri: asset.uri, fileName }],
            destination: "cachesDirectory",
          });

          const copy = copies && copies[0];

          if (
            copy &&
            copy.status === "success" &&
            copy.localUri
          ) {
            localUri = copy.localUri;
          }
        } catch (copyError) {
          console.log(
            "keepLocalCopy failed, using original uri:",
            copyError?.message
          );
        }

        setPayScreenshot({
          uri: localUri,
          name: fileName,
          type: asset.type || "image/jpeg",
        });
      }
    );
  };

  //====================================================
  // VIEW UPLOADED PROOF (payment history)
  //====================================================
  const openProofPreview = (path) => {
    const url = fileUrl(path);

    if (!url) {
      Alert.alert(
        "No Screenshot",
        "No payment screenshot was uploaded."
      );
      return;
    }

    setPreviewUrl(url);
    setPreviewLoading(true);
    setPreviewError(false);
    setPreviewVisible(true);
  };

  //====================================================
  // SEND PAYMENT + SCREENSHOT
  //
  // POST /api/Parent/send-payment (multipart)
  // Validations:
  //   - screenshot required
  //   - amount > 0
  //   - amount <= outstanding (accepted payments only)
  //   - no duplicate while pending verification
  //====================================================
  const sendPayment = async () => {
    if (!selectedFeeId) {
      Alert.alert("Error", "Payment fee record not found.");
      return;
    }

    if (!amount || amount.trim() === "") {
      Alert.alert("Error", "Please enter amount.");
      return;
    }

    const enteredAmount = parseFloat(amount);

    if (isNaN(enteredAmount) || enteredAmount <= 0) {
      Alert.alert("Error", "Please enter a valid amount.");
      return;
    }

    if (enteredAmount > remainingAmount) {
      Alert.alert(
        "Error",
        "Amount cannot be greater than the remaining fee."
      );
      return;
    }

    if (!payScreenshot) {
      Alert.alert(
        "Screenshot Required",
        "Please upload the payment transaction screenshot as proof."
      );
      return;
    }

    try {
      setSending(true);

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert(
          "Error",
          "Authentication token not found."
        );
        return;
      }

      // Pre-flight: can the phone reach the backend at all?
      // Separates "backend down / wrong IP" from
      // "upload failed" so the alert is accurate.
      const reachable = await checkServerReachable();

      if (!reachable) {
        Alert.alert(
          "Backend Not Reachable",
          `Cannot reach the server at ${BASE_URL}.\n\n` +
            "1. Start the backend: dotnet run\n" +
            "2. Keep this phone on the same Wi-Fi or hotspot as the PC\n" +
            "3. Make sure BASE_URL in src/config/api.js matches the PC's IP (ipconfig)"
        );
        return;
      }

      // Multipart upload via ReactNativeBlobUtil - the same
      // proven uploader the app uses for course content
      // (StudentAddCourses).
      const response = await uploadPaymentProof(
        `${BASE_URL}/Parent/send-payment`,
        {
          feeId: selectedFeeId,
          amount: enteredAmount,
          transactionReference:
            payReference.trim() || null,
          fileUri: payScreenshot.uri,
          fileName: payScreenshot.name,
          fileType: payScreenshot.type,
        },
        token
      );

      Alert.alert(
        "Payment Submitted",
        response.message ||
          "Your payment proof has been submitted and is awaiting tutor verification.",
        [
          {
            text: "OK",
            onPress: async () => {
              await loadFees();
            },
          },
        ]
      );

      setModalVisible(false);
      setAmount("");
      setSelectedFeeId(null);
      setRemainingAmount(0);
      setPaymentType("");
      setPayScreenshot(null);
      setPayReference("");
    } catch (error) {
      // Full diagnostics: response present? status?
      // axios code? URL?
      console.log("Send Payment Error:", {
        message: error?.message,
        code: error?.code,
        status: error?.response?.status,
        data: error?.response?.data,
        url: error?.config?.url,
      });

      let message;

      if (error?.response) {
        message =
          error.response.data?.message ||
          (typeof error.response.data === "string"
            ? error.response.data
            : null) ||
          `Server error (${error.response.status}). Please try again.`;
      } else if (
        error?.code === "ECONNABORTED" ||
        /timeout/i.test(error?.message || "")
      ) {
        message =
          "The server took too long to respond. Please try again.";
      } else {
        message = `Connection to the backend was lost while sending the payment. Confirm the backend is still running (${BASE_URL}) and try again.`;
      }

      Alert.alert("Error", message);
    } finally {
      setSending(false);
    }
  };

  const renderCourseFee = ({ item }) => {
    const totalFee = Number(item.totalFee || 0);
    const paid = Number(item.paid || 0);
    const remaining = Number(item.remaining || 0);
    const isPaid = remaining <= 0;

    return (
      <View style={styles.courseCard}>
        <View style={styles.courseHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.courseTitle} numberOfLines={1}>
              {item.course || "Unknown Course"}
            </Text>
            <View style={styles.tutorSubRow}>
              <Icon name="person-outline" size={14} color="#64748B" />
              <Text style={styles.tutorSubText}>
                {item.tutor || "Unknown Tutor"}
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.statusBadge,
              isPaid ? styles.statusPaidBg : styles.statusPendingBg,
            ]}
          >
            <View
              style={[
                styles.statusDot,
                isPaid ? styles.statusPaidDot : styles.statusPendingDot,
              ]}
            />
            <Text
              style={[
                styles.statusText,
                isPaid ? styles.statusPaidText : styles.statusPendingText,
              ]}
            >
              {isPaid ? "Paid" : "Pending"}
            </Text>
          </View>
        </View>

        <View style={styles.cardDivider} />

        <View style={styles.feeBreakdown}>
          <View style={styles.feeItem}>
            <Text style={styles.feeItemLabel}>Total</Text>
            <Text style={styles.feeItemValue}>Rs. {formatMoney(totalFee)}</Text>
          </View>

          <View style={styles.feeItem}>
            <Text style={styles.feeItemLabel}>Paid</Text>
            <Text style={[styles.feeItemValue, { color: "#16A34A" }]}>
              Rs. {formatMoney(paid)}
            </Text>
          </View>

          <View style={styles.feeItem}>
            <Text style={styles.feeItemLabel}>Remaining</Text>
            <Text
              style={[
                styles.feeItemValue,
                { color: remaining > 0 ? "#DC2626" : "#16A34A" },
              ]}
            >
              Rs. {formatMoney(remaining)}
            </Text>
          </View>
        </View>

        {/* AWAITING VERIFICATION CHIP */}
        {!isPaid && hasPendingVerification(item) && (
          <View style={styles.verificationPendingBox}>
            <Icon name="schedule" size={14} color="#B45309" />
            <Text style={styles.verificationPendingText}>
              Payment proof awaiting tutor verification
            </Text>
          </View>
        )}

        {/* PAY THIS COURSE */}
        {!isPaid && (
          <TouchableOpacity
            style={styles.coursePayButton}
            activeOpacity={0.8}
            disabled={sending}
            onPress={() => openPaymentDialogForFee("Partial", item)}
          >
            <Icon name="account-balance-wallet" size={16} color="#FFFFFF" />
            <Text style={styles.coursePayButtonText}>
              Pay This Course
            </Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.loaderContainer}>
        <ActivityIndicator size="large" color={Colors.primary || "#3B82F6"} />
        <Text style={styles.loadingText}>Fetching fee records...</Text>
      </View>
    );
  }

  const selectedCourses = selectedChild?.courses || [];
  const selectedChildTotalFee = Number(selectedChild?.totalFee || 0);
  const selectedChildPaid = Number(selectedChild?.totalPaid || 0);
  const selectedFeeCourse = selectedCourses.find(
    (c) => c.feeId === selectedFeeId
  );
  const selectedTutorAccount = selectedFeeCourse?.tutorAccount || null;
  const paymentHistoryRows = getPaymentHistory();
  const selectedChildRemaining = Number(selectedChild?.totalRemaining || 0);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Modern Header Nav */}
      <View style={styles.navBar}>
        <TouchableOpacity
          style={styles.navBackButton}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Icon name="arrow-back" size={22} color="#1E293B" />
        </TouchableOpacity>

        <View style={styles.navCenter}>
          <Image
            source={require("../../../assets/images/logo.png")}
            style={styles.navLogo}
          />
          <Text style={styles.navTitle}>House of Tutor</Text>
        </View>

        <View style={styles.navSpacer} />
      </View>

      <FlatList
        data={selectedCourses}
        keyExtractor={(item, index) =>
          item.feeId ? item.feeId.toString() : index.toString()
        }
        renderItem={renderCourseFee}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollPadding,
          selectedCourses.length === 0 && styles.flexGrow,
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[Colors.primary || "#3B82F6"]}
          />
        }
        ListHeaderComponent={
          <View>
            <Text style={styles.headerHeadline}>Family Statement</Text>

            {/* Total Family Banner Card */}
            <View style={styles.heroCard}>
              <View style={styles.heroHeader}>
                <View>
                  <Text style={styles.heroTag}>OVERALL STATEMENT</Text>
                  <Text style={styles.heroTitle}>Total Family Balance</Text>
                </View>
                <View style={styles.heroIconBadge}>
                  <Icon name="account-balance-wallet" size={22} color="#FFFFFF" />
                </View>
              </View>

              <Text style={styles.heroAmount}>
                Rs. <Text style={styles.heroAmountBold}>{formatMoney(parentTotalFee)}</Text>
              </Text>

              <View style={styles.heroStatsContainer}>
                <View style={styles.heroStatItem}>
                  <Text style={styles.heroStatLabel}>Paid</Text>
                  <Text style={styles.heroStatPaid}>
                    Rs. {formatMoney(parentTotalPaid)}
                  </Text>
                </View>

                <View style={styles.heroStatDivider} />

                <View style={styles.heroStatItem}>
                  <Text style={styles.heroStatLabel}>Remaining</Text>
                  <Text style={styles.heroStatRemaining}>
                    Rs. {formatMoney(parentTotalRemaining)}
                  </Text>
                </View>
              </View>

              {parentTotalRemaining > 0 && (
                <View style={styles.actionGroup}>
                  <Text style={styles.actionNote}>
                    Select a student below to initiate payment
                  </Text>
                  <View style={styles.actionButtonsRow}>
                    <TouchableOpacity
                      style={styles.btnPrimary}
                      activeOpacity={0.85}
                      onPress={() => openPaymentDialog("Full")}
                    >
                      <Icon name="verified" size={16} color="#FFFFFF" />
                      <Text style={styles.btnPrimaryText}>Pay Full</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.btnSecondary}
                      activeOpacity={0.85}
                      onPress={() => openPaymentDialog("Partial")}
                    >
                      <Icon name="edit" size={16} color="#0F172A" />
                      <Text style={styles.btnSecondaryText}>Partial Pay</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>

            {/* Child Selector */}
            {children.length > 0 && (
              <View style={styles.selectorSection}>
                <Text style={styles.selectorTitle}>Select Student</Text>

                <TouchableOpacity
                  style={styles.selectorDropdown}
                  activeOpacity={0.8}
                  onPress={() => setDropdownVisible(!dropdownVisible)}
                >
                  <View style={styles.selectorChildInfo}>
                    <View style={styles.childAvatar}>
                      <Icon name="person" size={20} color={Colors.primary || "#3B82F6"} />
                    </View>
                    <View>
                      <Text style={styles.selectedChildText} numberOfLines={1}>
                        {selectedChild?.studentName || "Select Child"}
                      </Text>
                      <Text style={styles.selectedChildSub}>
                        Student Account
                      </Text>
                    </View>
                  </View>
                  <Icon
                    name={dropdownVisible ? "expand-less" : "expand-more"}
                    size={24}
                    color="#64748B"
                  />
                </TouchableOpacity>

                {dropdownVisible && (
                  <View style={styles.dropdownOverlay}>
                    {children.map((child) => {
                      const isSelected = selectedChild?.studentId === child.studentId;
                      return (
                        <TouchableOpacity
                          key={child.studentId.toString()}
                          style={[
                            styles.dropdownRow,
                            isSelected && styles.dropdownRowSelected,
                          ]}
                          onPress={() => selectChild(child)}
                        >
                          <Text
                            style={[
                              styles.dropdownRowName,
                              isSelected && styles.dropdownRowNameSelected,
                            ]}
                          >
                            {child.studentName}
                          </Text>
                          <Text style={styles.dropdownRowFee}>
                            Rs. {formatMoney(child.totalFee)}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>
            )}

            {/* Selected Child Summary */}
            {selectedChild && (
              <View style={styles.childSummaryBox}>
                <View style={styles.childSummaryHeader}>
                  <Text style={styles.childSummaryName}>
                    {selectedChild.studentName}'s Breakdown
                  </Text>
                  <Text style={styles.childSummaryBadge}>Fee Overview</Text>
                </View>

                <View style={styles.childSummaryRow}>
                  <View style={styles.summaryBoxCol}>
                    <Text style={styles.summaryLabel}>Total</Text>
                    <Text style={styles.summaryVal}>
                      Rs. {formatMoney(selectedChildTotalFee)}
                    </Text>
                  </View>

                  <View style={styles.summaryBoxCol}>
                    <Text style={styles.summaryLabel}>Paid</Text>
                    <Text style={[styles.summaryVal, { color: "#16A34A" }]}>
                      Rs. {formatMoney(selectedChildPaid)}
                    </Text>
                  </View>

                  <View style={styles.summaryBoxCol}>
                    <Text style={styles.summaryLabel}>Remaining</Text>
                    <Text
                      style={[
                        styles.summaryVal,
                        {
                          color:
                            selectedChildRemaining <= 0 ? "#16A34A" : "#DC2626",
                        },
                      ]}
                    >
                      Rs. {formatMoney(selectedChildRemaining)}
                    </Text>
                  </View>
                </View>
              </View>
            )}

            {selectedChild && (
              <Text style={styles.sectionHeaderTitle}>Course Breakdown</Text>
            )}
          </View>
        }
        ListEmptyComponent={
          selectedChild ? (
            <View style={styles.emptyContainer}>
              <Icon name="folder-open" size={48} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No Course Fees</Text>
              <Text style={styles.emptySub}>
                There are currently no itemized course fees added for this student.
              </Text>
            </View>
          ) : children.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Icon name="people-outline" size={48} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No Students Found</Text>
              <Text style={styles.emptySub}>
                No student accounts are linked to this parent profile.
              </Text>
            </View>
          ) : null
        }
        ListFooterComponent={
          paymentHistoryRows.length > 0 ? (
            <View style={styles.historySection}>
              <Text style={styles.sectionHeaderTitle}>
                Payment History
              </Text>

              {paymentHistoryRows.map((p) => {
                const status = paymentStatusOf(p);
                const proofUrl = fileUrl(p.paymentProofPath);

                return (
                  <View key={p.paymentId} style={styles.historyCard}>
                    <View style={styles.historyTopRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.historyCourse} numberOfLines={1}>
                          {p.course || "Course"}
                        </Text>
                        <Text style={styles.historyDate}>
                          {p.paymentDate
                            ? new Date(p.paymentDate).toLocaleDateString(
                                undefined,
                                {
                                  year: "numeric",
                                  month: "short",
                                  day: "numeric",
                                }
                              )
                            : "-"}
                          {p.paymentType ? ` \u2022 ${p.paymentType}` : ""}
                        </Text>
                      </View>

                      <Text style={styles.historyAmount}>
                        Rs. {formatMoney(p.amount)}
                      </Text>
                    </View>

                    <View style={styles.historyStatusRow}>
                      <View
                        style={[
                          styles.historyStatusPill,
                          status === "Accepted" && styles.historyStatusAccepted,
                          status === "Rejected" && styles.historyStatusRejected,
                          status === "Pending" && styles.historyStatusPending,
                        ]}
                      >
                        <Text
                          style={[
                            styles.historyStatusText,
                            status === "Accepted" &&
                              styles.historyStatusTextAccepted,
                            status === "Rejected" &&
                              styles.historyStatusTextRejected,
                            status === "Pending" &&
                              styles.historyStatusTextPending,
                          ]}
                        >
                          {status === "Pending"
                            ? "Pending Verification"
                            : status}
                        </Text>
                      </View>

                      {proofUrl ? (
                        <TouchableOpacity
                          style={styles.historyProofButton}
                          activeOpacity={0.8}
                          onPress={() => openProofPreview(p.paymentProofPath)}
                        >
                          <Icon name="image" size={14} color={Colors.primary || "#2563EB"} />
                          <Text style={styles.historyProofText}>
                            View Screenshot
                          </Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>

                    {status === "Rejected" && p.rejectionReason ? (
                      <View style={styles.historyRejectionBox}>
                        <Icon name="error-outline" size={14} color="#DC2626" />
                        <Text style={styles.historyRejectionText}>
                          {p.rejectionReason}
                        </Text>
                      </View>
                    ) : null}

                    {status === "Rejected" && Number(p.remaining) > 0 ? (
                      <TouchableOpacity
                        style={styles.resubmitButton}
                        activeOpacity={0.8}
                        onPress={() => {
                          const fee = selectedCourses.find(
                            (c) => c.feeId === p.feeId
                          );
                          if (fee) openPaymentDialogForFee("Partial", fee);
                        }}
                      >
                        <Text style={styles.resubmitButtonText}>
                          Resubmit Payment Proof
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ) : null
        }
      />

      {/* Payment Modal */}
      <Modal
        visible={modalVisible}
        animationType="fade"
        transparent
        onRequestClose={() => {
          if (!sending) setModalVisible(false);
        }}
      >
        <View style={styles.modalBg}>
          <View style={styles.modalSheet}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.modalHeaderTitle}>
                {paymentType === "Full" ? "Full Fee Payment" : "Partial Fee Payment"}
              </Text>

              <Text style={styles.modalStudentName}>
                {selectedChild?.studentName}
                {selectedFeeCourse?.course
                  ? ` \u2022 ${selectedFeeCourse.course}`
                  : ""}
              </Text>

              <View style={styles.modalRemainingBox}>
                <Text style={styles.modalRemainingLabel}>
                  {paymentType === "Full"
                    ? "Amount Payable"
                    : "Course Outstanding"}
                </Text>
                <Text style={styles.modalRemainingAmount}>
                  Rs. {formatMoney(remainingAmount)}
                </Text>
              </View>

              <Text style={styles.inputTitle}>Enter Payment Amount</Text>
              <TextInput
                style={styles.modalInput}
                keyboardType="decimal-pad"
                value={amount}
                editable={paymentType !== "Full" && !sending}
                onChangeText={setAmount}
                placeholder="0.00"
                placeholderTextColor="#94A3B8"
              />

              {/* TUTOR BANK ACCOUNT DETAILS */}
              <Text style={styles.inputTitle}>Tutor Bank Account Details</Text>

              {selectedTutorAccount ? (
                <View style={styles.bankBox}>
                  <View style={styles.bankRow}>
                    <Text style={styles.bankLabel}>Bank</Text>
                    <Text style={styles.bankValue}>
                      {selectedTutorAccount.bankName}
                    </Text>
                  </View>
                  <View style={styles.bankRow}>
                    <Text style={styles.bankLabel}>Account Holder</Text>
                    <Text style={styles.bankValue}>
                      {selectedTutorAccount.accountHolderName}
                    </Text>
                  </View>
                  <View style={styles.bankRow}>
                    <Text style={styles.bankLabel}>Account No.</Text>
                    <Text style={styles.bankValue}>
                      {selectedTutorAccount.accountNumber}
                    </Text>
                  </View>
                </View>
              ) : (
                <View style={styles.bankMissing}>
            <Text style={styles.bankMissingText}>
              {selectedFeeCourse?.tutor || "The tutor"} has not added bank
              account details yet. Please ask the tutor to open their Payment
              screen and add their bank account before paying.
            </Text>
                </View>
              )}

              {/* TRANSACTION REFERENCE (optional) */}
              <Text style={styles.inputTitle}>
                Transaction Reference (optional)
              </Text>
              <TextInput
                style={styles.modalInput}
                value={payReference}
                editable={!sending}
                maxLength={100}
                placeholder="e.g. bank transaction ID"
                placeholderTextColor="#94A3B8"
                onChangeText={setPayReference}
              />

              {/* PAYMENT SCREENSHOT */}
              <Text style={styles.inputTitle}>Payment Screenshot *</Text>

              {payScreenshot ? (
                <View style={styles.screenshotPreviewRow}>
                  <Image
                    source={{ uri: payScreenshot.uri }}
                    style={styles.screenshotPreviewThumb}
                    resizeMode="cover"
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.screenshotName}>
                      Screenshot selected
                    </Text>
                    <Text style={styles.screenshotHint}>
                      Tap change to replace it
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.screenshotChangeButton}
                    activeOpacity={0.8}
                    disabled={sending}
                    onPress={pickScreenshot}
                  >
                    <Text style={styles.screenshotChangeText}>Change</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  style={styles.screenshotPickerButton}
                  activeOpacity={0.8}
                  disabled={sending}
                  onPress={pickScreenshot}
                >
                  <Icon name="add-a-photo" size={20} color={Colors.primary || "#2563EB"} />
                  <Text style={styles.screenshotPickerText}>
                    Upload Transaction Screenshot
                  </Text>
                </TouchableOpacity>
              )}

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  activeOpacity={0.8}
                  disabled={sending}
                  onPress={() => {
                    setModalVisible(false);
                    setAmount("");
                    setSelectedFeeId(null);
                    setRemainingAmount(0);
                    setPaymentType("");
                    setPayScreenshot(null);
                    setPayReference("");
                  }}
                >
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.submitBtn}
                  activeOpacity={0.8}
                  disabled={sending}
                  onPress={sendPayment}
                >
                  {sending ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.submitBtnText}>Submit Payment</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ===================================================
          SCREENSHOT PREVIEW MODAL
      =================================================== */}
      <Modal
        visible={previewVisible}
        animationType="fade"
        transparent
        onRequestClose={() => setPreviewVisible(false)}
      >
        <View style={styles.previewBg}>
          <View style={styles.previewHeader}>
            <Text style={styles.previewTitle}>Payment Screenshot</Text>
            <TouchableOpacity
              style={styles.previewClose}
              activeOpacity={0.7}
              onPress={() => setPreviewVisible(false)}
            >
              <Icon name="close" size={22} color="#1E293B" />
            </TouchableOpacity>
          </View>

          <View style={styles.previewImageWrap}>
            {previewLoading && !previewError ? (
              <ActivityIndicator size="large" color={Colors.primary || "#2563EB"} />
            ) : null}

            {previewUrl ? (
              <Image
                source={{ uri: previewUrl }}
                style={styles.previewImage}
                resizeMode="contain"
                onLoad={() => setPreviewLoading(false)}
                onError={() => {
                  setPreviewLoading(false);
                  setPreviewError(true);
                }}
              />
            ) : null}

            {previewError ? (
              <View style={styles.previewErrorWrap}>
                <Icon name="broken-image" size={48} color="#94A3B8" />
                <Text style={styles.previewErrorText}>
                  Screenshot could not be loaded.
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default ParentChildFee;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  loaderContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: "#64748B",
    fontWeight: "500",
  },
  navBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  navBackButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  navCenter: {
    alignItems: "center",
  },
  navSpacer: {
    width: 36,
  },
  navLogo: {
    width: 32,
    height: 24,
    resizeMode: "contain",
  },
  navTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: "#0F172A",
    marginTop: 2,
  },
  scrollPadding: {
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 32,
  },
  flexGrow: {
    flexGrow: 1,
  },
  headerHeadline: {
    fontSize: 22,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.5,
    marginBottom: 16,
  },

  /* Hero Card */
  heroCard: {
    backgroundColor: "#0F172A",
    borderRadius: 20,
    padding: 20,
    marginBottom: 20,
    ...Platform.select({
      ios: {
        shadowColor: "#0F172A",
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.15,
        shadowRadius: 16,
      },
      android: {
        elevation: 6,
      },
    }),
  },
  heroHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  heroTag: {
    fontSize: 10,
    fontWeight: "800",
    color: "#94A3B8",
    letterSpacing: 1,
  },
  heroTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#FFFFFF",
    marginTop: 2,
  },
  heroIconBadge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  heroAmount: {
    fontSize: 20,
    color: "#94A3B8",
    marginTop: 16,
  },
  heroAmountBold: {
    fontSize: 32,
    fontWeight: "900",
    color: "#FFFFFF",
  },
  heroStatsContainer: {
    flexDirection: "row",
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderRadius: 12,
    padding: 12,
    marginTop: 16,
    alignItems: "center",
  },
  heroStatItem: {
    flex: 1,
    alignItems: "center",
  },
  heroStatLabel: {
    fontSize: 11,
    color: "#94A3B8",
    fontWeight: "500",
  },
  heroStatPaid: {
    fontSize: 14,
    fontWeight: "700",
    color: "#4ADE80",
    marginTop: 2,
  },
  heroStatRemaining: {
    fontSize: 14,
    fontWeight: "700",
    color: "#F87171",
    marginTop: 2,
  },
  heroStatDivider: {
    width: 1,
    height: 24,
    backgroundColor: "rgba(255, 255, 255, 0.1)",
  },
  actionGroup: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 255, 255, 0.1)",
  },
  actionNote: {
    fontSize: 11,
    color: "#94A3B8",
    marginBottom: 10,
    textAlign: "center",
  },
  actionButtonsRow: {
    flexDirection: "row",
    gap: 10,
  },
  btnPrimary: {
    flex: 1,
    backgroundColor: Colors.primary || "#2563EB",
    borderRadius: 10,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  btnPrimaryText: {
    color: "#FFFFFF",
    fontWeight: "600",
    fontSize: 13,
  },
  btnSecondary: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  btnSecondaryText: {
    color: "#0F172A",
    fontWeight: "600",
    fontSize: 13,
  },

  /* Child Dropdown Section */
  selectorSection: {
    marginBottom: 16,
  },
  selectorTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#475569",
    marginBottom: 8,
  },
  selectorDropdown: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  selectorChildInfo: {
    flexDirection: "row",
    alignItems: "center",
  },
  childAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  selectedChildText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  selectedChildSub: {
    fontSize: 11,
    color: "#64748B",
  },
  dropdownOverlay: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    marginTop: 6,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    overflow: "hidden",
  },
  dropdownRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  dropdownRowSelected: {
    backgroundColor: "#F8FAFC",
  },
  dropdownRowName: {
    fontSize: 14,
    color: "#334155",
    fontWeight: "500",
  },
  dropdownRowNameSelected: {
    fontWeight: "700",
    color: Colors.primary || "#2563EB",
  },
  dropdownRowFee: {
    fontSize: 12,
    color: "#64748B",
  },

  /* Selected Child Card */
  childSummaryBox: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  childSummaryHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  childSummaryName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  childSummaryBadge: {
    fontSize: 11,
    fontWeight: "600",
    color: Colors.primary || "#2563EB",
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  childSummaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  summaryBoxCol: {
    flex: 1,
  },
  summaryLabel: {
    fontSize: 11,
    color: "#64748B",
  },
  summaryVal: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
    marginTop: 2,
  },
  sectionHeaderTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 12,
  },

  /* Course Card */
  courseCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  courseHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  courseTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },
  tutorSubRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
  },
  tutorSubText: {
    fontSize: 12,
    color: "#64748B",
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  statusPaidBg: {
    backgroundColor: "#DCFCE7",
  },
  statusPendingBg: {
    backgroundColor: "#FEF3C7",
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusPaidDot: {
    backgroundColor: "#16A34A",
  },
  statusPendingDot: {
    backgroundColor: "#D97706",
  },
  statusText: {
    fontSize: 11,
    fontWeight: "700",
  },
  statusPaidText: {
    color: "#15803D",
  },
  statusPendingText: {
    color: "#B45309",
  },
  cardDivider: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginVertical: 12,
  },
  feeBreakdown: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  feeItem: {
    flex: 1,
  },
  feeItemLabel: {
    fontSize: 11,
    color: "#64748B",
  },
  feeItemValue: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
    marginTop: 2,
  },

  /* Empty State */
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 48,
    paddingHorizontal: 20,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
    marginTop: 12,
  },
  emptySub: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    marginTop: 4,
  },

  /* Modal Sheet */
  modalBg: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.6)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
  },
  modalHeaderTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0F172A",
    textAlign: "center",
  },
  modalStudentName: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    marginTop: 2,
  },
  modalRemainingBox: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    padding: 12,
    alignItems: "center",
    marginVertical: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  modalRemainingLabel: {
    fontSize: 11,
    color: "#64748B",
  },
  modalRemainingAmount: {
    fontSize: 22,
    fontWeight: "800",
    color: "#16A34A",
    marginTop: 2,
  },
  inputTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
    marginBottom: 6,
  },
  modalInput: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 48,
    fontSize: 16,
    fontWeight: "600",
    color: "#0F172A",
    marginBottom: 20,
  },
  modalActions: {
    flexDirection: "row",
    gap: 12,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
  },
  cancelBtnText: {
    color: "#475569",
    fontWeight: "600",
    fontSize: 14,
  },
  submitBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: "#16A34A",
    alignItems: "center",
  },
  submitBtnText: {
    color: "#FFFFFF",
    fontWeight: "600",
    fontSize: 14,
  },

  /* Per-course pay + verification chip */
  verificationPendingBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FEF3C7",
    borderWidth: 1,
    borderColor: "#FDE68A",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 10,
  },
  verificationPendingText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#B45309",
    flex: 1,
  },
  coursePayButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: Colors.primary || "#2563EB",
    borderRadius: 10,
    paddingVertical: 11,
    marginTop: 10,
  },
  coursePayButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },

  /* Payment history */
  historySection: {
    marginTop: 8,
    marginBottom: 8,
  },
  historyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 14,
    marginBottom: 10,
  },
  historyTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  historyCourse: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
  },
  historyDate: {
    fontSize: 11,
    color: "#94A3B8",
    marginTop: 2,
  },
  historyAmount: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
  },
  historyStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
  },
  historyStatusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  historyStatusAccepted: {
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
  },
  historyStatusRejected: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
  },
  historyStatusPending: {
    backgroundColor: "#FEF3C7",
    borderColor: "#FDE68A",
  },
  historyStatusText: {
    fontSize: 11,
    fontWeight: "700",
  },
  historyStatusTextAccepted: {
    color: "#047857",
  },
  historyStatusTextRejected: {
    color: "#B91C1C",
  },
  historyStatusTextPending: {
    color: "#B45309",
  },
  historyProofButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  historyProofText: {
    fontSize: 12,
    fontWeight: "600",
    color: Colors.primary || "#2563EB",
  },
  historyRejectionBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    borderRadius: 8,
    padding: 9,
    marginTop: 10,
  },
  historyRejectionText: {
    flex: 1,
    fontSize: 12,
    color: "#B91C1C",
    lineHeight: 17,
  },
  resubmitButton: {
    marginTop: 10,
    backgroundColor: Colors.primary || "#2563EB",
    borderRadius: 9,
    paddingVertical: 9,
    alignItems: "center",
  },
  resubmitButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },

  /* Bank account box (payment modal) */
  bankBox: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  bankRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 3,
  },
  bankLabel: {
    fontSize: 12,
    color: "#64748B",
    fontWeight: "500",
  },
  bankValue: {
    fontSize: 12,
    color: "#0F172A",
    fontWeight: "700",
    maxWidth: "62%",
    textAlign: "right",
  },
  bankMissing: {
    backgroundColor: "#FFFBEB",
    borderWidth: 1,
    borderColor: "#FDE68A",
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  bankMissingText: {
    fontSize: 12,
    color: "#92400E",
    lineHeight: 17,
  },

  /* Screenshot picker */
  screenshotPickerButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: Colors.primary || "#2563EB",
    backgroundColor: "#EFF6FF",
    borderRadius: 12,
    paddingVertical: 14,
    marginBottom: 8,
  },
  screenshotPickerText: {
    fontSize: 13,
    fontWeight: "700",
    color: Colors.primary || "#2563EB",
  },
  screenshotPreviewRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
  },
  screenshotPreviewThumb: {
    width: 52,
    height: 52,
    borderRadius: 8,
    backgroundColor: "#E2E8F0",
  },
  screenshotName: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A",
  },
  screenshotHint: {
    fontSize: 11,
    color: "#94A3B8",
    marginTop: 2,
  },
  screenshotChangeButton: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
  },
  screenshotChangeText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
  },

  /* Screenshot preview (full screen) */
  previewBg: {
    flex: 1,
    backgroundColor: "rgba(2, 6, 23, 0.92)",
  },
  previewHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 50,
    paddingBottom: 12,
  },
  previewTitle: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  previewClose: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  previewImageWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  previewImage: {
    width: "100%",
    height: "100%",
  },
  previewErrorWrap: {
    alignItems: "center",
    gap: 12,
  },
  previewErrorText: {
    color: "#94A3B8",
    fontSize: 14,
  },
});

















































// import React, { useEffect, useState, useCallback } from "react";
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
//   Modal,
//   TextInput,
//   Image,
//   StatusBar,
//   Platform,
// } from "react-native";

// import AsyncStorage from "@react-native-async-storage/async-storage";
// import axios from "axios";
// import Icon from "react-native-vector-icons/MaterialIcons";
// import { useNavigation } from "@react-navigation/native";
// import { BASE_URL } from "../../config/api";
// import Colors from "../utils/colors";

// const ParentChildFee = () => {
//   const navigation = useNavigation();

//   //====================================================
//   // FEE STATES
//   //====================================================
//   const [children, setChildren] = useState([]);
//   const [parentTotalFee, setParentTotalFee] = useState(0);
//   const [parentTotalPaid, setParentTotalPaid] = useState(0);
//   const [parentTotalRemaining, setParentTotalRemaining] = useState(0);
//   const [selectedChild, setSelectedChild] = useState(null);

//   const [loading, setLoading] = useState(true);
//   const [refreshing, setRefreshing] = useState(false);

//   //====================================================
//   // DROPDOWN
//   //====================================================
//   const [dropdownVisible, setDropdownVisible] = useState(false);

//   //====================================================
//   // PAYMENT DIALOG
//   //====================================================
//   const [modalVisible, setModalVisible] = useState(false);
//   const [selectedFeeId, setSelectedFeeId] = useState(null);
//   const [remainingAmount, setRemainingAmount] = useState(0);
//   const [paymentType, setPaymentType] = useState("");
//   const [amount, setAmount] = useState("");
//   const [sending, setSending] = useState(false);

//   //====================================================
//   // FORMAT MONEY
//   //====================================================
//   const formatMoney = (value) => {
//     const number = Number(value || 0);
//     return number.toLocaleString("en-PK", {
//       maximumFractionDigits: 2,
//     });
//   };

//   //====================================================
//   // LOAD ALL CHILDREN FEES
//   //====================================================
//   const loadFees = async () => {
//     try {
//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         Alert.alert("Error", "Authentication token not found.");
//         return;
//       }

//       const response = await axios.get(`${BASE_URL}/Parent/children-fee`, {
//         headers: {
//           Authorization: `Bearer ${token}`,
//         },
//       });

//       const data = response.data || {};

//       setParentTotalFee(Number(data.totalFee || 0));
//       setParentTotalPaid(Number(data.totalPaid || 0));
//       setParentTotalRemaining(Number(data.totalRemaining || 0));

//       const childrenData = Array.isArray(data.children) ? data.children : [];
//       setChildren(childrenData);

//       if (childrenData.length > 0) {
//         setSelectedChild((previousChild) => {
//           if (!previousChild) {
//             return childrenData[0];
//           }
//           const updatedChild = childrenData.find(
//             (child) => child.studentId === previousChild.studentId
//           );
//           return updatedChild || childrenData[0];
//         });
//       } else {
//         setSelectedChild(null);
//       }
//     } catch (error) {
//       console.log("Load Children Fee Error:", error);
//       let message = "Unable to load fee information.";
//       if (typeof error.response?.data === "string") {
//         message = error.response.data;
//       } else if (error.response?.data?.message) {
//         message = error.response.data.message;
//       } else if (error.message) {
//         message = error.message;
//       }
//       Alert.alert("Error", message);
//     } finally {
//       setLoading(false);
//       setRefreshing(false);
//     }
//   };

//   useEffect(() => {
//     loadFees();
//   }, []);

//   const onRefresh = useCallback(() => {
//     setRefreshing(true);
//     loadFees();
//   }, []);

//   const selectChild = (child) => {
//     setSelectedChild(child);
//     setDropdownVisible(false);
//   };

//   const openPaymentDialog = (type) => {
//     if (!selectedChild) {
//       Alert.alert("Error", "Please select a child first.");
//       return;
//     }

//     const courses = selectedChild.courses || [];
//     const outstandingCourse = courses.find(
//       (course) => Number(course.remaining || 0) > 0
//     );

//     if (!outstandingCourse) {
//       Alert.alert("Paid", "This child's fee has already been completely paid.");
//       return;
//     }

//     const childRemaining = Number(selectedChild.totalRemaining || 0);

//     if (childRemaining <= 0) {
//       Alert.alert("Paid", "This child's fee has already been completely paid.");
//       return;
//     }

//     setSelectedFeeId(outstandingCourse.feeId);
//     setRemainingAmount(childRemaining);
//     setPaymentType(type);

//     if (type === "Full") {
//       setAmount(childRemaining.toString());
//     } else {
//       setAmount("");
//     }

//     setModalVisible(true);
//   };

//   const sendPayment = async () => {
//     if (!selectedFeeId) {
//       Alert.alert("Error", "Payment fee record not found.");
//       return;
//     }

//     if (!amount || amount.trim() === "") {
//       Alert.alert("Error", "Please enter amount.");
//       return;
//     }

//     const enteredAmount = parseFloat(amount);

//     if (isNaN(enteredAmount) || enteredAmount <= 0) {
//       Alert.alert("Error", "Please enter a valid amount.");
//       return;
//     }

//     if (enteredAmount > remainingAmount) {
//       Alert.alert("Error", "Amount cannot be greater than the remaining fee.");
//       return;
//     }

//     try {
//       setSending(true);

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         Alert.alert("Error", "Authentication token not found.");
//         return;
//       }

//       const response = await axios.post(
//         `${BASE_URL}/Parent/send-payment`,
//         {
//           feeId: selectedFeeId,
//           amount: enteredAmount,
//         },
//         {
//           headers: {
//             Authorization: `Bearer ${token}`,
//           },
//         }
//       );

//       Alert.alert(
//         "Success",
//         response.data?.message || "Payment sent successfully."
//       );

//       setModalVisible(false);
//       setAmount("");
//       setSelectedFeeId(null);
//       setRemainingAmount(0);
//       setPaymentType("");

//       await loadFees();
//     } catch (error) {
//       console.log("Send Payment Error:", error);
//       let message = "Payment failed.";
//       if (typeof error.response?.data === "string") {
//         message = error.response.data;
//       } else if (error.response?.data?.message) {
//         message = error.response.data.message;
//       } else if (error.message) {
//         message = error.message;
//       }
//       Alert.alert("Error", message);
//     } finally {
//       setSending(false);
//     }
//   };

//   const renderCourseFee = ({ item }) => {
//     const totalFee = Number(item.totalFee || 0);
//     const paid = Number(item.paid || 0);
//     const remaining = Number(item.remaining || 0);
//     const isPaid = remaining <= 0;

//     return (
//       <View style={styles.courseCard}>
//         <View style={styles.courseHeader}>
//           <View style={{ flex: 1 }}>
//             <Text style={styles.courseTitle} numberOfLines={1}>
//               {item.course || "Unknown Course"}
//             </Text>
//             <View style={styles.tutorSubRow}>
//               <Icon name="person-outline" size={14} color="#64748B" />
//               <Text style={styles.tutorSubText}>
//                 {item.tutor || "Unknown Tutor"}
//               </Text>
//             </View>
//           </View>

//           <View
//             style={[
//               styles.statusBadge,
//               isPaid ? styles.statusPaidBg : styles.statusPendingBg,
//             ]}
//           >
//             <View
//               style={[
//                 styles.statusDot,
//                 isPaid ? styles.statusPaidDot : styles.statusPendingDot,
//               ]}
//             />
//             <Text
//               style={[
//                 styles.statusText,
//                 isPaid ? styles.statusPaidText : styles.statusPendingText,
//               ]}
//             >
//               {isPaid ? "Paid" : "Pending"}
//             </Text>
//           </View>
//         </View>

//         <View style={styles.cardDivider} />

//         <View style={styles.feeBreakdown}>
//           <View style={styles.feeItem}>
//             <Text style={styles.feeItemLabel}>Total</Text>
//             <Text style={styles.feeItemValue}>Rs. {formatMoney(totalFee)}</Text>
//           </View>

//           <View style={styles.feeItem}>
//             <Text style={styles.feeItemLabel}>Paid</Text>
//             <Text style={[styles.feeItemValue, { color: "#16A34A" }]}>
//               Rs. {formatMoney(paid)}
//             </Text>
//           </View>

//           <View style={styles.feeItem}>
//             <Text style={styles.feeItemLabel}>Remaining</Text>
//             <Text
//               style={[
//                 styles.feeItemValue,
//                 { color: remaining > 0 ? "#DC2626" : "#16A34A" },
//               ]}
//             >
//               Rs. {formatMoney(remaining)}
//             </Text>
//           </View>
//         </View>
//       </View>
//     );
//   };

//   if (loading) {
//     return (
//       <View style={styles.loaderContainer}>
//         <ActivityIndicator size="large" color={Colors.primary || "#3B82F6"} />
//         <Text style={styles.loadingText}>Fetching fee records...</Text>
//       </View>
//     );
//   }

//   const selectedCourses = selectedChild?.courses || [];
//   const selectedChildTotalFee = Number(selectedChild?.totalFee || 0);
//   const selectedChildPaid = Number(selectedChild?.totalPaid || 0);
//   const selectedChildRemaining = Number(selectedChild?.totalRemaining || 0);

//   return (
//     <SafeAreaView style={styles.container}>
//       <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

//       {/* Modern Header Nav */}
//       <View style={styles.navBar}>
//         <TouchableOpacity
//           style={styles.navBackButton}
//           onPress={() => navigation.goBack()}
//           hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
//         >
//           <Icon name="arrow-back" size={22} color="#1E293B" />
//         </TouchableOpacity>

//         <View style={styles.navCenter}>
//           <Image
//             source={require("../../../assets/images/logo.png")}
//             style={styles.navLogo}
//           />
//           <Text style={styles.navTitle}>House of Tutor</Text>
//         </View>

//         <View style={styles.navSpacer} />
//       </View>

//       <FlatList
//         data={selectedCourses}
//         keyExtractor={(item, index) =>
//           item.feeId ? item.feeId.toString() : index.toString()
//         }
//         renderItem={renderCourseFee}
//         showsVerticalScrollIndicator={false}
//         contentContainerStyle={[
//           styles.scrollPadding,
//           selectedCourses.length === 0 && styles.flexGrow,
//         ]}
//         refreshControl={
//           <RefreshControl
//             refreshing={refreshing}
//             onRefresh={onRefresh}
//             colors={[Colors.primary || "#3B82F6"]}
//           />
//         }
//         ListHeaderComponent={
//           <View>
//             <Text style={styles.headerHeadline}>Family Statement</Text>

//             {/* Total Family Banner Card */}
//             <View style={styles.heroCard}>
//               <View style={styles.heroHeader}>
//                 <View>
//                   <Text style={styles.heroTag}>OVERALL STATEMENT</Text>
//                   <Text style={styles.heroTitle}>Total Family Balance</Text>
//                 </View>
//                 <View style={styles.heroIconBadge}>
//                   <Icon name="account-balance-wallet" size={22} color="#FFFFFF" />
//                 </View>
//               </View>

//               <Text style={styles.heroAmount}>
//                 Rs. <Text style={styles.heroAmountBold}>{formatMoney(parentTotalFee)}</Text>
//               </Text>

//               <View style={styles.heroStatsContainer}>
//                 <View style={styles.heroStatItem}>
//                   <Text style={styles.heroStatLabel}>Paid</Text>
//                   <Text style={styles.heroStatPaid}>
//                     Rs. {formatMoney(parentTotalPaid)}
//                   </Text>
//                 </View>

//                 <View style={styles.heroStatDivider} />

//                 <View style={styles.heroStatItem}>
//                   <Text style={styles.heroStatLabel}>Remaining</Text>
//                   <Text style={styles.heroStatRemaining}>
//                     Rs. {formatMoney(parentTotalRemaining)}
//                   </Text>
//                 </View>
//               </View>

//               {parentTotalRemaining > 0 && (
//                 <View style={styles.actionGroup}>
//                   <Text style={styles.actionNote}>
//                     Select a student below to initiate payment
//                   </Text>
//                   <View style={styles.actionButtonsRow}>
//                     <TouchableOpacity
//                       style={styles.btnPrimary}
//                       activeOpacity={0.85}
//                       onPress={() => openPaymentDialog("Full")}
//                     >
//                       <Icon name="verified" size={16} color="#FFFFFF" />
//                       <Text style={styles.btnPrimaryText}>Pay Full</Text>
//                     </TouchableOpacity>

//                     <TouchableOpacity
//                       style={styles.btnSecondary}
//                       activeOpacity={0.85}
//                       onPress={() => openPaymentDialog("Partial")}
//                     >
//                       <Icon name="edit" size={16} color="#0F172A" />
//                       <Text style={styles.btnSecondaryText}>Partial Pay</Text>
//                     </TouchableOpacity>
//                   </View>
//                 </View>
//               )}
//             </View>

//             {/* Child Selector */}
//             {children.length > 0 && (
//               <View style={styles.selectorSection}>
//                 <Text style={styles.selectorTitle}>Select Student</Text>

//                 <TouchableOpacity
//                   style={styles.selectorDropdown}
//                   activeOpacity={0.8}
//                   onPress={() => setDropdownVisible(!dropdownVisible)}
//                 >
//                   <View style={styles.selectorChildInfo}>
//                     <View style={styles.childAvatar}>
//                       <Icon name="person" size={20} color={Colors.primary || "#3B82F6"} />
//                     </View>
//                     <View>
//                       <Text style={styles.selectedChildText} numberOfLines={1}>
//                         {selectedChild?.studentName || "Select Child"}
//                       </Text>
//                       <Text style={styles.selectedChildSub}>
//                         Student Account
//                       </Text>
//                     </View>
//                   </View>
//                   <Icon
//                     name={dropdownVisible ? "expand-less" : "expand-more"}
//                     size={24}
//                     color="#64748B"
//                   />
//                 </TouchableOpacity>

//                 {dropdownVisible && (
//                   <View style={styles.dropdownOverlay}>
//                     {children.map((child) => {
//                       const isSelected = selectedChild?.studentId === child.studentId;
//                       return (
//                         <TouchableOpacity
//                           key={child.studentId.toString()}
//                           style={[
//                             styles.dropdownRow,
//                             isSelected && styles.dropdownRowSelected,
//                           ]}
//                           onPress={() => selectChild(child)}
//                         >
//                           <Text
//                             style={[
//                               styles.dropdownRowName,
//                               isSelected && styles.dropdownRowNameSelected,
//                             ]}
//                           >
//                             {child.studentName}
//                           </Text>
//                           <Text style={styles.dropdownRowFee}>
//                             Rs. {formatMoney(child.totalFee)}
//                           </Text>
//                         </TouchableOpacity>
//                       );
//                     })}
//                   </View>
//                 )}
//               </View>
//             )}

//             {/* Selected Child Summary */}
//             {selectedChild && (
//               <View style={styles.childSummaryBox}>
//                 <View style={styles.childSummaryHeader}>
//                   <Text style={styles.childSummaryName}>
//                     {selectedChild.studentName}'s Breakdown
//                   </Text>
//                   <Text style={styles.childSummaryBadge}>Fee Overview</Text>
//                 </View>

//                 <View style={styles.childSummaryRow}>
//                   <View style={styles.summaryBoxCol}>
//                     <Text style={styles.summaryLabel}>Total</Text>
//                     <Text style={styles.summaryVal}>
//                       Rs. {formatMoney(selectedChildTotalFee)}
//                     </Text>
//                   </View>

//                   <View style={styles.summaryBoxCol}>
//                     <Text style={styles.summaryLabel}>Paid</Text>
//                     <Text style={[styles.summaryVal, { color: "#16A34A" }]}>
//                       Rs. {formatMoney(selectedChildPaid)}
//                     </Text>
//                   </View>

//                   <View style={styles.summaryBoxCol}>
//                     <Text style={styles.summaryLabel}>Remaining</Text>
//                     <Text
//                       style={[
//                         styles.summaryVal,
//                         {
//                           color:
//                             selectedChildRemaining <= 0 ? "#16A34A" : "#DC2626",
//                         },
//                       ]}
//                     >
//                       Rs. {formatMoney(selectedChildRemaining)}
//                     </Text>
//                   </View>
//                 </View>
//               </View>
//             )}

//             {selectedChild && (
//               <Text style={styles.sectionHeaderTitle}>Course Breakdown</Text>
//             )}
//           </View>
//         }
//         ListEmptyComponent={
//           selectedChild ? (
//             <View style={styles.emptyContainer}>
//               <Icon name="folder-open" size={48} color="#94A3B8" />
//               <Text style={styles.emptyTitle}>No Course Fees</Text>
//               <Text style={styles.emptySub}>
//                 There are currently no itemized course fees added for this student.
//               </Text>
//             </View>
//           ) : children.length === 0 ? (
//             <View style={styles.emptyContainer}>
//               <Icon name="people-outline" size={48} color="#94A3B8" />
//               <Text style={styles.emptyTitle}>No Students Found</Text>
//               <Text style={styles.emptySub}>
//                 No student accounts are linked to this parent profile.
//               </Text>
//             </View>
//           ) : null
//         }
//       />

//       {/* Payment Modal */}
//       <Modal
//         visible={modalVisible}
//         animationType="fade"
//         transparent
//         onRequestClose={() => {
//           if (!sending) setModalVisible(false);
//         }}
//       >
//         <View style={styles.modalBg}>
//           <View style={styles.modalSheet}>
//             <Text style={styles.modalHeaderTitle}>
//               {paymentType === "Full" ? "Full Fee Payment" : "Partial Fee Payment"}
//             </Text>

//             <Text style={styles.modalStudentName}>{selectedChild?.studentName}</Text>

//             <View style={styles.modalRemainingBox}>
//               <Text style={styles.modalRemainingLabel}>Total Balance Due</Text>
//               <Text style={styles.modalRemainingAmount}>
//                 Rs. {formatMoney(remainingAmount)}
//               </Text>
//             </View>

//             <Text style={styles.inputTitle}>Enter Payment Amount</Text>
//             <TextInput
//               style={styles.modalInput}
//               keyboardType="decimal-pad"
//               value={amount}
//               editable={paymentType !== "Full" && !sending}
//               onChangeText={setAmount}
//               placeholder="0.00"
//               placeholderTextColor="#94A3B8"
//             />

//             <View style={styles.modalActions}>
//               <TouchableOpacity
//                 style={styles.cancelBtn}
//                 activeOpacity={0.8}
//                 disabled={sending}
//                 onPress={() => {
//                   setModalVisible(false);
//                   setAmount("");
//                   setSelectedFeeId(null);
//                   setRemainingAmount(0);
//                   setPaymentType("");
//                 }}
//               >
//                 <Text style={styles.cancelBtnText}>Cancel</Text>
//               </TouchableOpacity>

//               <TouchableOpacity
//                 style={styles.submitBtn}
//                 activeOpacity={0.8}
//                 disabled={sending}
//                 onPress={sendPayment}
//               >
//                 {sending ? (
//                   <ActivityIndicator color="#FFFFFF" size="small" />
//                 ) : (
//                   <Text style={styles.submitBtnText}>Confirm Payment</Text>
//                 )}
//               </TouchableOpacity>
//             </View>
//           </View>
//         </View>
//       </Modal>
//     </SafeAreaView>
//   );
// };

// export default ParentChildFee;

// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     backgroundColor: "#F8FAFC",
//   },
//   loaderContainer: {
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
//   navBar: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     paddingHorizontal: 16,
//     paddingVertical: 12,
//     backgroundColor: "#FFFFFF",
//     borderBottomWidth: 1,
//     borderBottomColor: "#E2E8F0",
//   },
//   navBackButton: {
//     width: 36,
//     height: 36,
//     borderRadius: 18,
//     backgroundColor: "#F1F5F9",
//     alignItems: "center",
//     justifyContent: "center",
//   },
//   navCenter: {
//     alignItems: "center",
//   },
//   navSpacer: {
//     width: 36,
//   },
//   navLogo: {
//     width: 32,
//     height: 24,
//     resizeMode: "contain",
//   },
//   navTitle: {
//     fontSize: 12,
//     fontWeight: "700",
//     color: "#0F172A",
//     marginTop: 2,
//   },
//   scrollPadding: {
//     paddingHorizontal: 18,
//     paddingTop: 16,
//     paddingBottom: 32,
//   },
//   flexGrow: {
//     flexGrow: 1,
//   },
//   headerHeadline: {
//     fontSize: 22,
//     fontWeight: "800",
//     color: "#0F172A",
//     letterSpacing: -0.5,
//     marginBottom: 16,
//   },

//   /* Hero Card */
//   heroCard: {
//     backgroundColor: "#0F172A",
//     borderRadius: 20,
//     padding: 20,
//     marginBottom: 20,
//     ...Platform.select({
//       ios: {
//         shadowColor: "#0F172A",
//         shadowOffset: { width: 0, height: 8 },
//         shadowOpacity: 0.15,
//         shadowRadius: 16,
//       },
//       android: {
//         elevation: 6,
//       },
//     }),
//   },
//   heroHeader: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "flex-start",
//   },
//   heroTag: {
//     fontSize: 10,
//     fontWeight: "800",
//     color: "#94A3B8",
//     letterSpacing: 1,
//   },
//   heroTitle: {
//     fontSize: 18,
//     fontWeight: "700",
//     color: "#FFFFFF",
//     marginTop: 2,
//   },
//   heroIconBadge: {
//     width: 40,
//     height: 40,
//     borderRadius: 12,
//     backgroundColor: "rgba(255, 255, 255, 0.1)",
//     alignItems: "center",
//     justifyContent: "center",
//   },
//   heroAmount: {
//     fontSize: 20,
//     color: "#94A3B8",
//     marginTop: 16,
//   },
//   heroAmountBold: {
//     fontSize: 32,
//     fontWeight: "900",
//     color: "#FFFFFF",
//   },
//   heroStatsContainer: {
//     flexDirection: "row",
//     backgroundColor: "rgba(255, 255, 255, 0.05)",
//     borderRadius: 12,
//     padding: 12,
//     marginTop: 16,
//     alignItems: "center",
//   },
//   heroStatItem: {
//     flex: 1,
//     alignItems: "center",
//   },
//   heroStatLabel: {
//     fontSize: 11,
//     color: "#94A3B8",
//     fontWeight: "500",
//   },
//   heroStatPaid: {
//     fontSize: 14,
//     fontWeight: "700",
//     color: "#4ADE80",
//     marginTop: 2,
//   },
//   heroStatRemaining: {
//     fontSize: 14,
//     fontWeight: "700",
//     color: "#F87171",
//     marginTop: 2,
//   },
//   heroStatDivider: {
//     width: 1,
//     height: 24,
//     backgroundColor: "rgba(255, 255, 255, 0.1)",
//   },
//   actionGroup: {
//     marginTop: 16,
//     paddingTop: 16,
//     borderTopWidth: 1,
//     borderTopColor: "rgba(255, 255, 255, 0.1)",
//   },
//   actionNote: {
//     fontSize: 11,
//     color: "#94A3B8",
//     marginBottom: 10,
//     textAlign: "center",
//   },
//   actionButtonsRow: {
//     flexDirection: "row",
//     gap: 10,
//   },
//   btnPrimary: {
//     flex: 1,
//     backgroundColor: Colors.primary || "#2563EB",
//     borderRadius: 10,
//     paddingVertical: 10,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     gap: 6,
//   },
//   btnPrimaryText: {
//     color: "#FFFFFF",
//     fontWeight: "600",
//     fontSize: 13,
//   },
//   btnSecondary: {
//     flex: 1,
//     backgroundColor: "#FFFFFF",
//     borderRadius: 10,
//     paddingVertical: 10,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     gap: 6,
//   },
//   btnSecondaryText: {
//     color: "#0F172A",
//     fontWeight: "600",
//     fontSize: 13,
//   },

//   /* Child Dropdown Section */
//   selectorSection: {
//     marginBottom: 16,
//   },
//   selectorTitle: {
//     fontSize: 13,
//     fontWeight: "700",
//     color: "#475569",
//     marginBottom: 8,
//   },
//   selectorDropdown: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 14,
//     paddingHorizontal: 14,
//     paddingVertical: 12,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//   },
//   selectorChildInfo: {
//     flexDirection: "row",
//     alignItems: "center",
//   },
//   childAvatar: {
//     width: 36,
//     height: 36,
//     borderRadius: 18,
//     backgroundColor: "#EFF6FF",
//     alignItems: "center",
//     justifyContent: "center",
//     marginRight: 10,
//   },
//   selectedChildText: {
//     fontSize: 15,
//     fontWeight: "700",
//     color: "#0F172A",
//   },
//   selectedChildSub: {
//     fontSize: 11,
//     color: "#64748B",
//   },
//   dropdownOverlay: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 14,
//     marginTop: 6,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     overflow: "hidden",
//   },
//   dropdownRow: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//     paddingHorizontal: 16,
//     paddingVertical: 12,
//     borderBottomWidth: 1,
//     borderBottomColor: "#F1F5F9",
//   },
//   dropdownRowSelected: {
//     backgroundColor: "#F8FAFC",
//   },
//   dropdownRowName: {
//     fontSize: 14,
//     color: "#334155",
//     fontWeight: "500",
//   },
//   dropdownRowNameSelected: {
//     fontWeight: "700",
//     color: Colors.primary || "#2563EB",
//   },
//   dropdownRowFee: {
//     fontSize: 12,
//     color: "#64748B",
//   },

//   /* Selected Child Card */
//   childSummaryBox: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 16,
//     padding: 16,
//     marginBottom: 20,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//   },
//   childSummaryHeader: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//     marginBottom: 12,
//   },
//   childSummaryName: {
//     fontSize: 15,
//     fontWeight: "700",
//     color: "#0F172A",
//   },
//   childSummaryBadge: {
//     fontSize: 11,
//     fontWeight: "600",
//     color: Colors.primary || "#2563EB",
//     backgroundColor: "#EFF6FF",
//     paddingHorizontal: 8,
//     paddingVertical: 2,
//     borderRadius: 6,
//   },
//   childSummaryRow: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//   },
//   summaryBoxCol: {
//     flex: 1,
//   },
//   summaryLabel: {
//     fontSize: 11,
//     color: "#64748B",
//   },
//   summaryVal: {
//     fontSize: 13,
//     fontWeight: "700",
//     color: "#0F172A",
//     marginTop: 2,
//   },
//   sectionHeaderTitle: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: "#0F172A",
//     marginBottom: 12,
//   },

//   /* Course Card */
//   courseCard: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 16,
//     padding: 16,
//     marginBottom: 12,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//   },
//   courseHeader: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "flex-start",
//   },
//   courseTitle: {
//     fontSize: 15,
//     fontWeight: "700",
//     color: "#0F172A",
//   },
//   tutorSubRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     gap: 4,
//     marginTop: 4,
//   },
//   tutorSubText: {
//     fontSize: 12,
//     color: "#64748B",
//   },
//   statusBadge: {
//     flexDirection: "row",
//     alignItems: "center",
//     paddingHorizontal: 8,
//     paddingVertical: 4,
//     borderRadius: 12,
//     gap: 4,
//   },
//   statusPaidBg: {
//     backgroundColor: "#DCFCE7",
//   },
//   statusPendingBg: {
//     backgroundColor: "#FEF3C7",
//   },
//   statusDot: {
//     width: 6,
//     height: 6,
//     borderRadius: 3,
//   },
//   statusPaidDot: {
//     backgroundColor: "#16A34A",
//   },
//   statusPendingDot: {
//     backgroundColor: "#D97706",
//   },
//   statusText: {
//     fontSize: 11,
//     fontWeight: "700",
//   },
//   statusPaidText: {
//     color: "#15803D",
//   },
//   statusPendingText: {
//     color: "#B45309",
//   },
//   cardDivider: {
//     height: 1,
//     backgroundColor: "#F1F5F9",
//     marginVertical: 12,
//   },
//   feeBreakdown: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//   },
//   feeItem: {
//     flex: 1,
//   },
//   feeItemLabel: {
//     fontSize: 11,
//     color: "#64748B",
//   },
//   feeItemValue: {
//     fontSize: 13,
//     fontWeight: "700",
//     color: "#0F172A",
//     marginTop: 2,
//   },

//   /* Empty State */
//   emptyContainer: {
//     alignItems: "center",
//     justifyContent: "center",
//     paddingVertical: 48,
//     paddingHorizontal: 20,
//   },
//   emptyTitle: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: "#0F172A",
//     marginTop: 12,
//   },
//   emptySub: {
//     fontSize: 13,
//     color: "#64748B",
//     textAlign: "center",
//     marginTop: 4,
//   },

//   /* Modal Sheet */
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
//   },
//   modalHeaderTitle: {
//     fontSize: 18,
//     fontWeight: "700",
//     color: "#0F172A",
//     textAlign: "center",
//   },
//   modalStudentName: {
//     fontSize: 13,
//     color: "#64748B",
//     textAlign: "center",
//     marginTop: 2,
//   },
//   modalRemainingBox: {
//     backgroundColor: "#F8FAFC",
//     borderRadius: 12,
//     padding: 12,
//     alignItems: "center",
//     marginVertical: 16,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//   },
//   modalRemainingLabel: {
//     fontSize: 11,
//     color: "#64748B",
//   },
//   modalRemainingAmount: {
//     fontSize: 22,
//     fontWeight: "800",
//     color: "#16A34A",
//     marginTop: 2,
//   },
//   inputTitle: {
//     fontSize: 12,
//     fontWeight: "600",
//     color: "#475569",
//     marginBottom: 6,
//   },
//   modalInput: {
//     backgroundColor: "#F8FAFC",
//     borderWidth: 1,
//     borderColor: "#CBD5E1",
//     borderRadius: 12,
//     paddingHorizontal: 16,
//     height: 48,
//     fontSize: 16,
//     fontWeight: "600",
//     color: "#0F172A",
//     marginBottom: 20,
//   },
//   modalActions: {
//     flexDirection: "row",
//     gap: 12,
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
//   submitBtnText: {
//     color: "#FFFFFF",
//     fontWeight: "600",
//     fontSize: 14,
//   },
// });

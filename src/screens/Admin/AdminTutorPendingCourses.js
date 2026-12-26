// =============================================================
// ADMIN — PENDING TUTOR COURSES (TRANSCRIPT VERIFICATION)
//
// APIs:
//   GET  /api/Admin/pending-tutor-courses
//   PUT  /api/Admin/verify-tutor-course/{evidenceId}
//
// Body (verify):
//   { Status: "Verified" | "Rejected", Remarks?: string }
//   Remarks is REQUIRED when Status = "Rejected".
// =============================================================

import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  FlatList,
  TouchableOpacity,
  StatusBar,
  ActivityIndicator,
  Alert,
  RefreshControl,
  Image,
  Platform,
  Modal,
  TextInput,
} from "react-native";

import Icon from "react-native-vector-icons/MaterialIcons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  useNavigation,
  useFocusEffect,
} from "@react-navigation/native";

import colors from "../utils/colors";
import {BASE_URL, apiFetch} from "../../config/api";
import { openFile } from "../../services/fileLinks";

const AdminTutorPendingCourses = () => {
  const navigation = useNavigation();

  const [evidences, setEvidences] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState(null);

  // REJECT MODAL
  const [rejectModalVisible, setRejectModalVisible] =
    useState(false);
  const [selectedEvidence, setSelectedEvidence] =
    useState(null);
  const [remarks, setRemarks] = useState("");
  const [submittingReject, setSubmittingReject] =
    useState(false);

  const primaryColor = colors?.primary || "#4F46E5";

  // =========================================================
  // OPEN ADMIN DRAWER
  // =========================================================
  const openAdminDrawer = () => {
    try {
      if (navigation.openDrawer) {
        navigation.openDrawer();
        return;
      }

      navigation.navigate("AdminDrawer");
    } catch (error) {
      console.log("Admin Drawer Error:", error);

      Alert.alert(
        "Error",
        "Unable to open admin menu."
      );
    }
  };

  // =========================================================
  // GET PENDING TUTOR COURSES
  // GET /api/Admin/pending-tutor-courses
  //
  // Response: plain array of evidence items
  // =========================================================
  const fetchPendingCourses = useCallback(
    async (showLoader = true) => {
      try {
        if (showLoader) {
          setLoading(true);
        }

        const token = await AsyncStorage.getItem("token");

        if (!token) {
          Alert.alert(
            "Session Expired",
            "Please login again."
          );
          setEvidences([]);
          return;
        }

        const response = await apiFetch(
          `${BASE_URL}/Admin/pending-tutor-courses`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "application/json",
            },
          }
        );

        let data = {};

        try {
          data = await response.json();
        } catch (jsonError) {
          console.log("Pending Courses JSON Error:", jsonError);
        }

        console.log(
          "Pending Tutor Courses Response:",
          data
        );

        if (!response.ok) {
          throw new Error(
            data?.message ||
              data?.error ||
              `Server returned status ${response.status}`
          );
        }

        // Backend returns a direct array.
        // Be defensive in case it gets wrapped later.
        const list = Array.isArray(data)
          ? data
          : Array.isArray(data?.data)
          ? data.data
          : [];

        setEvidences(list);
      } catch (error) {
        console.log("Fetch Pending Courses Error:", error);

        setEvidences([]);

        if (showLoader) {
          Alert.alert(
            "Error",
            error?.message ||
              "Unable to load pending tutor courses."
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  // REFRESH ON SCREEN FOCUS
  useFocusEffect(
    useCallback(() => {
      fetchPendingCourses();
    }, [fetchPendingCourses])
  );

  // =========================================================
  // PULL TO REFRESH
  // =========================================================
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchPendingCourses(false);
  }, [fetchPendingCourses]);

  // =========================================================
  // OPEN TRANSCRIPT FILE
  // =========================================================
  const openTranscript = async (item) => {
    const url = item?.transcript_url;

    if (!url) {
      Alert.alert(
        "File Not Found",
        "Transcript URL is not available."
      );
      return;
    }

    try {
      await openFile(url);
    } catch (error) {
      console.log("Open Transcript Error:", error);

      Alert.alert(
        "File Error",
        "Unable to open the transcript file."
      );
    }
  };

  // =========================================================
  // REMOVE ITEM FROM LIST
  // =========================================================
  const removeEvidence = (evidenceId) => {
    setEvidences((previous) =>
      previous.filter(
        (item) =>
          Number(item.evidence_id) !== Number(evidenceId)
      )
    );
  };

  // =========================================================
  // APPROVE TRANSCRIPT
  // PUT /api/Admin/verify-tutor-course/{evidenceId}
  // Body: { Status: "Verified" }
  // =========================================================
  const handleApprove = (item) => {
    const tutorName =
      item?.tutor_name || "Unknown Tutor";
    const courseTitle =
      item?.course_title || "Unknown Course";

    Alert.alert(
      "Approve Transcript",
      `Approve the transcript of "${courseTitle}" submitted by ${tutorName}?\n\nThe tutor's grade will be marked as Verified.`,
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Approve",
          style: "default",
          onPress: () => verifyEvidence(item, "Verified"),
        },
      ]
    );
  };

  // =========================================================
  // OPEN REJECT MODAL
  // =========================================================
  const openRejectModal = (item) => {
    setSelectedEvidence(item);
    setRemarks("");
    setRejectModalVisible(true);
  };

  const closeRejectModal = () => {
    if (submittingReject) return;

    setRejectModalVisible(false);
    setSelectedEvidence(null);
    setRemarks("");
  };

  // =========================================================
  // REJECT TRANSCRIPT (from modal)
  // PUT /api/Admin/verify-tutor-course/{evidenceId}
  // Body: { Status: "Rejected", Remarks: "..." }
  // Remarks is REQUIRED for rejection.
  // =========================================================
  const submitReject = async () => {
    if (!selectedEvidence) return;

    const reason = remarks.trim();

    if (!reason) {
      Alert.alert(
        "Rejection Reason Required",
        "Please enter the reason for rejecting this transcript."
      );
      return;
    }

    setSubmittingReject(true);

    await verifyEvidence(
      selectedEvidence,
      "Rejected",
      reason
    );

    setSubmittingReject(false);
    setRejectModalVisible(false);
    setSelectedEvidence(null);
    setRemarks("");
  };

  // =========================================================
  // VERIFY / REJECT API CALL (shared)
  // =========================================================
  const verifyEvidence = async (
    item,
    status,
    rejectionRemarks = null
  ) => {
    const evidenceId = item?.evidence_id;

    if (!evidenceId) {
      Alert.alert("Error", "Evidence ID is missing.");
      return;
    }

    try {
      setActionLoading(`${status}-${evidenceId}`);

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert(
          "Session Expired",
          "Please login again."
        );
        return;
      }

      // VerifyTutorCourseDto: { Status, Remarks }
      const requestBody = {
        Status: status,
      };

      if (rejectionRemarks) {
        requestBody.Remarks = rejectionRemarks;
      }

      console.log(
        "Verify Tutor Course Request:",
        evidenceId,
        requestBody
      );

      const response = await apiFetch(
        `${BASE_URL}/Admin/verify-tutor-course/${evidenceId}`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(requestBody),
        }
      );

      let data = {};

      try {
        data = await response.json();
      } catch (jsonError) {
        console.log("Verify JSON Error:", jsonError);
      }

      console.log(
        "Verify Tutor Course Response:",
        data
      );

      if (!response.ok) {
        // "Already reviewed" means our list is stale —
        // remove the item and refresh.
        const messageText = String(data?.message || "");

        if (
          messageText
            .toLowerCase()
            .includes("already been reviewed")
        ) {
          removeEvidence(evidenceId);
          await fetchPendingCourses(false);
        }

        throw new Error(
          messageText ||
            data?.error ||
            `Server returned status ${response.status}`
        );
      }

      Alert.alert(
        "Success",
        data?.message ||
          (status === "Verified"
            ? "Tutor course approved successfully."
            : "Tutor course rejected successfully.")
      );

      // Remove reviewed item from the list
      removeEvidence(evidenceId);
    } catch (error) {
      console.log("Verify Tutor Course Error:", error);

      Alert.alert(
        "Error",
        error?.message ||
          "Unable to update the transcript status."
      );
    } finally {
      setActionLoading(null);
    }
  };

  // =========================================================
  // HELPERS
  // =========================================================
  const getInitials = (name) => {
    if (!name) {
      return "TU";
    }

    const parts = name.trim().split(/\s+/);

    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }

    return name.slice(0, 2).toUpperCase();
  };

  const formatDate = (dateValue) => {
    if (!dateValue) return "Not available";

    const date = new Date(dateValue);

    if (isNaN(date.getTime())) {
      return String(dateValue).split("T")[0];
    }

    const day = String(date.getDate()).padStart(2, "0");
    const month = String(date.getMonth() + 1).padStart(
      2,
      "0"
    );
    const year = date.getFullYear();

    return `${day}-${month}-${year}`;
  };

  // =========================================================
  // INFO ROW
  // =========================================================
  const InfoRow = ({ icon, color, label, value }) => (
    <View style={styles.infoRow}>
      <Icon name={icon} size={18} color={color} />

      <View style={styles.infoTextContainer}>
        <Text style={styles.infoLabel}>{label}</Text>

        <Text style={styles.infoValue}>
          {value !== null && value !== undefined && value !== ""
            ? String(value)
            : "Not available"}
        </Text>
      </View>
    </View>
  );

  // =========================================================
  // EVIDENCE CARD
  // =========================================================
  const renderEvidence = ({ item }) => {
    const evidenceId = item?.evidence_id;

    const isApproving =
      actionLoading === `Verified-${evidenceId}`;

    const isRejecting =
      actionLoading === `Rejected-${evidenceId}`;

    const tutorName =
      item?.tutor_name || "Unknown Tutor";

    const courseTitle =
      item?.course_title || "Unknown Course";

    const labValue =
      item?.lab_completed === true ||
      item?.lab_completed === "true"
        ? "Completed"
        : item?.lab_completed === false ||
          item?.lab_completed === "false"
        ? "Not completed"
        : "Not available";

    return (
      <View style={styles.card}>
        {/* =================================================
            CARD HEADER
            ================================================= */}
        <View style={styles.cardHeader}>
          {/* AVATAR */}
          <View
            style={[
              styles.avatar,
              {
                backgroundColor: `${primaryColor}15`,
              },
            ]}
          >
            <Text
              style={[
                styles.avatarInitials,
                {
                  color: primaryColor,
                },
              ]}
            >
              {getInitials(tutorName)}
            </Text>
          </View>

          {/* NAME + BADGE */}
          <View style={styles.headerInfo}>
            <Text style={styles.tutorName} numberOfLines={1}>
              {tutorName}
            </Text>

            <View style={styles.badgeRow}>
              <View style={styles.statusBadge}>
                <View style={styles.statusDot} />

                <Text style={styles.statusText}>
                  Pending Verification
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* =================================================
            EVIDENCE INFORMATION
            ================================================= */}
        <View style={styles.infoContainer}>
          <InfoRow
            icon="menu-book"
            color={primaryColor}
            label="Course"
            value={courseTitle}
          />

          <InfoRow
            icon="school"
            color="#7C3AED"
            label="Grade"
            value={item?.grade}
          />

          <InfoRow
            icon="stairs"
            color="#0D9488"
            label="Levels"
            value={
              item?.levels
                ?.map(l => `${l.level} (Rs. ${l.hourly_rate})`)
                .join(", ") || "Beginner"
            }
          />

          <InfoRow
            icon="account-balance"
            color="#0891B2"
            label="Institute"
            value={item?.institute}
          />

          <InfoRow
            icon="science"
            color="#16A34A"
            label="Lab"
            value={labValue}
          />

          <InfoRow
            icon="event"
            color="#D97706"
            label="Uploaded Date"
            value={formatDate(item?.uploaded_date)}
          />

          <InfoRow
            icon="description"
            color="#64748B"
            label="Transcript File"
            value={item?.file_name}
          />
        </View>

        {/* =================================================
            VIEW TRANSCRIPT
            ================================================= */}
        <TouchableOpacity
          style={[
            styles.button,
            styles.viewButton,
            {
              backgroundColor: primaryColor,
            },
          ]}
          onPress={() => openTranscript(item)}
          disabled={isApproving || isRejecting}
          activeOpacity={0.85}
        >
          <Icon
            name="visibility"
            size={16}
            color="#FFFFFF"
          />

          <Text style={styles.viewButtonText}>
            View Transcript
          </Text>
        </TouchableOpacity>

        {/* =================================================
            ACTION BUTTONS
            ================================================= */}
        <View style={[styles.buttonRow, { marginTop: 8 }]}>
          {/* APPROVE */}
          <TouchableOpacity
            style={[styles.button, styles.approveButton]}
            onPress={() => handleApprove(item)}
            disabled={isApproving || isRejecting}
            activeOpacity={0.85}
          >
            {isApproving ? (
              <ActivityIndicator
                size="small"
                color="#16A34A"
              />
            ) : (
              <>
                <Icon
                  name="check-circle"
                  size={16}
                  color="#16A34A"
                />

                <Text style={styles.approveButtonText}>
                  Approve
                </Text>
              </>
            )}
          </TouchableOpacity>

          {/* REJECT */}
          <TouchableOpacity
            style={[styles.button, styles.rejectButton]}
            onPress={() => openRejectModal(item)}
            disabled={isApproving || isRejecting}
            activeOpacity={0.85}
          >
            {isRejecting ? (
              <ActivityIndicator
                size="small"
                color="#DC2626"
              />
            ) : (
              <>
                <Icon
                  name="cancel"
                  size={16}
                  color="#DC2626"
                />

                <Text style={styles.rejectButtonText}>
                  Reject
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  // =========================================================
  // MAIN RENDER
  // =========================================================
  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor="#FFFFFF"
      />

      {/* =====================================================
          TOP NAVBAR
          ===================================================== */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.headerSide}
          onPress={openAdminDrawer}
          hitSlop={{
            top: 10,
            bottom: 10,
            left: 10,
            right: 10,
          }}
        >
          <Icon
            name="menu"
            size={24}
            color="#1E293B"
          />
        </TouchableOpacity>

        <Image
          source={require("../../../assets/images/logo.png")}
          style={styles.headerLogo}
          resizeMode="contain"
        />

        <View style={styles.headerSide} />
      </View>

      {/* =====================================================
          LIST
          ===================================================== */}
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator
            size="large"
            color={primaryColor}
          />

          <Text style={styles.loadingText}>
            Loading pending tutor courses...
          </Text>
        </View>
      ) : (
        <FlatList
          data={evidences}
          keyExtractor={(item, index) =>
            item?.evidence_id != null
              ? String(item.evidence_id)
              : String(index)
          }
          renderItem={renderEvidence}
          contentContainerStyle={[
            styles.listContent,
            evidences.length === 0 &&
              styles.emptyListContent,
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[primaryColor]}
              tintColor={primaryColor}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconContainer}>
                <Icon
                  name="verified-user"
                  size={42}
                  color="#94A3B8"
                />
              </View>

              <Text style={styles.emptyTitle}>
                No Pending Tutor Courses
              </Text>

              <Text style={styles.emptyText}>
                All tutor transcripts have been reviewed.
                New submissions will appear here.
              </Text>
            </View>
          }
        />
      )}

      {/* =====================================================
          BOTTOM NAVIGATION
          ===================================================== */}
      <View style={styles.bottomNav}>
        {/* HOME */}
        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
          onPress={() => navigation.navigate("AdminHome")}
        >
          <Icon
            name="home"
            size={22}
            color="#94A3B8"
          />

          <Text style={styles.navText}>Home</Text>
        </TouchableOpacity>

        {/* TUTORS (ACTIVE) */}
        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
          onPress={onRefresh}
        >
          <View
            style={[
              styles.activeIconContainer,
              {
                backgroundColor: `${primaryColor}12`,
              },
            ]}
          >
            <Icon
              name="groups"
              size={22}
              color={primaryColor}
            />
          </View>

          <Text
            style={[styles.navText, styles.navTextActive]}
          >
            Tutors
          </Text>
        </TouchableOpacity>

        {/* STUDENT */}
        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
          onPress={() =>
            navigation.navigate("AdminStudent")
          }
        >
          <Icon
            name="person"
            size={22}
            color="#94A3B8"
          />

          <Text style={styles.navText}>Student</Text>
        </TouchableOpacity>

        {/* SUBJECT */}
        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
          onPress={() =>
            navigation.navigate("AdminSubject")
          }
        >
          <Icon
            name="menu-book"
            size={22}
            color="#94A3B8"
          />

          <Text style={styles.navText}>Subject</Text>
        </TouchableOpacity>
      </View>

      {/* =====================================================
          REJECT MODAL
          ===================================================== */}
      <Modal
        visible={rejectModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closeRejectModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            {/* MODAL HEADER */}
            <View style={styles.modalHeader}>
              <View
                style={[
                  styles.modalIconContainer,
                  {
                    backgroundColor: "#FEE2E2",
                  },
                ]}
              >
                <Icon
                  name="cancel"
                  size={22}
                  color="#DC2626"
                />
              </View>

              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.modalTitle}>
                  Reject Transcript
                </Text>

                <Text style={styles.modalSubtitle}>
                  {selectedEvidence?.course_title ||
                    "Unknown Course"}
                  {" — "}
                  {selectedEvidence?.tutor_name ||
                    "Unknown Tutor"}
                </Text>
              </View>
            </View>

            {/* REMARKS */}
            <Text style={styles.modalLabel}>
              Rejection Reason *
            </Text>

            <TextInput
              style={styles.modalInput}
              placeholder="Enter the reason for rejection..."
              placeholderTextColor="#94A3B8"
              value={remarks}
              onChangeText={setRemarks}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              maxLength={500}
              editable={!submittingReject}
            />

            <Text style={styles.modalHelper}>
              The reason is required and will be shared with
              the tutor.
            </Text>

            {/* BUTTONS */}
            <View style={styles.modalButtonRow}>
              <TouchableOpacity
                style={[
                  styles.modalButton,
                  styles.modalCancelButton,
                  submittingReject &&
                    styles.modalDisabledButton,
                ]}
                onPress={closeRejectModal}
                disabled={submittingReject}
                activeOpacity={0.85}
              >
                <Text style={styles.modalCancelText}>
                  Cancel
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.modalButton,
                  styles.modalConfirmButton,
                  submittingReject &&
                    styles.modalDisabledButton,
                ]}
                onPress={submitReject}
                disabled={submittingReject}
                activeOpacity={0.85}
              >
                {submittingReject ? (
                  <ActivityIndicator
                    size="small"
                    color="#FFFFFF"
                  />
                ) : (
                  <Text style={styles.modalConfirmText}>
                    Reject
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

// =========================================================
// STYLES
// =========================================================
const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },

  // =======================================================
  // HEADER
  // =======================================================
  header: {
    height: 60,
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",

    ...Platform.select({
      ios: {
        shadowColor: "#0F172A",
        shadowOffset: {
          width: 0,
          height: 2,
        },
        shadowOpacity: 0.03,
        shadowRadius: 8,
      },

      android: {
        elevation: 2,
      },
    }),
  },

  headerSide: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },

  headerLogo: {
    width: 120,
    height: 38,
  },

  // =======================================================
  // LIST
  // =======================================================
  listContent: {
    padding: 16,
    paddingBottom: 100,
  },

  emptyListContent: {
    flexGrow: 1,
    paddingBottom: 100,
  },

  // =======================================================
  // CARD
  // =======================================================
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    marginBottom: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#F1F5F9",

    ...Platform.select({
      ios: {
        shadowColor: "#0F172A",
        shadowOffset: {
          width: 0,
          height: 4,
        },
        shadowOpacity: 0.04,
        shadowRadius: 12,
      },

      android: {
        elevation: 3,
      },
    }),
  },

  // =======================================================
  // CARD HEADER
  // =======================================================
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },

  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: "center",
    alignItems: "center",
  },

  avatarInitials: {
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: 0.5,
  },

  headerInfo: {
    flex: 1,
    marginLeft: 12,
  },

  tutorName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
    letterSpacing: -0.3,
  },

  badgeRow: {
    flexDirection: "row",
    marginTop: 5,
  },

  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },

  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#D97706",
    marginRight: 5,
  },

  statusText: {
    fontSize: 11,
    color: "#B45309",
    fontWeight: "600",
  },

  // =======================================================
  // EVIDENCE INFORMATION
  // =======================================================
  infoContainer: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },

  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 4,
  },

  infoTextContainer: {
    marginLeft: 10,
    flex: 1,
  },

  infoLabel: {
    fontSize: 10,
    fontWeight: "600",
    color: "#94A3B8",
    marginBottom: 2,
  },

  infoValue: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
  },

  // =======================================================
  // ACTION BUTTONS
  // =======================================================
  buttonRow: {
    flexDirection: "row",
    gap: 8,
  },

  button: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },

  viewButton: {
    shadowColor: "#4F46E5",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },

  viewButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
    marginLeft: 4,
  },

  approveButton: {
    backgroundColor: "#DCFCE7",
    borderWidth: 1,
    borderColor: "#BBF7D0",
  },

  approveButtonText: {
    color: "#16A34A",
    fontSize: 12,
    fontWeight: "600",
    marginLeft: 4,
  },

  rejectButton: {
    backgroundColor: "#FEE2E2",
    borderWidth: 1,
    borderColor: "#FECACA",
  },

  rejectButtonText: {
    color: "#DC2626",
    fontSize: 12,
    fontWeight: "600",
    marginLeft: 4,
  },

  // =======================================================
  // LOADING
  // =======================================================
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },

  loadingText: {
    marginTop: 12,
    fontSize: 13,
    color: "#64748B",
    fontWeight: "500",
  },

  // =======================================================
  // EMPTY
  // =======================================================
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },

  emptyIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },

  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0F172A",
  },

  emptyText: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    marginTop: 6,
    lineHeight: 18,
  },

  // =======================================================
  // BOTTOM NAVIGATION
  // =======================================================
  bottomNav: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 64,
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    paddingBottom: Platform.OS === "ios" ? 12 : 0,

    ...Platform.select({
      ios: {
        shadowColor: "#0F172A",
        shadowOffset: {
          width: 0,
          height: -4,
        },
        shadowOpacity: 0.04,
        shadowRadius: 12,
      },

      android: {
        elevation: 8,
      },
    }),
  },

  navItem: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },

  activeIconContainer: {
    paddingHorizontal: 12,
    paddingVertical: 2,
    borderRadius: 12,
    marginBottom: 2,
  },

  navText: {
    fontSize: 10,
    color: "#94A3B8",
    fontWeight: "500",
    marginTop: 2,
  },

  navTextActive: {
    fontWeight: "700",
  },

  // =======================================================
  // REJECT MODAL
  // =======================================================
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.55)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },

  modalCard: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 20,

    ...Platform.select({
      ios: {
        shadowColor: "#0F172A",
        shadowOffset: {
          width: 0,
          height: 8,
        },
        shadowOpacity: 0.15,
        shadowRadius: 24,
      },

      android: {
        elevation: 10,
      },
    }),
  },

  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },

  modalIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: "center",
    alignItems: "center",
  },

  modalTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
  },

  modalSubtitle: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 2,
  },

  modalLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#334155",
    marginBottom: 6,
  },

  modalInput: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: "#0F172A",
    minHeight: 90,
  },

  modalHelper: {
    fontSize: 10,
    color: "#94A3B8",
    marginTop: 6,
    lineHeight: 14,
  },

  modalButtonRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
  },

  modalButton: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },

  modalCancelButton: {
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },

  modalCancelText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#475569",
  },

  modalConfirmButton: {
    backgroundColor: "#DC2626",
  },

  modalConfirmText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FFFFFF",
  },

  modalDisabledButton: {
    opacity: 0.6,
  },
});

export default AdminTutorPendingCourses;

















































// // =============================================================
// // ADMIN — PENDING TUTOR COURSES (TRANSCRIPT VERIFICATION)
// //
// // APIs:
// //   GET  /api/Admin/pending-tutor-courses
// //   PUT  /api/Admin/verify-tutor-course/{evidenceId}
// //
// // Body (verify):
// //   { Status: "Verified" | "Rejected", Remarks?: string }
// //   Remarks is REQUIRED when Status = "Rejected".
// // =============================================================

// import React, { useCallback, useState } from "react";
// import {
//   View,
//   Text,
//   StyleSheet,
//   SafeAreaView,
//   FlatList,
//   TouchableOpacity,
//   StatusBar,
//   ActivityIndicator,
//   Alert,
//   RefreshControl,
//   Image,
//   Platform,
//   Modal,
//   TextInput,
//   Linking,
// } from "react-native";

// import Icon from "react-native-vector-icons/MaterialIcons";
// import AsyncStorage from "@react-native-async-storage/async-storage";
// import {
//   useNavigation,
//   useFocusEffect,
// } from "@react-navigation/native";

// import colors from "../utils/colors";
// import { BASE_URL } from "../../config/api";

// const AdminTutorPendingCourses = () => {
//   const navigation = useNavigation();

//   const [evidences, setEvidences] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [refreshing, setRefreshing] = useState(false);
//   const [actionLoading, setActionLoading] = useState(null);

//   // REJECT MODAL
//   const [rejectModalVisible, setRejectModalVisible] =
//     useState(false);
//   const [selectedEvidence, setSelectedEvidence] =
//     useState(null);
//   const [remarks, setRemarks] = useState("");
//   const [submittingReject, setSubmittingReject] =
//     useState(false);

//   const primaryColor = colors?.primary || "#4F46E5";

//   // =========================================================
//   // OPEN ADMIN DRAWER
//   // =========================================================
//   const openAdminDrawer = () => {
//     try {
//       if (navigation.openDrawer) {
//         navigation.openDrawer();
//         return;
//       }

//       navigation.navigate("AdminDrawer");
//     } catch (error) {
//       console.log("Admin Drawer Error:", error);

//       Alert.alert(
//         "Error",
//         "Unable to open admin menu."
//       );
//     }
//   };

//   // =========================================================
//   // GET PENDING TUTOR COURSES
//   // GET /api/Admin/pending-tutor-courses
//   //
//   // Response: plain array of evidence items
//   // =========================================================
//   const fetchPendingCourses = useCallback(
//     async (showLoader = true) => {
//       try {
//         if (showLoader) {
//           setLoading(true);
//         }

//         const token = await AsyncStorage.getItem("token");

//         if (!token) {
//           Alert.alert(
//             "Session Expired",
//             "Please login again."
//           );
//           setEvidences([]);
//           return;
//         }

//         const response = await fetch(
//           `${BASE_URL}/Admin/pending-tutor-courses`,
//           {
//             method: "GET",
//             headers: {
//               Authorization: `Bearer ${token}`,
//               Accept: "application/json",
//             },
//           }
//         );

//         let data = {};

//         try {
//           data = await response.json();
//         } catch (jsonError) {
//           console.log("Pending Courses JSON Error:", jsonError);
//         }

//         console.log(
//           "Pending Tutor Courses Response:",
//           data
//         );

//         if (!response.ok) {
//           throw new Error(
//             data?.message ||
//               data?.error ||
//               `Server returned status ${response.status}`
//           );
//         }

//         // Backend returns a direct array.
//         // Be defensive in case it gets wrapped later.
//         const list = Array.isArray(data)
//           ? data
//           : Array.isArray(data?.data)
//           ? data.data
//           : [];

//         setEvidences(list);
//       } catch (error) {
//         console.log("Fetch Pending Courses Error:", error);

//         setEvidences([]);

//         if (showLoader) {
//           Alert.alert(
//             "Error",
//             error?.message ||
//               "Unable to load pending tutor courses."
//           );
//         }
//       } finally {
//         setLoading(false);
//         setRefreshing(false);
//       }
//     },
//     []
//   );

//   // REFRESH ON SCREEN FOCUS
//   useFocusEffect(
//     useCallback(() => {
//       fetchPendingCourses();
//     }, [fetchPendingCourses])
//   );

//   // =========================================================
//   // PULL TO REFRESH
//   // =========================================================
//   const onRefresh = useCallback(() => {
//     setRefreshing(true);
//     fetchPendingCourses(false);
//   }, [fetchPendingCourses]);

//   // =========================================================
//   // OPEN TRANSCRIPT FILE
//   // =========================================================
//   const openTranscript = async (item) => {
//     const url = item?.transcript_url;

//     if (!url) {
//       Alert.alert(
//         "File Not Found",
//         "Transcript URL is not available."
//       );
//       return;
//     }

//     try {
//       const supported = await Linking.canOpenURL(url);

//       if (!supported) {
//         Alert.alert(
//           "Unable to Open",
//           "Unable to open the transcript file."
//         );
//         return;
//       }

//       await Linking.openURL(url);
//     } catch (error) {
//       console.log("Open Transcript Error:", error);

//       Alert.alert(
//         "File Error",
//         "Unable to open the transcript file."
//       );
//     }
//   };

//   // =========================================================
//   // REMOVE ITEM FROM LIST
//   // =========================================================
//   const removeEvidence = (evidenceId) => {
//     setEvidences((previous) =>
//       previous.filter(
//         (item) =>
//           Number(item.evidence_id) !== Number(evidenceId)
//       )
//     );
//   };

//   // =========================================================
//   // APPROVE TRANSCRIPT
//   // PUT /api/Admin/verify-tutor-course/{evidenceId}
//   // Body: { Status: "Verified" }
//   // =========================================================
//   const handleApprove = (item) => {
//     const tutorName =
//       item?.tutor_name || "Unknown Tutor";
//     const courseTitle =
//       item?.course_title || "Unknown Course";

//     Alert.alert(
//       "Approve Transcript",
//       `Approve the transcript of "${courseTitle}" submitted by ${tutorName}?\n\nThe tutor's grade will be marked as Verified.`,
//       [
//         {
//           text: "Cancel",
//           style: "cancel",
//         },
//         {
//           text: "Approve",
//           style: "default",
//           onPress: () => verifyEvidence(item, "Verified"),
//         },
//       ]
//     );
//   };

//   // =========================================================
//   // OPEN REJECT MODAL
//   // =========================================================
//   const openRejectModal = (item) => {
//     setSelectedEvidence(item);
//     setRemarks("");
//     setRejectModalVisible(true);
//   };

//   const closeRejectModal = () => {
//     if (submittingReject) return;

//     setRejectModalVisible(false);
//     setSelectedEvidence(null);
//     setRemarks("");
//   };

//   // =========================================================
//   // REJECT TRANSCRIPT (from modal)
//   // PUT /api/Admin/verify-tutor-course/{evidenceId}
//   // Body: { Status: "Rejected", Remarks: "..." }
//   // Remarks is REQUIRED for rejection.
//   // =========================================================
//   const submitReject = async () => {
//     if (!selectedEvidence) return;

//     const reason = remarks.trim();

//     if (!reason) {
//       Alert.alert(
//         "Rejection Reason Required",
//         "Please enter the reason for rejecting this transcript."
//       );
//       return;
//     }

//     setSubmittingReject(true);

//     await verifyEvidence(
//       selectedEvidence,
//       "Rejected",
//       reason
//     );

//     setSubmittingReject(false);
//     setRejectModalVisible(false);
//     setSelectedEvidence(null);
//     setRemarks("");
//   };

//   // =========================================================
//   // VERIFY / REJECT API CALL (shared)
//   // =========================================================
//   const verifyEvidence = async (
//     item,
//     status,
//     rejectionRemarks = null
//   ) => {
//     const evidenceId = item?.evidence_id;

//     if (!evidenceId) {
//       Alert.alert("Error", "Evidence ID is missing.");
//       return;
//     }

//     try {
//       setActionLoading(`${status}-${evidenceId}`);

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         Alert.alert(
//           "Session Expired",
//           "Please login again."
//         );
//         return;
//       }

//       // VerifyTutorCourseDto: { Status, Remarks }
//       const requestBody = {
//         Status: status,
//       };

//       if (rejectionRemarks) {
//         requestBody.Remarks = rejectionRemarks;
//       }

//       console.log(
//         "Verify Tutor Course Request:",
//         evidenceId,
//         requestBody
//       );

//       const response = await fetch(
//         `${BASE_URL}/Admin/verify-tutor-course/${evidenceId}`,
//         {
//           method: "PUT",
//           headers: {
//             Authorization: `Bearer ${token}`,
//             "Content-Type": "application/json",
//             Accept: "application/json",
//           },
//           body: JSON.stringify(requestBody),
//         }
//       );

//       let data = {};

//       try {
//         data = await response.json();
//       } catch (jsonError) {
//         console.log("Verify JSON Error:", jsonError);
//       }

//       console.log(
//         "Verify Tutor Course Response:",
//         data
//       );

//       if (!response.ok) {
//         // "Already reviewed" means our list is stale —
//         // remove the item and refresh.
//         const messageText = String(data?.message || "");

//         if (
//           messageText
//             .toLowerCase()
//             .includes("already been reviewed")
//         ) {
//           removeEvidence(evidenceId);
//           await fetchPendingCourses(false);
//         }

//         throw new Error(
//           messageText ||
//             data?.error ||
//             `Server returned status ${response.status}`
//         );
//       }

//       Alert.alert(
//         "Success",
//         data?.message ||
//           (status === "Verified"
//             ? "Tutor course approved successfully."
//             : "Tutor course rejected successfully.")
//       );

//       // Remove reviewed item from the list
//       removeEvidence(evidenceId);
//     } catch (error) {
//       console.log("Verify Tutor Course Error:", error);

//       Alert.alert(
//         "Error",
//         error?.message ||
//           "Unable to update the transcript status."
//       );
//     } finally {
//       setActionLoading(null);
//     }
//   };

//   // =========================================================
//   // HELPERS
//   // =========================================================
//   const getInitials = (name) => {
//     if (!name) {
//       return "TU";
//     }

//     const parts = name.trim().split(/\s+/);

//     if (parts.length >= 2) {
//       return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
//     }

//     return name.slice(0, 2).toUpperCase();
//   };

//   const formatDate = (dateValue) => {
//     if (!dateValue) return "Not available";

//     const date = new Date(dateValue);

//     if (isNaN(date.getTime())) {
//       return String(dateValue).split("T")[0];
//     }

//     const day = String(date.getDate()).padStart(2, "0");
//     const month = String(date.getMonth() + 1).padStart(
//       2,
//       "0"
//     );
//     const year = date.getFullYear();

//     return `${day}-${month}-${year}`;
//   };

//   // =========================================================
//   // INFO ROW
//   // =========================================================
//   const InfoRow = ({ icon, color, label, value }) => (
//     <View style={styles.infoRow}>
//       <Icon name={icon} size={18} color={color} />

//       <View style={styles.infoTextContainer}>
//         <Text style={styles.infoLabel}>{label}</Text>

//         <Text style={styles.infoValue}>
//           {value !== null && value !== undefined && value !== ""
//             ? String(value)
//             : "Not available"}
//         </Text>
//       </View>
//     </View>
//   );

//   // =========================================================
//   // EVIDENCE CARD
//   // =========================================================
//   const renderEvidence = ({ item }) => {
//     const evidenceId = item?.evidence_id;

//     const isApproving =
//       actionLoading === `Verified-${evidenceId}`;

//     const isRejecting =
//       actionLoading === `Rejected-${evidenceId}`;

//     const tutorName =
//       item?.tutor_name || "Unknown Tutor";

//     const courseTitle =
//       item?.course_title || "Unknown Course";

//     const labValue =
//       item?.lab_completed === true ||
//       item?.lab_completed === "true"
//         ? "Completed"
//         : item?.lab_completed === false ||
//           item?.lab_completed === "false"
//         ? "Not completed"
//         : "Not available";

//     return (
//       <View style={styles.card}>
//         {/* =================================================
//             CARD HEADER
//             ================================================= */}
//         <View style={styles.cardHeader}>
//           {/* AVATAR */}
//           <View
//             style={[
//               styles.avatar,
//               {
//                 backgroundColor: `${primaryColor}15`,
//               },
//             ]}
//           >
//             <Text
//               style={[
//                 styles.avatarInitials,
//                 {
//                   color: primaryColor,
//                 },
//               ]}
//             >
//               {getInitials(tutorName)}
//             </Text>
//           </View>

//           {/* NAME + BADGE */}
//           <View style={styles.headerInfo}>
//             <Text style={styles.tutorName} numberOfLines={1}>
//               {tutorName}
//             </Text>

//             <View style={styles.badgeRow}>
//               <View style={styles.statusBadge}>
//                 <View style={styles.statusDot} />

//                 <Text style={styles.statusText}>
//                   Pending Verification
//                 </Text>
//               </View>
//             </View>
//           </View>
//         </View>

//         {/* =================================================
//             EVIDENCE INFORMATION
//             ================================================= */}
//         <View style={styles.infoContainer}>
//           <InfoRow
//             icon="menu-book"
//             color={primaryColor}
//             label="Course"
//             value={courseTitle}
//           />

//           <InfoRow
//             icon="school"
//             color="#7C3AED"
//             label="Grade"
//             value={item?.grade}
//           />

//           <InfoRow
//             icon="account-balance"
//             color="#0891B2"
//             label="Institute"
//             value={item?.institute}
//           />

//           <InfoRow
//             icon="science"
//             color="#16A34A"
//             label="Lab"
//             value={labValue}
//           />

//           <InfoRow
//             icon="event"
//             color="#D97706"
//             label="Uploaded Date"
//             value={formatDate(item?.uploaded_date)}
//           />

//           <InfoRow
//             icon="description"
//             color="#64748B"
//             label="Transcript File"
//             value={item?.file_name}
//           />
//         </View>

//         {/* =================================================
//             VIEW TRANSCRIPT
//             ================================================= */}
//         <TouchableOpacity
//           style={[
//             styles.button,
//             styles.viewButton,
//             {
//               backgroundColor: primaryColor,
//             },
//           ]}
//           onPress={() => openTranscript(item)}
//           disabled={isApproving || isRejecting}
//           activeOpacity={0.85}
//         >
//           <Icon
//             name="visibility"
//             size={16}
//             color="#FFFFFF"
//           />

//           <Text style={styles.viewButtonText}>
//             View Transcript
//           </Text>
//         </TouchableOpacity>

//         {/* =================================================
//             ACTION BUTTONS
//             ================================================= */}
//         <View style={[styles.buttonRow, { marginTop: 8 }]}>
//           {/* APPROVE */}
//           <TouchableOpacity
//             style={[styles.button, styles.approveButton]}
//             onPress={() => handleApprove(item)}
//             disabled={isApproving || isRejecting}
//             activeOpacity={0.85}
//           >
//             {isApproving ? (
//               <ActivityIndicator
//                 size="small"
//                 color="#16A34A"
//               />
//             ) : (
//               <>
//                 <Icon
//                   name="check-circle"
//                   size={16}
//                   color="#16A34A"
//                 />

//                 <Text style={styles.approveButtonText}>
//                   Approve
//                 </Text>
//               </>
//             )}
//           </TouchableOpacity>

//           {/* REJECT */}
//           <TouchableOpacity
//             style={[styles.button, styles.rejectButton]}
//             onPress={() => openRejectModal(item)}
//             disabled={isApproving || isRejecting}
//             activeOpacity={0.85}
//           >
//             {isRejecting ? (
//               <ActivityIndicator
//                 size="small"
//                 color="#DC2626"
//               />
//             ) : (
//               <>
//                 <Icon
//                   name="cancel"
//                   size={16}
//                   color="#DC2626"
//                 />

//                 <Text style={styles.rejectButtonText}>
//                   Reject
//                 </Text>
//               </>
//             )}
//           </TouchableOpacity>
//         </View>
//       </View>
//     );
//   };

//   // =========================================================
//   // MAIN RENDER
//   // =========================================================
//   return (
//     <SafeAreaView style={styles.safeArea}>
//       <StatusBar
//         barStyle="dark-content"
//         backgroundColor="#FFFFFF"
//       />

//       {/* =====================================================
//           TOP NAVBAR
//           ===================================================== */}
//       <View style={styles.header}>
//         <TouchableOpacity
//           style={styles.headerSide}
//           onPress={openAdminDrawer}
//           hitSlop={{
//             top: 10,
//             bottom: 10,
//             left: 10,
//             right: 10,
//           }}
//         >
//           <Icon
//             name="menu"
//             size={24}
//             color="#1E293B"
//           />
//         </TouchableOpacity>

//         <Image
//           source={require("../../../assets/images/logo.png")}
//           style={styles.headerLogo}
//           resizeMode="contain"
//         />

//         <View style={styles.headerSide} />
//       </View>

//       {/* =====================================================
//           LIST
//           ===================================================== */}
//       {loading ? (
//         <View style={styles.loadingContainer}>
//           <ActivityIndicator
//             size="large"
//             color={primaryColor}
//           />

//           <Text style={styles.loadingText}>
//             Loading pending tutor courses...
//           </Text>
//         </View>
//       ) : (
//         <FlatList
//           data={evidences}
//           keyExtractor={(item, index) =>
//             item?.evidence_id != null
//               ? String(item.evidence_id)
//               : String(index)
//           }
//           renderItem={renderEvidence}
//           contentContainerStyle={[
//             styles.listContent,
//             evidences.length === 0 &&
//               styles.emptyListContent,
//           ]}
//           showsVerticalScrollIndicator={false}
//           refreshControl={
//             <RefreshControl
//               refreshing={refreshing}
//               onRefresh={onRefresh}
//               colors={[primaryColor]}
//               tintColor={primaryColor}
//             />
//           }
//           ListEmptyComponent={
//             <View style={styles.emptyContainer}>
//               <View style={styles.emptyIconContainer}>
//                 <Icon
//                   name="verified-user"
//                   size={42}
//                   color="#94A3B8"
//                 />
//               </View>

//               <Text style={styles.emptyTitle}>
//                 No Pending Tutor Courses
//               </Text>

//               <Text style={styles.emptyText}>
//                 All tutor transcripts have been reviewed.
//                 New submissions will appear here.
//               </Text>
//             </View>
//           }
//         />
//       )}

//       {/* =====================================================
//           BOTTOM NAVIGATION
//           ===================================================== */}
//       <View style={styles.bottomNav}>
//         {/* HOME */}
//         <TouchableOpacity
//           style={styles.navItem}
//           activeOpacity={0.7}
//           onPress={() => navigation.navigate("AdminHome")}
//         >
//           <Icon
//             name="home"
//             size={22}
//             color="#94A3B8"
//           />

//           <Text style={styles.navText}>Home</Text>
//         </TouchableOpacity>

//         {/* TUTORS (ACTIVE) */}
//         <TouchableOpacity
//           style={styles.navItem}
//           activeOpacity={0.7}
//           onPress={onRefresh}
//         >
//           <View
//             style={[
//               styles.activeIconContainer,
//               {
//                 backgroundColor: `${primaryColor}12`,
//               },
//             ]}
//           >
//             <Icon
//               name="groups"
//               size={22}
//               color={primaryColor}
//             />
//           </View>

//           <Text
//             style={[styles.navText, styles.navTextActive]}
//           >
//             Tutors
//           </Text>
//         </TouchableOpacity>

//         {/* STUDENT */}
//         <TouchableOpacity
//           style={styles.navItem}
//           activeOpacity={0.7}
//           onPress={() =>
//             navigation.navigate("AdminStudent")
//           }
//         >
//           <Icon
//             name="person"
//             size={22}
//             color="#94A3B8"
//           />

//           <Text style={styles.navText}>Student</Text>
//         </TouchableOpacity>

//         {/* SUBJECT */}
//         <TouchableOpacity
//           style={styles.navItem}
//           activeOpacity={0.7}
//           onPress={() =>
//             navigation.navigate("AdminSubject")
//           }
//         >
//           <Icon
//             name="menu-book"
//             size={22}
//             color="#94A3B8"
//           />

//           <Text style={styles.navText}>Subject</Text>
//         </TouchableOpacity>
//       </View>

//       {/* =====================================================
//           REJECT MODAL
//           ===================================================== */}
//       <Modal
//         visible={rejectModalVisible}
//         transparent
//         animationType="fade"
//         onRequestClose={closeRejectModal}
//       >
//         <View style={styles.modalOverlay}>
//           <View style={styles.modalCard}>
//             {/* MODAL HEADER */}
//             <View style={styles.modalHeader}>
//               <View
//                 style={[
//                   styles.modalIconContainer,
//                   {
//                     backgroundColor: "#FEE2E2",
//                   },
//                 ]}
//               >
//                 <Icon
//                   name="cancel"
//                   size={22}
//                   color="#DC2626"
//                 />
//               </View>

//               <View style={{ flex: 1, marginLeft: 12 }}>
//                 <Text style={styles.modalTitle}>
//                   Reject Transcript
//                 </Text>

//                 <Text style={styles.modalSubtitle}>
//                   {selectedEvidence?.course_title ||
//                     "Unknown Course"}
//                   {" — "}
//                   {selectedEvidence?.tutor_name ||
//                     "Unknown Tutor"}
//                 </Text>
//               </View>
//             </View>

//             {/* REMARKS */}
//             <Text style={styles.modalLabel}>
//               Rejection Reason *
//             </Text>

//             <TextInput
//               style={styles.modalInput}
//               placeholder="Enter the reason for rejection..."
//               placeholderTextColor="#94A3B8"
//               value={remarks}
//               onChangeText={setRemarks}
//               multiline
//               numberOfLines={4}
//               textAlignVertical="top"
//               maxLength={500}
//               editable={!submittingReject}
//             />

//             <Text style={styles.modalHelper}>
//               The reason is required and will be shared with
//               the tutor.
//             </Text>

//             {/* BUTTONS */}
//             <View style={styles.modalButtonRow}>
//               <TouchableOpacity
//                 style={[
//                   styles.modalButton,
//                   styles.modalCancelButton,
//                   submittingReject &&
//                     styles.modalDisabledButton,
//                 ]}
//                 onPress={closeRejectModal}
//                 disabled={submittingReject}
//                 activeOpacity={0.85}
//               >
//                 <Text style={styles.modalCancelText}>
//                   Cancel
//                 </Text>
//               </TouchableOpacity>

//               <TouchableOpacity
//                 style={[
//                   styles.modalButton,
//                   styles.modalConfirmButton,
//                   submittingReject &&
//                     styles.modalDisabledButton,
//                 ]}
//                 onPress={submitReject}
//                 disabled={submittingReject}
//                 activeOpacity={0.85}
//               >
//                 {submittingReject ? (
//                   <ActivityIndicator
//                     size="small"
//                     color="#FFFFFF"
//                   />
//                 ) : (
//                   <Text style={styles.modalConfirmText}>
//                     Reject
//                   </Text>
//                 )}
//               </TouchableOpacity>
//             </View>
//           </View>
//         </View>
//       </Modal>
//     </SafeAreaView>
//   );
// };

// // =========================================================
// // STYLES
// // =========================================================
// const styles = StyleSheet.create({
//   safeArea: {
//     flex: 1,
//     backgroundColor: "#F8FAFC",
//   },

//   // =======================================================
//   // HEADER
//   // =======================================================
//   header: {
//     height: 60,
//     backgroundColor: "#FFFFFF",
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     paddingHorizontal: 16,
//     borderBottomWidth: 1,
//     borderBottomColor: "#F1F5F9",

//     ...Platform.select({
//       ios: {
//         shadowColor: "#0F172A",
//         shadowOffset: {
//           width: 0,
//           height: 2,
//         },
//         shadowOpacity: 0.03,
//         shadowRadius: 8,
//       },

//       android: {
//         elevation: 2,
//       },
//     }),
//   },

//   headerSide: {
//     width: 40,
//     height: 40,
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   headerLogo: {
//     width: 120,
//     height: 38,
//   },

//   // =======================================================
//   // LIST
//   // =======================================================
//   listContent: {
//     padding: 16,
//     paddingBottom: 100,
//   },

//   emptyListContent: {
//     flexGrow: 1,
//     paddingBottom: 100,
//   },

//   // =======================================================
//   // CARD
//   // =======================================================
//   card: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 16,
//     marginBottom: 16,
//     padding: 16,
//     borderWidth: 1,
//     borderColor: "#F1F5F9",

//     ...Platform.select({
//       ios: {
//         shadowColor: "#0F172A",
//         shadowOffset: {
//           width: 0,
//           height: 4,
//         },
//         shadowOpacity: 0.04,
//         shadowRadius: 12,
//       },

//       android: {
//         elevation: 3,
//       },
//     }),
//   },

//   // =======================================================
//   // CARD HEADER
//   // =======================================================
//   cardHeader: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginBottom: 16,
//   },

//   avatar: {
//     width: 50,
//     height: 50,
//     borderRadius: 25,
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   avatarInitials: {
//     fontSize: 18,
//     fontWeight: "700",
//     letterSpacing: 0.5,
//   },

//   headerInfo: {
//     flex: 1,
//     marginLeft: 12,
//   },

//   tutorName: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: "#0F172A",
//     letterSpacing: -0.3,
//   },

//   badgeRow: {
//     flexDirection: "row",
//     marginTop: 5,
//   },

//   statusBadge: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#FEF3C7",
//     paddingHorizontal: 8,
//     paddingVertical: 3,
//     borderRadius: 12,
//   },

//   statusDot: {
//     width: 6,
//     height: 6,
//     borderRadius: 3,
//     backgroundColor: "#D97706",
//     marginRight: 5,
//   },

//   statusText: {
//     fontSize: 11,
//     color: "#B45309",
//     fontWeight: "600",
//   },

//   // =======================================================
//   // EVIDENCE INFORMATION
//   // =======================================================
//   infoContainer: {
//     backgroundColor: "#F8FAFC",
//     borderRadius: 12,
//     padding: 12,
//     marginBottom: 16,
//     borderWidth: 1,
//     borderColor: "#F1F5F9",
//   },

//   infoRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginVertical: 4,
//   },

//   infoTextContainer: {
//     marginLeft: 10,
//     flex: 1,
//   },

//   infoLabel: {
//     fontSize: 10,
//     fontWeight: "600",
//     color: "#94A3B8",
//     marginBottom: 2,
//   },

//   infoValue: {
//     fontSize: 13,
//     fontWeight: "600",
//     color: "#334155",
//   },

//   // =======================================================
//   // ACTION BUTTONS
//   // =======================================================
//   buttonRow: {
//     flexDirection: "row",
//     gap: 8,
//   },

//   button: {
//     flex: 1,
//     height: 38,
//     borderRadius: 10,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     paddingHorizontal: 8,
//   },

//   viewButton: {
//     shadowColor: "#4F46E5",
//     shadowOffset: {
//       width: 0,
//       height: 2,
//     },
//     shadowOpacity: 0.15,
//     shadowRadius: 4,
//   },

//   viewButtonText: {
//     color: "#FFFFFF",
//     fontSize: 12,
//     fontWeight: "600",
//     marginLeft: 4,
//   },

//   approveButton: {
//     backgroundColor: "#DCFCE7",
//     borderWidth: 1,
//     borderColor: "#BBF7D0",
//   },

//   approveButtonText: {
//     color: "#16A34A",
//     fontSize: 12,
//     fontWeight: "600",
//     marginLeft: 4,
//   },

//   rejectButton: {
//     backgroundColor: "#FEE2E2",
//     borderWidth: 1,
//     borderColor: "#FECACA",
//   },

//   rejectButtonText: {
//     color: "#DC2626",
//     fontSize: 12,
//     fontWeight: "600",
//     marginLeft: 4,
//   },

//   // =======================================================
//   // LOADING
//   // =======================================================
//   loadingContainer: {
//     flex: 1,
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   loadingText: {
//     marginTop: 12,
//     fontSize: 13,
//     color: "#64748B",
//     fontWeight: "500",
//   },

//   // =======================================================
//   // EMPTY
//   // =======================================================
//   emptyContainer: {
//     flex: 1,
//     justifyContent: "center",
//     alignItems: "center",
//     paddingHorizontal: 24,
//   },

//   emptyIconContainer: {
//     width: 80,
//     height: 80,
//     borderRadius: 40,
//     backgroundColor: "#F1F5F9",
//     justifyContent: "center",
//     alignItems: "center",
//     marginBottom: 16,
//   },

//   emptyTitle: {
//     fontSize: 18,
//     fontWeight: "700",
//     color: "#0F172A",
//   },

//   emptyText: {
//     fontSize: 13,
//     color: "#64748B",
//     textAlign: "center",
//     marginTop: 6,
//     lineHeight: 18,
//   },

//   // =======================================================
//   // BOTTOM NAVIGATION
//   // =======================================================
//   bottomNav: {
//     position: "absolute",
//     left: 0,
//     right: 0,
//     bottom: 0,
//     height: 64,
//     backgroundColor: "#FFFFFF",
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-around",
//     borderTopWidth: 1,
//     borderTopColor: "#F1F5F9",
//     paddingBottom: Platform.OS === "ios" ? 12 : 0,

//     ...Platform.select({
//       ios: {
//         shadowColor: "#0F172A",
//         shadowOffset: {
//           width: 0,
//           height: -4,
//         },
//         shadowOpacity: 0.04,
//         shadowRadius: 12,
//       },

//       android: {
//         elevation: 8,
//       },
//     }),
//   },

//   navItem: {
//     flex: 1,
//     height: "100%",
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   activeIconContainer: {
//     paddingHorizontal: 12,
//     paddingVertical: 2,
//     borderRadius: 12,
//     marginBottom: 2,
//   },

//   navText: {
//     fontSize: 10,
//     color: "#94A3B8",
//     fontWeight: "500",
//     marginTop: 2,
//   },

//   navTextActive: {
//     fontWeight: "700",
//   },

//   // =======================================================
//   // REJECT MODAL
//   // =======================================================
//   modalOverlay: {
//     flex: 1,
//     backgroundColor: "rgba(15, 23, 42, 0.55)",
//     justifyContent: "center",
//     alignItems: "center",
//     paddingHorizontal: 24,
//   },

//   modalCard: {
//     width: "100%",
//     backgroundColor: "#FFFFFF",
//     borderRadius: 18,
//     padding: 20,

//     ...Platform.select({
//       ios: {
//         shadowColor: "#0F172A",
//         shadowOffset: {
//           width: 0,
//           height: 8,
//         },
//         shadowOpacity: 0.15,
//         shadowRadius: 24,
//       },

//       android: {
//         elevation: 10,
//       },
//     }),
//   },

//   modalHeader: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginBottom: 16,
//   },

//   modalIconContainer: {
//     width: 44,
//     height: 44,
//     borderRadius: 22,
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   modalTitle: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: "#0F172A",
//   },

//   modalSubtitle: {
//     fontSize: 11,
//     color: "#64748B",
//     marginTop: 2,
//   },

//   modalLabel: {
//     fontSize: 12,
//     fontWeight: "600",
//     color: "#334155",
//     marginBottom: 6,
//   },

//   modalInput: {
//     backgroundColor: "#F8FAFC",
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     borderRadius: 12,
//     paddingHorizontal: 12,
//     paddingVertical: 10,
//     fontSize: 13,
//     color: "#0F172A",
//     minHeight: 90,
//   },

//   modalHelper: {
//     fontSize: 10,
//     color: "#94A3B8",
//     marginTop: 6,
//     lineHeight: 14,
//   },

//   modalButtonRow: {
//     flexDirection: "row",
//     gap: 10,
//     marginTop: 18,
//   },

//   modalButton: {
//     flex: 1,
//     height: 42,
//     borderRadius: 12,
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   modalCancelButton: {
//     backgroundColor: "#F1F5F9",
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//   },

//   modalCancelText: {
//     fontSize: 13,
//     fontWeight: "600",
//     color: "#475569",
//   },

//   modalConfirmButton: {
//     backgroundColor: "#DC2626",
//   },

//   modalConfirmText: {
//     fontSize: 13,
//     fontWeight: "700",
//     color: "#FFFFFF",
//   },

//   modalDisabledButton: {
//     opacity: 0.6,
//   },
// });

// export default AdminTutorPendingCourses;

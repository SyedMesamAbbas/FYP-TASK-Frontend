import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  FlatList,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Alert,
  Modal,
  StatusBar,
} from "react-native";

import Icon from "react-native-vector-icons/MaterialIcons";
import AsyncStorage from "@react-native-async-storage/async-storage";

import colors from "../utils/colors";
import {BASE_URL, apiFetch} from "../../config/api";
import ScheduleOptions from "../../components/ScheduleOptions";

const TutorAllClasses = ({ navigation }) => {
  const [classData, setClassData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);
  const [leavingGroupId, setLeavingGroupId] = useState(null);

  // Manual slot modal states
  const [slotModalVisible, setSlotModalVisible] = useState(false);
  const [availableSlots, setAvailableSlots] = useState([]);
  const [selectedRequestId, setSelectedRequestId] = useState(null);
  const [actionType, setActionType] = useState("");
  const [submittingSlot, setSubmittingSlot] = useState(false);

  const PRIMARY = colors.primary || "#1E8E7E";

  // =========================================
  // SAFE JSON RESPONSE
  // =========================================
  const getResponseData = async (response) => {
    const text = await response.text();

    if (!text) return {};

    try {
      return JSON.parse(text);
    } catch {
      return { message: text || "Invalid server response." };
    }
  };

  // =========================================
  // GET AUTH TOKEN
  // =========================================
  const getToken = async () => {
    const token = await AsyncStorage.getItem("token");

    if (!token) {
      Alert.alert(
        "Authentication Error",
        "Your session has expired. Please log in again."
      );
      return null;
    }

    return token;
  };

  // =========================================
  // FETCH ALL CLASSES
  // =========================================
  const fetchAllClasses = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);

      const token = await getToken();
      if (!token) return;

      const response = await apiFetch(`${BASE_URL}/Tutor/all-classes`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      });

      const result = await getResponseData(response);

      if (response.ok && result.success) {
        setClassData(Array.isArray(result.data) ? result.data : []);
      } else {
        setClassData([]);

        Alert.alert(
          "Error",
          result.message || "Failed to load scheduled classes."
        );
      }
    } catch (error) {
      console.log("Fetch Classes Error:", error);

      Alert.alert(
        "Network Error",
        error.message || "Unable to connect to server."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAllClasses();
  }, [fetchAllClasses]);

  const confirmLeaveCourse = item => {
    const groupId = Number(item?.request_group_id);
    if (!Number.isInteger(groupId) || groupId <= 0) {
      Alert.alert("Cannot leave course", "This class is not linked to a leave-enabled course request.");
      return;
    }

    Alert.alert(
      "Leave course?",
      `Leave ${item.course_name || "this course"} for ${item.student_name || "this student"}? The final fee will include completed classes only. Remaining scheduled classes and selected weekly slots will be released.`,
      [
        { text: "Keep course", style: "cancel" },
        {
          text: "Leave course",
          style: "destructive",
          onPress: () => submitLeaveCourse(groupId),
        },
      ],
      { cancelable: true },
    );
  };

  const submitLeaveCourse = async groupId => {
    if (leavingGroupId !== null) return;

    try {
      setLeavingGroupId(groupId);
      const token = await getToken();
      if (!token) return;

      const response = await apiFetch(`${BASE_URL}/Tutor/leave-course`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ request_group_id: groupId }),
      });
      const result = await getResponseData(response);

      if (!response.ok || !result.success) {
        throw new Error(result.message || "The course could not be left.");
      }

      await fetchAllClasses(false);
      Alert.alert(
        result.already_processed ? "Already left" : "Course left",
        `${result.message || "Course left successfully."}\nCompleted classes: ${result.completed_classes ?? 0}\nAmount payable: Rs ${Number(result.payable_amount || 0).toFixed(2)}`,
      );
    } catch (error) {
      Alert.alert("Unable to leave course", error?.message || "Please try again.");
    } finally {
      setLeavingGroupId(null);
    }
  };

  // =========================================
  // GET CLASS STATUS
  // =========================================
  const getClassStatus = (item) => {
    return (
      item.class_status ||
      item.status ||
      item.request_status ||
      "Accepted"
    );
  };

  // =========================================
  // FORMAT DATE FOR DISPLAY
  // =========================================
  const formatDate = (dateValue) => {
    if (!dateValue) return "N/A";

    const dateString = String(dateValue).substring(0, 10);
    const parts = dateString.split("-");

    if (parts.length !== 3) return dateString;

    const date = new Date(
      Number(parts[0]),
      Number(parts[1]) - 1,
      Number(parts[2])
    );

    if (isNaN(date.getTime())) return dateString;

    return date.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  // =========================================
  // FORMAT DATE FOR BACKEND
  // No UTC conversion.
  // Backend DTO expects DateTime.
  // =========================================
  const getBackendDate = (dateValue) => {
    if (!dateValue) return null;

    const dateString = String(dateValue).substring(0, 10);

    const parts = dateString.split("-");

    if (parts.length !== 3) return null;

    const year = Number(parts[0]);
    const month = Number(parts[1]);
    const day = Number(parts[2]);

    if (
      !year ||
      month < 1 ||
      month > 12 ||
      day < 1 ||
      day > 31
    ) {
      return null;
    }

    return `${dateString}T00:00:00`;
  };

  // =========================================
  // CANCEL CLASS
  // =========================================
  const cancelClass = async (requestId) => {
    Alert.alert(
      "Cancel Session",
      "Are you sure you want to cancel this class session?",
      [
        {
          text: "Keep Session",
          style: "cancel",
        },
        {
          text: "Yes, Cancel",
          style: "destructive",
          onPress: async () => {
            try {
              setProcessingId(requestId);

              const token = await getToken();
              if (!token) return;

              const response = await apiFetch(
                `${BASE_URL}/Tutor/cancel-class/${requestId}`,
                {
                  method: "PUT",
                  headers: {
                    Authorization: `Bearer ${token}`,
                    Accept: "application/json",
                  },
                }
              );

              const result = await getResponseData(response);

              if (response.ok && result.success) {
                Alert.alert(
                  "Cancelled",
                  result.message || "Class has been cancelled."
                );

                await fetchAllClasses(false);
              } else {
                Alert.alert(
                  "Error",
                  result.message || "Failed to cancel class."
                );
              }
            } catch (error) {
              console.log("Cancel Class Error:", error);
              Alert.alert("Error", error.message);
            } finally {
              setProcessingId(null);
            }
          },
        },
      ]
    );
  };

  // =========================================
  // STEP 1:
  // GET AVAILABLE SLOTS
  //
  // UPDATED BACKEND:
  // GET /Tutor/available-slots/{requestId}/{requestType}
  //
  // requestType:
  // Reschedule OR Preschedule
  //
  // Backend response:
  // {
  //   requestId: 123,
  //   requestType: "Reschedule",
  //   originalClassDate: "2026-12-21",
  //   originalDay: "Monday",
  //   totalAvailableSlots: 4,
  //   availableSlots: [
  //     {
  //       day: "Monday",
  //       time: "2:00-3:00 pm",
  //       classDate: "2026-12-28T00:00:00"
  //     }
  //   ]
  // }
  // =========================================
  const loadAvailableSlots = async (requestId, type, token) => {
    try {
      // Important: Send requestType in URL.
      const endpoint =
        `${BASE_URL}/Tutor/available-slots/` +
        `${requestId}/${encodeURIComponent(type)}`;

      console.log("GET Available Slots:", endpoint);

      const response = await apiFetch(endpoint, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      });

      const result = await getResponseData(response);

      console.log("Available Slots Response:", result);

      if (!response.ok) {
        throw new Error(
          result.message ||
          (typeof result === "string"
            ? result
            : "Failed to fetch available slots.")
        );
      }

      // IMPORTANT:
      // Updated backend returns an object containing
      // availableSlots, NOT a direct array or result.data.

      const slots = Array.isArray(result.availableSlots)
        ? result.availableSlots
        : [];

      // Validate slots.
      const validSlots = slots.filter((slot) => {
        return (
          slot &&
          slot.day &&
          slot.time &&
          slot.classDate
        );
      });

      // Sort by actual calendar date and time.
      validSlots.sort((a, b) => {
        const dateA = String(a.classDate).substring(0, 10);
        const dateB = String(b.classDate).substring(0, 10);

        if (dateA !== dateB) {
          return dateA.localeCompare(dateB);
        }

        return String(a.time).localeCompare(String(b.time));
      });

      setAvailableSlots(validSlots);

      // Open modal only when slots are available.
      setSlotModalVisible(true);
    } catch (error) {
      console.log("Available Slots Error:", error);

      setSlotModalVisible(true);
      Alert.alert(
        "Unable to Load Slots",
        error.message || "Unable to load available slots."
      );
    }
  };

  // =========================================
  // STEP 2:
  // OPEN RESCHEDULE / PRESCHEDULE
  //
  // Both actions call the same GET endpoint
  // but send different requestType values.
  // =========================================
  const handleScheduleProcess = async (requestId, type) => {
    if (processingId !== null) return;

    try {
      setProcessingId(requestId);

      const token = await getToken();
      if (!token) return;

      if (
        type !== "Reschedule" &&
        type !== "Preschedule"
      ) {
        Alert.alert("Error", "Invalid scheduling type.");
        return;
      }

      setSelectedRequestId(requestId);
      setActionType(type);
      setAvailableSlots([]);

      await loadAvailableSlots(requestId, type, token);
    } catch (error) {
      console.log("Schedule Process Error:", error);

      Alert.alert("Error", error.message);
    } finally {
      setProcessingId(null);
    }
  };

  // =========================================
  // STEP 3:
  // SUBMIT SELECTED SLOT
  //
  // Reschedule:
  // POST /Tutor/create-reschedule
  //
  // Preschedule:
  // POST /Tutor/create-preschedule
  //
  // Body:
  // {
  //   parentRequestId,
  //   newClassDate,
  //   day,
  //   time
  // }
  // =========================================
  const submitSelectedSlot = async (slot) => {
    if (submittingSlot) return;

    try {
      if (!selectedRequestId) {
        Alert.alert("Error", "Original request ID is missing.");
        return;
      }

      if (
        !slot ||
        !slot.classDate ||
        !slot.day ||
        !slot.time
      ) {
        Alert.alert("Error", "Invalid slot selected.");
        return;
      }

      const token = await getToken();
      if (!token) return;

      const endpoint =
        actionType === "Reschedule"
          ? "create-reschedule"
          : actionType === "Preschedule"
          ? "create-preschedule"
          : null;

      if (!endpoint) {
        Alert.alert("Error", "Invalid scheduling action.");
        return;
      }

      // Preserve exact date from backend.
      const formattedDate = getBackendDate(slot.classDate);

      if (!formattedDate) {
        Alert.alert("Error", "Selected class date is invalid.");
        return;
      }

      // Match RescheduleRequestDto property names.
      const body = {
        parentRequestId: Number(selectedRequestId),
        newClassDate: formattedDate,
        day: slot.day,
        time: slot.time,
      };

      console.log("Submitting Schedule Request:", {
        endpoint,
        body,
      });

      setSubmittingSlot(true);

      const response = await apiFetch(
        `${BASE_URL}/Tutor/${endpoint}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
          body: JSON.stringify(body),
        }
      );

      const result = await getResponseData(response);

      console.log("Schedule Creation Response:", result);

      if (response.ok) {
        const successMessage =
          result.message ||
          `${actionType} request sent successfully.`;

        // Close modal.
        setSlotModalVisible(false);
        setAvailableSlots([]);
        setSelectedRequestId(null);
        setActionType("");

        Alert.alert("Success", successMessage, [
          {
            text: "OK",
            onPress: () => fetchAllClasses(false),
          },
        ]);
      } else {
        Alert.alert(
          "Request Failed",
          result.message ||
            `Failed to create ${actionType.toLowerCase()} request.`
        );
      }
    } catch (error) {
      console.log("Submit Selected Slot Error:", error);

      Alert.alert(
        "Network Error",
        error.message || "Unable to submit your request."
      );
    } finally {
      setSubmittingSlot(false);
    }
  };

  // =========================================
  // STEP 4:
  // CONFIRM SELECTED SLOT
  // =========================================
  const confirmSelectedSlot = (slot) => {
    if (submittingSlot) return;

    const dateText = formatDate(slot.classDate);

    Alert.alert(
      `Confirm ${actionType}`,
      `Are you sure you want to select this slot?\n\nDay: ${slot.day}\nDate: ${dateText}\nTime: ${slot.time}`,
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Confirm",
          onPress: () => submitSelectedSlot(slot),
        },
      ]
    );
  };

  // =========================================
  // CLOSE SLOT MODAL
  // =========================================
  const closeSlotModal = () => {
    if (submittingSlot) return;

    setSlotModalVisible(false);
    setAvailableSlots([]);
    setSelectedRequestId(null);
    setActionType("");
  };

  // =========================================
  // BADGE COLORS
  // =========================================
  const getBadgeStyle = (type) => {
    switch (type?.toLowerCase()) {
      case "reschedule":
        return {
          bg: "#FFF7ED",
          border: "#FFEDD5",
          text: "#C2410C",
        };

      case "preschedule":
        return {
          bg: "#F0FDF4",
          border: "#DCFCE7",
          text: "#15803D",
        };

      default:
        return {
          bg: "#EFF6FF",
          border: "#DBEAFE",
          text: "#1D4ED8",
        };
    }
  };

  // =========================================
  // RENDER AVAILABLE SLOT
  //
  // Each actual calendar date is displayed
  // separately, even when the weekday and
  // time are identical.
  // =========================================
  const renderSlot = ({ item }) => (
    <TouchableOpacity
      style={styles.slotCard}
      activeOpacity={0.7}
      disabled={submittingSlot}
      onPress={() => confirmSelectedSlot(item)}
    >
      <View style={styles.slotHeaderRow}>
        <View style={styles.slotBadge}>
          <Icon name="event" size={16} color={PRIMARY} />

          <Text style={styles.slotDayText}>
            {item.day}
          </Text>
        </View>

        <View style={styles.selectSlotBadge}>
          <Text style={styles.selectSlotText}>
            Select
          </Text>

          <Icon name="chevron-right" size={17} color={PRIMARY} />
        </View>
      </View>

      <View style={styles.slotDateRow}>
        <Icon name="calendar-today" size={16} color="#64748B" />

        <Text style={styles.slotDateText}>
          {formatDate(item.classDate)}
        </Text>
      </View>

      <View style={styles.slotTimeRow}>
        <Icon name="schedule" size={17} color={PRIMARY} />

        <Text style={styles.slotTimeText}>
          {item.time}
        </Text>
      </View>
    </TouchableOpacity>
  );

  // =========================================
  // RENDER CLASS CARD
  // =========================================
  const renderItem = ({ item }) => {
    const badge = getBadgeStyle(item.request_type);

    const isItemProcessing =
      Number(processingId) === Number(item.request_id);

    const classStatus = getClassStatus(item);
    const normalizedStatus = classStatus.toLowerCase();

    const isCompleted =
      normalizedStatus === "complete" ||
      normalizedStatus === "completed";

    const isCancelled = normalizedStatus === "cancelled";
    const isAccepted = normalizedStatus === "accepted";

    const canCancel = isAccepted;
    const canReschedule = isAccepted;

    return (
      <View style={styles.card}>
        {/* CARD HEADER */}
        <View style={styles.cardHeader}>
          <View style={styles.courseContainer}>
            <Text style={styles.courseTitle} numberOfLines={2}>
              {item.course_name || "General Subject"}
            </Text>

            <View style={styles.studentRow}>
              <Icon
                name="person-outline"
                size={15}
                color="#64748B"
              />

              <Text style={styles.studentName}>
                {item.student_name || "Student"}
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.typeBadge,
              {
                backgroundColor: badge.bg,
                borderColor: badge.border,
              },
            ]}
          >
            <Text style={[styles.typeBadgeText, { color: badge.text }]}>
              {item.request_type || "Normal"}
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        {/* CLASS DETAILS */}
        <View style={styles.metaGrid}>
          <View style={styles.metaItem}>
            <Icon name="event" size={16} color="#64748B" />

            <Text style={styles.metaText}>
              {formatDate(item.class_date)}
            </Text>
          </View>

          <View style={styles.metaItem}>
            <Icon
              name="calendar-today"
              size={16}
              color="#64748B"
            />

            <Text style={styles.metaText}>
              {item.day || "N/A"}
            </Text>
          </View>

          <View style={styles.metaItemFull}>
            <Icon name="access-time" size={16} color={PRIMARY} />

            <Text style={styles.timeHighlightText}>
              {item.time || "N/A"}
            </Text>
          </View>

          {item.group_name ? (
            <View style={styles.metaItemFull}>
              <Icon name="groups" size={16} color="#64748B" />
              <Text style={styles.metaText}>Group: {item.group_name}</Text>
            </View>
          ) : null}

          {item.lt_room_name ? (
            <View style={styles.metaItemFull}>
              <Icon name="meeting-room" size={16} color="#64748B" />
              <Text style={styles.metaText}>LT Room: {item.lt_room_name}</Text>
            </View>
          ) : null}
        </View>

        {/* CLASS STATUS */}
        <View style={styles.statusContainer}>
          <Text style={styles.statusLabel}>
            Class Status
          </Text>

          <View
            style={[
              styles.statusBadge,
              {
                backgroundColor: isCompleted
                  ? "#DCFCE7"
                  : isCancelled
                  ? "#FEE2E2"
                  : "#DBEAFE",
              },
            ]}
          >
            <Icon
              name={
                isCompleted
                  ? "check-circle"
                  : isCancelled
                  ? "cancel"
                  : "schedule"
              }
              size={14}
              color={
                isCompleted
                  ? "#15803D"
                  : isCancelled
                  ? "#DC2626"
                  : "#1D4ED8"
              }
            />

            <Text
              style={[
                styles.statusText,
                {
                  color: isCompleted
                    ? "#15803D"
                    : isCancelled
                    ? "#DC2626"
                    : "#1D4ED8",
                },
              ]}
            >
              {classStatus}
            </Text>
          </View>
        </View>

        {/* ACTION BUTTONS */}
        <View style={styles.actionContainer}>
          {isItemProcessing ? (
            <View style={styles.processingBox}>
              <ActivityIndicator size="small" color={PRIMARY} />

              <Text style={styles.processingText}>
                Loading available slots...
              </Text>
            </View>
          ) : (
            <>
              {/* CANCEL CLASS */}
              <View style={styles.primaryActionRow}>
                <TouchableOpacity
                  style={[
                    styles.cancelBtn,
                    !canCancel && styles.disabledCancelBtn,
                  ]}
                  activeOpacity={0.8}
                  disabled={!canCancel || processingId !== null}
                  onPress={() => cancelClass(item.request_id)}
                >
                  <Icon
                    name="close"
                    size={16}
                    color={canCancel ? "#EF4444" : "#94A3B8"}
                  />

                  <Text
                    style={[
                      styles.cancelText,
                      !canCancel && { color: "#94A3B8" },
                    ]}
                  >
                    Cancel
                  </Text>
                </TouchableOpacity>
              </View>

              {/* RESCHEDULE AND PRESCHEDULE */}
              <View style={styles.secondaryActionRow}>
                <TouchableOpacity
                  style={[
                    styles.secondaryBtn,
                    !canReschedule && styles.disabledSecondaryBtn,
                  ]}
                  disabled={!canReschedule || processingId !== null}
                  activeOpacity={0.7}
                  onPress={() =>
                    handleScheduleProcess(
                      item.request_id,
                      "Reschedule"
                    )
                  }
                >
                  <Icon
                    name="update"
                    size={15}
                    color={canReschedule ? PRIMARY : "#94A3B8"}
                  />

                  <Text
                    style={[
                      styles.secondaryText,
                      !canReschedule && { color: "#94A3B8" },
                    ]}
                  >
                    Reschedule
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.secondaryBtn,
                    !canReschedule && styles.disabledSecondaryBtn,
                  ]}
                  disabled={!canReschedule || processingId !== null}
                  activeOpacity={0.7}
                  onPress={() =>
                    handleScheduleProcess(
                      item.request_id,
                      "Preschedule"
                    )
                  }
                >
                  <Icon
                    name="fast-forward"
                    size={15}
                    color={canReschedule ? PRIMARY : "#94A3B8"}
                  />

                  <Text
                    style={[
                      styles.secondaryText,
                      !canReschedule && { color: "#94A3B8" },
                    ]}
                  >
                    Preschedule
                  </Text>
                </TouchableOpacity>
              </View>
            </>
          )}

          {isAccepted && item.request_group_id != null && (
            <TouchableOpacity
              activeOpacity={0.82}
              disabled={leavingGroupId !== null || processingId !== null}
              onPress={() => confirmLeaveCourse(item)}
              style={{
                minHeight: 44,
                marginTop: 10,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: "#FECACA",
                backgroundColor: "#FEF2F2",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                opacity: leavingGroupId !== null ? 0.65 : 1,
              }}
            >
              {leavingGroupId === Number(item.request_group_id) ? (
                <ActivityIndicator size="small" color="#DC2626" />
              ) : (
                <Icon name="logout" size={17} color="#DC2626" />
              )}
              <Text style={{ color: "#B91C1C", fontWeight: "700" }}>
                {leavingGroupId === Number(item.request_group_id) ? "Leaving course…" : "Leave Course"}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  // =========================================
  // MAIN UI
  // =========================================
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => navigation.goBack()}
        >
          <Icon name="arrow-back-ios" size={20} color="#0F172A" />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Image
            source={require("../../../assets/images/logo.png")}
            style={styles.logoImage}
          />

          <Text style={styles.headerTitle}>
            House of Tutor
          </Text>
        </View>

        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => fetchAllClasses()}
        >
          <Icon name="refresh" size={22} color="#0F172A" />
        </TouchableOpacity>
      </View>

      {/* CLASSES */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={PRIMARY} />

          <Text style={styles.loadingText}>
            Fetching your schedule...
          </Text>
        </View>
      ) : (
        <FlatList
          data={classData}
          keyExtractor={(item, index) =>
            item.request_id?.toString() || index.toString()
          }
          renderItem={renderItem}
          contentContainerStyle={styles.listPadding}
          showsVerticalScrollIndicator={false}
          refreshing={loading}
          onRefresh={() => fetchAllClasses()}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconBg}>
                <Icon name="event-busy" size={36} color="#94A3B8" />
              </View>

              <Text style={styles.emptyTitle}>
                No Classes Scheduled
              </Text>

              <Text style={styles.emptyText}>
                You currently have no active or requested classes on
                your schedule.
              </Text>
            </View>
          }
        />
      )}

      {/* =====================================
          AVAILABLE SLOTS MODAL
      ====================================== */}
      <Modal
        visible={slotModalVisible}
        transparent
        animationType="slide"
        onRequestClose={closeSlotModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />

            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>
                  Select Available Slot
                </Text>

                <Text style={styles.modalSubtitle}>
                  {actionType === "Reschedule"
                    ? "Choose a new date and time after your original class date."
                    : "Choose an earlier date and time before your original class date."}
                </Text>
              </View>

              <View
                style={[
                  styles.modalTypeBadge,
                  actionType === "Reschedule"
                    ? styles.rescheduleModalBadge
                    : styles.prescheduleModalBadge,
                ]}
              >
                <Text
                  style={[
                    styles.modalTypeText,
                    {
                      color:
                        actionType === "Reschedule"
                          ? "#C2410C"
                          : "#15803D",
                    },
                  ]}
                >
                  {actionType}
                </Text>
              </View>
            </View>

            <View style={styles.availableCountBox}>
              <Icon name="event-available" size={17} color={PRIMARY} />

              <Text style={styles.availableCountText}>
                {availableSlots.length} available slot
                {availableSlots.length !== 1 ? "s" : ""}
              </Text>
            </View>

            {/* AVAILABLE DATES AND TIMES */}
            <ScheduleOptions side="Tutor" requestId={selectedRequestId} type={actionType}
              onSent={() => { closeSlotModal(); fetchAllClasses(false); }}>
              <FlatList
              data={availableSlots}
              keyExtractor={(item, index) =>
                `${item.classDate}-${item.day}-${item.time}-${index}`
              }
              renderItem={renderSlot}
              contentContainerStyle={{ paddingVertical: 12 }}
              showsVerticalScrollIndicator={true}
              ListEmptyComponent={
                <View style={styles.emptyContainerModal}>
                  <Icon
                    name="event-busy"
                    size={36}
                    color="#94A3B8"
                  />

                  <Text style={styles.emptyText}>
                    No alternative slots available.
                  </Text>
                </View>
              }
            />
            </ScheduleOptions>

            {submittingSlot && (
              <View style={styles.submittingBox}>
                <ActivityIndicator size="small" color={PRIMARY} />

                <Text style={styles.processingText}>
                  Submitting your request...
                </Text>
              </View>
            )}

            {/* CLOSE MODAL */}
            <TouchableOpacity
              style={styles.closeBtn}
              activeOpacity={0.8}
              disabled={submittingSlot}
              onPress={closeSlotModal}
            >
              <Text style={styles.closeBtnText}>
                Close Modal
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default TutorAllClasses;

// =========================================
// STYLES
// =========================================
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    elevation: 2,
  },

  iconBtn: {
    padding: 7,
    borderRadius: 8,
    backgroundColor: "#F1F5F9",
  },

  headerCenter: {
    flexDirection: "row",
    alignItems: "center",
  },

  logoImage: {
    width: 24,
    height: 24,
    resizeMode: "contain",
    marginRight: 8,
  },

  headerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.primary || "#1E8E7E",
  },

  listPadding: {
    padding: 16,
    paddingBottom: 40,
  },

  centerContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },

  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: "#64748B",
    fontWeight: "500",
  },

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    elevation: 3,
  },

  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },

  courseContainer: {
    flex: 1,
    marginRight: 8,
  },

  courseTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 4,
  },

  studentRow: {
    flexDirection: "row",
    alignItems: "center",
  },

  studentName: {
    fontSize: 13,
    color: "#64748B",
    fontWeight: "500",
    marginLeft: 4,
  },

  typeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
  },

  typeBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
  },

  divider: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginVertical: 12,
  },

  metaGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 12,
  },

  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },

  metaItemFull: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#DBEAFE",
  },

  metaText: {
    fontSize: 12,
    color: "#475569",
    marginLeft: 6,
    fontWeight: "500",
  },

  timeHighlightText: {
    fontSize: 12,
    color: colors.primary || "#1E8E7E",
    marginLeft: 6,
    fontWeight: "700",
  },

  statusContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
    paddingVertical: 9,
    paddingHorizontal: 10,
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
  },

  statusLabel: {
    fontSize: 12,
    color: "#64748B",
    fontWeight: "600",
  },

  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 20,
    gap: 5,
  },

  statusText: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "capitalize",
  },

  actionContainer: {
    marginTop: 4,
  },

  primaryActionRow: {
    flexDirection: "row",
    marginBottom: 8,
  },

  secondaryActionRow: {
    flexDirection: "row",
    gap: 8,
  },

  cancelBtn: {
    flex: 1,
    flexDirection: "row",
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FCA5A5",
    paddingVertical: 11,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },

  disabledCancelBtn: {
    backgroundColor: "#F1F5F9",
    borderColor: "#E2E8F0",
  },

  cancelText: {
    color: "#EF4444",
    fontSize: 13,
    fontWeight: "600",
  },

  secondaryBtn: {
    flex: 1,
    flexDirection: "row",
    borderWidth: 1,
    borderColor: colors.primary || "#1E8E7E",
    backgroundColor: "#FFFFFF",
    paddingVertical: 9,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    gap: 4,
  },

  secondaryText: {
    color: colors.primary || "#1E8E7E",
    fontSize: 12,
    fontWeight: "600",
  },

  disabledSecondaryBtn: {
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC",
  },

  processingBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    backgroundColor: "#F1F5F9",
    borderRadius: 8,
  },

  processingText: {
    marginLeft: 8,
    fontSize: 12,
    color: "#64748B",
    fontWeight: "500",
  },

  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
    paddingHorizontal: 24,
  },

  emptyIconBg: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
  },

  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 4,
  },

  emptyText: {
    textAlign: "center",
    fontSize: 13,
    color: "#64748B",
    lineHeight: 18,
    marginTop: 8,
  },

  emptyContainerModal: {
    paddingVertical: 30,
    alignItems: "center",
  },

  modalOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(15, 23, 42, 0.5)",
  },

  modalSheet: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingTop: 12,
    height: "80%",
  },

  modalHandle: {
    width: 36,
    height: 4,
    backgroundColor: "#CBD5E1",
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 16,
  },

  modalHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },

  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 4,
  },

  modalSubtitle: {
    fontSize: 13,
    color: "#64748B",
    lineHeight: 19,
    marginBottom: 12,
    paddingRight: 8,
  },

  modalTypeBadge: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    marginLeft: 5,
  },

  rescheduleModalBadge: {
    backgroundColor: "#FFF7ED",
    borderColor: "#FFEDD5",
  },

  prescheduleModalBadge: {
    backgroundColor: "#F0FDF4",
    borderColor: "#DCFCE7",
  },

  modalTypeText: {
    fontSize: 10,
    fontWeight: "700",
  },

  availableCountBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F0FDFA",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 9,
    marginBottom: 5,
    gap: 7,
  },

  availableCountText: {
    fontSize: 12,
    color: colors.primary || "#1E8E7E",
    fontWeight: "700",
  },

  slotCard: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },

  slotHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },

  slotBadge: {
    flexDirection: "row",
    alignItems: "center",
  },

  slotDayText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.primary || "#1E8E7E",
    marginLeft: 6,
  },

  selectSlotBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F0FDFA",
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },

  selectSlotText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.primary || "#1E8E7E",
  },

  slotDateRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },

  slotDateText: {
    fontSize: 13,
    color: "#475569",
    fontWeight: "600",
    marginLeft: 7,
  },

  slotTimeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },

  slotTimeText: {
    fontSize: 13,
    color: "#334155",
    fontWeight: "700",
  },

  submittingBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
  },

  closeBtn: {
    backgroundColor: "#F1F5F9",
    paddingVertical: 14,
    alignItems: "center",
    borderRadius: 12,
    marginTop: 8,
  },

  closeBtnText: {
    color: "#334155",
    fontWeight: "600",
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
//   Image,
//   ActivityIndicator,
//   Alert,
//   Modal,
//   StatusBar,
// } from "react-native";

// import Icon from "react-native-vector-icons/MaterialIcons";
// import AsyncStorage from "@react-native-async-storage/async-storage";

// import colors from "../utils/colors";
// import {BASE_URL, apiFetch} from "../../config/api";

// const TutorAllClasses = ({ navigation }) => {
//   const [classData, setClassData] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [processingId, setProcessingId] = useState(null);

//   // Manual slot modal states
//   const [slotModalVisible, setSlotModalVisible] = useState(false);
//   const [availableSlots, setAvailableSlots] = useState([]);
//   const [selectedRequestId, setSelectedRequestId] = useState(null);
//   const [actionType, setActionType] = useState("");
//   const [submittingSlot, setSubmittingSlot] = useState(false);

//   const PRIMARY = colors.primary || "#1E8E7E";

//   // =========================================
//   // SAFE JSON RESPONSE
//   // =========================================
//   const getResponseData = async (response) => {
//     const text = await response.text();

//     if (!text) return {};

//     try {
//       return JSON.parse(text);
//     } catch {
//       return { message: text || "Invalid server response." };
//     }
//   };

//   // =========================================
//   // GET AUTH TOKEN
//   // =========================================
//   const getToken = async () => {
//     const token = await AsyncStorage.getItem("token");

//     if (!token) {
//       Alert.alert(
//         "Authentication Error",
//         "Your session has expired. Please log in again."
//       );
//       return null;
//     }

//     return token;
//   };

//   // =========================================
//   // FETCH ALL CLASSES
//   // =========================================
//   const fetchAllClasses = useCallback(async (showLoader = true) => {
//     try {
//       if (showLoader) setLoading(true);

//       const token = await getToken();
//       if (!token) return;

//       const response = await apiFetch(`${BASE_URL}/Tutor/all-classes`, {
//         method: "GET",
//         headers: {
//           Authorization: `Bearer ${token}`,
//           Accept: "application/json",
//         },
//       });

//       const result = await getResponseData(response);

//       if (response.ok && result.success) {
//         setClassData(Array.isArray(result.data) ? result.data : []);
//       } else {
//         setClassData([]);

//         Alert.alert(
//           "Error",
//           result.message || "Failed to load scheduled classes."
//         );
//       }
//     } catch (error) {
//       console.log("Fetch Classes Error:", error);

//       Alert.alert(
//         "Network Error",
//         error.message || "Unable to connect to server."
//       );
//     } finally {
//       setLoading(false);
//     }
//   }, []);

//   useEffect(() => {
//     fetchAllClasses();
//   }, [fetchAllClasses]);

//   // =========================================
//   // GET CLASS STATUS
//   // =========================================
//   const getClassStatus = (item) => {
//     return (
//       item.class_status ||
//       item.status ||
//       item.request_status ||
//       "Accepted"
//     );
//   };

//   // =========================================
//   // FORMAT DATE FOR DISPLAY
//   // =========================================
//   const formatDate = (dateValue) => {
//     if (!dateValue) return "N/A";

//     const dateString = String(dateValue).substring(0, 10);
//     const parts = dateString.split("-");

//     if (parts.length !== 3) return dateString;

//     const date = new Date(
//       Number(parts[0]),
//       Number(parts[1]) - 1,
//       Number(parts[2])
//     );

//     if (isNaN(date.getTime())) return dateString;

//     return date.toLocaleDateString("en-GB", {
//       day: "2-digit",
//       month: "short",
//       year: "numeric",
//     });
//   };

//   // =========================================
//   // FORMAT DATE FOR BACKEND
//   // No UTC conversion.
//   // Backend DTO expects DateTime.
//   // =========================================
//   const getBackendDate = (dateValue) => {
//     if (!dateValue) return null;

//     const dateString = String(dateValue).substring(0, 10);

//     const parts = dateString.split("-");

//     if (parts.length !== 3) return null;

//     const year = Number(parts[0]);
//     const month = Number(parts[1]);
//     const day = Number(parts[2]);

//     if (
//       !year ||
//       month < 1 ||
//       month > 12 ||
//       day < 1 ||
//       day > 31
//     ) {
//       return null;
//     }

//     return `${dateString}T00:00:00`;
//   };

//   // =========================================
//   // CANCEL CLASS
//   // =========================================
//   const cancelClass = async (requestId) => {
//     Alert.alert(
//       "Cancel Session",
//       "Are you sure you want to cancel this class session?",
//       [
//         {
//           text: "Keep Session",
//           style: "cancel",
//         },
//         {
//           text: "Yes, Cancel",
//           style: "destructive",
//           onPress: async () => {
//             try {
//               setProcessingId(requestId);

//               const token = await getToken();
//               if (!token) return;

//               const response = await apiFetch(
//                 `${BASE_URL}/Tutor/cancel-class/${requestId}`,
//                 {
//                   method: "PUT",
//                   headers: {
//                     Authorization: `Bearer ${token}`,
//                     Accept: "application/json",
//                   },
//                 }
//               );

//               const result = await getResponseData(response);

//               if (response.ok && result.success) {
//                 Alert.alert(
//                   "Cancelled",
//                   result.message || "Class has been cancelled."
//                 );

//                 await fetchAllClasses(false);
//               } else {
//                 Alert.alert(
//                   "Error",
//                   result.message || "Failed to cancel class."
//                 );
//               }
//             } catch (error) {
//               console.log("Cancel Class Error:", error);
//               Alert.alert("Error", error.message);
//             } finally {
//               setProcessingId(null);
//             }
//           },
//         },
//       ]
//     );
//   };

//   // =========================================
//   // STEP 1:
//   // GET AVAILABLE SLOTS
//   //
//   // UPDATED BACKEND:
//   // GET /Tutor/available-slots/{requestId}/{requestType}
//   //
//   // requestType:
//   // Reschedule OR Preschedule
//   //
//   // Backend response:
//   // {
//   //   requestId: 123,
//   //   requestType: "Reschedule",
//   //   originalClassDate: "2026-12-21",
//   //   originalDay: "Monday",
//   //   totalAvailableSlots: 4,
//   //   availableSlots: [
//   //     {
//   //       day: "Monday",
//   //       time: "2:00-3:00 pm",
//   //       classDate: "2026-12-28T00:00:00"
//   //     }
//   //   ]
//   // }
//   // =========================================
//   const loadAvailableSlots = async (requestId, type, token) => {
//     try {
//       // Important: Send requestType in URL.
//       const endpoint =
//         `${BASE_URL}/Tutor/available-slots/` +
//         `${requestId}/${encodeURIComponent(type)}`;

//       console.log("GET Available Slots:", endpoint);

//       const response = await apiFetch(endpoint, {
//         method: "GET",
//         headers: {
//           Authorization: `Bearer ${token}`,
//           Accept: "application/json",
//         },
//       });

//       const result = await getResponseData(response);

//       console.log("Available Slots Response:", result);

//       if (!response.ok) {
//         throw new Error(
//           result.message ||
//           (typeof result === "string"
//             ? result
//             : "Failed to fetch available slots.")
//         );
//       }

//       // IMPORTANT:
//       // Updated backend returns an object containing
//       // availableSlots, NOT a direct array or result.data.

//       const slots = Array.isArray(result.availableSlots)
//         ? result.availableSlots
//         : [];

//       // Validate slots.
//       const validSlots = slots.filter((slot) => {
//         return (
//           slot &&
//           slot.day &&
//           slot.time &&
//           slot.classDate
//         );
//       });

//       // Sort by actual calendar date and time.
//       validSlots.sort((a, b) => {
//         const dateA = String(a.classDate).substring(0, 10);
//         const dateB = String(b.classDate).substring(0, 10);

//         if (dateA !== dateB) {
//           return dateA.localeCompare(dateB);
//         }

//         return String(a.time).localeCompare(String(b.time));
//       });

//       setAvailableSlots(validSlots);

//       if (validSlots.length === 0) {
//         setSlotModalVisible(false);

//         Alert.alert(
//           "No Available Slots",
//           result.message ||
//             `No common available slots were found for ${type.toLowerCase()}.`
//         );

//         return;
//       }

//       // Open modal only when slots are available.
//       setSlotModalVisible(true);
//     } catch (error) {
//       console.log("Available Slots Error:", error);

//       Alert.alert(
//         "Unable to Load Slots",
//         error.message || "Unable to load available slots."
//       );
//     }
//   };

//   // =========================================
//   // STEP 2:
//   // OPEN RESCHEDULE / PRESCHEDULE
//   //
//   // Both actions call the same GET endpoint
//   // but send different requestType values.
//   // =========================================
//   const handleScheduleProcess = async (requestId, type) => {
//     if (processingId !== null) return;

//     try {
//       setProcessingId(requestId);

//       const token = await getToken();
//       if (!token) return;

//       if (
//         type !== "Reschedule" &&
//         type !== "Preschedule"
//       ) {
//         Alert.alert("Error", "Invalid scheduling type.");
//         return;
//       }

//       setSelectedRequestId(requestId);
//       setActionType(type);
//       setAvailableSlots([]);

//       await loadAvailableSlots(requestId, type, token);
//     } catch (error) {
//       console.log("Schedule Process Error:", error);

//       Alert.alert("Error", error.message);
//     } finally {
//       setProcessingId(null);
//     }
//   };

//   // =========================================
//   // STEP 3:
//   // SUBMIT SELECTED SLOT
//   //
//   // Reschedule:
//   // POST /Tutor/create-reschedule
//   //
//   // Preschedule:
//   // POST /Tutor/create-preschedule
//   //
//   // Body:
//   // {
//   //   parentRequestId,
//   //   newClassDate,
//   //   day,
//   //   time
//   // }
//   // =========================================
//   const submitSelectedSlot = async (slot) => {
//     if (submittingSlot) return;

//     try {
//       if (!selectedRequestId) {
//         Alert.alert("Error", "Original request ID is missing.");
//         return;
//       }

//       if (
//         !slot ||
//         !slot.classDate ||
//         !slot.day ||
//         !slot.time
//       ) {
//         Alert.alert("Error", "Invalid slot selected.");
//         return;
//       }

//       const token = await getToken();
//       if (!token) return;

//       const endpoint =
//         actionType === "Reschedule"
//           ? "create-reschedule"
//           : actionType === "Preschedule"
//           ? "create-preschedule"
//           : null;

//       if (!endpoint) {
//         Alert.alert("Error", "Invalid scheduling action.");
//         return;
//       }

//       // Preserve exact date from backend.
//       const formattedDate = getBackendDate(slot.classDate);

//       if (!formattedDate) {
//         Alert.alert("Error", "Selected class date is invalid.");
//         return;
//       }

//       // Match RescheduleRequestDto property names.
//       const body = {
//         parentRequestId: Number(selectedRequestId),
//         newClassDate: formattedDate,
//         day: slot.day,
//         time: slot.time,
//       };

//       console.log("Submitting Schedule Request:", {
//         endpoint,
//         body,
//       });

//       setSubmittingSlot(true);

//       const response = await apiFetch(
//         `${BASE_URL}/Tutor/${endpoint}`,
//         {
//           method: "POST",
//           headers: {
//             "Content-Type": "application/json",
//             Authorization: `Bearer ${token}`,
//             Accept: "application/json",
//           },
//           body: JSON.stringify(body),
//         }
//       );

//       const result = await getResponseData(response);

//       console.log("Schedule Creation Response:", result);

//       if (response.ok) {
//         const successMessage =
//           result.message ||
//           `${actionType} request sent successfully.`;

//         // Close modal.
//         setSlotModalVisible(false);
//         setAvailableSlots([]);
//         setSelectedRequestId(null);
//         setActionType("");

//         Alert.alert("Success", successMessage, [
//           {
//             text: "OK",
//             onPress: () => fetchAllClasses(false),
//           },
//         ]);
//       } else {
//         Alert.alert(
//           "Request Failed",
//           result.message ||
//             `Failed to create ${actionType.toLowerCase()} request.`
//         );
//       }
//     } catch (error) {
//       console.log("Submit Selected Slot Error:", error);

//       Alert.alert(
//         "Network Error",
//         error.message || "Unable to submit your request."
//       );
//     } finally {
//       setSubmittingSlot(false);
//     }
//   };

//   // =========================================
//   // STEP 4:
//   // CONFIRM SELECTED SLOT
//   // =========================================
//   const confirmSelectedSlot = (slot) => {
//     if (submittingSlot) return;

//     const dateText = formatDate(slot.classDate);

//     Alert.alert(
//       `Confirm ${actionType}`,
//       `Are you sure you want to select this slot?\n\nDay: ${slot.day}\nDate: ${dateText}\nTime: ${slot.time}`,
//       [
//         {
//           text: "Cancel",
//           style: "cancel",
//         },
//         {
//           text: "Confirm",
//           onPress: () => submitSelectedSlot(slot),
//         },
//       ]
//     );
//   };

//   // =========================================
//   // CLOSE SLOT MODAL
//   // =========================================
//   const closeSlotModal = () => {
//     if (submittingSlot) return;

//     setSlotModalVisible(false);
//     setAvailableSlots([]);
//     setSelectedRequestId(null);
//     setActionType("");
//   };

//   // =========================================
//   // BADGE COLORS
//   // =========================================
//   const getBadgeStyle = (type) => {
//     switch (type?.toLowerCase()) {
//       case "reschedule":
//         return {
//           bg: "#FFF7ED",
//           border: "#FFEDD5",
//           text: "#C2410C",
//         };

//       case "preschedule":
//         return {
//           bg: "#F0FDF4",
//           border: "#DCFCE7",
//           text: "#15803D",
//         };

//       default:
//         return {
//           bg: "#EFF6FF",
//           border: "#DBEAFE",
//           text: "#1D4ED8",
//         };
//     }
//   };

//   // =========================================
//   // RENDER AVAILABLE SLOT
//   //
//   // Each actual calendar date is displayed
//   // separately, even when the weekday and
//   // time are identical.
//   // =========================================
//   const renderSlot = ({ item }) => (
//     <TouchableOpacity
//       style={styles.slotCard}
//       activeOpacity={0.7}
//       disabled={submittingSlot}
//       onPress={() => confirmSelectedSlot(item)}
//     >
//       <View style={styles.slotHeaderRow}>
//         <View style={styles.slotBadge}>
//           <Icon name="event" size={16} color={PRIMARY} />

//           <Text style={styles.slotDayText}>
//             {item.day}
//           </Text>
//         </View>

//         <View style={styles.selectSlotBadge}>
//           <Text style={styles.selectSlotText}>
//             Select
//           </Text>

//           <Icon name="chevron-right" size={17} color={PRIMARY} />
//         </View>
//       </View>

//       <View style={styles.slotDateRow}>
//         <Icon name="calendar-today" size={16} color="#64748B" />

//         <Text style={styles.slotDateText}>
//           {formatDate(item.classDate)}
//         </Text>
//       </View>

//       <View style={styles.slotTimeRow}>
//         <Icon name="schedule" size={17} color={PRIMARY} />

//         <Text style={styles.slotTimeText}>
//           {item.time}
//         </Text>
//       </View>
//     </TouchableOpacity>
//   );

//   // =========================================
//   // RENDER CLASS CARD
//   // =========================================
//   const renderItem = ({ item }) => {
//     const badge = getBadgeStyle(item.request_type);

//     const isItemProcessing =
//       Number(processingId) === Number(item.request_id);

//     const classStatus = getClassStatus(item);
//     const normalizedStatus = classStatus.toLowerCase();

//     const isCompleted =
//       normalizedStatus === "complete" ||
//       normalizedStatus === "completed";

//     const isCancelled = normalizedStatus === "cancelled";
//     const isAccepted = normalizedStatus === "accepted";

//     const canCancel = isAccepted;
//     const canReschedule = isAccepted;

//     return (
//       <View style={styles.card}>
//         {/* CARD HEADER */}
//         <View style={styles.cardHeader}>
//           <View style={styles.courseContainer}>
//             <Text style={styles.courseTitle} numberOfLines={2}>
//               {item.course_name || "General Subject"}
//             </Text>

//             <View style={styles.studentRow}>
//               <Icon
//                 name="person-outline"
//                 size={15}
//                 color="#64748B"
//               />

//               <Text style={styles.studentName}>
//                 {item.student_name || "Student"}
//               </Text>
//             </View>
//           </View>

//           <View
//             style={[
//               styles.typeBadge,
//               {
//                 backgroundColor: badge.bg,
//                 borderColor: badge.border,
//               },
//             ]}
//           >
//             <Text style={[styles.typeBadgeText, { color: badge.text }]}>
//               {item.request_type || "Normal"}
//             </Text>
//           </View>
//         </View>

//         <View style={styles.divider} />

//         {/* CLASS DETAILS */}
//         <View style={styles.metaGrid}>
//           <View style={styles.metaItem}>
//             <Icon name="event" size={16} color="#64748B" />

//             <Text style={styles.metaText}>
//               {formatDate(item.class_date)}
//             </Text>
//           </View>

//           <View style={styles.metaItem}>
//             <Icon
//               name="calendar-today"
//               size={16}
//               color="#64748B"
//             />

//             <Text style={styles.metaText}>
//               {item.day || "N/A"}
//             </Text>
//           </View>

//           <View style={styles.metaItemFull}>
//             <Icon name="access-time" size={16} color={PRIMARY} />

//             <Text style={styles.timeHighlightText}>
//               {item.time || "N/A"}
//             </Text>
//           </View>
//         </View>

//         {/* CLASS STATUS */}
//         <View style={styles.statusContainer}>
//           <Text style={styles.statusLabel}>
//             Class Status
//           </Text>

//           <View
//             style={[
//               styles.statusBadge,
//               {
//                 backgroundColor: isCompleted
//                   ? "#DCFCE7"
//                   : isCancelled
//                   ? "#FEE2E2"
//                   : "#DBEAFE",
//               },
//             ]}
//           >
//             <Icon
//               name={
//                 isCompleted
//                   ? "check-circle"
//                   : isCancelled
//                   ? "cancel"
//                   : "schedule"
//               }
//               size={14}
//               color={
//                 isCompleted
//                   ? "#15803D"
//                   : isCancelled
//                   ? "#DC2626"
//                   : "#1D4ED8"
//               }
//             />

//             <Text
//               style={[
//                 styles.statusText,
//                 {
//                   color: isCompleted
//                     ? "#15803D"
//                     : isCancelled
//                     ? "#DC2626"
//                     : "#1D4ED8",
//                 },
//               ]}
//             >
//               {classStatus}
//             </Text>
//           </View>
//         </View>

//         {/* ACTION BUTTONS */}
//         <View style={styles.actionContainer}>
//           {isItemProcessing ? (
//             <View style={styles.processingBox}>
//               <ActivityIndicator size="small" color={PRIMARY} />

//               <Text style={styles.processingText}>
//                 Loading available slots...
//               </Text>
//             </View>
//           ) : (
//             <>
//               {/* CANCEL CLASS */}
//               <View style={styles.primaryActionRow}>
//                 <TouchableOpacity
//                   style={[
//                     styles.cancelBtn,
//                     !canCancel && styles.disabledCancelBtn,
//                   ]}
//                   activeOpacity={0.8}
//                   disabled={!canCancel || processingId !== null}
//                   onPress={() => cancelClass(item.request_id)}
//                 >
//                   <Icon
//                     name="close"
//                     size={16}
//                     color={canCancel ? "#EF4444" : "#94A3B8"}
//                   />

//                   <Text
//                     style={[
//                       styles.cancelText,
//                       !canCancel && { color: "#94A3B8" },
//                     ]}
//                   >
//                     Cancel
//                   </Text>
//                 </TouchableOpacity>
//               </View>

//               {/* RESCHEDULE AND PRESCHEDULE */}
//               <View style={styles.secondaryActionRow}>
//                 <TouchableOpacity
//                   style={[
//                     styles.secondaryBtn,
//                     !canReschedule && styles.disabledSecondaryBtn,
//                   ]}
//                   disabled={!canReschedule || processingId !== null}
//                   activeOpacity={0.7}
//                   onPress={() =>
//                     handleScheduleProcess(
//                       item.request_id,
//                       "Reschedule"
//                     )
//                   }
//                 >
//                   <Icon
//                     name="update"
//                     size={15}
//                     color={canReschedule ? PRIMARY : "#94A3B8"}
//                   />

//                   <Text
//                     style={[
//                       styles.secondaryText,
//                       !canReschedule && { color: "#94A3B8" },
//                     ]}
//                   >
//                     Reschedule
//                   </Text>
//                 </TouchableOpacity>

//                 <TouchableOpacity
//                   style={[
//                     styles.secondaryBtn,
//                     !canReschedule && styles.disabledSecondaryBtn,
//                   ]}
//                   disabled={!canReschedule || processingId !== null}
//                   activeOpacity={0.7}
//                   onPress={() =>
//                     handleScheduleProcess(
//                       item.request_id,
//                       "Preschedule"
//                     )
//                   }
//                 >
//                   <Icon
//                     name="fast-forward"
//                     size={15}
//                     color={canReschedule ? PRIMARY : "#94A3B8"}
//                   />

//                   <Text
//                     style={[
//                       styles.secondaryText,
//                       !canReschedule && { color: "#94A3B8" },
//                     ]}
//                   >
//                     Preschedule
//                   </Text>
//                 </TouchableOpacity>
//               </View>
//             </>
//           )}
//         </View>
//       </View>
//     );
//   };

//   // =========================================
//   // MAIN UI
//   // =========================================
//   return (
//     <SafeAreaView style={styles.container}>
//       <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

//       {/* HEADER */}
//       <View style={styles.header}>
//         <TouchableOpacity
//           style={styles.iconBtn}
//           onPress={() => navigation.goBack()}
//         >
//           <Icon name="arrow-back-ios" size={20} color="#0F172A" />
//         </TouchableOpacity>

//         <View style={styles.headerCenter}>
//           <Image
//             source={require("../../../assets/images/logo.png")}
//             style={styles.logoImage}
//           />

//           <Text style={styles.headerTitle}>
//             House of Tutor
//           </Text>
//         </View>

//         <TouchableOpacity
//           style={styles.iconBtn}
//           onPress={() => fetchAllClasses()}
//         >
//           <Icon name="refresh" size={22} color="#0F172A" />
//         </TouchableOpacity>
//       </View>

//       {/* CLASSES */}
//       {loading ? (
//         <View style={styles.centerContainer}>
//           <ActivityIndicator size="large" color={PRIMARY} />

//           <Text style={styles.loadingText}>
//             Fetching your schedule...
//           </Text>
//         </View>
//       ) : (
//         <FlatList
//           data={classData}
//           keyExtractor={(item, index) =>
//             item.request_id?.toString() || index.toString()
//           }
//           renderItem={renderItem}
//           contentContainerStyle={styles.listPadding}
//           showsVerticalScrollIndicator={false}
//           refreshing={loading}
//           onRefresh={() => fetchAllClasses()}
//           ListEmptyComponent={
//             <View style={styles.emptyContainer}>
//               <View style={styles.emptyIconBg}>
//                 <Icon name="event-busy" size={36} color="#94A3B8" />
//               </View>

//               <Text style={styles.emptyTitle}>
//                 No Classes Scheduled
//               </Text>

//               <Text style={styles.emptyText}>
//                 You currently have no active or requested classes on
//                 your schedule.
//               </Text>
//             </View>
//           }
//         />
//       )}

//       {/* =====================================
//           AVAILABLE SLOTS MODAL
//       ====================================== */}
//       <Modal
//         visible={slotModalVisible}
//         transparent
//         animationType="slide"
//         onRequestClose={closeSlotModal}
//       >
//         <View style={styles.modalOverlay}>
//           <View style={styles.modalSheet}>
//             <View style={styles.modalHandle} />

//             <View style={styles.modalHeaderRow}>
//               <View style={{ flex: 1 }}>
//                 <Text style={styles.modalTitle}>
//                   Select Available Slot
//                 </Text>

//                 <Text style={styles.modalSubtitle}>
//                   {actionType === "Reschedule"
//                     ? "Choose a new date and time after your original class date."
//                     : "Choose an earlier date and time before your original class date."}
//                 </Text>
//               </View>

//               <View
//                 style={[
//                   styles.modalTypeBadge,
//                   actionType === "Reschedule"
//                     ? styles.rescheduleModalBadge
//                     : styles.prescheduleModalBadge,
//                 ]}
//               >
//                 <Text
//                   style={[
//                     styles.modalTypeText,
//                     {
//                       color:
//                         actionType === "Reschedule"
//                           ? "#C2410C"
//                           : "#15803D",
//                     },
//                   ]}
//                 >
//                   {actionType}
//                 </Text>
//               </View>
//             </View>

//             <View style={styles.availableCountBox}>
//               <Icon name="event-available" size={17} color={PRIMARY} />

//               <Text style={styles.availableCountText}>
//                 {availableSlots.length} available slot
//                 {availableSlots.length !== 1 ? "s" : ""}
//               </Text>
//             </View>

//             {/* AVAILABLE DATES AND TIMES */}
//             <FlatList
//               data={availableSlots}
//               keyExtractor={(item, index) =>
//                 `${item.classDate}-${item.day}-${item.time}-${index}`
//               }
//               renderItem={renderSlot}
//               contentContainerStyle={{ paddingVertical: 12 }}
//               showsVerticalScrollIndicator={true}
//               ListEmptyComponent={
//                 <View style={styles.emptyContainerModal}>
//                   <Icon
//                     name="event-busy"
//                     size={36}
//                     color="#94A3B8"
//                   />

//                   <Text style={styles.emptyText}>
//                     No alternative slots available.
//                   </Text>
//                 </View>
//               }
//             />

//             {submittingSlot && (
//               <View style={styles.submittingBox}>
//                 <ActivityIndicator size="small" color={PRIMARY} />

//                 <Text style={styles.processingText}>
//                   Submitting your request...
//                 </Text>
//               </View>
//             )}

//             {/* CLOSE MODAL */}
//             <TouchableOpacity
//               style={styles.closeBtn}
//               activeOpacity={0.8}
//               disabled={submittingSlot}
//               onPress={closeSlotModal}
//             >
//               <Text style={styles.closeBtnText}>
//                 Close Modal
//               </Text>
//             </TouchableOpacity>
//           </View>
//         </View>
//       </Modal>
//     </SafeAreaView>
//   );
// };

// export default TutorAllClasses;

// // =========================================
// // STYLES
// // =========================================
// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     backgroundColor: "#F8FAFC",
//   },

//   header: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     paddingHorizontal: 16,
//     paddingVertical: 12,
//     backgroundColor: "#FFFFFF",
//     borderBottomWidth: 1,
//     borderBottomColor: "#E2E8F0",
//     elevation: 2,
//   },

//   iconBtn: {
//     padding: 7,
//     borderRadius: 8,
//     backgroundColor: "#F1F5F9",
//   },

//   headerCenter: {
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   logoImage: {
//     width: 24,
//     height: 24,
//     resizeMode: "contain",
//     marginRight: 8,
//   },

//   headerTitle: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: colors.primary || "#1E8E7E",
//   },

//   listPadding: {
//     padding: 16,
//     paddingBottom: 40,
//   },

//   centerContainer: {
//     flex: 1,
//     justifyContent: "center",
//     alignItems: "center",
//     padding: 24,
//   },

//   loadingText: {
//     marginTop: 12,
//     fontSize: 14,
//     color: "#64748B",
//     fontWeight: "500",
//   },

//   card: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 16,
//     padding: 16,
//     marginBottom: 16,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     elevation: 3,
//   },

//   cardHeader: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "flex-start",
//   },

//   courseContainer: {
//     flex: 1,
//     marginRight: 8,
//   },

//   courseTitle: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: "#0F172A",
//     marginBottom: 4,
//   },

//   studentRow: {
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   studentName: {
//     fontSize: 13,
//     color: "#64748B",
//     fontWeight: "500",
//     marginLeft: 4,
//   },

//   typeBadge: {
//     paddingHorizontal: 10,
//     paddingVertical: 4,
//     borderRadius: 20,
//     borderWidth: 1,
//   },

//   typeBadgeText: {
//     fontSize: 11,
//     fontWeight: "700",
//     textTransform: "uppercase",
//   },

//   divider: {
//     height: 1,
//     backgroundColor: "#F1F5F9",
//     marginVertical: 12,
//   },

//   metaGrid: {
//     flexDirection: "row",
//     flexWrap: "wrap",
//     gap: 10,
//     marginBottom: 12,
//   },

//   metaItem: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#F8FAFC",
//     paddingHorizontal: 10,
//     paddingVertical: 7,
//     borderRadius: 8,
//     borderWidth: 1,
//     borderColor: "#F1F5F9",
//   },

//   metaItemFull: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#EFF6FF",
//     paddingHorizontal: 10,
//     paddingVertical: 7,
//     borderRadius: 8,
//     borderWidth: 1,
//     borderColor: "#DBEAFE",
//   },

//   metaText: {
//     fontSize: 12,
//     color: "#475569",
//     marginLeft: 6,
//     fontWeight: "500",
//   },

//   timeHighlightText: {
//     fontSize: 12,
//     color: colors.primary || "#1E8E7E",
//     marginLeft: 6,
//     fontWeight: "700",
//   },

//   statusContainer: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     marginBottom: 14,
//     paddingVertical: 9,
//     paddingHorizontal: 10,
//     backgroundColor: "#F8FAFC",
//     borderRadius: 8,
//   },

//   statusLabel: {
//     fontSize: 12,
//     color: "#64748B",
//     fontWeight: "600",
//   },

//   statusBadge: {
//     flexDirection: "row",
//     alignItems: "center",
//     paddingHorizontal: 9,
//     paddingVertical: 5,
//     borderRadius: 20,
//     gap: 5,
//   },

//   statusText: {
//     fontSize: 11,
//     fontWeight: "700",
//     textTransform: "capitalize",
//   },

//   actionContainer: {
//     marginTop: 4,
//   },

//   primaryActionRow: {
//     flexDirection: "row",
//     marginBottom: 8,
//   },

//   secondaryActionRow: {
//     flexDirection: "row",
//     gap: 8,
//   },

//   cancelBtn: {
//     flex: 1,
//     flexDirection: "row",
//     backgroundColor: "#FEF2F2",
//     borderWidth: 1,
//     borderColor: "#FCA5A5",
//     paddingVertical: 11,
//     borderRadius: 10,
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   disabledCancelBtn: {
//     backgroundColor: "#F1F5F9",
//     borderColor: "#E2E8F0",
//   },

//   cancelText: {
//     color: "#EF4444",
//     fontSize: 13,
//     fontWeight: "600",
//   },

//   secondaryBtn: {
//     flex: 1,
//     flexDirection: "row",
//     borderWidth: 1,
//     borderColor: colors.primary || "#1E8E7E",
//     backgroundColor: "#FFFFFF",
//     paddingVertical: 9,
//     borderRadius: 8,
//     justifyContent: "center",
//     alignItems: "center",
//     gap: 4,
//   },

//   secondaryText: {
//     color: colors.primary || "#1E8E7E",
//     fontSize: 12,
//     fontWeight: "600",
//   },

//   disabledSecondaryBtn: {
//     borderColor: "#CBD5E1",
//     backgroundColor: "#F8FAFC",
//   },

//   processingBox: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     paddingVertical: 12,
//     backgroundColor: "#F1F5F9",
//     borderRadius: 8,
//   },

//   processingText: {
//     marginLeft: 8,
//     fontSize: 12,
//     color: "#64748B",
//     fontWeight: "500",
//   },

//   emptyContainer: {
//     alignItems: "center",
//     justifyContent: "center",
//     paddingVertical: 60,
//     paddingHorizontal: 24,
//   },

//   emptyIconBg: {
//     width: 64,
//     height: 64,
//     borderRadius: 32,
//     backgroundColor: "#F1F5F9",
//     justifyContent: "center",
//     alignItems: "center",
//     marginBottom: 12,
//   },

//   emptyTitle: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: "#0F172A",
//     marginBottom: 4,
//   },

//   emptyText: {
//     textAlign: "center",
//     fontSize: 13,
//     color: "#64748B",
//     lineHeight: 18,
//     marginTop: 8,
//   },

//   emptyContainerModal: {
//     paddingVertical: 30,
//     alignItems: "center",
//   },

//   modalOverlay: {
//     flex: 1,
//     justifyContent: "flex-end",
//     backgroundColor: "rgba(15, 23, 42, 0.5)",
//   },

//   modalSheet: {
//     backgroundColor: "#FFFFFF",
//     borderTopLeftRadius: 24,
//     borderTopRightRadius: 24,
//     padding: 20,
//     paddingTop: 12,
//     height: "80%",
//   },

//   modalHandle: {
//     width: 36,
//     height: 4,
//     backgroundColor: "#CBD5E1",
//     borderRadius: 2,
//     alignSelf: "center",
//     marginBottom: 16,
//   },

//   modalHeaderRow: {
//     flexDirection: "row",
//     alignItems: "flex-start",
//     justifyContent: "space-between",
//   },

//   modalTitle: {
//     fontSize: 18,
//     fontWeight: "700",
//     color: "#0F172A",
//     marginBottom: 4,
//   },

//   modalSubtitle: {
//     fontSize: 13,
//     color: "#64748B",
//     lineHeight: 19,
//     marginBottom: 12,
//     paddingRight: 8,
//   },

//   modalTypeBadge: {
//     paddingHorizontal: 9,
//     paddingVertical: 6,
//     borderRadius: 8,
//     borderWidth: 1,
//     marginLeft: 5,
//   },

//   rescheduleModalBadge: {
//     backgroundColor: "#FFF7ED",
//     borderColor: "#FFEDD5",
//   },

//   prescheduleModalBadge: {
//     backgroundColor: "#F0FDF4",
//     borderColor: "#DCFCE7",
//   },

//   modalTypeText: {
//     fontSize: 10,
//     fontWeight: "700",
//   },

//   availableCountBox: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#F0FDFA",
//     paddingHorizontal: 12,
//     paddingVertical: 10,
//     borderRadius: 9,
//     marginBottom: 5,
//     gap: 7,
//   },

//   availableCountText: {
//     fontSize: 12,
//     color: colors.primary || "#1E8E7E",
//     fontWeight: "700",
//   },

//   slotCard: {
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     backgroundColor: "#F8FAFC",
//     borderRadius: 12,
//     padding: 14,
//     marginBottom: 10,
//   },

//   slotHeaderRow: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//     marginBottom: 10,
//   },

//   slotBadge: {
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   slotDayText: {
//     fontSize: 14,
//     fontWeight: "700",
//     color: colors.primary || "#1E8E7E",
//     marginLeft: 6,
//   },

//   selectSlotBadge: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#F0FDFA",
//     borderRadius: 7,
//     paddingHorizontal: 8,
//     paddingVertical: 4,
//   },

//   selectSlotText: {
//     fontSize: 11,
//     fontWeight: "700",
//     color: colors.primary || "#1E8E7E",
//   },

//   slotDateRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginBottom: 8,
//   },

//   slotDateText: {
//     fontSize: 13,
//     color: "#475569",
//     fontWeight: "600",
//     marginLeft: 7,
//   },

//   slotTimeRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     gap: 7,
//   },

//   slotTimeText: {
//     fontSize: 13,
//     color: "#334155",
//     fontWeight: "700",
//   },

//   submittingBox: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     paddingVertical: 10,
//   },

//   closeBtn: {
//     backgroundColor: "#F1F5F9",
//     paddingVertical: 14,
//     alignItems: "center",
//     borderRadius: 12,
//     marginTop: 8,
//   },

//   closeBtnText: {
//     color: "#334155",
//     fontWeight: "600",
//     fontSize: 14,
//   },
// });

















































// // import React, { useEffect, useState, useCallback } from "react";
// // import {
// //   View,
// //   Text,
// //   StyleSheet,
// //   SafeAreaView,
// //   FlatList,
// //   TouchableOpacity,
// //   Image,
// //   ActivityIndicator,
// //   Alert,
// //   Modal,
// //   StatusBar,
// // } from "react-native";

// // import Icon from "react-native-vector-icons/MaterialIcons";
// // import AsyncStorage from "@react-native-async-storage/async-storage";

// // import colors from "../utils/colors";
// // import { BASE_URL } from "../../config/api";

// // const TutorAllClasses = ({ navigation }) => {
// //   const [classData, setClassData] = useState([]);
// //   const [loading, setLoading] = useState(true);
// //   const [processingId, setProcessingId] = useState(null);

// //   // Manual slot modal states
// //   const [slotModalVisible, setSlotModalVisible] = useState(false);
// //   const [availableSlots, setAvailableSlots] = useState([]);
// //   const [selectedRequestId, setSelectedRequestId] = useState(null);
// //   const [actionType, setActionType] = useState("");
// //   const [submittingSlot, setSubmittingSlot] = useState(false);

// //   const PRIMARY = colors.primary || "#1E8E7E";

// //   // =========================================
// //   // SAFE JSON RESPONSE
// //   // =========================================
// //   const getResponseData = async (response) => {
// //     const text = await response.text();

// //     if (!text) return {};

// //     try {
// //       return JSON.parse(text);
// //     } catch {
// //       return { message: text || "Invalid server response." };
// //     }
// //   };

// //   // =========================================
// //   // GET AUTH TOKEN
// //   // =========================================
// //   const getToken = async () => {
// //     const token = await AsyncStorage.getItem("token");

// //     if (!token) {
// //       Alert.alert(
// //         "Authentication Error",
// //         "Your session has expired. Please log in again."
// //       );
// //       return null;
// //     }

// //     return token;
// //   };

// //   // =========================================
// //   // FETCH ALL CLASSES
// //   // =========================================
// //   const fetchAllClasses = useCallback(async (showLoader = true) => {
// //     try {
// //       if (showLoader) setLoading(true);

// //       const token = await getToken();
// //       if (!token) return;

// //       const response = await fetch(`${BASE_URL}/Tutor/all-classes`, {
// //         method: "GET",
// //         headers: {
// //           Authorization: `Bearer ${token}`,
// //           Accept: "application/json",
// //         },
// //       });

// //       const result = await getResponseData(response);

// //       if (response.ok && result.success) {
// //         setClassData(Array.isArray(result.data) ? result.data : []);
// //       } else {
// //         setClassData([]);

// //         Alert.alert(
// //           "Error",
// //           result.message || "Failed to load scheduled classes."
// //         );
// //       }
// //     } catch (error) {
// //       console.log("Fetch Classes Error:", error);

// //       Alert.alert(
// //         "Network Error",
// //         error.message || "Unable to connect to server."
// //       );
// //     } finally {
// //       setLoading(false);
// //     }
// //   }, []);

// //   useEffect(() => {
// //     fetchAllClasses();
// //   }, [fetchAllClasses]);

// //   // =========================================
// //   // GET CLASS STATUS
// //   // =========================================
// //   const getClassStatus = (item) => {
// //     return (
// //       item.class_status ||
// //       item.status ||
// //       item.request_status ||
// //       "Accepted"
// //     );
// //   };

// //   // =========================================
// //   // FORMAT DATE FOR DISPLAY
// //   // =========================================
// //   const formatDate = (dateValue) => {
// //     if (!dateValue) return "N/A";

// //     const dateString = String(dateValue).substring(0, 10);
// //     const parts = dateString.split("-");

// //     if (parts.length !== 3) return dateString;

// //     const date = new Date(
// //       Number(parts[0]),
// //       Number(parts[1]) - 1,
// //       Number(parts[2])
// //     );

// //     if (isNaN(date.getTime())) return dateString;

// //     return date.toLocaleDateString("en-GB", {
// //       day: "2-digit",
// //       month: "short",
// //       year: "numeric",
// //     });
// //   };

// //   // =========================================
// //   // FORMAT DATE FOR BACKEND
// //   // No UTC conversion.
// //   // Backend DTO expects DateTime.
// //   // =========================================
// //   const getBackendDate = (dateValue) => {
// //     if (!dateValue) return null;

// //     const dateString = String(dateValue).substring(0, 10);

// //     const parts = dateString.split("-");

// //     if (parts.length !== 3) return null;

// //     const year = Number(parts[0]);
// //     const month = Number(parts[1]);
// //     const day = Number(parts[2]);

// //     if (
// //       !year ||
// //       month < 1 ||
// //       month > 12 ||
// //       day < 1 ||
// //       day > 31
// //     ) {
// //       return null;
// //     }

// //     return `${dateString}T00:00:00`;
// //   };

// //   // =========================================
// //   // CANCEL CLASS
// //   // =========================================
// //   const cancelClass = async (requestId) => {
// //     Alert.alert(
// //       "Cancel Session",
// //       "Are you sure you want to cancel this class session?",
// //       [
// //         {
// //           text: "Keep Session",
// //           style: "cancel",
// //         },
// //         {
// //           text: "Yes, Cancel",
// //           style: "destructive",
// //           onPress: async () => {
// //             try {
// //               setProcessingId(requestId);

// //               const token = await getToken();
// //               if (!token) return;

// //               const response = await fetch(
// //                 `${BASE_URL}/Tutor/cancel-class/${requestId}`,
// //                 {
// //                   method: "PUT",
// //                   headers: {
// //                     Authorization: `Bearer ${token}`,
// //                     Accept: "application/json",
// //                   },
// //                 }
// //               );

// //               const result = await getResponseData(response);

// //               if (response.ok && result.success) {
// //                 Alert.alert(
// //                   "Cancelled",
// //                   result.message || "Class has been cancelled."
// //                 );

// //                 await fetchAllClasses(false);
// //               } else {
// //                 Alert.alert(
// //                   "Error",
// //                   result.message || "Failed to cancel class."
// //                 );
// //               }
// //             } catch (error) {
// //               console.log("Cancel Class Error:", error);
// //               Alert.alert("Error", error.message);
// //             } finally {
// //               setProcessingId(null);
// //             }
// //           },
// //         },
// //       ]
// //     );
// //   };

// //   // =========================================
// //   // STEP 1:
// //   // GET AVAILABLE SLOTS
// //   //
// //   // UPDATED BACKEND:
// //   // GET /Tutor/available-slots/{requestId}/{requestType}
// //   //
// //   // requestType:
// //   // Reschedule OR Preschedule
// //   //
// //   // Backend response:
// //   // {
// //   //   requestId: 123,
// //   //   requestType: "Reschedule",
// //   //   originalClassDate: "2026-12-21",
// //   //   originalDay: "Monday",
// //   //   totalAvailableSlots: 4,
// //   //   availableSlots: [
// //   //     {
// //   //       day: "Monday",
// //   //       time: "2:00-3:00 pm",
// //   //       classDate: "2026-12-28T00:00:00"
// //   //     }
// //   //   ]
// //   // }
// //   // =========================================
// //   const loadAvailableSlots = async (requestId, type, token) => {
// //     try {
// //       // Important: Send requestType in URL.
// //       const endpoint =
// //         `${BASE_URL}/Tutor/available-slots/` +
// //         `${requestId}/${encodeURIComponent(type)}`;

// //       console.log("GET Available Slots:", endpoint);

// //       const response = await fetch(endpoint, {
// //         method: "GET",
// //         headers: {
// //           Authorization: `Bearer ${token}`,
// //           Accept: "application/json",
// //         },
// //       });

// //       const result = await getResponseData(response);

// //       console.log("Available Slots Response:", result);

// //       if (!response.ok) {
// //         throw new Error(
// //           result.message ||
// //           (typeof result === "string"
// //             ? result
// //             : "Failed to fetch available slots.")
// //         );
// //       }

// //       // IMPORTANT:
// //       // Updated backend returns an object containing
// //       // availableSlots, NOT a direct array or result.data.

// //       const slots = Array.isArray(result.availableSlots)
// //         ? result.availableSlots
// //         : [];

// //       // Validate slots.
// //       const validSlots = slots.filter((slot) => {
// //         return (
// //           slot &&
// //           slot.day &&
// //           slot.time &&
// //           slot.classDate
// //         );
// //       });

// //       // Sort by actual calendar date and time.
// //       validSlots.sort((a, b) => {
// //         const dateA = String(a.classDate).substring(0, 10);
// //         const dateB = String(b.classDate).substring(0, 10);

// //         if (dateA !== dateB) {
// //           return dateA.localeCompare(dateB);
// //         }

// //         return String(a.time).localeCompare(String(b.time));
// //       });

// //       setAvailableSlots(validSlots);

// //       if (validSlots.length === 0) {
// //         setSlotModalVisible(false);

// //         Alert.alert(
// //           "No Available Slots",
// //           result.message ||
// //             `No common available slots were found for ${type.toLowerCase()}.`
// //         );

// //         return;
// //       }

// //       // Open modal only when slots are available.
// //       setSlotModalVisible(true);
// //     } catch (error) {
// //       console.log("Available Slots Error:", error);

// //       Alert.alert(
// //         "Unable to Load Slots",
// //         error.message || "Unable to load available slots."
// //       );
// //     }
// //   };

// //   // =========================================
// //   // STEP 2:
// //   // OPEN RESCHEDULE / PRESCHEDULE
// //   //
// //   // Both actions call the same GET endpoint
// //   // but send different requestType values.
// //   // =========================================
// //   const handleScheduleProcess = async (requestId, type) => {
// //     if (processingId !== null) return;

// //     try {
// //       setProcessingId(requestId);

// //       const token = await getToken();
// //       if (!token) return;

// //       if (
// //         type !== "Reschedule" &&
// //         type !== "Preschedule"
// //       ) {
// //         Alert.alert("Error", "Invalid scheduling type.");
// //         return;
// //       }

// //       setSelectedRequestId(requestId);
// //       setActionType(type);
// //       setAvailableSlots([]);

// //       await loadAvailableSlots(requestId, type, token);
// //     } catch (error) {
// //       console.log("Schedule Process Error:", error);

// //       Alert.alert("Error", error.message);
// //     } finally {
// //       setProcessingId(null);
// //     }
// //   };

// //   // =========================================
// //   // STEP 3:
// //   // SUBMIT SELECTED SLOT
// //   //
// //   // Reschedule:
// //   // POST /Tutor/create-reschedule
// //   //
// //   // Preschedule:
// //   // POST /Tutor/create-preschedule
// //   //
// //   // Body:
// //   // {
// //   //   parentRequestId,
// //   //   newClassDate,
// //   //   day,
// //   //   time
// //   // }
// //   // =========================================
// //   const submitSelectedSlot = async (slot) => {
// //     if (submittingSlot) return;

// //     try {
// //       if (!selectedRequestId) {
// //         Alert.alert("Error", "Original request ID is missing.");
// //         return;
// //       }

// //       if (
// //         !slot ||
// //         !slot.classDate ||
// //         !slot.day ||
// //         !slot.time
// //       ) {
// //         Alert.alert("Error", "Invalid slot selected.");
// //         return;
// //       }

// //       const token = await getToken();
// //       if (!token) return;

// //       const endpoint =
// //         actionType === "Reschedule"
// //           ? "create-reschedule"
// //           : actionType === "Preschedule"
// //           ? "create-preschedule"
// //           : null;

// //       if (!endpoint) {
// //         Alert.alert("Error", "Invalid scheduling action.");
// //         return;
// //       }

// //       // Preserve exact date from backend.
// //       const formattedDate = getBackendDate(slot.classDate);

// //       if (!formattedDate) {
// //         Alert.alert("Error", "Selected class date is invalid.");
// //         return;
// //       }

// //       // Match RescheduleRequestDto property names.
// //       const body = {
// //         parentRequestId: Number(selectedRequestId),
// //         newClassDate: formattedDate,
// //         day: slot.day,
// //         time: slot.time,
// //       };

// //       console.log("Submitting Schedule Request:", {
// //         endpoint,
// //         body,
// //       });

// //       setSubmittingSlot(true);

// //       const response = await fetch(
// //         `${BASE_URL}/Tutor/${endpoint}`,
// //         {
// //           method: "POST",
// //           headers: {
// //             "Content-Type": "application/json",
// //             Authorization: `Bearer ${token}`,
// //             Accept: "application/json",
// //           },
// //           body: JSON.stringify(body),
// //         }
// //       );

// //       const result = await getResponseData(response);

// //       console.log("Schedule Creation Response:", result);

// //       if (response.ok) {
// //         const successMessage =
// //           result.message ||
// //           `${actionType} request sent successfully.`;

// //         // Close modal.
// //         setSlotModalVisible(false);
// //         setAvailableSlots([]);
// //         setSelectedRequestId(null);
// //         setActionType("");

// //         Alert.alert("Success", successMessage, [
// //           {
// //             text: "OK",
// //             onPress: () => fetchAllClasses(false),
// //           },
// //         ]);
// //       } else {
// //         Alert.alert(
// //           "Request Failed",
// //           result.message ||
// //             `Failed to create ${actionType.toLowerCase()} request.`
// //         );
// //       }
// //     } catch (error) {
// //       console.log("Submit Selected Slot Error:", error);

// //       Alert.alert(
// //         "Network Error",
// //         error.message || "Unable to submit your request."
// //       );
// //     } finally {
// //       setSubmittingSlot(false);
// //     }
// //   };

// //   // =========================================
// //   // STEP 4:
// //   // CONFIRM SELECTED SLOT
// //   // =========================================
// //   const confirmSelectedSlot = (slot) => {
// //     if (submittingSlot) return;

// //     const dateText = formatDate(slot.classDate);

// //     Alert.alert(
// //       `Confirm ${actionType}`,
// //       `Are you sure you want to select this slot?\n\nDay: ${slot.day}\nDate: ${dateText}\nTime: ${slot.time}`,
// //       [
// //         {
// //           text: "Cancel",
// //           style: "cancel",
// //         },
// //         {
// //           text: "Confirm",
// //           onPress: () => submitSelectedSlot(slot),
// //         },
// //       ]
// //     );
// //   };

// //   // =========================================
// //   // CLOSE SLOT MODAL
// //   // =========================================
// //   const closeSlotModal = () => {
// //     if (submittingSlot) return;

// //     setSlotModalVisible(false);
// //     setAvailableSlots([]);
// //     setSelectedRequestId(null);
// //     setActionType("");
// //   };

// //   // =========================================
// //   // BADGE COLORS
// //   // =========================================
// //   const getBadgeStyle = (type) => {
// //     switch (type?.toLowerCase()) {
// //       case "reschedule":
// //         return {
// //           bg: "#FFF7ED",
// //           border: "#FFEDD5",
// //           text: "#C2410C",
// //         };

// //       case "preschedule":
// //         return {
// //           bg: "#F0FDF4",
// //           border: "#DCFCE7",
// //           text: "#15803D",
// //         };

// //       default:
// //         return {
// //           bg: "#EFF6FF",
// //           border: "#DBEAFE",
// //           text: "#1D4ED8",
// //         };
// //     }
// //   };

// //   // =========================================
// //   // RENDER AVAILABLE SLOT
// //   //
// //   // Each actual calendar date is displayed
// //   // separately, even when the weekday and
// //   // time are identical.
// //   // =========================================
// //   const renderSlot = ({ item }) => (
// //     <TouchableOpacity
// //       style={styles.slotCard}
// //       activeOpacity={0.7}
// //       disabled={submittingSlot}
// //       onPress={() => confirmSelectedSlot(item)}
// //     >
// //       <View style={styles.slotHeaderRow}>
// //         <View style={styles.slotBadge}>
// //           <Icon name="event" size={16} color={PRIMARY} />

// //           <Text style={styles.slotDayText}>
// //             {item.day}
// //           </Text>
// //         </View>

// //         <View style={styles.selectSlotBadge}>
// //           <Text style={styles.selectSlotText}>
// //             Select
// //           </Text>

// //           <Icon name="chevron-right" size={17} color={PRIMARY} />
// //         </View>
// //       </View>

// //       <View style={styles.slotDateRow}>
// //         <Icon name="calendar-today" size={16} color="#64748B" />

// //         <Text style={styles.slotDateText}>
// //           {formatDate(item.classDate)}
// //         </Text>
// //       </View>

// //       <View style={styles.slotTimeRow}>
// //         <Icon name="schedule" size={17} color={PRIMARY} />

// //         <Text style={styles.slotTimeText}>
// //           {item.time}
// //         </Text>
// //       </View>
// //     </TouchableOpacity>
// //   );

// //   // =========================================
// //   // RENDER CLASS CARD
// //   // =========================================
// //   const renderItem = ({ item }) => {
// //     const badge = getBadgeStyle(item.request_type);

// //     const isItemProcessing =
// //       Number(processingId) === Number(item.request_id);

// //     const classStatus = getClassStatus(item);
// //     const normalizedStatus = classStatus.toLowerCase();

// //     const isCompleted =
// //       normalizedStatus === "complete" ||
// //       normalizedStatus === "completed";

// //     const isCancelled = normalizedStatus === "cancelled";
// //     const isAccepted = normalizedStatus === "accepted";

// //     const canCancel = isAccepted;
// //     const canReschedule = isAccepted;

// //     return (
// //       <View style={styles.card}>
// //         {/* CARD HEADER */}
// //         <View style={styles.cardHeader}>
// //           <View style={styles.courseContainer}>
// //             <Text style={styles.courseTitle} numberOfLines={2}>
// //               {item.course_name || "General Subject"}
// //             </Text>

// //             <View style={styles.studentRow}>
// //               <Icon
// //                 name="person-outline"
// //                 size={15}
// //                 color="#64748B"
// //               />

// //               <Text style={styles.studentName}>
// //                 {item.student_name || "Student"}
// //               </Text>
// //             </View>
// //           </View>

// //           <View
// //             style={[
// //               styles.typeBadge,
// //               {
// //                 backgroundColor: badge.bg,
// //                 borderColor: badge.border,
// //               },
// //             ]}
// //           >
// //             <Text style={[styles.typeBadgeText, { color: badge.text }]}>
// //               {item.request_type || "Normal"}
// //             </Text>
// //           </View>
// //         </View>

// //         <View style={styles.divider} />

// //         {/* CLASS DETAILS */}
// //         <View style={styles.metaGrid}>
// //           <View style={styles.metaItem}>
// //             <Icon name="event" size={16} color="#64748B" />

// //             <Text style={styles.metaText}>
// //               {formatDate(item.class_date)}
// //             </Text>
// //           </View>

// //           <View style={styles.metaItem}>
// //             <Icon
// //               name="calendar-today"
// //               size={16}
// //               color="#64748B"
// //             />

// //             <Text style={styles.metaText}>
// //               {item.day || "N/A"}
// //             </Text>
// //           </View>

// //           <View style={styles.metaItemFull}>
// //             <Icon name="access-time" size={16} color={PRIMARY} />

// //             <Text style={styles.timeHighlightText}>
// //               {item.time || "N/A"}
// //             </Text>
// //           </View>
// //         </View>

// //         {/* CLASS STATUS */}
// //         <View style={styles.statusContainer}>
// //           <Text style={styles.statusLabel}>
// //             Class Status
// //           </Text>

// //           <View
// //             style={[
// //               styles.statusBadge,
// //               {
// //                 backgroundColor: isCompleted
// //                   ? "#DCFCE7"
// //                   : isCancelled
// //                   ? "#FEE2E2"
// //                   : "#DBEAFE",
// //               },
// //             ]}
// //           >
// //             <Icon
// //               name={
// //                 isCompleted
// //                   ? "check-circle"
// //                   : isCancelled
// //                   ? "cancel"
// //                   : "schedule"
// //               }
// //               size={14}
// //               color={
// //                 isCompleted
// //                   ? "#15803D"
// //                   : isCancelled
// //                   ? "#DC2626"
// //                   : "#1D4ED8"
// //               }
// //             />

// //             <Text
// //               style={[
// //                 styles.statusText,
// //                 {
// //                   color: isCompleted
// //                     ? "#15803D"
// //                     : isCancelled
// //                     ? "#DC2626"
// //                     : "#1D4ED8",
// //                 },
// //               ]}
// //             >
// //               {classStatus}
// //             </Text>
// //           </View>
// //         </View>

// //         {/* ACTION BUTTONS */}
// //         <View style={styles.actionContainer}>
// //           {isItemProcessing ? (
// //             <View style={styles.processingBox}>
// //               <ActivityIndicator size="small" color={PRIMARY} />

// //               <Text style={styles.processingText}>
// //                 Loading available slots...
// //               </Text>
// //             </View>
// //           ) : (
// //             <>
// //               {/* CANCEL CLASS */}
// //               <View style={styles.primaryActionRow}>
// //                 <TouchableOpacity
// //                   style={[
// //                     styles.cancelBtn,
// //                     !canCancel && styles.disabledCancelBtn,
// //                   ]}
// //                   activeOpacity={0.8}
// //                   disabled={!canCancel || processingId !== null}
// //                   onPress={() => cancelClass(item.request_id)}
// //                 >
// //                   <Icon
// //                     name="close"
// //                     size={16}
// //                     color={canCancel ? "#EF4444" : "#94A3B8"}
// //                   />

// //                   <Text
// //                     style={[
// //                       styles.cancelText,
// //                       !canCancel && { color: "#94A3B8" },
// //                     ]}
// //                   >
// //                     Cancel
// //                   </Text>
// //                 </TouchableOpacity>
// //               </View>

// //               {/* RESCHEDULE AND PRESCHEDULE */}
// //               <View style={styles.secondaryActionRow}>
// //                 <TouchableOpacity
// //                   style={[
// //                     styles.secondaryBtn,
// //                     !canReschedule && styles.disabledSecondaryBtn,
// //                   ]}
// //                   disabled={!canReschedule || processingId !== null}
// //                   activeOpacity={0.7}
// //                   onPress={() =>
// //                     handleScheduleProcess(
// //                       item.request_id,
// //                       "Reschedule"
// //                     )
// //                   }
// //                 >
// //                   <Icon
// //                     name="update"
// //                     size={15}
// //                     color={canReschedule ? PRIMARY : "#94A3B8"}
// //                   />

// //                   <Text
// //                     style={[
// //                       styles.secondaryText,
// //                       !canReschedule && { color: "#94A3B8" },
// //                     ]}
// //                   >
// //                     Reschedule
// //                   </Text>
// //                 </TouchableOpacity>

// //                 <TouchableOpacity
// //                   style={[
// //                     styles.secondaryBtn,
// //                     !canReschedule && styles.disabledSecondaryBtn,
// //                   ]}
// //                   disabled={!canReschedule || processingId !== null}
// //                   activeOpacity={0.7}
// //                   onPress={() =>
// //                     handleScheduleProcess(
// //                       item.request_id,
// //                       "Preschedule"
// //                     )
// //                   }
// //                 >
// //                   <Icon
// //                     name="fast-forward"
// //                     size={15}
// //                     color={canReschedule ? PRIMARY : "#94A3B8"}
// //                   />

// //                   <Text
// //                     style={[
// //                       styles.secondaryText,
// //                       !canReschedule && { color: "#94A3B8" },
// //                     ]}
// //                   >
// //                     Preschedule
// //                   </Text>
// //                 </TouchableOpacity>
// //               </View>
// //             </>
// //           )}
// //         </View>
// //       </View>
// //     );
// //   };

// //   // =========================================
// //   // MAIN UI
// //   // =========================================
// //   return (
// //     <SafeAreaView style={styles.container}>
// //       <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

// //       {/* HEADER */}
// //       <View style={styles.header}>
// //         <TouchableOpacity
// //           style={styles.iconBtn}
// //           onPress={() => navigation.goBack()}
// //         >
// //           <Icon name="arrow-back-ios" size={20} color="#0F172A" />
// //         </TouchableOpacity>

// //         <View style={styles.headerCenter}>
// //           <Image
// //             source={require("../../../assets/images/logo.png")}
// //             style={styles.logoImage}
// //           />

// //           <Text style={styles.headerTitle}>
// //             House of Tutor
// //           </Text>
// //         </View>

// //         <TouchableOpacity
// //           style={styles.iconBtn}
// //           onPress={() => fetchAllClasses()}
// //         >
// //           <Icon name="refresh" size={22} color="#0F172A" />
// //         </TouchableOpacity>
// //       </View>

// //       {/* CLASSES */}
// //       {loading ? (
// //         <View style={styles.centerContainer}>
// //           <ActivityIndicator size="large" color={PRIMARY} />

// //           <Text style={styles.loadingText}>
// //             Fetching your schedule...
// //           </Text>
// //         </View>
// //       ) : (
// //         <FlatList
// //           data={classData}
// //           keyExtractor={(item, index) =>
// //             item.request_id?.toString() || index.toString()
// //           }
// //           renderItem={renderItem}
// //           contentContainerStyle={styles.listPadding}
// //           showsVerticalScrollIndicator={false}
// //           refreshing={loading}
// //           onRefresh={() => fetchAllClasses()}
// //           ListEmptyComponent={
// //             <View style={styles.emptyContainer}>
// //               <View style={styles.emptyIconBg}>
// //                 <Icon name="event-busy" size={36} color="#94A3B8" />
// //               </View>

// //               <Text style={styles.emptyTitle}>
// //                 No Classes Scheduled
// //               </Text>

// //               <Text style={styles.emptyText}>
// //                 You currently have no active or requested classes on
// //                 your schedule.
// //               </Text>
// //             </View>
// //           }
// //         />
// //       )}

// //       {/* =====================================
// //           AVAILABLE SLOTS MODAL
// //       ====================================== */}
// //       <Modal
// //         visible={slotModalVisible}
// //         transparent
// //         animationType="slide"
// //         onRequestClose={closeSlotModal}
// //       >
// //         <View style={styles.modalOverlay}>
// //           <View style={styles.modalSheet}>
// //             <View style={styles.modalHandle} />

// //             <View style={styles.modalHeaderRow}>
// //               <View style={{ flex: 1 }}>
// //                 <Text style={styles.modalTitle}>
// //                   Select Available Slot
// //                 </Text>

// //                 <Text style={styles.modalSubtitle}>
// //                   {actionType === "Reschedule"
// //                     ? "Choose a new date and time after your original class date."
// //                     : "Choose an earlier date and time before your original class date."}
// //                 </Text>
// //               </View>

// //               <View
// //                 style={[
// //                   styles.modalTypeBadge,
// //                   actionType === "Reschedule"
// //                     ? styles.rescheduleModalBadge
// //                     : styles.prescheduleModalBadge,
// //                 ]}
// //               >
// //                 <Text
// //                   style={[
// //                     styles.modalTypeText,
// //                     {
// //                       color:
// //                         actionType === "Reschedule"
// //                           ? "#C2410C"
// //                           : "#15803D",
// //                     },
// //                   ]}
// //                 >
// //                   {actionType}
// //                 </Text>
// //               </View>
// //             </View>

// //             <View style={styles.availableCountBox}>
// //               <Icon name="event-available" size={17} color={PRIMARY} />

// //               <Text style={styles.availableCountText}>
// //                 {availableSlots.length} available slot
// //                 {availableSlots.length !== 1 ? "s" : ""}
// //               </Text>
// //             </View>

// //             {/* AVAILABLE DATES AND TIMES */}
// //             <FlatList
// //               data={availableSlots}
// //               keyExtractor={(item, index) =>
// //                 `${item.classDate}-${item.day}-${item.time}-${index}`
// //               }
// //               renderItem={renderSlot}
// //               contentContainerStyle={{ paddingVertical: 12 }}
// //               showsVerticalScrollIndicator={true}
// //               ListEmptyComponent={
// //                 <View style={styles.emptyContainerModal}>
// //                   <Icon
// //                     name="event-busy"
// //                     size={36}
// //                     color="#94A3B8"
// //                   />

// //                   <Text style={styles.emptyText}>
// //                     No alternative slots available.
// //                   </Text>
// //                 </View>
// //               }
// //             />

// //             {submittingSlot && (
// //               <View style={styles.submittingBox}>
// //                 <ActivityIndicator size="small" color={PRIMARY} />

// //                 <Text style={styles.processingText}>
// //                   Submitting your request...
// //                 </Text>
// //               </View>
// //             )}

// //             {/* CLOSE MODAL */}
// //             <TouchableOpacity
// //               style={styles.closeBtn}
// //               activeOpacity={0.8}
// //               disabled={submittingSlot}
// //               onPress={closeSlotModal}
// //             >
// //               <Text style={styles.closeBtnText}>
// //                 Close Modal
// //               </Text>
// //             </TouchableOpacity>
// //           </View>
// //         </View>
// //       </Modal>
// //     </SafeAreaView>
// //   );
// // };

// // export default TutorAllClasses;

// // // =========================================
// // // STYLES
// // // =========================================
// // const styles = StyleSheet.create({
// //   container: {
// //     flex: 1,
// //     backgroundColor: "#F8FAFC",
// //   },

// //   header: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "space-between",
// //     paddingHorizontal: 16,
// //     paddingVertical: 12,
// //     backgroundColor: "#FFFFFF",
// //     borderBottomWidth: 1,
// //     borderBottomColor: "#E2E8F0",
// //     elevation: 2,
// //   },

// //   iconBtn: {
// //     padding: 7,
// //     borderRadius: 8,
// //     backgroundColor: "#F1F5F9",
// //   },

// //   headerCenter: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //   },

// //   logoImage: {
// //     width: 24,
// //     height: 24,
// //     resizeMode: "contain",
// //     marginRight: 8,
// //   },

// //   headerTitle: {
// //     fontSize: 16,
// //     fontWeight: "700",
// //     color: colors.primary || "#1E8E7E",
// //   },

// //   listPadding: {
// //     padding: 16,
// //     paddingBottom: 40,
// //   },

// //   centerContainer: {
// //     flex: 1,
// //     justifyContent: "center",
// //     alignItems: "center",
// //     padding: 24,
// //   },

// //   loadingText: {
// //     marginTop: 12,
// //     fontSize: 14,
// //     color: "#64748B",
// //     fontWeight: "500",
// //   },

// //   card: {
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 16,
// //     padding: 16,
// //     marginBottom: 16,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     elevation: 3,
// //   },

// //   cardHeader: {
// //     flexDirection: "row",
// //     justifyContent: "space-between",
// //     alignItems: "flex-start",
// //   },

// //   courseContainer: {
// //     flex: 1,
// //     marginRight: 8,
// //   },

// //   courseTitle: {
// //     fontSize: 16,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //     marginBottom: 4,
// //   },

// //   studentRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //   },

// //   studentName: {
// //     fontSize: 13,
// //     color: "#64748B",
// //     fontWeight: "500",
// //     marginLeft: 4,
// //   },

// //   typeBadge: {
// //     paddingHorizontal: 10,
// //     paddingVertical: 4,
// //     borderRadius: 20,
// //     borderWidth: 1,
// //   },

// //   typeBadgeText: {
// //     fontSize: 11,
// //     fontWeight: "700",
// //     textTransform: "uppercase",
// //   },

// //   divider: {
// //     height: 1,
// //     backgroundColor: "#F1F5F9",
// //     marginVertical: 12,
// //   },

// //   metaGrid: {
// //     flexDirection: "row",
// //     flexWrap: "wrap",
// //     gap: 10,
// //     marginBottom: 12,
// //   },

// //   metaItem: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: "#F8FAFC",
// //     paddingHorizontal: 10,
// //     paddingVertical: 7,
// //     borderRadius: 8,
// //     borderWidth: 1,
// //     borderColor: "#F1F5F9",
// //   },

// //   metaItemFull: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: "#EFF6FF",
// //     paddingHorizontal: 10,
// //     paddingVertical: 7,
// //     borderRadius: 8,
// //     borderWidth: 1,
// //     borderColor: "#DBEAFE",
// //   },

// //   metaText: {
// //     fontSize: 12,
// //     color: "#475569",
// //     marginLeft: 6,
// //     fontWeight: "500",
// //   },

// //   timeHighlightText: {
// //     fontSize: 12,
// //     color: colors.primary || "#1E8E7E",
// //     marginLeft: 6,
// //     fontWeight: "700",
// //   },

// //   statusContainer: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "space-between",
// //     marginBottom: 14,
// //     paddingVertical: 9,
// //     paddingHorizontal: 10,
// //     backgroundColor: "#F8FAFC",
// //     borderRadius: 8,
// //   },

// //   statusLabel: {
// //     fontSize: 12,
// //     color: "#64748B",
// //     fontWeight: "600",
// //   },

// //   statusBadge: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     paddingHorizontal: 9,
// //     paddingVertical: 5,
// //     borderRadius: 20,
// //     gap: 5,
// //   },

// //   statusText: {
// //     fontSize: 11,
// //     fontWeight: "700",
// //     textTransform: "capitalize",
// //   },

// //   actionContainer: {
// //     marginTop: 4,
// //   },

// //   primaryActionRow: {
// //     flexDirection: "row",
// //     marginBottom: 8,
// //   },

// //   secondaryActionRow: {
// //     flexDirection: "row",
// //     gap: 8,
// //   },

// //   cancelBtn: {
// //     flex: 1,
// //     flexDirection: "row",
// //     backgroundColor: "#FEF2F2",
// //     borderWidth: 1,
// //     borderColor: "#FCA5A5",
// //     paddingVertical: 11,
// //     borderRadius: 10,
// //     justifyContent: "center",
// //     alignItems: "center",
// //   },

// //   disabledCancelBtn: {
// //     backgroundColor: "#F1F5F9",
// //     borderColor: "#E2E8F0",
// //   },

// //   cancelText: {
// //     color: "#EF4444",
// //     fontSize: 13,
// //     fontWeight: "600",
// //   },

// //   secondaryBtn: {
// //     flex: 1,
// //     flexDirection: "row",
// //     borderWidth: 1,
// //     borderColor: colors.primary || "#1E8E7E",
// //     backgroundColor: "#FFFFFF",
// //     paddingVertical: 9,
// //     borderRadius: 8,
// //     justifyContent: "center",
// //     alignItems: "center",
// //     gap: 4,
// //   },

// //   secondaryText: {
// //     color: colors.primary || "#1E8E7E",
// //     fontSize: 12,
// //     fontWeight: "600",
// //   },

// //   disabledSecondaryBtn: {
// //     borderColor: "#CBD5E1",
// //     backgroundColor: "#F8FAFC",
// //   },

// //   processingBox: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "center",
// //     paddingVertical: 12,
// //     backgroundColor: "#F1F5F9",
// //     borderRadius: 8,
// //   },

// //   processingText: {
// //     marginLeft: 8,
// //     fontSize: 12,
// //     color: "#64748B",
// //     fontWeight: "500",
// //   },

// //   emptyContainer: {
// //     alignItems: "center",
// //     justifyContent: "center",
// //     paddingVertical: 60,
// //     paddingHorizontal: 24,
// //   },

// //   emptyIconBg: {
// //     width: 64,
// //     height: 64,
// //     borderRadius: 32,
// //     backgroundColor: "#F1F5F9",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginBottom: 12,
// //   },

// //   emptyTitle: {
// //     fontSize: 16,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //     marginBottom: 4,
// //   },

// //   emptyText: {
// //     textAlign: "center",
// //     fontSize: 13,
// //     color: "#64748B",
// //     lineHeight: 18,
// //     marginTop: 8,
// //   },

// //   emptyContainerModal: {
// //     paddingVertical: 30,
// //     alignItems: "center",
// //   },

// //   modalOverlay: {
// //     flex: 1,
// //     justifyContent: "flex-end",
// //     backgroundColor: "rgba(15, 23, 42, 0.5)",
// //   },

// //   modalSheet: {
// //     backgroundColor: "#FFFFFF",
// //     borderTopLeftRadius: 24,
// //     borderTopRightRadius: 24,
// //     padding: 20,
// //     paddingTop: 12,
// //     height: "80%",
// //   },

// //   modalHandle: {
// //     width: 36,
// //     height: 4,
// //     backgroundColor: "#CBD5E1",
// //     borderRadius: 2,
// //     alignSelf: "center",
// //     marginBottom: 16,
// //   },

// //   modalHeaderRow: {
// //     flexDirection: "row",
// //     alignItems: "flex-start",
// //     justifyContent: "space-between",
// //   },

// //   modalTitle: {
// //     fontSize: 18,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //     marginBottom: 4,
// //   },

// //   modalSubtitle: {
// //     fontSize: 13,
// //     color: "#64748B",
// //     lineHeight: 19,
// //     marginBottom: 12,
// //     paddingRight: 8,
// //   },

// //   modalTypeBadge: {
// //     paddingHorizontal: 9,
// //     paddingVertical: 6,
// //     borderRadius: 8,
// //     borderWidth: 1,
// //     marginLeft: 5,
// //   },

// //   rescheduleModalBadge: {
// //     backgroundColor: "#FFF7ED",
// //     borderColor: "#FFEDD5",
// //   },

// //   prescheduleModalBadge: {
// //     backgroundColor: "#F0FDF4",
// //     borderColor: "#DCFCE7",
// //   },

// //   modalTypeText: {
// //     fontSize: 10,
// //     fontWeight: "700",
// //   },

// //   availableCountBox: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: "#F0FDFA",
// //     paddingHorizontal: 12,
// //     paddingVertical: 10,
// //     borderRadius: 9,
// //     marginBottom: 5,
// //     gap: 7,
// //   },

// //   availableCountText: {
// //     fontSize: 12,
// //     color: colors.primary || "#1E8E7E",
// //     fontWeight: "700",
// //   },

// //   slotCard: {
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     backgroundColor: "#F8FAFC",
// //     borderRadius: 12,
// //     padding: 14,
// //     marginBottom: 10,
// //   },

// //   slotHeaderRow: {
// //     flexDirection: "row",
// //     justifyContent: "space-between",
// //     alignItems: "center",
// //     marginBottom: 10,
// //   },

// //   slotBadge: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //   },

// //   slotDayText: {
// //     fontSize: 14,
// //     fontWeight: "700",
// //     color: colors.primary || "#1E8E7E",
// //     marginLeft: 6,
// //   },

// //   selectSlotBadge: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: "#F0FDFA",
// //     borderRadius: 7,
// //     paddingHorizontal: 8,
// //     paddingVertical: 4,
// //   },

// //   selectSlotText: {
// //     fontSize: 11,
// //     fontWeight: "700",
// //     color: colors.primary || "#1E8E7E",
// //   },

// //   slotDateRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     marginBottom: 8,
// //   },

// //   slotDateText: {
// //     fontSize: 13,
// //     color: "#475569",
// //     fontWeight: "600",
// //     marginLeft: 7,
// //   },

// //   slotTimeRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     gap: 7,
// //   },

// //   slotTimeText: {
// //     fontSize: 13,
// //     color: "#334155",
// //     fontWeight: "700",
// //   },

// //   submittingBox: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "center",
// //     paddingVertical: 10,
// //   },

// //   closeBtn: {
// //     backgroundColor: "#F1F5F9",
// //     paddingVertical: 14,
// //     alignItems: "center",
// //     borderRadius: 12,
// //     marginTop: 8,
// //   },

// //   closeBtnText: {
// //     color: "#334155",
// //     fontWeight: "600",
// //     fontSize: 14,
// //   },
// // });


















































// // // import React, { useEffect, useState, useCallback } from "react";
// // // import {
// // //   View,
// // //   Text,
// // //   StyleSheet,
// // //   SafeAreaView,
// // //   FlatList,
// // //   TouchableOpacity,
// // //   Image,
// // //   ActivityIndicator,
// // //   Alert,
// // //   Modal,
// // //   StatusBar,
// // //   Platform,
// // // } from "react-native";

// // // import Icon from "react-native-vector-icons/MaterialIcons";
// // // import AsyncStorage from "@react-native-async-storage/async-storage";
// // // import DateTimePicker from "@react-native-community/datetimepicker";

// // // import colors from "../utils/colors";
// // // import { BASE_URL } from "../../config/api";

// // // const TutorAllClasses = ({ navigation }) => {
// // //   const [classData, setClassData] = useState([]);
// // //   const [loading, setLoading] = useState(true);
// // //   const [processingId, setProcessingId] = useState(null);

// // //   const [slotModalVisible, setSlotModalVisible] = useState(false);
// // //   const [availableSlots, setAvailableSlots] = useState([]);
// // //   const [selectedRequestId, setSelectedRequestId] = useState(null);
// // //   const [actionType, setActionType] = useState("");

// // //   const [selectedDate, setSelectedDate] = useState(new Date());
// // //   const [showDatePicker, setShowDatePicker] = useState(false);
// // //   const [selectedSlot, setSelectedSlot] = useState(null);

// // //   const PRIMARY = colors.primary || "#1E8E7E";

// // //   // =========================================
// // //   // HELPER: SAFE JSON RESPONSE
// // //   // =========================================
// // //   const getResponseData = async (response) => {
// // //     const text = await response.text();

// // //     if (!text) return {};

// // //     try {
// // //       return JSON.parse(text);
// // //     } catch {
// // //       return {
// // //         success: false,
// // //         message: text || "Invalid server response.",
// // //       };
// // //     }
// // //   };

// // //   // =========================================
// // //   // GET AUTH TOKEN
// // //   // =========================================
// // //   const getToken = async () => {
// // //     const token = await AsyncStorage.getItem("token");

// // //     if (!token) {
// // //       Alert.alert(
// // //         "Authentication Error",
// // //         "Your session has expired. Please log in again."
// // //       );
// // //       return null;
// // //     }

// // //     return token;
// // //   };

// // //   // =========================================
// // //   // FETCH ALL CLASSES
// // //   // =========================================
// // //   const fetchAllClasses = useCallback(async (showLoader = true) => {
// // //     try {
// // //       if (showLoader) {
// // //         setLoading(true);
// // //       }

// // //       const token = await getToken();

// // //       if (!token) return;

// // //       const response = await fetch(`${BASE_URL}/Tutor/all-classes`, {
// // //         method: "GET",
// // //         headers: {
// // //           Authorization: `Bearer ${token}`,
// // //           Accept: "application/json",
// // //         },
// // //       });

// // //       const result = await getResponseData(response);

// // //       if (response.ok && result.success) {
// // //         setClassData(Array.isArray(result.data) ? result.data : []);
// // //       } else {
// // //         setClassData([]);
// // //         Alert.alert(
// // //           "Error",
// // //           result.message || "Failed to load scheduled classes."
// // //         );
// // //       }
// // //     } catch (error) {
// // //       console.log("Fetch Classes Error:", error);

// // //       Alert.alert(
// // //         "Network Error",
// // //         error.message || "Unable to connect to server."
// // //       );
// // //     } finally {
// // //       setLoading(false);
// // //     }
// // //   }, []);

// // //   useEffect(() => {
// // //     fetchAllClasses();
// // //   }, [fetchAllClasses]);

// // //   // =========================================
// // //   // GET CLASS STATUS
// // //   // =========================================
// // //   const getClassStatus = (item) => {
// // //     return (
// // //       item.class_status ||
// // //       item.status ||
// // //       item.request_status ||
// // //       "Accepted"
// // //     );
// // //   };

// // //   // =========================================
// // //   // CANCEL CLASS
// // //   // =========================================
// // //   const cancelClass = async (requestId) => {
// // //     Alert.alert(
// // //       "Cancel Session",
// // //       "Are you sure you want to cancel this class session?",
// // //       [
// // //         {
// // //           text: "Keep Session",
// // //           style: "cancel",
// // //         },
// // //         {
// // //           text: "Yes, Cancel",
// // //           style: "destructive",
// // //           onPress: async () => {
// // //             try {
// // //               setProcessingId(requestId);

// // //               const token = await getToken();

// // //               if (!token) return;

// // //               const response = await fetch(
// // //                 `${BASE_URL}/Tutor/cancel-class/${requestId}`,
// // //                 {
// // //                   method: "PUT",
// // //                   headers: {
// // //                     Authorization: `Bearer ${token}`,
// // //                     Accept: "application/json",
// // //                   },
// // //                 }
// // //               );

// // //               const result = await getResponseData(response);

// // //               if (response.ok && result.success) {
// // //                 Alert.alert(
// // //                   "Cancelled",
// // //                   result.message || "Class has been cancelled."
// // //                 );

// // //                 await fetchAllClasses(false);
// // //               } else {
// // //                 Alert.alert(
// // //                   "Error",
// // //                   result.message || "Failed to cancel class."
// // //                 );
// // //               }
// // //             } catch (error) {
// // //               console.log("Cancel Class Error:", error);
// // //               Alert.alert("Error", error.message);
// // //             } finally {
// // //               setProcessingId(null);
// // //             }
// // //           },
// // //         },
// // //       ]
// // //     );
// // //   };

// // //   // =========================================
// // //   // RESCHEDULE / PRESCHEDULE
// // //   // =========================================
// // //   const handleScheduleProcess = async (requestId, type) => {
// // //     try {
// // //       setProcessingId(requestId);

// // //       const token = await getToken();

// // //       if (!token) return;

// // //       const endpoint =
// // //         type === "Reschedule" ? "reschedule" : "preschedule";

// // //       const response = await fetch(`${BASE_URL}/Tutor/${endpoint}`, {
// // //         method: "POST",
// // //         headers: {
// // //           "Content-Type": "application/json",
// // //           Authorization: `Bearer ${token}`,
// // //         },
// // //         body: JSON.stringify({
// // //           requestId: requestId,
// // //         }),
// // //       });

// // //       const result = await getResponseData(response);

// // //       if (response.ok && result.success) {
// // //         if (result.autoScheduled) {
// // //           Alert.alert(
// // //             "Success",
// // //             result.message || "Class schedule updated successfully."
// // //           );

// // //           await fetchAllClasses(false);
// // //         } else if (result.manualRequired) {
// // //           setSelectedRequestId(requestId);
// // //           setActionType(type);

// // //           await loadManualSlots(requestId, token);
// // //         } else {
// // //           Alert.alert(
// // //             "Success",
// // //             result.message || "Schedule operation completed."
// // //           );

// // //           await fetchAllClasses(false);
// // //         }
// // //       } else {
// // //         Alert.alert(
// // //           "Error",
// // //           result.message || "Schedule operation failed."
// // //         );
// // //       }
// // //     } catch (error) {
// // //       console.log("Schedule Process Error:", error);
// // //       Alert.alert("Error", error.message);
// // //     } finally {
// // //       setProcessingId(null);
// // //     }
// // //   };

// // //   // =========================================
// // //   // LOAD MANUAL SLOTS
// // //   // =========================================
// // //   const loadManualSlots = async (requestId, token) => {
// // //     try {
// // //       const response = await fetch(
// // //         `${BASE_URL}/Tutor/available-reschedule-slots/${requestId}`,
// // //         {
// // //           method: "GET",
// // //           headers: {
// // //             Authorization: `Bearer ${token}`,
// // //             Accept: "application/json",
// // //           },
// // //         }
// // //       );

// // //       const result = await getResponseData(response);

// // //       if (response.ok) {
// // //         const slots = Array.isArray(result)
// // //           ? result
// // //           : Array.isArray(result.data)
// // //           ? result.data
// // //           : [];

// // //         setAvailableSlots(slots);
// // //         setSlotModalVisible(true);
// // //       } else {
// // //         Alert.alert(
// // //           "Error",
// // //           result.message || "Failed to fetch alternative slots."
// // //         );
// // //       }
// // //     } catch (error) {
// // //       console.log("Manual Slots Error:", error);
// // //       Alert.alert("Error", error.message);
// // //     }
// // //   };

// // //   // =========================================
// // //   // SELECT MANUAL SLOT
// // //   // =========================================
// // //   const selectSlot = async (slot, pickedDate) => {
// // //     try {
// // //       const token = await getToken();

// // //       if (!token) return;

// // //       const formattedDate = pickedDate.toISOString();

// // //       const body = {
// // //         requestId: selectedRequestId,
// // //         day: slot.day,
// // //         time: slot.time,
// // //         classDate: formattedDate,
// // //         requestType: actionType,
// // //       };

// // //       const response = await fetch(`${BASE_URL}/Tutor/manual-schedule`, {
// // //         method: "POST",
// // //         headers: {
// // //           "Content-Type": "application/json",
// // //           Authorization: `Bearer ${token}`,
// // //         },
// // //         body: JSON.stringify(body),
// // //       });

// // //       const result = await getResponseData(response);

// // //       if (response.ok && result.success) {
// // //         Alert.alert(
// // //           "Success",
// // //           result.message || "Schedule request sent successfully."
// // //         );

// // //         setSlotModalVisible(false);
// // //         setSelectedSlot(null);

// // //         await fetchAllClasses(false);
// // //       } else {
// // //         Alert.alert(
// // //           "Error",
// // //           result.message || "Failed to submit selected slot."
// // //         );
// // //       }
// // //     } catch (error) {
// // //       console.log("Select Slot Error:", error);
// // //       Alert.alert("Error", error.message);
// // //     }
// // //   };

// // //   // =========================================
// // //   // BADGE COLORS
// // //   // =========================================
// // //   const getBadgeStyle = (type) => {
// // //     switch (type?.toLowerCase()) {
// // //       case "reschedule":
// // //         return {
// // //           bg: "#FFF7ED",
// // //           border: "#FFEDD5",
// // //           text: "#C2410C",
// // //         };

// // //       case "preschedule":
// // //         return {
// // //           bg: "#F0FDF4",
// // //           border: "#DCFCE7",
// // //           text: "#15803D",
// // //         };

// // //       default:
// // //         return {
// // //           bg: "#EFF6FF",
// // //           border: "#DBEAFE",
// // //           text: "#1D4ED8",
// // //         };
// // //     }
// // //   };

// // //   // =========================================
// // //   // RENDER MANUAL SLOT
// // //   // =========================================
// // //   const renderSlot = ({ item }) => (
// // //     <TouchableOpacity
// // //       style={styles.slotCard}
// // //       activeOpacity={0.7}
// // //       onPress={() => {
// // //         setSelectedSlot(item);
// // //         setShowDatePicker(true);
// // //       }}
// // //     >
// // //       <View style={styles.slotHeaderRow}>
// // //         <View style={styles.slotBadge}>
// // //           <Icon name="event" size={15} color={PRIMARY} />
// // //           <Text style={styles.slotDayText}>{item.day || "N/A"}</Text>
// // //         </View>

// // //         <Icon name="chevron-right" size={20} color="#94A3B8" />
// // //       </View>

// // //       <View style={styles.slotTimeRow}>
// // //         <Icon name="schedule" size={16} color="#64748B" />
// // //         <Text style={styles.slotTimeText}>{item.time || "N/A"}</Text>
// // //       </View>
// // //     </TouchableOpacity>
// // //   );

// // //   // =========================================
// // //   // RENDER CLASS CARD
// // //   // =========================================
// // //   const renderItem = ({ item }) => {
// // //     const badge = getBadgeStyle(item.request_type);

// // //     const isItemProcessing =
// // //       Number(processingId) === Number(item.request_id);

// // //     const classStatus = getClassStatus(item);

// // //     const isCompleted = classStatus.toLowerCase() === "complete";

// // //     const isCancelled = classStatus.toLowerCase() === "cancelled";

// // //     const isAccepted = classStatus.toLowerCase() === "accepted";

// // //     const canCancel = isAccepted;

// // //     const canReschedule = isAccepted;

// // //     return (
// // //       <View style={styles.card}>
// // //         {/* CARD HEADER */}
// // //         <View style={styles.cardHeader}>
// // //           <View style={styles.courseContainer}>
// // //             <Text style={styles.courseTitle} numberOfLines={2}>
// // //               {item.course_name || "General Subject"}
// // //             </Text>

// // //             <View style={styles.studentRow}>
// // //               <Icon name="person-outline" size={15} color="#64748B" />

// // //               <Text style={styles.studentName}>
// // //                 {item.student_name || "Student"}
// // //               </Text>
// // //             </View>
// // //           </View>

// // //           <View
// // //             style={[
// // //               styles.typeBadge,
// // //               {
// // //                 backgroundColor: badge.bg,
// // //                 borderColor: badge.border,
// // //               },
// // //             ]}
// // //           >
// // //             <Text style={[styles.typeBadgeText, { color: badge.text }]}>
// // //               {item.request_type || "Normal"}
// // //             </Text>
// // //           </View>
// // //         </View>

// // //         <View style={styles.divider} />

// // //         {/* CLASS DETAILS */}
// // //         <View style={styles.metaGrid}>
// // //           <View style={styles.metaItem}>
// // //             <Icon name="event" size={16} color="#64748B" />

// // //             <Text style={styles.metaText}>
// // //               {item.class_date || "N/A"}
// // //             </Text>
// // //           </View>

// // //           <View style={styles.metaItem}>
// // //             <Icon name="calendar-today" size={16} color="#64748B" />

// // //             <Text style={styles.metaText}>
// // //               {item.day || "N/A"}
// // //             </Text>
// // //           </View>

// // //           <View style={styles.metaItemFull}>
// // //             <Icon name="access-time" size={16} color={PRIMARY} />

// // //             <Text style={styles.timeHighlightText}>
// // //               {item.time || "N/A"}
// // //             </Text>
// // //           </View>
// // //         </View>

// // //         {/* CLASS STATUS */}
// // //         <View style={styles.statusContainer}>
// // //           <Text style={styles.statusLabel}>Class Status</Text>

// // //           <View
// // //             style={[
// // //               styles.statusBadge,
// // //               {
// // //                 backgroundColor: isCompleted
// // //                   ? "#DCFCE7"
// // //                   : isCancelled
// // //                   ? "#FEE2E2"
// // //                   : "#DBEAFE",
// // //               },
// // //             ]}
// // //           >
// // //             <Icon
// // //               name={
// // //                 isCompleted
// // //                   ? "check-circle"
// // //                   : isCancelled
// // //                   ? "cancel"
// // //                   : "schedule"
// // //               }
// // //               size={14}
// // //               color={
// // //                 isCompleted
// // //                   ? "#15803D"
// // //                   : isCancelled
// // //                   ? "#DC2626"
// // //                   : "#1D4ED8"
// // //               }
// // //             />

// // //             <Text
// // //               style={[
// // //                 styles.statusText,
// // //                 {
// // //                   color: isCompleted
// // //                     ? "#15803D"
// // //                     : isCancelled
// // //                     ? "#DC2626"
// // //                     : "#1D4ED8",
// // //                 },
// // //               ]}
// // //             >
// // //               {classStatus}
// // //             </Text>
// // //           </View>
// // //         </View>

// // //         {/* ACTION BUTTONS */}
// // //         <View style={styles.actionContainer}>
// // //           {isItemProcessing ? (
// // //             <View style={styles.processingBox}>
// // //               <ActivityIndicator size="small" color={PRIMARY} />

// // //               <Text style={styles.processingText}>
// // //                 Updating class...
// // //               </Text>
// // //             </View>
// // //           ) : (
// // //             <>
// // //               {/* CANCEL CLASS */}
// // //               <View style={styles.primaryActionRow}>
// // //                 <TouchableOpacity
// // //                   style={[
// // //                     styles.cancelBtn,
// // //                     !canCancel && styles.disabledCancelBtn,
// // //                   ]}
// // //                   activeOpacity={0.8}
// // //                   disabled={!canCancel}
// // //                   onPress={() => cancelClass(item.request_id)}
// // //                 >
// // //                   <Icon
// // //                     name="close"
// // //                     size={16}
// // //                     color={canCancel ? "#EF4444" : "#94A3B8"}
// // //                   />

// // //                   <Text
// // //                     style={[
// // //                       styles.cancelText,
// // //                       !canCancel && { color: "#94A3B8" },
// // //                     ]}
// // //                   >
// // //                     Cancel
// // //                   </Text>
// // //                 </TouchableOpacity>
// // //               </View>

// // //               {/* RESCHEDULE AND PRESCHEDULE */}
// // //               <View style={styles.secondaryActionRow}>
// // //                 <TouchableOpacity
// // //                   style={[
// // //                     styles.secondaryBtn,
// // //                     !canReschedule && styles.disabledSecondaryBtn,
// // //                   ]}
// // //                   disabled={!canReschedule}
// // //                   activeOpacity={0.7}
// // //                   onPress={() =>
// // //                     handleScheduleProcess(
// // //                       item.request_id,
// // //                       "Reschedule"
// // //                     )
// // //                   }
// // //                 >
// // //                   <Icon
// // //                     name="update"
// // //                     size={15}
// // //                     color={canReschedule ? PRIMARY : "#94A3B8"}
// // //                   />

// // //                   <Text
// // //                     style={[
// // //                       styles.secondaryText,
// // //                       !canReschedule && { color: "#94A3B8" },
// // //                     ]}
// // //                   >
// // //                     Reschedule
// // //                   </Text>
// // //                 </TouchableOpacity>

// // //                 <TouchableOpacity
// // //                   style={[
// // //                     styles.secondaryBtn,
// // //                     !canReschedule && styles.disabledSecondaryBtn,
// // //                   ]}
// // //                   disabled={!canReschedule}
// // //                   activeOpacity={0.7}
// // //                   onPress={() =>
// // //                     handleScheduleProcess(
// // //                       item.request_id,
// // //                       "Preschedule"
// // //                     )
// // //                   }
// // //                 >
// // //                   <Icon
// // //                     name="fast-forward"
// // //                     size={15}
// // //                     color={canReschedule ? PRIMARY : "#94A3B8"}
// // //                   />

// // //                   <Text
// // //                     style={[
// // //                       styles.secondaryText,
// // //                       !canReschedule && { color: "#94A3B8" },
// // //                     ]}
// // //                   >
// // //                     Preschedule
// // //                   </Text>
// // //                 </TouchableOpacity>
// // //               </View>
// // //             </>
// // //           )}
// // //         </View>
// // //       </View>
// // //     );
// // //   };

// // //   // =========================================
// // //   // MAIN UI
// // //   // =========================================
// // //   return (
// // //     <SafeAreaView style={styles.container}>
// // //       <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

// // //       {/* HEADER */}
// // //       <View style={styles.header}>
// // //         <TouchableOpacity
// // //           style={styles.iconBtn}
// // //           onPress={() => navigation.goBack()}
// // //         >
// // //           <Icon name="arrow-back-ios" size={20} color="#0F172A" />
// // //         </TouchableOpacity>

// // //         <View style={styles.headerCenter}>
// // //           <Image
// // //             source={require("../../../assets/images/logo.png")}
// // //             style={styles.logoImage}
// // //           />

// // //           <Text style={styles.headerTitle}>House of Tutor</Text>
// // //         </View>

// // //         <TouchableOpacity
// // //           style={styles.iconBtn}
// // //           onPress={() => fetchAllClasses()}
// // //         >
// // //           <Icon name="refresh" size={22} color="#0F172A" />
// // //         </TouchableOpacity>
// // //       </View>

// // //       {/* CLASSES */}
// // //       {loading ? (
// // //         <View style={styles.centerContainer}>
// // //           <ActivityIndicator size="large" color={PRIMARY} />

// // //           <Text style={styles.loadingText}>
// // //             Fetching your schedule...
// // //           </Text>
// // //         </View>
// // //       ) : (
// // //         <FlatList
// // //           data={classData}
// // //           keyExtractor={(item, index) =>
// // //             item.request_id?.toString() || index.toString()
// // //           }
// // //           renderItem={renderItem}
// // //           contentContainerStyle={styles.listPadding}
// // //           showsVerticalScrollIndicator={false}
// // //           refreshing={loading}
// // //           onRefresh={() => fetchAllClasses()}
// // //           ListEmptyComponent={
// // //             <View style={styles.emptyContainer}>
// // //               <View style={styles.emptyIconBg}>
// // //                 <Icon name="event-busy" size={36} color="#94A3B8" />
// // //               </View>

// // //               <Text style={styles.emptyTitle}>
// // //                 No Classes Scheduled
// // //               </Text>

// // //               <Text style={styles.emptyText}>
// // //                 You currently have no active or requested classes on your
// // //                 schedule.
// // //               </Text>
// // //             </View>
// // //           }
// // //         />
// // //       )}

// // //       {/* MANUAL SLOT MODAL */}
// // //       <Modal
// // //         visible={slotModalVisible}
// // //         transparent
// // //         animationType="slide"
// // //         onRequestClose={() => setSlotModalVisible(false)}
// // //       >
// // //         <View style={styles.modalOverlay}>
// // //           <View style={styles.modalSheet}>
// // //             <View style={styles.modalHandle} />

// // //             <Text style={styles.modalTitle}>
// // //               Select Available Slot
// // //             </Text>

// // //             <Text style={styles.modalSubtitle}>
// // //               {actionType === "Reschedule"
// // //                 ? "Choose a manual fallback slot to request a reschedule."
// // //                 : "Choose a manual fallback slot to request a preschedule."}
// // //             </Text>

// // //             <FlatList
// // //               data={availableSlots}
// // //               keyExtractor={(item, index) => index.toString()}
// // //               renderItem={renderSlot}
// // //               contentContainerStyle={{ paddingVertical: 12 }}
// // //               ListEmptyComponent={
// // //                 <View style={styles.emptyContainerModal}>
// // //                   <Text style={styles.emptyText}>
// // //                     No alternative slots available.
// // //                   </Text>
// // //                 </View>
// // //               }
// // //             />

// // //             {/* DATE PICKER */}
// // //             {showDatePicker && (
// // //               <DateTimePicker
// // //                 value={selectedDate}
// // //                 mode="date"
// // //                 display={
// // //                   Platform.OS === "ios" ? "spinner" : "calendar"
// // //                 }
// // //                 minimumDate={new Date()}
// // //                 onChange={(event, date) => {
// // //                   setShowDatePicker(false);

// // //                   if (
// // //                     event.type !== "dismissed" &&
// // //                     date &&
// // //                     selectedSlot
// // //                   ) {
// // //                     setSelectedDate(date);
// // //                     selectSlot(selectedSlot, date);
// // //                   }
// // //                 }}
// // //               />
// // //             )}

// // //             <TouchableOpacity
// // //               style={styles.closeBtn}
// // //               activeOpacity={0.8}
// // //               onPress={() => {
// // //                 setSlotModalVisible(false);
// // //                 setShowDatePicker(false);
// // //               }}
// // //             >
// // //               <Text style={styles.closeBtnText}>
// // //                 Close Modal
// // //               </Text>
// // //             </TouchableOpacity>
// // //           </View>
// // //         </View>
// // //       </Modal>
// // //     </SafeAreaView>
// // //   );
// // // };

// // // export default TutorAllClasses;

// // // // =========================================
// // // // STYLES
// // // // =========================================
// // // const styles = StyleSheet.create({
// // //   container: {
// // //     flex: 1,
// // //     backgroundColor: "#F8FAFC",
// // //   },

// // //   header: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     justifyContent: "space-between",
// // //     paddingHorizontal: 16,
// // //     paddingVertical: 12,
// // //     backgroundColor: "#FFFFFF",
// // //     borderBottomWidth: 1,
// // //     borderBottomColor: "#E2E8F0",
// // //     elevation: 2,
// // //   },

// // //   iconBtn: {
// // //     padding: 7,
// // //     borderRadius: 8,
// // //     backgroundColor: "#F1F5F9",
// // //   },

// // //   headerCenter: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //   },

// // //   logoImage: {
// // //     width: 24,
// // //     height: 24,
// // //     resizeMode: "contain",
// // //     marginRight: 8,
// // //   },

// // //   headerTitle: {
// // //     fontSize: 16,
// // //     fontWeight: "700",
// // //     color: colors.primary || "#1E8E7E",
// // //   },

// // //   listPadding: {
// // //     padding: 16,
// // //     paddingBottom: 40,
// // //   },

// // //   centerContainer: {
// // //     flex: 1,
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     padding: 24,
// // //   },

// // //   loadingText: {
// // //     marginTop: 12,
// // //     fontSize: 14,
// // //     color: "#64748B",
// // //     fontWeight: "500",
// // //   },

// // //   card: {
// // //     backgroundColor: "#FFFFFF",
// // //     borderRadius: 16,
// // //     padding: 16,
// // //     marginBottom: 16,
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //     elevation: 3,
// // //   },

// // //   cardHeader: {
// // //     flexDirection: "row",
// // //     justifyContent: "space-between",
// // //     alignItems: "flex-start",
// // //   },

// // //   courseContainer: {
// // //     flex: 1,
// // //     marginRight: 8,
// // //   },

// // //   courseTitle: {
// // //     fontSize: 16,
// // //     fontWeight: "700",
// // //     color: "#0F172A",
// // //     marginBottom: 4,
// // //   },

// // //   studentRow: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //   },

// // //   studentName: {
// // //     fontSize: 13,
// // //     color: "#64748B",
// // //     fontWeight: "500",
// // //     marginLeft: 4,
// // //   },

// // //   typeBadge: {
// // //     paddingHorizontal: 10,
// // //     paddingVertical: 4,
// // //     borderRadius: 20,
// // //     borderWidth: 1,
// // //   },

// // //   typeBadgeText: {
// // //     fontSize: 11,
// // //     fontWeight: "700",
// // //     textTransform: "uppercase",
// // //   },

// // //   divider: {
// // //     height: 1,
// // //     backgroundColor: "#F1F5F9",
// // //     marginVertical: 12,
// // //   },

// // //   metaGrid: {
// // //     flexDirection: "row",
// // //     flexWrap: "wrap",
// // //     gap: 10,
// // //     marginBottom: 12,
// // //   },

// // //   metaItem: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     backgroundColor: "#F8FAFC",
// // //     paddingHorizontal: 10,
// // //     paddingVertical: 7,
// // //     borderRadius: 8,
// // //     borderWidth: 1,
// // //     borderColor: "#F1F5F9",
// // //   },

// // //   metaItemFull: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     backgroundColor: "#EFF6FF",
// // //     paddingHorizontal: 10,
// // //     paddingVertical: 7,
// // //     borderRadius: 8,
// // //     borderWidth: 1,
// // //     borderColor: "#DBEAFE",
// // //   },

// // //   metaText: {
// // //     fontSize: 12,
// // //     color: "#475569",
// // //     marginLeft: 6,
// // //     fontWeight: "500",
// // //   },

// // //   timeHighlightText: {
// // //     fontSize: 12,
// // //     color: colors.primary || "#1E8E7E",
// // //     marginLeft: 6,
// // //     fontWeight: "700",
// // //   },

// // //   statusContainer: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     justifyContent: "space-between",
// // //     marginBottom: 14,
// // //     paddingVertical: 9,
// // //     paddingHorizontal: 10,
// // //     backgroundColor: "#F8FAFC",
// // //     borderRadius: 8,
// // //   },

// // //   statusLabel: {
// // //     fontSize: 12,
// // //     color: "#64748B",
// // //     fontWeight: "600",
// // //   },

// // //   statusBadge: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     paddingHorizontal: 9,
// // //     paddingVertical: 5,
// // //     borderRadius: 20,
// // //     gap: 5,
// // //   },

// // //   statusText: {
// // //     fontSize: 11,
// // //     fontWeight: "700",
// // //     textTransform: "capitalize",
// // //   },

// // //   actionContainer: {
// // //     marginTop: 4,
// // //   },

// // //   primaryActionRow: {
// // //     flexDirection: "row",
// // //     marginBottom: 8,
// // //   },

// // //   secondaryActionRow: {
// // //     flexDirection: "row",
// // //     gap: 8,
// // //   },

// // //   cancelBtn: {
// // //     flex: 1,
// // //     flexDirection: "row",
// // //     backgroundColor: "#FEF2F2",
// // //     borderWidth: 1,
// // //     borderColor: "#FCA5A5",
// // //     paddingVertical: 11,
// // //     borderRadius: 10,
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //   },

// // //   disabledCancelBtn: {
// // //     backgroundColor: "#F1F5F9",
// // //     borderColor: "#E2E8F0",
// // //   },

// // //   cancelText: {
// // //     color: "#EF4444",
// // //     fontSize: 13,
// // //     fontWeight: "600",
// // //   },

// // //   secondaryBtn: {
// // //     flex: 1,
// // //     flexDirection: "row",
// // //     borderWidth: 1,
// // //     borderColor: colors.primary || "#1E8E7E",
// // //     backgroundColor: "#FFFFFF",
// // //     paddingVertical: 9,
// // //     borderRadius: 8,
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     gap: 4,
// // //   },

// // //   secondaryText: {
// // //     color: colors.primary || "#1E8E7E",
// // //     fontSize: 12,
// // //     fontWeight: "600",
// // //   },

// // //   disabledSecondaryBtn: {
// // //     borderColor: "#CBD5E1",
// // //     backgroundColor: "#F8FAFC",
// // //   },

// // //   processingBox: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     paddingVertical: 12,
// // //     backgroundColor: "#F1F5F9",
// // //     borderRadius: 8,
// // //   },

// // //   processingText: {
// // //     marginLeft: 8,
// // //     fontSize: 12,
// // //     color: "#64748B",
// // //     fontWeight: "500",
// // //   },

// // //   emptyContainer: {
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     paddingVertical: 60,
// // //     paddingHorizontal: 24,
// // //   },

// // //   emptyIconBg: {
// // //     width: 64,
// // //     height: 64,
// // //     borderRadius: 32,
// // //     backgroundColor: "#F1F5F9",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     marginBottom: 12,
// // //   },

// // //   emptyTitle: {
// // //     fontSize: 16,
// // //     fontWeight: "700",
// // //     color: "#0F172A",
// // //     marginBottom: 4,
// // //   },

// // //   emptyText: {
// // //     textAlign: "center",
// // //     fontSize: 13,
// // //     color: "#64748B",
// // //     lineHeight: 18,
// // //   },

// // //   emptyContainerModal: {
// // //     paddingVertical: 24,
// // //     alignItems: "center",
// // //   },

// // //   modalOverlay: {
// // //     flex: 1,
// // //     justifyContent: "flex-end",
// // //     backgroundColor: "rgba(15, 23, 42, 0.5)",
// // //   },

// // //   modalSheet: {
// // //     backgroundColor: "#FFFFFF",
// // //     borderTopLeftRadius: 24,
// // //     borderTopRightRadius: 24,
// // //     padding: 20,
// // //     paddingTop: 12,
// // //     maxHeight: "80%",
// // //   },

// // //   modalHandle: {
// // //     width: 36,
// // //     height: 4,
// // //     backgroundColor: "#CBD5E1",
// // //     borderRadius: 2,
// // //     alignSelf: "center",
// // //     marginBottom: 16,
// // //   },

// // //   modalTitle: {
// // //     fontSize: 18,
// // //     fontWeight: "700",
// // //     color: "#0F172A",
// // //     marginBottom: 4,
// // //   },

// // //   modalSubtitle: {
// // //     fontSize: 13,
// // //     color: "#64748B",
// // //     marginBottom: 12,
// // //   },

// // //   slotCard: {
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //     backgroundColor: "#F8FAFC",
// // //     borderRadius: 12,
// // //     padding: 14,
// // //     marginBottom: 10,
// // //   },

// // //   slotHeaderRow: {
// // //     flexDirection: "row",
// // //     justifyContent: "space-between",
// // //     alignItems: "center",
// // //     marginBottom: 6,
// // //   },

// // //   slotBadge: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //   },

// // //   slotDayText: {
// // //     fontSize: 14,
// // //     fontWeight: "700",
// // //     color: colors.primary || "#1E8E7E",
// // //     marginLeft: 6,
// // //   },

// // //   slotTimeRow: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     gap: 6,
// // //   },

// // //   slotTimeText: {
// // //     fontSize: 13,
// // //     color: "#334155",
// // //     fontWeight: "500",
// // //   },

// // //   closeBtn: {
// // //     backgroundColor: "#F1F5F9",
// // //     paddingVertical: 14,
// // //     alignItems: "center",
// // //     borderRadius: 12,
// // //     marginTop: 8,
// // //   },

// // //   closeBtnText: {
// // //     color: "#334155",
// // //     fontWeight: "600",
// // //     fontSize: 14,
// // //   },
// // // });
















































// // // // With Complete class Button 
// // // // import React, { useEffect, useState, useCallback } from "react";
// // // // import {
// // // //   View,
// // // //   Text,
// // // //   StyleSheet,
// // // //   SafeAreaView,
// // // //   FlatList,
// // // //   TouchableOpacity,
// // // //   Image,
// // // //   ActivityIndicator,
// // // //   Alert,
// // // //   Modal,
// // // //   StatusBar,
// // // //   Platform,
// // // // } from "react-native";

// // // // import Icon from "react-native-vector-icons/MaterialIcons";
// // // // import AsyncStorage from "@react-native-async-storage/async-storage";
// // // // import DateTimePicker from "@react-native-community/datetimepicker";

// // // // import colors from "../utils/colors";
// // // // import { BASE_URL } from "../../config/api";

// // // // const TutorAllClasses = ({ navigation }) => {
// // // //   const [classData, setClassData] = useState([]);
// // // //   const [loading, setLoading] = useState(true);
// // // //   const [processingId, setProcessingId] = useState(null);

// // // //   const [slotModalVisible, setSlotModalVisible] = useState(false);
// // // //   const [availableSlots, setAvailableSlots] = useState([]);
// // // //   const [selectedRequestId, setSelectedRequestId] = useState(null);
// // // //   const [actionType, setActionType] = useState("");

// // // //   const [selectedDate, setSelectedDate] = useState(new Date());
// // // //   const [showDatePicker, setShowDatePicker] = useState(false);
// // // //   const [selectedSlot, setSelectedSlot] = useState(null);

// // // //   const PRIMARY = colors.primary || "#1E8E7E";

// // // //   // =========================================
// // // //   // HELPER: SAFE JSON RESPONSE
// // // //   // =========================================
// // // //   const getResponseData = async (response) => {
// // // //     const text = await response.text();

// // // //     if (!text) return {};

// // // //     try {
// // // //       return JSON.parse(text);
// // // //     } catch {
// // // //       return {
// // // //         success: false,
// // // //         message: text || "Invalid server response.",
// // // //       };
// // // //     }
// // // //   };

// // // //   // =========================================
// // // //   // GET AUTH TOKEN
// // // //   // =========================================
// // // //   const getToken = async () => {
// // // //     const token = await AsyncStorage.getItem("token");

// // // //     if (!token) {
// // // //       Alert.alert(
// // // //         "Authentication Error",
// // // //         "Your session has expired. Please log in again."
// // // //       );
// // // //       return null;
// // // //     }

// // // //     return token;
// // // //   };

// // // //   // =========================================
// // // //   // FETCH ALL CLASSES
// // // //   // =========================================
// // // //   const fetchAllClasses = useCallback(async (showLoader = true) => {
// // // //     try {
// // // //       if (showLoader) {
// // // //         setLoading(true);
// // // //       }

// // // //       const token = await getToken();

// // // //       if (!token) return;

// // // //       const response = await fetch(`${BASE_URL}/Tutor/all-classes`, {
// // // //         method: "GET",
// // // //         headers: {
// // // //           Authorization: `Bearer ${token}`,
// // // //           Accept: "application/json",
// // // //         },
// // // //       });

// // // //       const result = await getResponseData(response);

// // // //       if (response.ok && result.success) {
// // // //         setClassData(Array.isArray(result.data) ? result.data : []);
// // // //       } else {
// // // //         setClassData([]);
// // // //         Alert.alert(
// // // //           "Error",
// // // //           result.message || "Failed to load scheduled classes."
// // // //         );
// // // //       }
// // // //     } catch (error) {
// // // //       console.log("Fetch Classes Error:", error);

// // // //       Alert.alert(
// // // //         "Network Error",
// // // //         error.message || "Unable to connect to server."
// // // //       );
// // // //     } finally {
// // // //       setLoading(false);
// // // //     }
// // // //   }, []);

// // // //   useEffect(() => {
// // // //     fetchAllClasses();
// // // //   }, [fetchAllClasses]);

// // // //   // =========================================
// // // //   // GET CLASS STATUS
// // // //   // =========================================
// // // //   const getClassStatus = (item) => {
// // // //     return (
// // // //       item.class_status ||
// // // //       item.status ||
// // // //       item.request_status ||
// // // //       "Accepted"
// // // //     );
// // // //   };

// // // //   // =========================================
// // // //   // COMPLETE CLASS
// // // //   // BACKEND:
// // // //   // PUT /Tutor/complete-class/{requestId}
// // // //   // =========================================
// // // //   const heldClass = async (requestId) => {
// // // //     if (!requestId) {
// // // //       Alert.alert("Error", "Invalid class request ID.");
// // // //       return;
// // // //     }

// // // //     Alert.alert(
// // // //       "Complete Class",
// // // //       "Are you sure you want to mark this class as completed?",
// // // //       [
// // // //         {
// // // //           text: "No",
// // // //           style: "cancel",
// // // //         },
// // // //         {
// // // //           text: "Yes, Complete",
// // // //           onPress: async () => {
// // // //             try {
// // // //               setProcessingId(requestId);

// // // //               const token = await getToken();

// // // //               if (!token) return;

// // // //               const response = await fetch(
// // // //                 `${BASE_URL}/Tutor/complete-class/${requestId}`,
// // // //                 {
// // // //                   method: "PUT",
// // // //                   headers: {
// // // //                     Authorization: `Bearer ${token}`,
// // // //                     Accept: "application/json",
// // // //                   },
// // // //                 }
// // // //               );

// // // //               const result = await getResponseData(response);

// // // //               if (!response.ok || !result.success) {
// // // //                 Alert.alert(
// // // //                   "Error",
// // // //                   result.message || "Failed to complete this class."
// // // //                 );
// // // //                 return;
// // // //               }

// // // //               // Backend returns the updated individual class status.
// // // //               // Update this class immediately in the frontend.
// // // //               setClassData((previousData) =>
// // // //                 previousData.map((item) => {
// // // //                   if (Number(item.request_id) === Number(requestId)) {
// // // //                     return {
// // // //                       ...item,
// // // //                       status: result.class_status || "Complete",
// // // //                       class_status: result.class_status || "Complete",
// // // //                     };
// // // //                   }

// // // //                   return item;
// // // //                 })
// // // //               );

// // // //               // Show backend completion information.
// // // //               let message =
// // // //                 result.message || "Class marked as completed successfully.";

// // // //               if (result.total_classes > 0) {
// // // //                 message +=
// // // //                   `\n\nCourse Progress: ${result.completed_classes}/${result.total_classes}` +
// // // //                   `\nRemaining Classes: ${result.remaining_classes}`;
// // // //               }

// // // //               if (result.course_completed) {
// // // //                 message +=
// // // //                   "\n\nCongratulations! All required classes for this course have been completed.";
// // // //               }

// // // //               Alert.alert("Success", message);

// // // //               // Refresh from database to get the latest status.
// // // //               await fetchAllClasses(false);
// // // //             } catch (error) {
// // // //               console.log("Complete Class Error:", error);

// // // //               Alert.alert(
// // // //                 "Error",
// // // //                 error.message || "Unable to complete this class."
// // // //               );
// // // //             } finally {
// // // //               setProcessingId(null);
// // // //             }
// // // //           },
// // // //         },
// // // //       ]
// // // //     );
// // // //   };

// // // //   // =========================================
// // // //   // CANCEL CLASS
// // // //   // =========================================
// // // //   const cancelClass = async (requestId) => {
// // // //     Alert.alert(
// // // //       "Cancel Session",
// // // //       "Are you sure you want to cancel this class session?",
// // // //       [
// // // //         {
// // // //           text: "Keep Session",
// // // //           style: "cancel",
// // // //         },
// // // //         {
// // // //           text: "Yes, Cancel",
// // // //           style: "destructive",
// // // //           onPress: async () => {
// // // //             try {
// // // //               setProcessingId(requestId);

// // // //               const token = await getToken();

// // // //               if (!token) return;

// // // //               const response = await fetch(
// // // //                 `${BASE_URL}/Tutor/cancel-class/${requestId}`,
// // // //                 {
// // // //                   method: "PUT",
// // // //                   headers: {
// // // //                     Authorization: `Bearer ${token}`,
// // // //                     Accept: "application/json",
// // // //                   },
// // // //                 }
// // // //               );

// // // //               const result = await getResponseData(response);

// // // //               if (response.ok && result.success) {
// // // //                 Alert.alert(
// // // //                   "Cancelled",
// // // //                   result.message || "Class has been cancelled."
// // // //                 );

// // // //                 await fetchAllClasses(false);
// // // //               } else {
// // // //                 Alert.alert(
// // // //                   "Error",
// // // //                   result.message || "Failed to cancel class."
// // // //                 );
// // // //               }
// // // //             } catch (error) {
// // // //               console.log("Cancel Class Error:", error);
// // // //               Alert.alert("Error", error.message);
// // // //             } finally {
// // // //               setProcessingId(null);
// // // //             }
// // // //           },
// // // //         },
// // // //       ]
// // // //     );
// // // //   };

// // // //   // =========================================
// // // //   // RESCHEDULE / PRESCHEDULE
// // // //   // =========================================
// // // //   const handleScheduleProcess = async (requestId, type) => {
// // // //     try {
// // // //       setProcessingId(requestId);

// // // //       const token = await getToken();

// // // //       if (!token) return;

// // // //       const endpoint =
// // // //         type === "Reschedule" ? "reschedule" : "preschedule";

// // // //       const response = await fetch(`${BASE_URL}/Tutor/${endpoint}`, {
// // // //         method: "POST",
// // // //         headers: {
// // // //           "Content-Type": "application/json",
// // // //           Authorization: `Bearer ${token}`,
// // // //         },
// // // //         body: JSON.stringify({
// // // //           requestId: requestId,
// // // //         }),
// // // //       });

// // // //       const result = await getResponseData(response);

// // // //       if (response.ok && result.success) {
// // // //         if (result.autoScheduled) {
// // // //           Alert.alert(
// // // //             "Success",
// // // //             result.message || "Class schedule updated successfully."
// // // //           );

// // // //           await fetchAllClasses(false);
// // // //         } else if (result.manualRequired) {
// // // //           setSelectedRequestId(requestId);
// // // //           setActionType(type);

// // // //           await loadManualSlots(requestId, token);
// // // //         } else {
// // // //           Alert.alert(
// // // //             "Success",
// // // //             result.message || "Schedule operation completed."
// // // //           );

// // // //           await fetchAllClasses(false);
// // // //         }
// // // //       } else {
// // // //         Alert.alert(
// // // //           "Error",
// // // //           result.message || "Schedule operation failed."
// // // //         );
// // // //       }
// // // //     } catch (error) {
// // // //       console.log("Schedule Process Error:", error);
// // // //       Alert.alert("Error", error.message);
// // // //     } finally {
// // // //       setProcessingId(null);
// // // //     }
// // // //   };

// // // //   // =========================================
// // // //   // LOAD MANUAL SLOTS
// // // //   // =========================================
// // // //   const loadManualSlots = async (requestId, token) => {
// // // //     try {
// // // //       const response = await fetch(
// // // //         `${BASE_URL}/Tutor/available-reschedule-slots/${requestId}`,
// // // //         {
// // // //           method: "GET",
// // // //           headers: {
// // // //             Authorization: `Bearer ${token}`,
// // // //             Accept: "application/json",
// // // //           },
// // // //         }
// // // //       );

// // // //       const result = await getResponseData(response);

// // // //       if (response.ok) {
// // // //         const slots = Array.isArray(result)
// // // //           ? result
// // // //           : Array.isArray(result.data)
// // // //           ? result.data
// // // //           : [];

// // // //         setAvailableSlots(slots);
// // // //         setSlotModalVisible(true);
// // // //       } else {
// // // //         Alert.alert(
// // // //           "Error",
// // // //           result.message || "Failed to fetch alternative slots."
// // // //         );
// // // //       }
// // // //     } catch (error) {
// // // //       console.log("Manual Slots Error:", error);
// // // //       Alert.alert("Error", error.message);
// // // //     }
// // // //   };

// // // //   // =========================================
// // // //   // SELECT MANUAL SLOT
// // // //   // =========================================
// // // //   const selectSlot = async (slot, pickedDate) => {
// // // //     try {
// // // //       const token = await getToken();

// // // //       if (!token) return;

// // // //       const formattedDate = pickedDate.toISOString();

// // // //       const body = {
// // // //         requestId: selectedRequestId,
// // // //         day: slot.day,
// // // //         time: slot.time,
// // // //         classDate: formattedDate,
// // // //         requestType: actionType,
// // // //       };

// // // //       const response = await fetch(`${BASE_URL}/Tutor/manual-schedule`, {
// // // //         method: "POST",
// // // //         headers: {
// // // //           "Content-Type": "application/json",
// // // //           Authorization: `Bearer ${token}`,
// // // //         },
// // // //         body: JSON.stringify(body),
// // // //       });

// // // //       const result = await getResponseData(response);

// // // //       if (response.ok && result.success) {
// // // //         Alert.alert(
// // // //           "Success",
// // // //           result.message || "Schedule request sent successfully."
// // // //         );

// // // //         setSlotModalVisible(false);
// // // //         setSelectedSlot(null);

// // // //         await fetchAllClasses(false);
// // // //       } else {
// // // //         Alert.alert(
// // // //           "Error",
// // // //           result.message || "Failed to submit selected slot."
// // // //         );
// // // //       }
// // // //     } catch (error) {
// // // //       console.log("Select Slot Error:", error);
// // // //       Alert.alert("Error", error.message);
// // // //     }
// // // //   };

// // // //   // =========================================
// // // //   // BADGE COLORS
// // // //   // =========================================
// // // //   const getBadgeStyle = (type) => {
// // // //     switch (type?.toLowerCase()) {
// // // //       case "reschedule":
// // // //         return {
// // // //           bg: "#FFF7ED",
// // // //           border: "#FFEDD5",
// // // //           text: "#C2410C",
// // // //         };

// // // //       case "preschedule":
// // // //         return {
// // // //           bg: "#F0FDF4",
// // // //           border: "#DCFCE7",
// // // //           text: "#15803D",
// // // //         };

// // // //       default:
// // // //         return {
// // // //           bg: "#EFF6FF",
// // // //           border: "#DBEAFE",
// // // //           text: "#1D4ED8",
// // // //         };
// // // //     }
// // // //   };

// // // //   // =========================================
// // // //   // RENDER MANUAL SLOT
// // // //   // =========================================
// // // //   const renderSlot = ({ item }) => (
// // // //     <TouchableOpacity
// // // //       style={styles.slotCard}
// // // //       activeOpacity={0.7}
// // // //       onPress={() => {
// // // //         setSelectedSlot(item);
// // // //         setShowDatePicker(true);
// // // //       }}
// // // //     >
// // // //       <View style={styles.slotHeaderRow}>
// // // //         <View style={styles.slotBadge}>
// // // //           <Icon name="event" size={15} color={PRIMARY} />
// // // //           <Text style={styles.slotDayText}>{item.day || "N/A"}</Text>
// // // //         </View>

// // // //         <Icon name="chevron-right" size={20} color="#94A3B8" />
// // // //       </View>

// // // //       <View style={styles.slotTimeRow}>
// // // //         <Icon name="schedule" size={16} color="#64748B" />
// // // //         <Text style={styles.slotTimeText}>{item.time || "N/A"}</Text>
// // // //       </View>
// // // //     </TouchableOpacity>
// // // //   );

// // // //   // =========================================
// // // //   // RENDER CLASS CARD
// // // //   // =========================================
// // // //   const renderItem = ({ item }) => {
// // // //     const badge = getBadgeStyle(item.request_type);

// // // //     const isItemProcessing =
// // // //       Number(processingId) === Number(item.request_id);

// // // //     const classStatus = getClassStatus(item);

// // // //     const isCompleted = classStatus.toLowerCase() === "complete";

// // // //     const isCancelled = classStatus.toLowerCase() === "cancelled";

// // // //     const isAccepted = classStatus.toLowerCase() === "accepted";

// // // //     const canComplete = isAccepted && !isCompleted;

// // // //     const canCancel = isAccepted;

// // // //     const canReschedule = isAccepted;

// // // //     return (
// // // //       <View style={styles.card}>
// // // //         {/* CARD HEADER */}
// // // //         <View style={styles.cardHeader}>
// // // //           <View style={styles.courseContainer}>
// // // //             <Text style={styles.courseTitle} numberOfLines={2}>
// // // //               {item.course_name || "General Subject"}
// // // //             </Text>

// // // //             <View style={styles.studentRow}>
// // // //               <Icon name="person-outline" size={15} color="#64748B" />

// // // //               <Text style={styles.studentName}>
// // // //                 {item.student_name || "Student"}
// // // //               </Text>
// // // //             </View>
// // // //           </View>

// // // //           <View
// // // //             style={[
// // // //               styles.typeBadge,
// // // //               {
// // // //                 backgroundColor: badge.bg,
// // // //                 borderColor: badge.border,
// // // //               },
// // // //             ]}
// // // //           >
// // // //             <Text style={[styles.typeBadgeText, { color: badge.text }]}>
// // // //               {item.request_type || "Normal"}
// // // //             </Text>
// // // //           </View>
// // // //         </View>

// // // //         <View style={styles.divider} />

// // // //         {/* CLASS DETAILS */}
// // // //         <View style={styles.metaGrid}>
// // // //           <View style={styles.metaItem}>
// // // //             <Icon name="event" size={16} color="#64748B" />

// // // //             <Text style={styles.metaText}>
// // // //               {item.class_date || "N/A"}
// // // //             </Text>
// // // //           </View>

// // // //           <View style={styles.metaItem}>
// // // //             <Icon name="calendar-today" size={16} color="#64748B" />

// // // //             <Text style={styles.metaText}>
// // // //               {item.day || "N/A"}
// // // //             </Text>
// // // //           </View>

// // // //           <View style={styles.metaItemFull}>
// // // //             <Icon name="access-time" size={16} color={PRIMARY} />

// // // //             <Text style={styles.timeHighlightText}>
// // // //               {item.time || "N/A"}
// // // //             </Text>
// // // //           </View>
// // // //         </View>

// // // //         {/* CLASS STATUS */}
// // // //         <View style={styles.statusContainer}>
// // // //           <Text style={styles.statusLabel}>Class Status</Text>

// // // //           <View
// // // //             style={[
// // // //               styles.statusBadge,
// // // //               {
// // // //                 backgroundColor: isCompleted
// // // //                   ? "#DCFCE7"
// // // //                   : isCancelled
// // // //                   ? "#FEE2E2"
// // // //                   : "#DBEAFE",
// // // //               },
// // // //             ]}
// // // //           >
// // // //             <Icon
// // // //               name={
// // // //                 isCompleted
// // // //                   ? "check-circle"
// // // //                   : isCancelled
// // // //                   ? "cancel"
// // // //                   : "schedule"
// // // //               }
// // // //               size={14}
// // // //               color={
// // // //                 isCompleted
// // // //                   ? "#15803D"
// // // //                   : isCancelled
// // // //                   ? "#DC2626"
// // // //                   : "#1D4ED8"
// // // //               }
// // // //             />

// // // //             <Text
// // // //               style={[
// // // //                 styles.statusText,
// // // //                 {
// // // //                   color: isCompleted
// // // //                     ? "#15803D"
// // // //                     : isCancelled
// // // //                     ? "#DC2626"
// // // //                     : "#1D4ED8",
// // // //                 },
// // // //               ]}
// // // //             >
// // // //               {classStatus}
// // // //             </Text>
// // // //           </View>
// // // //         </View>

// // // //         {/* ACTION BUTTONS */}
// // // //         <View style={styles.actionContainer}>
// // // //           {isItemProcessing ? (
// // // //             <View style={styles.processingBox}>
// // // //               <ActivityIndicator size="small" color={PRIMARY} />

// // // //               <Text style={styles.processingText}>
// // // //                 Updating class...
// // // //               </Text>
// // // //             </View>
// // // //           ) : (
// // // //             <>
// // // //               {/* COMPLETE AND CANCEL */}
// // // //               <View style={styles.primaryActionRow}>
// // // //                 <TouchableOpacity
// // // //                   style={[
// // // //                     styles.heldBtn,
// // // //                     !canComplete && styles.disabledBtn,
// // // //                   ]}
// // // //                   activeOpacity={0.8}
// // // //                   disabled={!canComplete}
// // // //                   onPress={() => heldClass(item.request_id)}
// // // //                 >
// // // //                   <Icon
// // // //                     name={isCompleted ? "check-circle" : "check-circle-outline"}
// // // //                     size={17}
// // // //                     color="#FFFFFF"
// // // //                     style={{ marginRight: 4 }}
// // // //                   />

// // // //                   <Text style={styles.heldText}>
// // // //                     {isCompleted ? "Completed" : "Mark Complete"}
// // // //                   </Text>
// // // //                 </TouchableOpacity>

// // // //                 <TouchableOpacity
// // // //                   style={[
// // // //                     styles.cancelBtn,
// // // //                     !canCancel && styles.disabledCancelBtn,
// // // //                   ]}
// // // //                   activeOpacity={0.8}
// // // //                   disabled={!canCancel}
// // // //                   onPress={() => cancelClass(item.request_id)}
// // // //                 >
// // // //                   <Icon
// // // //                     name="close"
// // // //                     size={16}
// // // //                     color={canCancel ? "#EF4444" : "#94A3B8"}
// // // //                   />

// // // //                   <Text
// // // //                     style={[
// // // //                       styles.cancelText,
// // // //                       !canCancel && { color: "#94A3B8" },
// // // //                     ]}
// // // //                   >
// // // //                     Cancel
// // // //                   </Text>
// // // //                 </TouchableOpacity>
// // // //               </View>

// // // //               {/* RESCHEDULE AND PRESCHEDULE */}
// // // //               <View style={styles.secondaryActionRow}>
// // // //                 <TouchableOpacity
// // // //                   style={[
// // // //                     styles.secondaryBtn,
// // // //                     !canReschedule && styles.disabledSecondaryBtn,
// // // //                   ]}
// // // //                   disabled={!canReschedule}
// // // //                   activeOpacity={0.7}
// // // //                   onPress={() =>
// // // //                     handleScheduleProcess(
// // // //                       item.request_id,
// // // //                       "Reschedule"
// // // //                     )
// // // //                   }
// // // //                 >
// // // //                   <Icon
// // // //                     name="update"
// // // //                     size={15}
// // // //                     color={canReschedule ? PRIMARY : "#94A3B8"}
// // // //                   />

// // // //                   <Text
// // // //                     style={[
// // // //                       styles.secondaryText,
// // // //                       !canReschedule && { color: "#94A3B8" },
// // // //                     ]}
// // // //                   >
// // // //                     Reschedule
// // // //                   </Text>
// // // //                 </TouchableOpacity>

// // // //                 <TouchableOpacity
// // // //                   style={[
// // // //                     styles.secondaryBtn,
// // // //                     !canReschedule && styles.disabledSecondaryBtn,
// // // //                   ]}
// // // //                   disabled={!canReschedule}
// // // //                   activeOpacity={0.7}
// // // //                   onPress={() =>
// // // //                     handleScheduleProcess(
// // // //                       item.request_id,
// // // //                       "Preschedule"
// // // //                     )
// // // //                   }
// // // //                 >
// // // //                   <Icon
// // // //                     name="fast-forward"
// // // //                     size={15}
// // // //                     color={canReschedule ? PRIMARY : "#94A3B8"}
// // // //                   />

// // // //                   <Text
// // // //                     style={[
// // // //                       styles.secondaryText,
// // // //                       !canReschedule && { color: "#94A3B8" },
// // // //                     ]}
// // // //                   >
// // // //                     Preschedule
// // // //                   </Text>
// // // //                 </TouchableOpacity>
// // // //               </View>
// // // //             </>
// // // //           )}
// // // //         </View>
// // // //       </View>
// // // //     );
// // // //   };

// // // //   // =========================================
// // // //   // MAIN UI
// // // //   // =========================================
// // // //   return (
// // // //     <SafeAreaView style={styles.container}>
// // // //       <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

// // // //       {/* HEADER */}
// // // //       <View style={styles.header}>
// // // //         <TouchableOpacity
// // // //           style={styles.iconBtn}
// // // //           onPress={() => navigation.goBack()}
// // // //         >
// // // //           <Icon name="arrow-back-ios" size={20} color="#0F172A" />
// // // //         </TouchableOpacity>

// // // //         <View style={styles.headerCenter}>
// // // //           <Image
// // // //             source={require("../../../assets/images/logo.png")}
// // // //             style={styles.logoImage}
// // // //           />

// // // //           <Text style={styles.headerTitle}>House of Tutor</Text>
// // // //         </View>

// // // //         <TouchableOpacity
// // // //           style={styles.iconBtn}
// // // //           onPress={() => fetchAllClasses()}
// // // //         >
// // // //           <Icon name="refresh" size={22} color="#0F172A" />
// // // //         </TouchableOpacity>
// // // //       </View>

// // // //       {/* CLASSES */}
// // // //       {loading ? (
// // // //         <View style={styles.centerContainer}>
// // // //           <ActivityIndicator size="large" color={PRIMARY} />

// // // //           <Text style={styles.loadingText}>
// // // //             Fetching your schedule...
// // // //           </Text>
// // // //         </View>
// // // //       ) : (
// // // //         <FlatList
// // // //           data={classData}
// // // //           keyExtractor={(item, index) =>
// // // //             item.request_id?.toString() || index.toString()
// // // //           }
// // // //           renderItem={renderItem}
// // // //           contentContainerStyle={styles.listPadding}
// // // //           showsVerticalScrollIndicator={false}
// // // //           refreshing={loading}
// // // //           onRefresh={() => fetchAllClasses()}
// // // //           ListEmptyComponent={
// // // //             <View style={styles.emptyContainer}>
// // // //               <View style={styles.emptyIconBg}>
// // // //                 <Icon name="event-busy" size={36} color="#94A3B8" />
// // // //               </View>

// // // //               <Text style={styles.emptyTitle}>
// // // //                 No Classes Scheduled
// // // //               </Text>

// // // //               <Text style={styles.emptyText}>
// // // //                 You currently have no active or requested classes on your
// // // //                 schedule.
// // // //               </Text>
// // // //             </View>
// // // //           }
// // // //         />
// // // //       )}

// // // //       {/* MANUAL SLOT MODAL */}
// // // //       <Modal
// // // //         visible={slotModalVisible}
// // // //         transparent
// // // //         animationType="slide"
// // // //         onRequestClose={() => setSlotModalVisible(false)}
// // // //       >
// // // //         <View style={styles.modalOverlay}>
// // // //           <View style={styles.modalSheet}>
// // // //             <View style={styles.modalHandle} />

// // // //             <Text style={styles.modalTitle}>
// // // //               Select Available Slot
// // // //             </Text>

// // // //             <Text style={styles.modalSubtitle}>
// // // //               {actionType === "Reschedule"
// // // //                 ? "Choose a manual fallback slot to request a reschedule."
// // // //                 : "Choose a manual fallback slot to request a preschedule."}
// // // //             </Text>

// // // //             <FlatList
// // // //               data={availableSlots}
// // // //               keyExtractor={(item, index) => index.toString()}
// // // //               renderItem={renderSlot}
// // // //               contentContainerStyle={{ paddingVertical: 12 }}
// // // //               ListEmptyComponent={
// // // //                 <View style={styles.emptyContainerModal}>
// // // //                   <Text style={styles.emptyText}>
// // // //                     No alternative slots available.
// // // //                   </Text>
// // // //                 </View>
// // // //               }
// // // //             />

// // // //             {/* DATE PICKER */}
// // // //             {showDatePicker && (
// // // //               <DateTimePicker
// // // //                 value={selectedDate}
// // // //                 mode="date"
// // // //                 display={
// // // //                   Platform.OS === "ios" ? "spinner" : "calendar"
// // // //                 }
// // // //                 minimumDate={new Date()}
// // // //                 onChange={(event, date) => {
// // // //                   setShowDatePicker(false);

// // // //                   if (
// // // //                     event.type !== "dismissed" &&
// // // //                     date &&
// // // //                     selectedSlot
// // // //                   ) {
// // // //                     setSelectedDate(date);
// // // //                     selectSlot(selectedSlot, date);
// // // //                   }
// // // //                 }}
// // // //               />
// // // //             )}

// // // //             <TouchableOpacity
// // // //               style={styles.closeBtn}
// // // //               activeOpacity={0.8}
// // // //               onPress={() => {
// // // //                 setSlotModalVisible(false);
// // // //                 setShowDatePicker(false);
// // // //               }}
// // // //             >
// // // //               <Text style={styles.closeBtnText}>
// // // //                 Close Modal
// // // //               </Text>
// // // //             </TouchableOpacity>
// // // //           </View>
// // // //         </View>
// // // //       </Modal>
// // // //     </SafeAreaView>
// // // //   );
// // // // };

// // // // export default TutorAllClasses;

// // // // // =========================================
// // // // // STYLES
// // // // // =========================================
// // // // const styles = StyleSheet.create({
// // // //   container: {
// // // //     flex: 1,
// // // //     backgroundColor: "#F8FAFC",
// // // //   },

// // // //   header: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     justifyContent: "space-between",
// // // //     paddingHorizontal: 16,
// // // //     paddingVertical: 12,
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderBottomWidth: 1,
// // // //     borderBottomColor: "#E2E8F0",
// // // //     elevation: 2,
// // // //   },

// // // //   iconBtn: {
// // // //     padding: 7,
// // // //     borderRadius: 8,
// // // //     backgroundColor: "#F1F5F9",
// // // //   },

// // // //   headerCenter: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //   },

// // // //   logoImage: {
// // // //     width: 24,
// // // //     height: 24,
// // // //     resizeMode: "contain",
// // // //     marginRight: 8,
// // // //   },

// // // //   headerTitle: {
// // // //     fontSize: 16,
// // // //     fontWeight: "700",
// // // //     color: colors.primary || "#1E8E7E",
// // // //   },

// // // //   listPadding: {
// // // //     padding: 16,
// // // //     paddingBottom: 40,
// // // //   },

// // // //   centerContainer: {
// // // //     flex: 1,
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     padding: 24,
// // // //   },

// // // //   loadingText: {
// // // //     marginTop: 12,
// // // //     fontSize: 14,
// // // //     color: "#64748B",
// // // //     fontWeight: "500",
// // // //   },

// // // //   card: {
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderRadius: 16,
// // // //     padding: 16,
// // // //     marginBottom: 16,
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //     elevation: 3,
// // // //   },

// // // //   cardHeader: {
// // // //     flexDirection: "row",
// // // //     justifyContent: "space-between",
// // // //     alignItems: "flex-start",
// // // //   },

// // // //   courseContainer: {
// // // //     flex: 1,
// // // //     marginRight: 8,
// // // //   },

// // // //   courseTitle: {
// // // //     fontSize: 16,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //     marginBottom: 4,
// // // //   },

// // // //   studentRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //   },

// // // //   studentName: {
// // // //     fontSize: 13,
// // // //     color: "#64748B",
// // // //     fontWeight: "500",
// // // //     marginLeft: 4,
// // // //   },

// // // //   typeBadge: {
// // // //     paddingHorizontal: 10,
// // // //     paddingVertical: 4,
// // // //     borderRadius: 20,
// // // //     borderWidth: 1,
// // // //   },

// // // //   typeBadgeText: {
// // // //     fontSize: 11,
// // // //     fontWeight: "700",
// // // //     textTransform: "uppercase",
// // // //   },

// // // //   divider: {
// // // //     height: 1,
// // // //     backgroundColor: "#F1F5F9",
// // // //     marginVertical: 12,
// // // //   },

// // // //   metaGrid: {
// // // //     flexDirection: "row",
// // // //     flexWrap: "wrap",
// // // //     gap: 10,
// // // //     marginBottom: 12,
// // // //   },

// // // //   metaItem: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     backgroundColor: "#F8FAFC",
// // // //     paddingHorizontal: 10,
// // // //     paddingVertical: 7,
// // // //     borderRadius: 8,
// // // //     borderWidth: 1,
// // // //     borderColor: "#F1F5F9",
// // // //   },

// // // //   metaItemFull: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     backgroundColor: "#EFF6FF",
// // // //     paddingHorizontal: 10,
// // // //     paddingVertical: 7,
// // // //     borderRadius: 8,
// // // //     borderWidth: 1,
// // // //     borderColor: "#DBEAFE",
// // // //   },

// // // //   metaText: {
// // // //     fontSize: 12,
// // // //     color: "#475569",
// // // //     marginLeft: 6,
// // // //     fontWeight: "500",
// // // //   },

// // // //   timeHighlightText: {
// // // //     fontSize: 12,
// // // //     color: colors.primary || "#1E8E7E",
// // // //     marginLeft: 6,
// // // //     fontWeight: "700",
// // // //   },

// // // //   statusContainer: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     justifyContent: "space-between",
// // // //     marginBottom: 14,
// // // //     paddingVertical: 9,
// // // //     paddingHorizontal: 10,
// // // //     backgroundColor: "#F8FAFC",
// // // //     borderRadius: 8,
// // // //   },

// // // //   statusLabel: {
// // // //     fontSize: 12,
// // // //     color: "#64748B",
// // // //     fontWeight: "600",
// // // //   },

// // // //   statusBadge: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     paddingHorizontal: 9,
// // // //     paddingVertical: 5,
// // // //     borderRadius: 20,
// // // //     gap: 5,
// // // //   },

// // // //   statusText: {
// // // //     fontSize: 11,
// // // //     fontWeight: "700",
// // // //     textTransform: "capitalize",
// // // //   },

// // // //   actionContainer: {
// // // //     marginTop: 4,
// // // //   },

// // // //   primaryActionRow: {
// // // //     flexDirection: "row",
// // // //     marginBottom: 8,
// // // //   },

// // // //   secondaryActionRow: {
// // // //     flexDirection: "row",
// // // //     gap: 8,
// // // //   },

// // // //   heldBtn: {
// // // //     flex: 2,
// // // //     flexDirection: "row",
// // // //     backgroundColor: colors.primary || "#1E8E7E",
// // // //     paddingVertical: 11,
// // // //     borderRadius: 10,
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     marginRight: 8,
// // // //   },

// // // //   heldText: {
// // // //     color: "#FFFFFF",
// // // //     fontSize: 13,
// // // //     fontWeight: "600",
// // // //   },

// // // //   disabledBtn: {
// // // //     backgroundColor: "#94A3B8",
// // // //   },

// // // //   cancelBtn: {
// // // //     flex: 1,
// // // //     flexDirection: "row",
// // // //     backgroundColor: "#FEF2F2",
// // // //     borderWidth: 1,
// // // //     borderColor: "#FCA5A5",
// // // //     paddingVertical: 11,
// // // //     borderRadius: 10,
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //   },

// // // //   disabledCancelBtn: {
// // // //     backgroundColor: "#F1F5F9",
// // // //     borderColor: "#E2E8F0",
// // // //   },

// // // //   cancelText: {
// // // //     color: "#EF4444",
// // // //     fontSize: 13,
// // // //     fontWeight: "600",
// // // //   },

// // // //   secondaryBtn: {
// // // //     flex: 1,
// // // //     flexDirection: "row",
// // // //     borderWidth: 1,
// // // //     borderColor: colors.primary || "#1E8E7E",
// // // //     backgroundColor: "#FFFFFF",
// // // //     paddingVertical: 9,
// // // //     borderRadius: 8,
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     gap: 4,
// // // //   },

// // // //   secondaryText: {
// // // //     color: colors.primary || "#1E8E7E",
// // // //     fontSize: 12,
// // // //     fontWeight: "600",
// // // //   },

// // // //   disabledSecondaryBtn: {
// // // //     borderColor: "#CBD5E1",
// // // //     backgroundColor: "#F8FAFC",
// // // //   },

// // // //   processingBox: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //     paddingVertical: 12,
// // // //     backgroundColor: "#F1F5F9",
// // // //     borderRadius: 8,
// // // //   },

// // // //   processingText: {
// // // //     marginLeft: 8,
// // // //     fontSize: 12,
// // // //     color: "#64748B",
// // // //     fontWeight: "500",
// // // //   },

// // // //   emptyContainer: {
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //     paddingVertical: 60,
// // // //     paddingHorizontal: 24,
// // // //   },

// // // //   emptyIconBg: {
// // // //     width: 64,
// // // //     height: 64,
// // // //     borderRadius: 32,
// // // //     backgroundColor: "#F1F5F9",
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     marginBottom: 12,
// // // //   },

// // // //   emptyTitle: {
// // // //     fontSize: 16,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //     marginBottom: 4,
// // // //   },

// // // //   emptyText: {
// // // //     textAlign: "center",
// // // //     fontSize: 13,
// // // //     color: "#64748B",
// // // //     lineHeight: 18,
// // // //   },

// // // //   emptyContainerModal: {
// // // //     paddingVertical: 24,
// // // //     alignItems: "center",
// // // //   },

// // // //   modalOverlay: {
// // // //     flex: 1,
// // // //     justifyContent: "flex-end",
// // // //     backgroundColor: "rgba(15, 23, 42, 0.5)",
// // // //   },

// // // //   modalSheet: {
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderTopLeftRadius: 24,
// // // //     borderTopRightRadius: 24,
// // // //     padding: 20,
// // // //     paddingTop: 12,
// // // //     maxHeight: "80%",
// // // //   },

// // // //   modalHandle: {
// // // //     width: 36,
// // // //     height: 4,
// // // //     backgroundColor: "#CBD5E1",
// // // //     borderRadius: 2,
// // // //     alignSelf: "center",
// // // //     marginBottom: 16,
// // // //   },

// // // //   modalTitle: {
// // // //     fontSize: 18,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //     marginBottom: 4,
// // // //   },

// // // //   modalSubtitle: {
// // // //     fontSize: 13,
// // // //     color: "#64748B",
// // // //     marginBottom: 12,
// // // //   },

// // // //   slotCard: {
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //     backgroundColor: "#F8FAFC",
// // // //     borderRadius: 12,
// // // //     padding: 14,
// // // //     marginBottom: 10,
// // // //   },

// // // //   slotHeaderRow: {
// // // //     flexDirection: "row",
// // // //     justifyContent: "space-between",
// // // //     alignItems: "center",
// // // //     marginBottom: 6,
// // // //   },

// // // //   slotBadge: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //   },

// // // //   slotDayText: {
// // // //     fontSize: 14,
// // // //     fontWeight: "700",
// // // //     color: colors.primary || "#1E8E7E",
// // // //     marginLeft: 6,
// // // //   },

// // // //   slotTimeRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     gap: 6,
// // // //   },

// // // //   slotTimeText: {
// // // //     fontSize: 13,
// // // //     color: "#334155",
// // // //     fontWeight: "500",
// // // //   },

// // // //   closeBtn: {
// // // //     backgroundColor: "#F1F5F9",
// // // //     paddingVertical: 14,
// // // //     alignItems: "center",
// // // //     borderRadius: 12,
// // // //     marginTop: 8,
// // // //   },

// // // //   closeBtnText: {
// // // //     color: "#334155",
// // // //     fontWeight: "600",
// // // //     fontSize: 14,
// // // //   },
// // // // });







































// // // // import React, { useEffect, useState } from "react";
// // // // import {
// // // //   View,
// // // //   Text,
// // // //   StyleSheet,
// // // //   SafeAreaView,
// // // //   FlatList,
// // // //   TouchableOpacity,
// // // //   Image,
// // // //   ActivityIndicator,
// // // //   Alert,
// // // //   Modal,
// // // //   StatusBar,
// // // //   Platform,
// // // // } from "react-native";
// // // // import Icon from "react-native-vector-icons/MaterialIcons";
// // // // import AsyncStorage from "@react-native-async-storage/async-storage";
// // // // import DateTimePicker from "@react-native-community/datetimepicker";

// // // // import colors from "../utils/colors";
// // // // import { BASE_URL } from "../../config/api";

// // // // const TutorAllClasses = ({ navigation }) => {
// // // //   const [classData, setClassData] = useState([]);
// // // //   const [loading, setLoading] = useState(true);
// // // //   const [processingId, setProcessingId] = useState(null);

// // // //   const [slotModalVisible, setSlotModalVisible] = useState(false);
// // // //   const [availableSlots, setAvailableSlots] = useState([]);
// // // //   const [selectedRequestId, setSelectedRequestId] = useState(null);
// // // //   const [actionType, setActionType] = useState(""); // "Reschedule" or "Preschedule"

// // // //   // DATE PICKER STATES
// // // //   const [selectedDate, setSelectedDate] = useState(new Date());
// // // //   const [showDatePicker, setShowDatePicker] = useState(false);
// // // //   const [selectedSlot, setSelectedSlot] = useState(null);

// // // //   useEffect(() => {
// // // //     fetchAllClasses();
// // // //   }, []);

// // // //   // =========================================
// // // //   // FETCH ALL CLASSES
// // // //   // =========================================
// // // //   const fetchAllClasses = async () => {
// // // //     try {
// // // //       setLoading(true);
// // // //       const token = await AsyncStorage.getItem("token");

// // // //       if (!token) {
// // // //         Alert.alert("Authentication Error", "User session not found. Please log in again.");
// // // //         return;
// // // //       }

// // // //       const response = await fetch(`${BASE_URL}/Tutor/all-classes`, {
// // // //         method: "GET",
// // // //         headers: {
// // // //           Authorization: `Bearer ${token}`,
// // // //           "Content-Type": "application/json",
// // // //         },
// // // //       });

// // // //       const result = await response.json();

// // // //       if (response.ok && result.success) {
// // // //         setClassData(result.data || []);
// // // //       } else {
// // // //         Alert.alert("Error", result.message || "Failed to load scheduled classes.");
// // // //         setClassData([]);
// // // //       }
// // // //     } catch (error) {
// // // //       console.log("Fetch Error:", error);
// // // //       Alert.alert("Network Error", error.message || "Unable to connect to server.");
// // // //     } finally {
// // // //       setLoading(false);
// // // //     }
// // // //   };

// // // //   // =========================================
// // // //   // HELD — marks class as Complete
// // // //   // =========================================
// // // //   const heldClass = async (requestId) => {
// // // //     try {
// // // //       setProcessingId(requestId);
// // // //       const token = await AsyncStorage.getItem("token");
// // // //       if (!token) {
// // // //         Alert.alert("Error", "User not logged in");
// // // //         return;
// // // //       }

// // // //       const response = await fetch(`${BASE_URL}/Tutor/complete-class/${requestId}`, {
// // // //         method: "PUT",
// // // //         headers: {
// // // //           Authorization: `Bearer ${token}`,
// // // //         },
// // // //       });

// // // //       const text = await response.text();
// // // //       let data = {};
// // // //       try {
// // // //         data = text ? JSON.parse(text) : {};
// // // //       } catch {}

// // // //       if (response.ok && data.success) {
// // // //         Alert.alert("Success", data.message || "Class marked as completed.");
// // // //         fetchAllClasses();
// // // //       } else {
// // // //         Alert.alert("Error", data.message || "Failed to mark class as completed.");
// // // //       }
// // // //     } catch (error) {
// // // //       console.log("Held Error:", error);
// // // //       Alert.alert("Error", error.message);
// // // //     } finally {
// // // //       setProcessingId(null);
// // // //     }
// // // //   };

// // // //   // =========================================
// // // //   // CANCEL — marks class as Cancelled
// // // //   // =========================================
// // // //   const cancelClass = async (requestId) => {
// // // //     Alert.alert(
// // // //       "Cancel Session",
// // // //       "Are you sure you want to cancel this class session?",
// // // //       [
// // // //         { text: "Keep Session", style: "cancel" },
// // // //         {
// // // //           text: "Yes, Cancel",
// // // //           style: "destructive",
// // // //           onPress: async () => {
// // // //             try {
// // // //               setProcessingId(requestId);
// // // //               const token = await AsyncStorage.getItem("token");
// // // //               if (!token) {
// // // //                 Alert.alert("Error", "User not logged in");
// // // //                 return;
// // // //               }

// // // //               const response = await fetch(`${BASE_URL}/Tutor/cancel-class/${requestId}`, {
// // // //                 method: "PUT",
// // // //                 headers: {
// // // //                   Authorization: `Bearer ${token}`,
// // // //                 },
// // // //               });

// // // //               const text = await response.text();
// // // //               let data = {};
// // // //               try {
// // // //                 data = text ? JSON.parse(text) : {};
// // // //               } catch {}

// // // //               if (response.ok && data.success) {
// // // //                 Alert.alert("Cancelled", data.message || "Class has been cancelled.");
// // // //                 fetchAllClasses();
// // // //               } else {
// // // //                 Alert.alert("Error", data.message || "Failed to cancel class.");
// // // //               }
// // // //             } catch (error) {
// // // //               console.log("Cancel Error:", error);
// // // //               Alert.alert("Error", error.message);
// // // //             } finally {
// // // //               setProcessingId(null);
// // // //             }
// // // //           },
// // // //         },
// // // //       ]
// // // //     );
// // // //   };

// // // //   // =========================================
// // // //   // INITIAL PROCESS FOR RE/PRE-SCHEDULE
// // // //   // =========================================
// // // //   const handleScheduleProcess = async (requestId, type) => {
// // // //     try {
// // // //       setProcessingId(requestId);
// // // //       const token = await AsyncStorage.getItem("token");
      
// // // //       const endpoint = type === "Reschedule" ? "reschedule" : "preschedule";

// // // //       const response = await fetch(`${BASE_URL}/Tutor/${endpoint}`, {
// // // //         method: "POST",
// // // //         headers: {
// // // //           "Content-Type": "application/json",
// // // //           Authorization: `Bearer ${token}`,
// // // //         },
// // // //         body: JSON.stringify({ requestId: requestId }),
// // // //       });

// // // //       const result = await response.json();

// // // //       if (response.ok && result.success) {
// // // //         if (result.autoScheduled) {
// // // //           Alert.alert("Success", result.message || "Class automatically updated!");
// // // //           fetchAllClasses();
// // // //         } else if (result.manualRequired) {
// // // //           Alert.alert("Notice", result.message);
// // // //           setSelectedRequestId(requestId);
// // // //           setActionType(type);
// // // //           await loadManualSlots(requestId, token);
// // // //         }
// // // //       } else {
// // // //         Alert.alert("Error", result.message || "Operation failed");
// // // //       }
// // // //     } catch (error) {
// // // //       console.log("Schedule Process Error:", error);
// // // //       Alert.alert("Error", error.message);
// // // //     } finally {
// // // //       setProcessingId(null);
// // // //     }
// // // //   };

// // // //   // =========================================
// // // //   // GET MANUAL SLOTS (Fallback Mode)
// // // //   // =========================================
// // // //   const loadManualSlots = async (requestId, token) => {
// // // //     try {
// // // //       const response = await fetch(`${BASE_URL}/Tutor/available-reschedule-slots/${requestId}`, {
// // // //         method: "GET",
// // // //         headers: {
// // // //           Authorization: `Bearer ${token}`,
// // // //         },
// // // //       });

// // // //       const text = await response.text();
// // // //       let data = [];
// // // //       try {
// // // //         data = text ? JSON.parse(text) : [];
// // // //       } catch {}

// // // //       if (response.ok) {
// // // //         setAvailableSlots(Array.isArray(data) ? data : []);
// // // //         setSlotModalVisible(true);
// // // //       } else {
// // // //         Alert.alert("Error", "Failed to fetch alternative available slots");
// // // //       }
// // // //     } catch (error) {
// // // //       console.log(error);
// // // //       Alert.alert("Error", error.message);
// // // //     }
// // // //   };

// // // //   // =========================================
// // // //   // SUBMIT MANUAL SCHEDULE SELECTION
// // // //   // =========================================
// // // //   const selectSlot = async (slot, pickedDate) => {
// // // //     try {
// // // //       const token = await AsyncStorage.getItem("token");
// // // //       const formattedDate = pickedDate.toISOString();

// // // //       const body = {
// // // //         requestId: selectedRequestId,
// // // //         day: slot.day,
// // // //         time: slot.time,
// // // //         classDate: formattedDate,
// // // //         requestType: actionType,
// // // //       };

// // // //       const response = await fetch(`${BASE_URL}/Tutor/manual-schedule`, {
// // // //         method: "POST",
// // // //         headers: {
// // // //           "Content-Type": "application/json",
// // // //           Authorization: `Bearer ${token}`,
// // // //         },
// // // //         body: JSON.stringify(body),
// // // //       });

// // // //       const result = await response.json();

// // // //       if (response.ok && result.success) {
// // // //         Alert.alert("Success", result.message || "Schedule request sent to student successfully.");
// // // //         setSlotModalVisible(false);
// // // //         fetchAllClasses();
// // // //       } else {
// // // //         Alert.alert("Error", result.message || "Failed to book manual selection slot.");
// // // //       }
// // // //     } catch (error) {
// // // //       console.log(error);
// // // //       Alert.alert("Error", error.message);
// // // //     }
// // // //   };

// // // //   // =========================================
// // // //   // RENDER HELPER: BADGE COLOR
// // // //   // =========================================
// // // //   const getBadgeStyle = (type) => {
// // // //     switch (type?.toLowerCase()) {
// // // //       case "reschedule":
// // // //         return { bg: "#FFF7ED", border: "#FFEDD5", text: "#C2410C" };
// // // //       case "preschedule":
// // // //         return { bg: "#F0FDF4", border: "#DCFCE7", text: "#15803D" };
// // // //       default:
// // // //         return { bg: "#EFF6FF", border: "#DBEAFE", text: "#1D4ED8" };
// // // //     }
// // // //   };

// // // //   // =========================================
// // // //   // RENDER SLOT ITEM
// // // //   // =========================================
// // // //   const renderSlot = ({ item }) => (
// // // //     <TouchableOpacity
// // // //       style={styles.slotCard}
// // // //       activeOpacity={0.7}
// // // //       onPress={() => {
// // // //         setSelectedSlot(item);
// // // //         setShowDatePicker(true);
// // // //       }}
// // // //     >
// // // //       <View style={styles.slotHeaderRow}>
// // // //         <View style={styles.slotBadge}>
// // // //           <Icon name="event" size={14} color={colors.primary || "#2563EB"} />
// // // //           <Text style={styles.slotDayText}>{item.day}</Text>
// // // //         </View>
// // // //         <Icon name="chevron-right" size={20} color="#94A3B8" />
// // // //       </View>
// // // //       <View style={styles.slotTimeRow}>
// // // //         <Icon name="schedule" size={16} color="#64748B" style={{ marginRight: 6 }} />
// // // //         <Text style={styles.slotTimeText}>{item.time}</Text>
// // // //       </View>
// // // //     </TouchableOpacity>
// // // //   );

// // // //   // =========================================
// // // //   // RENDER CLASS CARD
// // // //   // =========================================
// // // //   const renderItem = ({ item }) => {
// // // //     const badge = getBadgeStyle(item.request_type);
// // // //     const isItemProcessing = processingId === item.request_id;

// // // //     return (
// // // //       <View style={styles.card}>
// // // //         {/* Header Row */}
// // // //         <View style={styles.cardHeader}>
// // // //           <View style={styles.courseContainer}>
// // // //             <Text style={styles.courseTitle} numberOfLines={1}>
// // // //               {item.course_name || "General Subject"}
// // // //             </Text>
// // // //             <View style={styles.studentRow}>
// // // //               <Icon name="person-outline" size={15} color="#64748B" />
// // // //               <Text style={styles.studentName}>{item.student_name || "Student"}</Text>
// // // //             </View>
// // // //           </View>
// // // //           <View style={[styles.typeBadge, { backgroundColor: badge.bg, borderColor: badge.border }]}>
// // // //             <Text style={[styles.typeBadgeText, { color: badge.text }]}>
// // // //               {item.request_type || "Normal"}
// // // //             </Text>
// // // //           </View>
// // // //         </View>

// // // //         <View style={styles.divider} />

// // // //         {/* Details Grid */}
// // // //         <View style={styles.metaGrid}>
// // // //           <View style={styles.metaItem}>
// // // //             <Icon name="event" size={16} color="#64748B" />
// // // //             <Text style={styles.metaText}>{item.class_date || "N/A"}</Text>
// // // //           </View>
// // // //           <View style={styles.metaItem}>
// // // //             <Icon name="calendar-today" size={16} color="#64748B" />
// // // //             <Text style={styles.metaText}>{item.day || "N/A"}</Text>
// // // //           </View>
// // // //           <View style={styles.metaItemFull}>
// // // //             <Icon name="access-time" size={16} color={colors.primary || "#2563EB"} />
// // // //             <Text style={styles.timeHighlightText}>{item.time || "N/A"}</Text>
// // // //           </View>
// // // //         </View>

// // // //         {/* Action Button Row */}
// // // //         <View style={styles.actionContainer}>
// // // //           {isItemProcessing ? (
// // // //             <View style={styles.processingBox}>
// // // //               <ActivityIndicator size="small" color={colors.primary || "#2563EB"} />
// // // //               <Text style={styles.processingText}>Updating class...</Text>
// // // //             </View>
// // // //           ) : (
// // // //             <>
// // // //               <View style={styles.primaryActionRow}>
// // // //                 <TouchableOpacity
// // // //                   style={styles.heldBtn}
// // // //                   activeOpacity={0.8}
// // // //                   onPress={() => heldClass(item.request_id)}
// // // //                 >
// // // //                   <Icon name="check-circle-outline" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
// // // //                   <Text style={styles.heldText}>Mark Complete</Text>
// // // //                 </TouchableOpacity>

// // // //                 <TouchableOpacity
// // // //                   style={styles.cancelBtn}
// // // //                   activeOpacity={0.8}
// // // //                   onPress={() => cancelClass(item.request_id)}
// // // //                 >
// // // //                   <Icon name="close" size={16} color="#EF4444" style={{ marginRight: 2 }} />
// // // //                   <Text style={styles.cancelText}>Cancel</Text>
// // // //                 </TouchableOpacity>
// // // //               </View>

// // // //               <View style={styles.secondaryActionRow}>
// // // //                 <TouchableOpacity
// // // //                   style={styles.secondaryBtn}
// // // //                   activeOpacity={0.7}
// // // //                   onPress={() => handleScheduleProcess(item.request_id, "Reschedule")}
// // // //                 >
// // // //                   <Icon name="update" size={15} color={colors.primary || "#2563EB"} style={{ marginRight: 4 }} />
// // // //                   <Text style={styles.secondaryText}>Reschedule</Text>
// // // //                 </TouchableOpacity>

// // // //                 <TouchableOpacity
// // // //                   style={styles.secondaryBtn}
// // // //                   activeOpacity={0.7}
// // // //                   onPress={() => handleScheduleProcess(item.request_id, "Preschedule")}
// // // //                 >
// // // //                   <Icon name="fast-forward" size={15} color={colors.primary || "#2563EB"} style={{ marginRight: 4 }} />
// // // //                   <Text style={styles.secondaryText}>Preschedule</Text>
// // // //                 </TouchableOpacity>
// // // //               </View>
// // // //             </>
// // // //           )}
// // // //         </View>
// // // //       </View>
// // // //     );
// // // //   };

// // // //   return (
// // // //     <SafeAreaView style={styles.container}>
// // // //       <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

// // // //       {/* HEADER */}
// // // //       <View style={styles.header}>
// // // //         <TouchableOpacity
// // // //           style={styles.iconBtn}
// // // //           onPress={() => navigation.goBack()}
// // // //           hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // // //         >
// // // //           <Icon name="arrow-back-ios" size={20} color="#0F172A" />
// // // //         </TouchableOpacity>

// // // //         <View style={styles.headerCenter}>
// // // //           <Image source={require("../../../assets/images/logo.png")} style={styles.logoImage} />
// // // //           <Text style={styles.headerTitle}>House of Tutor</Text>
// // // //         </View>

// // // //         <TouchableOpacity
// // // //           style={styles.iconBtn}
// // // //           onPress={fetchAllClasses}
// // // //           hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // // //         >
// // // //           <Icon name="refresh" size={22} color="#0F172A" />
// // // //         </TouchableOpacity>
// // // //       </View>

// // // //       {/* CONTENT LIST */}
// // // //       {loading ? (
// // // //         <View style={styles.centerContainer}>
// // // //           <ActivityIndicator size="large" color={colors.primary || "#2563EB"} />
// // // //           <Text style={styles.loadingText}>Fetching your schedule...</Text>
// // // //         </View>
// // // //       ) : (
// // // //         <FlatList
// // // //           data={classData}
// // // //           keyExtractor={(item) => item.request_id.toString()}
// // // //           renderItem={renderItem}
// // // //           contentContainerStyle={styles.listPadding}
// // // //           showsVerticalScrollIndicator={false}
// // // //           ListEmptyComponent={
// // // //             <View style={styles.emptyContainer}>
// // // //               <View style={styles.emptyIconBg}>
// // // //                 <Icon name="event-busy" size={36} color="#94A3B8" />
// // // //               </View>
// // // //               <Text style={styles.emptyTitle}>No Classes Scheduled</Text>
// // // //               <Text style={styles.emptyText}>
// // // //                 You currently have no active or requested classes on your schedule.
// // // //               </Text>
// // // //             </View>
// // // //           }
// // // //         />
// // // //       )}

// // // //       {/* SLOT SELECTION MODAL */}
// // // //       <Modal visible={slotModalVisible} transparent animationType="slide">
// // // //         <View style={styles.modalOverlay}>
// // // //           <View style={styles.modalSheet}>
// // // //             <View style={styles.modalHandle} />
// // // //             <Text style={styles.modalTitle}>Select Available Slot</Text>
// // // //             <Text style={styles.modalSubtitle}>
// // // //               {actionType === "Reschedule"
// // // //                 ? "Choose a manual fallback slot to request a reschedule."
// // // //                 : "Choose a manual fallback slot to request a preschedule."}
// // // //             </Text>

// // // //             <FlatList
// // // //               data={availableSlots}
// // // //               keyExtractor={(item, index) => index.toString()}
// // // //               renderItem={renderSlot}
// // // //               contentContainerStyle={{ paddingVertical: 12 }}
// // // //               ListEmptyComponent={
// // // //                 <View style={styles.emptyContainerModal}>
// // // //                   <Text style={styles.emptyText}>No alternative slots available.</Text>
// // // //                 </View>
// // // //               }
// // // //             />

// // // //             {/* DATE PICKER */}
// // // //             {showDatePicker && (
// // // //               <DateTimePicker
// // // //                 value={selectedDate}
// // // //                 mode="date"
// // // //                 display={Platform.OS === "ios" ? "spinner" : "calendar"}
// // // //                 minimumDate={new Date()}
// // // //                 onChange={(event, date) => {
// // // //                   setShowDatePicker(false);
// // // //                   if (date && selectedSlot) {
// // // //                     setSelectedDate(date);
// // // //                     selectSlot(selectedSlot, date);
// // // //                   }
// // // //                 }}
// // // //               />
// // // //             )}

// // // //             <TouchableOpacity
// // // //               style={styles.closeBtn}
// // // //               activeOpacity={0.8}
// // // //               onPress={() => setSlotModalVisible(false)}
// // // //             >
// // // //               <Text style={styles.closeBtnText}>Close Modal</Text>
// // // //             </TouchableOpacity>
// // // //           </View>
// // // //         </View>
// // // //       </Modal>
// // // //     </SafeAreaView>
// // // //   );
// // // // };

// // // // export default TutorAllClasses;

// // // // const styles = StyleSheet.create({
// // // //   container: {
// // // //     flex: 1,
// // // //     backgroundColor: "#F8FAFC",
// // // //   },
// // // //   header: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     justifyContent: "space-between",
// // // //     paddingHorizontal: 16,
// // // //     paddingVertical: 12,
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderBottomWidth: 1,
// // // //     borderBottomColor: "#E2E8F0",
// // // //     elevation: 2,
// // // //     shadowColor: "#0F172A",
// // // //     shadowOffset: { width: 0, height: 1 },
// // // //     shadowOpacity: 0.05,
// // // //     shadowRadius: 3,
// // // //   },
// // // //   iconBtn: {
// // // //     padding: 6,
// // // //     borderRadius: 8,
// // // //     backgroundColor: "#F1F5F9",
// // // //   },
// // // //   headerCenter: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //   },
// // // //   logoImage: {
// // // //     width: 24,
// // // //     height: 24,
// // // //     resizeMode: "contain",
// // // //     marginRight: 8,
// // // //   },
// // // //   headerTitle: {
// // // //     fontSize: 16,
// // // //     fontWeight: "700",
// // // //     color: colors.primary || "#2563EB",
// // // //     letterSpacing: -0.3,
// // // //   },
// // // //   listPadding: {
// // // //     padding: 16,
// // // //     paddingBottom: 40,
// // // //   },
// // // //   centerContainer: {
// // // //     flex: 1,
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     padding: 24,
// // // //   },
// // // //   loadingText: {
// // // //     marginTop: 12,
// // // //     fontSize: 14,
// // // //     color: "#64748B",
// // // //     fontWeight: "500",
// // // //   },

// // // //   // CARD DESIGN
// // // //   card: {
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderRadius: 16,
// // // //     padding: 16,
// // // //     marginBottom: 16,
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //     shadowColor: "#0F172A",
// // // //     shadowOffset: { width: 0, height: 4 },
// // // //     shadowOpacity: 0.04,
// // // //     shadowRadius: 10,
// // // //     elevation: 3,
// // // //   },
// // // //   cardHeader: {
// // // //     flexDirection: "row",
// // // //     justifyContent: "space-between",
// // // //     alignItems: "flex-start",
// // // //   },
// // // //   courseContainer: {
// // // //     flex: 1,
// // // //     marginRight: 8,
// // // //   },
// // // //   courseTitle: {
// // // //     fontSize: 16,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //     marginBottom: 4,
// // // //   },
// // // //   studentRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //   },
// // // //   studentName: {
// // // //     fontSize: 13,
// // // //     color: "#64748B",
// // // //     fontWeight: "500",
// // // //     marginLeft: 4,
// // // //   },
// // // //   typeBadge: {
// // // //     paddingHorizontal: 10,
// // // //     paddingVertical: 4,
// // // //     borderRadius: 20,
// // // //     borderWidth: 1,
// // // //   },
// // // //   typeBadgeText: {
// // // //     fontSize: 11,
// // // //     fontWeight: "700",
// // // //     textTransform: "uppercase",
// // // //     letterSpacing: 0.5,
// // // //   },
// // // //   divider: {
// // // //     height: 1,
// // // //     backgroundColor: "#F1F5F9",
// // // //     marginVertical: 12,
// // // //   },

// // // //   // METADATA GRID
// // // //   metaGrid: {
// // // //     flexDirection: "row",
// // // //     flexWrap: "wrap",
// // // //     rowGap: 10,
// // // //     columnGap: 12,
// // // //     marginBottom: 16,
// // // //   },
// // // //   metaItem: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     backgroundColor: "#F8FAFC",
// // // //     paddingHorizontal: 10,
// // // //     paddingVertical: 6,
// // // //     borderRadius: 8,
// // // //     borderWidth: 1,
// // // //     borderColor: "#F1F5F9",
// // // //   },
// // // //   metaItemFull: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     backgroundColor: "#EFF6FF",
// // // //     paddingHorizontal: 10,
// // // //     paddingVertical: 6,
// // // //     borderRadius: 8,
// // // //     borderWidth: 1,
// // // //     borderColor: "#DBEAFE",
// // // //   },
// // // //   metaText: {
// // // //     fontSize: 12,
// // // //     color: "#475569",
// // // //     marginLeft: 6,
// // // //     fontWeight: "500",
// // // //   },
// // // //   timeHighlightText: {
// // // //     fontSize: 12,
// // // //     color: colors.primary || "#2563EB",
// // // //     marginLeft: 6,
// // // //     fontWeight: "700",
// // // //   },

// // // //   // ACTION BUTTONS
// // // //   actionContainer: {
// // // //     marginTop: 4,
// // // //   },
// // // //   primaryActionRow: {
// // // //     flexDirection: "row",
// // // //     marginBottom: 8,
// // // //   },
// // // //   secondaryActionRow: {
// // // //     flexDirection: "row",
// // // //     gap: 8,
// // // //   },
// // // //   heldBtn: {
// // // //     flex: 2,
// // // //     flexDirection: "row",
// // // //     backgroundColor: colors.primary || "#2563EB",
// // // //     paddingVertical: 10,
// // // //     borderRadius: 10,
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     marginRight: 8,
// // // //   },
// // // //   heldText: {
// // // //     color: "#FFFFFF",
// // // //     fontSize: 13,
// // // //     fontWeight: "600",
// // // //   },
// // // //   cancelBtn: {
// // // //     flex: 1,
// // // //     flexDirection: "row",
// // // //     backgroundColor: "#FEF2F2",
// // // //     borderWidth: 1,
// // // //     borderColor: "#FCA5A5",
// // // //     paddingVertical: 10,
// // // //     borderRadius: 10,
// // // //     justifycontent: "center",
// // // //     alignItems: "center",
// // // //   },
// // // //   cancelText: {
// // // //     color: "#EF4444",
// // // //     fontSize: 13,
// // // //     fontWeight: "600",
// // // //   },
// // // //   secondaryBtn: {
// // // //     flex: 1,
// // // //     flexDirection: "row",
// // // //     borderWidth: 1,
// // // //     borderColor: colors.primary || "#2563EB",
// // // //     backgroundColor: "#FFFFFF",
// // // //     paddingVertical: 8,
// // // //     borderRadius: 8,
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //   },
// // // //   secondaryText: {
// // // //     color: colors.primary || "#2563EB",
// // // //     fontSize: 12,
// // // //     fontWeight: "600",
// // // //   },
// // // //   processingBox: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //     paddingVertical: 12,
// // // //     backgroundColor: "#F1F5F9",
// // // //     borderRadius: 8,
// // // //   },
// // // //   processingText: {
// // // //     marginLeft: 8,
// // // //     fontSize: 12,
// // // //     color: "#64748B",
// // // //     fontWeight: "500",
// // // //   },

// // // //   // EMPTY STATES
// // // //   emptyContainer: {
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //     paddingVertical: 60,
// // // //     paddingHorizontal: 24,
// // // //   },
// // // //   emptyIconBg: {
// // // //     width: 64,
// // // //     height: 64,
// // // //     borderRadius: 32,
// // // //     backgroundColor: "#F1F5F9",
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     marginBottom: 12,
// // // //   },
// // // //   emptyTitle: {
// // // //     fontSize: 16,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //     marginBottom: 4,
// // // //   },
// // // //   emptyText: {
// // // //     textAlign: "center",
// // // //     fontSize: 13,
// // // //     color: "#64748B",
// // // //     lineHeight: 18,
// // // //   },
// // // //   emptyContainerModal: {
// // // //     paddingVertical: 24,
// // // //     alignItems: "center",
// // // //   },

// // // //   // MODAL BOTTOM SHEET
// // // //   modalOverlay: {
// // // //     flex: 1,
// // // //     justifyContent: "flex-end",
// // // //     backgroundColor: "rgba(15, 23, 42, 0.5)",
// // // //   },
// // // //   modalSheet: {
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderTopLeftRadius: 24,
// // // //     borderTopRightRadius: 24,
// // // //     padding: 20,
// // // //     paddingTop: 12,
// // // //     maxHeight: "80%",
// // // //   },
// // // //   modalHandle: {
// // // //     width: 36,
// // // //     height: 4,
// // // //     backgroundColor: "#CBD5E1",
// // // //     borderRadius: 2,
// // // //     alignSelf: "center",
// // // //     marginBottom: 16,
// // // //   },
// // // //   modalTitle: {
// // // //     fontSize: 18,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //     marginBottom: 4,
// // // //   },
// // // //   modalSubtitle: {
// // // //     fontSize: 13,
// // // //     color: "#64748B",
// // // //     marginBottom: 12,
// // // //   },
// // // //   slotCard: {
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //     backgroundColor: "#F8FAFC",
// // // //     borderRadius: 12,
// // // //     padding: 14,
// // // //     marginBottom: 10,
// // // //   },
// // // //   slotHeaderRow: {
// // // //     flexDirection: "row",
// // // //     justifyContent: "space-between",
// // // //     alignItems: "center",
// // // //     marginBottom: 6,
// // // //   },
// // // //   slotBadge: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //   },
// // // //   slotDayText: {
// // // //     fontSize: 14,
// // // //     fontWeight: "700",
// // // //     color: colors.primary || "#2563EB",
// // // //     marginLeft: 6,
// // // //   },
// // // //   slotTimeRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //   },
// // // //   slotTimeText: {
// // // //     fontSize: 13,
// // // //     color: "#334155",
// // // //     fontWeight: "500",
// // // //   },
// // // //   closeBtn: {
// // // //     backgroundColor: "#F1F5F9",
// // // //     paddingVertical: 14,
// // // //     alignItems: "center",
// // // //     borderRadius: 12,
// // // //     marginTop: 8,
// // // //   },
// // // //   closeBtnText: {
// // // //     color: "#334155",
// // // //     fontWeight: "600",
// // // //     fontSize: 14,
// // // //   },
// // // // });

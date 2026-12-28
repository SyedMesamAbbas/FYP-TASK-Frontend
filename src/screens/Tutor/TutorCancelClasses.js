
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  RefreshControl,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Modal,
  ScrollView,
} from "react-native";

import AsyncStorage from "@react-native-async-storage/async-storage";
import Icon from "react-native-vector-icons/Ionicons";
import { useNavigation } from "@react-navigation/native";
import {BASE_URL, apiFetch} from "../../config/api";
import ScheduleOptions from "../../components/ScheduleOptions";

// =====================================================
// API ENDPOINTS
// =====================================================

const ENDPOINTS = {
  CANCELLED_CLASSES: `${BASE_URL}/Tutor/cancel-classes`,

  AVAILABLE_SLOTS: (requestId, requestType) =>
    `${BASE_URL}/Tutor/available-slots/${requestId}/${requestType}`,

  CREATE_RESCHEDULE: `${BASE_URL}/Tutor/create-reschedule`,
};

const GENERIC_ERROR_MESSAGE = "Something went wrong. Please try again.";

// =====================================================
// AUTH HEADERS
// =====================================================

const getAuthHeaders = async () => {
  const token = await AsyncStorage.getItem("token");

  if (!token) {
    throw new Error("No authentication token found.");
  }

  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
};

// =====================================================
// API RESPONSE HANDLER
// =====================================================

const getResponseData = async (response) => {
  const text = await response.text();

  let result = {};

  if (text) {
    try {
      result = JSON.parse(text);
    } catch {
      result = { message: text };
    }
  }

  if (!response.ok) {
    throw new Error(
      result.message ||
      result.title ||
      `Request failed with status ${response.status}`
    );
  }

  return result;
};

// =====================================================
// DATE FORMATTERS
// =====================================================

const formatDate = (value) => {
  if (!value) return "-";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "-"
    : date.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      });
};

const getDateForApi = (value) => {
  if (!value) return null;

  // Backend expects DateTime.
  // Send the selected date at midnight.
  const date = String(value).split("T")[0];

  return `${date}T00:00:00`;
};

// =====================================================
// MAIN COMPONENT
// =====================================================

const TutorCancelledClasses = () => {
  const navigation = useNavigation();

  const [classes, setClasses] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Reschedule states
  const [reschedulingId, setReschedulingId] = useState(null);

  const [slotsModalVisible, setSlotsModalVisible] = useState(false);

  const [availableSlots, setAvailableSlots] = useState([]);

  const [selectedSlot, setSelectedSlot] = useState(null);

  const [selectedRequestId, setSelectedRequestId] = useState(null);

  const [loadingSlots, setLoadingSlots] = useState(false);

  const [submittingReschedule, setSubmittingReschedule] =
    useState(false);

  // =====================================================
  // FETCH CANCELLED CLASSES
  // =====================================================

  const fetchCancelledClasses = useCallback(async (showError = true) => {
    try {
      const headers = await getAuthHeaders();

      const response = await apiFetch(
        ENDPOINTS.CANCELLED_CLASSES,
        {
          method: "GET",
          headers,
        }
      );

      const result = await getResponseData(response);

      // Supports your existing response structure.
      if (result.success === false) {
        throw new Error(result.message || GENERIC_ERROR_MESSAGE);
      }

      const data = Array.isArray(result.data)
        ? result.data
        : Array.isArray(result)
        ? result
        : [];

      setClasses(data);
    } catch (error) {
      console.log("fetchCancelledClasses error:", error);

      if (showError) {
        Alert.alert(
          "Error",
          error.message || "Unable to fetch cancelled classes."
        );
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchCancelledClasses();
  }, [fetchCancelledClasses]);

  // =====================================================
  // REFRESH
  // =====================================================

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchCancelledClasses();
  }, [fetchCancelledClasses]);

  // =====================================================
  // STEP 1: GET AVAILABLE RESCHEDULE SLOTS
  // =====================================================

  const handleReschedule = useCallback(async (requestId) => {
    if (!requestId) {
      Alert.alert("Error", "Invalid class request ID.");
      return;
    }

    setReschedulingId(requestId);
    setLoadingSlots(true);

    setAvailableSlots([]);
    setSelectedSlot(null);
    setSelectedRequestId(requestId);

    try {
      const headers = await getAuthHeaders();

      const url = ENDPOINTS.AVAILABLE_SLOTS(
        requestId,
        "Reschedule"
      );

      console.log("Available Slots API:", url);

      const response = await apiFetch(url, {
        method: "GET",
        headers,
      });

      const result = await getResponseData(response);

      console.log("Available Slots Response:", result);

      const slots = result.availableSlots || [];

      setAvailableSlots(slots);

      setSlotsModalVisible(true);

    } catch (error) {
      console.log("handleReschedule error:", error);

      setSlotsModalVisible(true);
      Alert.alert(
        "Reschedule Error",
        error.message || "Unable to fetch available slots."
      );
    } finally {
      setLoadingSlots(false);
      setReschedulingId(null);
    }
  }, []);

  // =====================================================
  // STEP 2: SELECT AVAILABLE SLOT
  // =====================================================

  const handleSelectSlot = (slot) => {
    setSelectedSlot(slot);
  };

  // =====================================================
  // STEP 3: CREATE RESCHEDULE REQUEST
  // =====================================================

  const confirmCreateReschedule = () => {
    if (!selectedSlot) {
      Alert.alert(
        "Select Slot",
        "Please select an available date and time."
      );
      return;
    }

    Alert.alert(
      "Confirm Reschedule",
      `Are you sure you want to request this new class schedule?\n\nDate: ${formatDate(
        selectedSlot.classDate
      )}\nDay: ${selectedSlot.day}\nTime: ${selectedSlot.time}`,
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Confirm",
          onPress: submitReschedule,
        },
      ]
    );
  };

  // =====================================================
  // STEP 4: POST CREATE-RESCHEDULE API
  // =====================================================

  const submitReschedule = async () => {
    if (!selectedSlot || !selectedRequestId) {
      Alert.alert("Error", "Please select a valid available slot.");
      return;
    }

    if (submittingReschedule) return;

    setSubmittingReschedule(true);

    try {
      const headers = await getAuthHeaders();

      // IMPORTANT:
      // These property names match RescheduleRequestDto.

      const requestBody = {
        ParentRequestId: selectedRequestId,
        Day: selectedSlot.day,
        Time: selectedSlot.time,
        NewClassDate: getDateForApi(selectedSlot.classDate),
      };

      console.log(
        "Create Reschedule Request Body:",
        requestBody
      );

      const response = await apiFetch(
        ENDPOINTS.CREATE_RESCHEDULE,
        {
          method: "POST",
          headers,
          body: JSON.stringify(requestBody),
        }
      );

      const result = await getResponseData(response);

      console.log("Create Reschedule Response:", result);

      Alert.alert(
        "Success",
        result.message || "Reschedule request sent successfully.",
        [
          {
            text: "OK",
            onPress: () => {
              setSlotsModalVisible(false);
              setSelectedSlot(null);
              setSelectedRequestId(null);
              setAvailableSlots([]);

              fetchCancelledClasses(false);
            },
          },
        ]
      );

    } catch (error) {
      console.log("submitReschedule error:", error);

      Alert.alert(
        "Reschedule Failed",
        error.message || GENERIC_ERROR_MESSAGE
      );
    } finally {
      setSubmittingReschedule(false);
    }
  };

  // =====================================================
  // CLOSE AVAILABLE SLOTS MODAL
  // =====================================================

  const closeSlotsModal = () => {
    if (submittingReschedule) return;

    setSlotsModalVisible(false);
    setSelectedSlot(null);
    setSelectedRequestId(null);
    setAvailableSlots([]);
  };

  // =====================================================
  // RENDER AVAILABLE SLOT
  // =====================================================

  const renderSlot = ({ item, index }) => {
    const isSelected = selectedSlot === item;

    return (
      <TouchableOpacity
        key={`${item.classDate}-${item.time}-${index}`}
        style={[
          styles.slotCard,
          isSelected && styles.selectedSlotCard,
        ]}
        onPress={() => handleSelectSlot(item)}
        activeOpacity={0.8}
        disabled={submittingReschedule}
      >
        <View style={styles.slotLeft}>
          <View
            style={[
              styles.slotIcon,
              isSelected && styles.selectedSlotIcon,
            ]}
          >
            <Icon
              name="calendar-outline"
              size={20}
              color={isSelected ? "#FFFFFF" : "#4F46E5"}
            />
          </View>

          <View style={styles.slotInfo}>
            <Text
              style={[
                styles.slotDate,
                isSelected && styles.selectedSlotText,
              ]}
            >
              {formatDate(item.classDate)}
            </Text>

            <Text
              style={[
                styles.slotTime,
                isSelected && styles.selectedSlotSubText,
              ]}
            >
              {item.day} • {item.time}
            </Text>
          </View>
        </View>

        <Icon
          name={
            isSelected
              ? "radio-button-on"
              : "radio-button-off"
          }
          size={22}
          color={isSelected ? "#FFFFFF" : "#94A3B8"}
        />
      </TouchableOpacity>
    );
  };

  // =====================================================
  // RENDER CANCELLED CLASS
  // =====================================================

  const renderItem = ({ item }) => {
    const isRescheduling =
      reschedulingId === item.request_id;

    const isCancelledStatus =
      item.status?.toLowerCase().includes("cancel") ?? true;

    return (
      <View style={styles.card}>

        {/* Student Information */}

        <View style={styles.cardHeader}>
          <View style={styles.avatarContainer}>
            <Text style={styles.avatarText}>
              {item.student_name
                ? item.student_name.charAt(0).toUpperCase()
                : "S"}
            </Text>
          </View>

          <View style={styles.headerInfo}>
            <Text style={styles.studentName}>
              {item.student_name ?? "Unknown Student"}
            </Text>

            <Text style={styles.courseName}>
              {item.course_name ?? "General Course"}
            </Text>
          </View>

          <View
            style={[
              styles.statusBadge,
              isCancelledStatus
                ? styles.statusBadgeCancelled
                : styles.statusBadgeDefault,
            ]}
          >
            <Text
              style={[
                styles.statusText,
                isCancelledStatus
                  ? styles.statusTextCancelled
                  : styles.statusTextDefault,
              ]}
            >
              {item.status || "Cancelled"}
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        {/* Class Details */}

        <View style={styles.detailsGrid}>

          <View style={styles.detailItem}>
            <Icon
              name="calendar-outline"
              size={16}
              color="#64748B"
            />

            <Text style={styles.detailText}>
              {formatDate(item.class_date)}
            </Text>
          </View>

          <View style={styles.detailItem}>
            <Icon
              name="time-outline"
              size={16}
              color="#64748B"
            />

            <Text style={styles.detailText}>
              {item.day ? `${item.day}, ` : ""}
              {item.time ?? "-"}
            </Text>
          </View>

          {item.request_type ? (
            <View style={styles.detailItem}>
              <Icon
                name="bookmark-outline"
                size={16}
                color="#64748B"
              />

              <Text style={styles.detailText}>
                {item.request_type}
              </Text>
            </View>
          ) : null}

        </View>

        {/* Reschedule Button */}

        <TouchableOpacity
          style={[
            styles.rescheduleButton,
            isRescheduling && styles.rescheduleButtonDisabled,
          ]}
          onPress={() => handleReschedule(item.request_id)}
          disabled={isRescheduling || loadingSlots}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={`Reschedule class with ${item.student_name}`}
        >
          {isRescheduling ? (
            <ActivityIndicator
              size="small"
              color="#FFFFFF"
            />
          ) : (
            <View style={styles.buttonContent}>
              <Icon
                name="refresh-outline"
                size={18}
                color="#FFFFFF"
                style={styles.buttonIcon}
              />

              <Text style={styles.buttonText}>
                Reschedule Class
              </Text>
            </View>
          )}
        </TouchableOpacity>

      </View>
    );
  };

  // =====================================================
  // LOADING SCREEN
  // =====================================================

  if (loading) {
    return (
      <SafeAreaView style={styles.loaderContainer}>
        <ActivityIndicator
          size="large"
          color="#4F46E5"
        />

        <Text style={styles.loadingText}>
          Fetching cancelled classes...
        </Text>
      </SafeAreaView>
    );
  }

  // =====================================================
  // MAIN UI
  // =====================================================

  return (
    <SafeAreaView style={styles.container}>

      {/* HEADER */}

      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={{
            top: 10,
            bottom: 10,
            left: 10,
            right: 10,
          }}
        >
          <Icon
            name="arrow-back"
            size={24}
            color="#1E293B"
          />
        </TouchableOpacity>

        <View style={styles.headerTitleContainer}>
          <Image
            source={require("../../../assets/images/logo.png")}
            style={styles.logo}
            resizeMode="contain"
          />
        </View>

        <View style={styles.headerRightPlaceholder} />
      </View>

      {/* SUBHEADER */}

      <View style={styles.subHeader}>
        <Text style={styles.screenTitle}>
          Cancelled Classes
        </Text>

        <Text style={styles.screenSubtitle}>
          Manage and reschedule missed sessions
        </Text>
      </View>

      {/* CANCELLED CLASSES LIST */}

      <FlatList
        data={classes}
        keyExtractor={(item, index) =>
          item.request_id?.toString() || index.toString()
        }
        renderItem={renderItem}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={["#4F46E5"]}
            tintColor="#4F46E5"
          />
        }
        contentContainerStyle={[
          styles.listContent,
          classes.length === 0 && styles.listContentEmpty,
        ]}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIconContainer}>
              <Icon
                name="calendar-clear-outline"
                size={48}
                color="#94A3B8"
              />
            </View>

            <Text style={styles.emptyTitle}>
              No Cancelled Classes
            </Text>

            <Text style={styles.emptySubtitle}>
              You don't have any pending cancelled classes to
              reschedule right now.
            </Text>
          </View>
        }
      />

      {/* ================================================= */}
      {/* AVAILABLE SLOTS MODAL */}
      {/* ================================================= */}

      <Modal
        visible={slotsModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={closeSlotsModal}
      >
        <View style={styles.modalOverlay}>

          <View style={styles.modalContainer}>

            {/* MODAL HEADER */}

            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>
                  Available Slots
                </Text>

                <Text style={styles.modalSubtitle}>
                  Select a new date and time
                </Text>
              </View>

              <TouchableOpacity
                onPress={closeSlotsModal}
                disabled={submittingReschedule}
                style={styles.closeButton}
              >
                <Icon
                  name="close"
                  size={24}
                  color="#64748B"
                />
              </TouchableOpacity>
            </View>

            <View style={styles.divider} />

            {/* AVAILABLE SLOTS */}

            <ScheduleOptions side="Tutor" requestId={selectedRequestId} type="Reschedule"
              onSent={() => { closeSlotsModal(); fetchCancelledClasses(false); }}>
              <View style={{ flexShrink: 1 }}>
              {loadingSlots ? (
              <ActivityIndicator
                size="large"
                color="#4F46E5"
              />
            ) : (
              <ScrollView
                style={styles.slotsScroll}
                showsVerticalScrollIndicator={false}
              >
                <Text style={styles.availableCount}>
                  {availableSlots.length} available slots
                </Text>

                {availableSlots.map((item, index) =>
                  renderSlot({ item, index })
                )}
              </ScrollView>
            )}

            {/* CONFIRM BUTTON */}

            <TouchableOpacity
              style={[
                styles.confirmButton,
                (!selectedSlot || submittingReschedule) &&
                  styles.confirmButtonDisabled,
              ]}
              onPress={confirmCreateReschedule}
              disabled={
                !selectedSlot || submittingReschedule
              }
              activeOpacity={0.8}
            >
              {submittingReschedule ? (
                <ActivityIndicator
                  size="small"
                  color="#FFFFFF"
                />
              ) : (
                <Text style={styles.confirmButtonText}>
                  Confirm Reschedule
                </Text>
              )}
            </TouchableOpacity>
              </View>
            </ScheduleOptions>

          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
};

export default TutorCancelledClasses;

// =====================================================
// STYLES
// =====================================================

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

  // HEADER

  header: {
    height: 56,
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },

  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F1F5F9",
  },

  headerTitleContainer: {
    flex: 1,
    alignItems: "center",
  },

  logo: {
    width: 120,
    height: 36,
  },

  headerRightPlaceholder: {
    width: 40,
  },

  // SUBHEADER

  subHeader: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
  },

  screenTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: "#0F172A",
    letterSpacing: -0.3,
  },

  screenSubtitle: {
    fontSize: 14,
    color: "#64748B",
    marginTop: 2,
  },

  // LIST

  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },

  listContentEmpty: {
    flexGrow: 1,
  },

  // CLASS CARD

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginVertical: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#0F172A",
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 2,
  },

  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
  },

  avatarContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#EEF2FF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },

  avatarText: {
    fontSize: 18,
    fontWeight: "700",
    color: "#4F46E5",
  },

  headerInfo: {
    flex: 1,
  },

  studentName: {
    fontSize: 16,
    fontWeight: "600",
    color: "#1E293B",
  },

  courseName: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 2,
  },

  // STATUS

  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },

  statusBadgeCancelled: {
    backgroundColor: "#FEF2F2",
  },

  statusBadgeDefault: {
    backgroundColor: "#F1F5F9",
  },

  statusText: {
    fontSize: 12,
    fontWeight: "600",
  },

  statusTextCancelled: {
    color: "#EF4444",
  },

  statusTextDefault: {
    color: "#475569",
  },

  divider: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginVertical: 14,
  },

  // CLASS DETAILS

  detailsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 16,
  },

  detailItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },

  detailText: {
    fontSize: 13,
    color: "#334155",
    fontWeight: "500",
    marginLeft: 6,
  },

  // RESCHEDULE BUTTON

  rescheduleButton: {
    backgroundColor: "#4F46E5",
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 46,
    shadowColor: "#4F46E5",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2,
  },

  rescheduleButtonDisabled: {
    opacity: 0.65,
    shadowOpacity: 0,
    elevation: 0,
  },

  buttonContent: {
    flexDirection: "row",
    alignItems: "center",
  },

  buttonIcon: {
    marginRight: 6,
  },

  buttonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
  },

  // EMPTY STATE

  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
    marginTop: 60,
  },

  emptyIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },

  emptyTitle: {
    fontSize: 18,
    fontWeight: "600",
    color: "#1E293B",
    marginBottom: 6,
  },

  emptySubtitle: {
    fontSize: 14,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 20,
  },

  // MODAL

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },

  modalContainer: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: "85%",
    minHeight: "45%",
  },

  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  modalTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#0F172A",
  },

  modalSubtitle: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 4,
  },

  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
  },

  slotsScroll: {
    maxHeight: 400,
  },

  availableCount: {
    fontSize: 13,
    fontWeight: "600",
    color: "#64748B",
    marginBottom: 12,
  },

  // SLOT CARD

  slotCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 10,
    backgroundColor: "#FFFFFF",
  },

  selectedSlotCard: {
    backgroundColor: "#4F46E5",
    borderColor: "#4F46E5",
  },

  slotLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },

  slotIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: "#EEF2FF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },

  selectedSlotIcon: {
    backgroundColor: "rgba(255,255,255,0.2)",
  },

  slotInfo: {
    flex: 1,
  },

  slotDate: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1E293B",
  },

  selectedSlotText: {
    color: "#FFFFFF",
  },

  slotTime: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 4,
  },

  selectedSlotSubText: {
    color: "#E0E7FF",
  },

  // CONFIRM BUTTON

  confirmButton: {
    backgroundColor: "#4F46E5",
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 14,
    minHeight: 50,
  },

  confirmButtonDisabled: {
    opacity: 0.5,
  },

  confirmButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },

});

















































// import React, { useCallback, useEffect, useState } from "react";
// import {
//   ActivityIndicator,
//   Alert,
//   FlatList,
//   Image,
//   RefreshControl,
//   SafeAreaView,
//   StyleSheet,
//   Text,
//   TouchableOpacity,
//   View,
//   Modal,
//   ScrollView,
// } from "react-native";

// import AsyncStorage from "@react-native-async-storage/async-storage";
// import Icon from "react-native-vector-icons/Ionicons";
// import { useNavigation } from "@react-navigation/native";
// import { BASE_URL } from "../../config/api";

// // =====================================================
// // API ENDPOINTS
// // =====================================================

// const ENDPOINTS = {
//   CANCELLED_CLASSES: `${BASE_URL}/Tutor/cancel-classes`,

//   AVAILABLE_SLOTS: (requestId, requestType) =>
//     `${BASE_URL}/Tutor/available-slots/${requestId}/${requestType}`,

//   CREATE_RESCHEDULE: `${BASE_URL}/Tutor/create-reschedule`,
// };

// const GENERIC_ERROR_MESSAGE = "Something went wrong. Please try again.";

// // =====================================================
// // AUTH HEADERS
// // =====================================================

// const getAuthHeaders = async () => {
//   const token = await AsyncStorage.getItem("token");

//   if (!token) {
//     throw new Error("No authentication token found.");
//   }

//   return {
//     Authorization: `Bearer ${token}`,
//     "Content-Type": "application/json",
//   };
// };

// // =====================================================
// // API RESPONSE HANDLER
// // =====================================================

// const getResponseData = async (response) => {
//   const text = await response.text();

//   let result = {};

//   if (text) {
//     try {
//       result = JSON.parse(text);
//     } catch {
//       result = { message: text };
//     }
//   }

//   if (!response.ok) {
//     throw new Error(
//       result.message ||
//       result.title ||
//       `Request failed with status ${response.status}`
//     );
//   }

//   return result;
// };

// // =====================================================
// // DATE FORMATTERS
// // =====================================================

// const formatDate = (value) => {
//   if (!value) return "-";

//   const date = new Date(value);

//   return Number.isNaN(date.getTime())
//     ? "-"
//     : date.toLocaleDateString("en-US", {
//         weekday: "short",
//         month: "short",
//         day: "numeric",
//         year: "numeric",
//       });
// };

// const getDateForApi = (value) => {
//   if (!value) return null;

//   // Backend expects DateTime.
//   // Send the selected date at midnight.
//   const date = String(value).split("T")[0];

//   return `${date}T00:00:00`;
// };

// // =====================================================
// // MAIN COMPONENT
// // =====================================================

// const TutorCancelledClasses = () => {
//   const navigation = useNavigation();

//   const [classes, setClasses] = useState([]);

//   const [loading, setLoading] = useState(true);
//   const [refreshing, setRefreshing] = useState(false);

//   // Reschedule states
//   const [reschedulingId, setReschedulingId] = useState(null);

//   const [slotsModalVisible, setSlotsModalVisible] = useState(false);

//   const [availableSlots, setAvailableSlots] = useState([]);

//   const [selectedSlot, setSelectedSlot] = useState(null);

//   const [selectedRequestId, setSelectedRequestId] = useState(null);

//   const [loadingSlots, setLoadingSlots] = useState(false);

//   const [submittingReschedule, setSubmittingReschedule] =
//     useState(false);

//   // =====================================================
//   // FETCH CANCELLED CLASSES
//   // =====================================================

//   const fetchCancelledClasses = useCallback(async (showError = true) => {
//     try {
//       const headers = await getAuthHeaders();

//       const response = await fetch(
//         ENDPOINTS.CANCELLED_CLASSES,
//         {
//           method: "GET",
//           headers,
//         }
//       );

//       const result = await getResponseData(response);

//       // Supports your existing response structure.
//       if (result.success === false) {
//         throw new Error(result.message || GENERIC_ERROR_MESSAGE);
//       }

//       const data = Array.isArray(result.data)
//         ? result.data
//         : Array.isArray(result)
//         ? result
//         : [];

//       setClasses(data);
//     } catch (error) {
//       console.log("fetchCancelledClasses error:", error);

//       if (showError) {
//         Alert.alert(
//           "Error",
//           error.message || "Unable to fetch cancelled classes."
//         );
//       }
//     } finally {
//       setLoading(false);
//       setRefreshing(false);
//     }
//   }, []);

//   useEffect(() => {
//     fetchCancelledClasses();
//   }, [fetchCancelledClasses]);

//   // =====================================================
//   // REFRESH
//   // =====================================================

//   const onRefresh = useCallback(() => {
//     setRefreshing(true);
//     fetchCancelledClasses();
//   }, [fetchCancelledClasses]);

//   // =====================================================
//   // STEP 1: GET AVAILABLE RESCHEDULE SLOTS
//   // =====================================================

//   const handleReschedule = useCallback(async (requestId) => {
//     if (!requestId) {
//       Alert.alert("Error", "Invalid class request ID.");
//       return;
//     }

//     setReschedulingId(requestId);
//     setLoadingSlots(true);

//     setAvailableSlots([]);
//     setSelectedSlot(null);
//     setSelectedRequestId(requestId);

//     try {
//       const headers = await getAuthHeaders();

//       const url = ENDPOINTS.AVAILABLE_SLOTS(
//         requestId,
//         "Reschedule"
//       );

//       console.log("Available Slots API:", url);

//       const response = await fetch(url, {
//         method: "GET",
//         headers,
//       });

//       const result = await getResponseData(response);

//       console.log("Available Slots Response:", result);

//       const slots = result.availableSlots || [];

//       if (slots.length === 0) {
//         Alert.alert(
//           "No Available Slots",
//           "There are currently no available reschedule slots for this class."
//         );
//         return;
//       }

//       setAvailableSlots(slots);

//       setSlotsModalVisible(true);

//     } catch (error) {
//       console.log("handleReschedule error:", error);

//       Alert.alert(
//         "Reschedule Error",
//         error.message || "Unable to fetch available slots."
//       );
//     } finally {
//       setLoadingSlots(false);
//       setReschedulingId(null);
//     }
//   }, []);

//   // =====================================================
//   // STEP 2: SELECT AVAILABLE SLOT
//   // =====================================================

//   const handleSelectSlot = (slot) => {
//     setSelectedSlot(slot);
//   };

//   // =====================================================
//   // STEP 3: CREATE RESCHEDULE REQUEST
//   // =====================================================

//   const confirmCreateReschedule = () => {
//     if (!selectedSlot) {
//       Alert.alert(
//         "Select Slot",
//         "Please select an available date and time."
//       );
//       return;
//     }

//     Alert.alert(
//       "Confirm Reschedule",
//       `Are you sure you want to request this new class schedule?\n\nDate: ${formatDate(
//         selectedSlot.classDate
//       )}\nDay: ${selectedSlot.day}\nTime: ${selectedSlot.time}`,
//       [
//         {
//           text: "Cancel",
//           style: "cancel",
//         },
//         {
//           text: "Confirm",
//           onPress: submitReschedule,
//         },
//       ]
//     );
//   };

//   // =====================================================
//   // STEP 4: POST CREATE-RESCHEDULE API
//   // =====================================================

//   const submitReschedule = async () => {
//     if (!selectedSlot || !selectedRequestId) {
//       Alert.alert("Error", "Please select a valid available slot.");
//       return;
//     }

//     if (submittingReschedule) return;

//     setSubmittingReschedule(true);

//     try {
//       const headers = await getAuthHeaders();

//       // IMPORTANT:
//       // These property names match RescheduleRequestDto.

//       const requestBody = {
//         ParentRequestId: selectedRequestId,
//         Day: selectedSlot.day,
//         Time: selectedSlot.time,
//         NewClassDate: getDateForApi(selectedSlot.classDate),
//       };

//       console.log(
//         "Create Reschedule Request Body:",
//         requestBody
//       );

//       const response = await fetch(
//         ENDPOINTS.CREATE_RESCHEDULE,
//         {
//           method: "POST",
//           headers,
//           body: JSON.stringify(requestBody),
//         }
//       );

//       const result = await getResponseData(response);

//       console.log("Create Reschedule Response:", result);

//       Alert.alert(
//         "Success",
//         result.message || "Reschedule request sent successfully.",
//         [
//           {
//             text: "OK",
//             onPress: () => {
//               setSlotsModalVisible(false);
//               setSelectedSlot(null);
//               setSelectedRequestId(null);
//               setAvailableSlots([]);

//               fetchCancelledClasses(false);
//             },
//           },
//         ]
//       );

//     } catch (error) {
//       console.log("submitReschedule error:", error);

//       Alert.alert(
//         "Reschedule Failed",
//         error.message || GENERIC_ERROR_MESSAGE
//       );
//     } finally {
//       setSubmittingReschedule(false);
//     }
//   };

//   // =====================================================
//   // CLOSE AVAILABLE SLOTS MODAL
//   // =====================================================

//   const closeSlotsModal = () => {
//     if (submittingReschedule) return;

//     setSlotsModalVisible(false);
//     setSelectedSlot(null);
//     setSelectedRequestId(null);
//     setAvailableSlots([]);
//   };

//   // =====================================================
//   // RENDER AVAILABLE SLOT
//   // =====================================================

//   const renderSlot = ({ item, index }) => {
//     const isSelected = selectedSlot === item;

//     return (
//       <TouchableOpacity
//         key={`${item.classDate}-${item.time}-${index}`}
//         style={[
//           styles.slotCard,
//           isSelected && styles.selectedSlotCard,
//         ]}
//         onPress={() => handleSelectSlot(item)}
//         activeOpacity={0.8}
//         disabled={submittingReschedule}
//       >
//         <View style={styles.slotLeft}>
//           <View
//             style={[
//               styles.slotIcon,
//               isSelected && styles.selectedSlotIcon,
//             ]}
//           >
//             <Icon
//               name="calendar-outline"
//               size={20}
//               color={isSelected ? "#FFFFFF" : "#4F46E5"}
//             />
//           </View>

//           <View style={styles.slotInfo}>
//             <Text
//               style={[
//                 styles.slotDate,
//                 isSelected && styles.selectedSlotText,
//               ]}
//             >
//               {formatDate(item.classDate)}
//             </Text>

//             <Text
//               style={[
//                 styles.slotTime,
//                 isSelected && styles.selectedSlotSubText,
//               ]}
//             >
//               {item.day} • {item.time}
//             </Text>
//           </View>
//         </View>

//         <Icon
//           name={
//             isSelected
//               ? "radio-button-on"
//               : "radio-button-off"
//           }
//           size={22}
//           color={isSelected ? "#FFFFFF" : "#94A3B8"}
//         />
//       </TouchableOpacity>
//     );
//   };

//   // =====================================================
//   // RENDER CANCELLED CLASS
//   // =====================================================

//   const renderItem = ({ item }) => {
//     const isRescheduling =
//       reschedulingId === item.request_id;

//     const isCancelledStatus =
//       item.status?.toLowerCase().includes("cancel") ?? true;

//     return (
//       <View style={styles.card}>

//         {/* Student Information */}

//         <View style={styles.cardHeader}>
//           <View style={styles.avatarContainer}>
//             <Text style={styles.avatarText}>
//               {item.student_name
//                 ? item.student_name.charAt(0).toUpperCase()
//                 : "S"}
//             </Text>
//           </View>

//           <View style={styles.headerInfo}>
//             <Text style={styles.studentName}>
//               {item.student_name ?? "Unknown Student"}
//             </Text>

//             <Text style={styles.courseName}>
//               {item.course_name ?? "General Course"}
//             </Text>
//           </View>

//           <View
//             style={[
//               styles.statusBadge,
//               isCancelledStatus
//                 ? styles.statusBadgeCancelled
//                 : styles.statusBadgeDefault,
//             ]}
//           >
//             <Text
//               style={[
//                 styles.statusText,
//                 isCancelledStatus
//                   ? styles.statusTextCancelled
//                   : styles.statusTextDefault,
//               ]}
//             >
//               {item.status || "Cancelled"}
//             </Text>
//           </View>
//         </View>

//         <View style={styles.divider} />

//         {/* Class Details */}

//         <View style={styles.detailsGrid}>

//           <View style={styles.detailItem}>
//             <Icon
//               name="calendar-outline"
//               size={16}
//               color="#64748B"
//             />

//             <Text style={styles.detailText}>
//               {formatDate(item.class_date)}
//             </Text>
//           </View>

//           <View style={styles.detailItem}>
//             <Icon
//               name="time-outline"
//               size={16}
//               color="#64748B"
//             />

//             <Text style={styles.detailText}>
//               {item.day ? `${item.day}, ` : ""}
//               {item.time ?? "-"}
//             </Text>
//           </View>

//           {item.request_type ? (
//             <View style={styles.detailItem}>
//               <Icon
//                 name="bookmark-outline"
//                 size={16}
//                 color="#64748B"
//               />

//               <Text style={styles.detailText}>
//                 {item.request_type}
//               </Text>
//             </View>
//           ) : null}

//         </View>

//         {/* Reschedule Button */}

//         <TouchableOpacity
//           style={[
//             styles.rescheduleButton,
//             isRescheduling && styles.rescheduleButtonDisabled,
//           ]}
//           onPress={() => handleReschedule(item.request_id)}
//           disabled={isRescheduling || loadingSlots}
//           activeOpacity={0.8}
//           accessibilityRole="button"
//           accessibilityLabel={`Reschedule class with ${item.student_name}`}
//         >
//           {isRescheduling ? (
//             <ActivityIndicator
//               size="small"
//               color="#FFFFFF"
//             />
//           ) : (
//             <View style={styles.buttonContent}>
//               <Icon
//                 name="refresh-outline"
//                 size={18}
//                 color="#FFFFFF"
//                 style={styles.buttonIcon}
//               />

//               <Text style={styles.buttonText}>
//                 Reschedule Class
//               </Text>
//             </View>
//           )}
//         </TouchableOpacity>

//       </View>
//     );
//   };

//   // =====================================================
//   // LOADING SCREEN
//   // =====================================================

//   if (loading) {
//     return (
//       <SafeAreaView style={styles.loaderContainer}>
//         <ActivityIndicator
//           size="large"
//           color="#4F46E5"
//         />

//         <Text style={styles.loadingText}>
//           Fetching cancelled classes...
//         </Text>
//       </SafeAreaView>
//     );
//   }

//   // =====================================================
//   // MAIN UI
//   // =====================================================

//   return (
//     <SafeAreaView style={styles.container}>

//       {/* HEADER */}

//       <View style={styles.header}>
//         <TouchableOpacity
//           style={styles.backButton}
//           onPress={() => navigation.goBack()}
//           accessibilityRole="button"
//           accessibilityLabel="Go back"
//           hitSlop={{
//             top: 10,
//             bottom: 10,
//             left: 10,
//             right: 10,
//           }}
//         >
//           <Icon
//             name="arrow-back"
//             size={24}
//             color="#1E293B"
//           />
//         </TouchableOpacity>

//         <View style={styles.headerTitleContainer}>
//           <Image
//             source={require("../../../assets/images/logo.png")}
//             style={styles.logo}
//             resizeMode="contain"
//           />
//         </View>

//         <View style={styles.headerRightPlaceholder} />
//       </View>

//       {/* SUBHEADER */}

//       <View style={styles.subHeader}>
//         <Text style={styles.screenTitle}>
//           Cancelled Classes
//         </Text>

//         <Text style={styles.screenSubtitle}>
//           Manage and reschedule missed sessions
//         </Text>
//       </View>

//       {/* CANCELLED CLASSES LIST */}

//       <FlatList
//         data={classes}
//         keyExtractor={(item, index) =>
//           item.request_id?.toString() || index.toString()
//         }
//         renderItem={renderItem}
//         refreshControl={
//           <RefreshControl
//             refreshing={refreshing}
//             onRefresh={onRefresh}
//             colors={["#4F46E5"]}
//             tintColor="#4F46E5"
//           />
//         }
//         contentContainerStyle={[
//           styles.listContent,
//           classes.length === 0 && styles.listContentEmpty,
//         ]}
//         ListEmptyComponent={
//           <View style={styles.emptyContainer}>
//             <View style={styles.emptyIconContainer}>
//               <Icon
//                 name="calendar-clear-outline"
//                 size={48}
//                 color="#94A3B8"
//               />
//             </View>

//             <Text style={styles.emptyTitle}>
//               No Cancelled Classes
//             </Text>

//             <Text style={styles.emptySubtitle}>
//               You don't have any pending cancelled classes to
//               reschedule right now.
//             </Text>
//           </View>
//         }
//       />

//       {/* ================================================= */}
//       {/* AVAILABLE SLOTS MODAL */}
//       {/* ================================================= */}

//       <Modal
//         visible={slotsModalVisible}
//         transparent={true}
//         animationType="slide"
//         onRequestClose={closeSlotsModal}
//       >
//         <View style={styles.modalOverlay}>

//           <View style={styles.modalContainer}>

//             {/* MODAL HEADER */}

//             <View style={styles.modalHeader}>
//               <View>
//                 <Text style={styles.modalTitle}>
//                   Available Slots
//                 </Text>

//                 <Text style={styles.modalSubtitle}>
//                   Select a new date and time
//                 </Text>
//               </View>

//               <TouchableOpacity
//                 onPress={closeSlotsModal}
//                 disabled={submittingReschedule}
//                 style={styles.closeButton}
//               >
//                 <Icon
//                   name="close"
//                   size={24}
//                   color="#64748B"
//                 />
//               </TouchableOpacity>
//             </View>

//             <View style={styles.divider} />

//             {/* AVAILABLE SLOTS */}

//             {loadingSlots ? (
//               <ActivityIndicator
//                 size="large"
//                 color="#4F46E5"
//               />
//             ) : (
//               <ScrollView
//                 style={styles.slotsScroll}
//                 showsVerticalScrollIndicator={false}
//               >
//                 <Text style={styles.availableCount}>
//                   {availableSlots.length} available slots
//                 </Text>

//                 {availableSlots.map((item, index) =>
//                   renderSlot({ item, index })
//                 )}
//               </ScrollView>
//             )}

//             {/* CONFIRM BUTTON */}

//             <TouchableOpacity
//               style={[
//                 styles.confirmButton,
//                 (!selectedSlot || submittingReschedule) &&
//                   styles.confirmButtonDisabled,
//               ]}
//               onPress={confirmCreateReschedule}
//               disabled={
//                 !selectedSlot || submittingReschedule
//               }
//               activeOpacity={0.8}
//             >
//               {submittingReschedule ? (
//                 <ActivityIndicator
//                   size="small"
//                   color="#FFFFFF"
//                 />
//               ) : (
//                 <Text style={styles.confirmButtonText}>
//                   Confirm Reschedule
//                 </Text>
//               )}
//             </TouchableOpacity>

//           </View>
//         </View>
//       </Modal>

//     </SafeAreaView>
//   );
// };

// export default TutorCancelledClasses;

// // =====================================================
// // STYLES
// // =====================================================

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

//   // HEADER

//   header: {
//     height: 56,
//     backgroundColor: "#FFFFFF",
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     paddingHorizontal: 16,
//     borderBottomWidth: 1,
//     borderBottomColor: "#F1F5F9",
//   },

//   backButton: {
//     width: 40,
//     height: 40,
//     borderRadius: 20,
//     alignItems: "center",
//     justifyContent: "center",
//     backgroundColor: "#F1F5F9",
//   },

//   headerTitleContainer: {
//     flex: 1,
//     alignItems: "center",
//   },

//   logo: {
//     width: 120,
//     height: 36,
//   },

//   headerRightPlaceholder: {
//     width: 40,
//   },

//   // SUBHEADER

//   subHeader: {
//     paddingHorizontal: 20,
//     paddingTop: 20,
//     paddingBottom: 12,
//   },

//   screenTitle: {
//     fontSize: 22,
//     fontWeight: "700",
//     color: "#0F172A",
//     letterSpacing: -0.3,
//   },

//   screenSubtitle: {
//     fontSize: 14,
//     color: "#64748B",
//     marginTop: 2,
//   },

//   // LIST

//   listContent: {
//     paddingHorizontal: 16,
//     paddingBottom: 24,
//   },

//   listContentEmpty: {
//     flexGrow: 1,
//   },

//   // CLASS CARD

//   card: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 16,
//     padding: 16,
//     marginVertical: 8,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     shadowColor: "#0F172A",
//     shadowOffset: {
//       width: 0,
//       height: 4,
//     },
//     shadowOpacity: 0.04,
//     shadowRadius: 12,
//     elevation: 2,
//   },

//   cardHeader: {
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   avatarContainer: {
//     width: 44,
//     height: 44,
//     borderRadius: 22,
//     backgroundColor: "#EEF2FF",
//     alignItems: "center",
//     justifyContent: "center",
//     marginRight: 12,
//   },

//   avatarText: {
//     fontSize: 18,
//     fontWeight: "700",
//     color: "#4F46E5",
//   },

//   headerInfo: {
//     flex: 1,
//   },

//   studentName: {
//     fontSize: 16,
//     fontWeight: "600",
//     color: "#1E293B",
//   },

//   courseName: {
//     fontSize: 13,
//     color: "#64748B",
//     marginTop: 2,
//   },

//   // STATUS

//   statusBadge: {
//     paddingHorizontal: 10,
//     paddingVertical: 4,
//     borderRadius: 20,
//   },

//   statusBadgeCancelled: {
//     backgroundColor: "#FEF2F2",
//   },

//   statusBadgeDefault: {
//     backgroundColor: "#F1F5F9",
//   },

//   statusText: {
//     fontSize: 12,
//     fontWeight: "600",
//   },

//   statusTextCancelled: {
//     color: "#EF4444",
//   },

//   statusTextDefault: {
//     color: "#475569",
//   },

//   divider: {
//     height: 1,
//     backgroundColor: "#F1F5F9",
//     marginVertical: 14,
//   },

//   // CLASS DETAILS

//   detailsGrid: {
//     flexDirection: "row",
//     flexWrap: "wrap",
//     gap: 12,
//     marginBottom: 16,
//   },

//   detailItem: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#F8FAFC",
//     paddingHorizontal: 10,
//     paddingVertical: 6,
//     borderRadius: 8,
//   },

//   detailText: {
//     fontSize: 13,
//     color: "#334155",
//     fontWeight: "500",
//     marginLeft: 6,
//   },

//   // RESCHEDULE BUTTON

//   rescheduleButton: {
//     backgroundColor: "#4F46E5",
//     borderRadius: 10,
//     paddingVertical: 12,
//     alignItems: "center",
//     justifyContent: "center",
//     minHeight: 46,
//     shadowColor: "#4F46E5",
//     shadowOffset: {
//       width: 0,
//       height: 2,
//     },
//     shadowOpacity: 0.15,
//     shadowRadius: 4,
//     elevation: 2,
//   },

//   rescheduleButtonDisabled: {
//     opacity: 0.65,
//     shadowOpacity: 0,
//     elevation: 0,
//   },

//   buttonContent: {
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   buttonIcon: {
//     marginRight: 6,
//   },

//   buttonText: {
//     color: "#FFFFFF",
//     fontSize: 15,
//     fontWeight: "600",
//   },

//   // EMPTY STATE

//   emptyContainer: {
//     flex: 1,
//     justifyContent: "center",
//     alignItems: "center",
//     paddingHorizontal: 32,
//     marginTop: 60,
//   },

//   emptyIconContainer: {
//     width: 80,
//     height: 80,
//     borderRadius: 40,
//     backgroundColor: "#F1F5F9",
//     alignItems: "center",
//     justifyContent: "center",
//     marginBottom: 16,
//   },

//   emptyTitle: {
//     fontSize: 18,
//     fontWeight: "600",
//     color: "#1E293B",
//     marginBottom: 6,
//   },

//   emptySubtitle: {
//     fontSize: 14,
//     color: "#64748B",
//     textAlign: "center",
//     lineHeight: 20,
//   },

//   // MODAL

//   modalOverlay: {
//     flex: 1,
//     backgroundColor: "rgba(0,0,0,0.5)",
//     justifyContent: "flex-end",
//   },

//   modalContainer: {
//     backgroundColor: "#FFFFFF",
//     borderTopLeftRadius: 24,
//     borderTopRightRadius: 24,
//     padding: 20,
//     maxHeight: "85%",
//     minHeight: "45%",
//   },

//   modalHeader: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//   },

//   modalTitle: {
//     fontSize: 20,
//     fontWeight: "700",
//     color: "#0F172A",
//   },

//   modalSubtitle: {
//     fontSize: 13,
//     color: "#64748B",
//     marginTop: 4,
//   },

//   closeButton: {
//     width: 36,
//     height: 36,
//     borderRadius: 18,
//     backgroundColor: "#F1F5F9",
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   slotsScroll: {
//     maxHeight: 400,
//   },

//   availableCount: {
//     fontSize: 13,
//     fontWeight: "600",
//     color: "#64748B",
//     marginBottom: 12,
//   },

//   // SLOT CARD

//   slotCard: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//     padding: 13,
//     borderRadius: 12,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     marginBottom: 10,
//     backgroundColor: "#FFFFFF",
//   },

//   selectedSlotCard: {
//     backgroundColor: "#4F46E5",
//     borderColor: "#4F46E5",
//   },

//   slotLeft: {
//     flexDirection: "row",
//     alignItems: "center",
//     flex: 1,
//   },

//   slotIcon: {
//     width: 40,
//     height: 40,
//     borderRadius: 10,
//     backgroundColor: "#EEF2FF",
//     justifyContent: "center",
//     alignItems: "center",
//     marginRight: 12,
//   },

//   selectedSlotIcon: {
//     backgroundColor: "rgba(255,255,255,0.2)",
//   },

//   slotInfo: {
//     flex: 1,
//   },

//   slotDate: {
//     fontSize: 14,
//     fontWeight: "700",
//     color: "#1E293B",
//   },

//   selectedSlotText: {
//     color: "#FFFFFF",
//   },

//   slotTime: {
//     fontSize: 13,
//     color: "#64748B",
//     marginTop: 4,
//   },

//   selectedSlotSubText: {
//     color: "#E0E7FF",
//   },

//   // CONFIRM BUTTON

//   confirmButton: {
//     backgroundColor: "#4F46E5",
//     borderRadius: 12,
//     paddingVertical: 15,
//     alignItems: "center",
//     justifyContent: "center",
//     marginTop: 14,
//     minHeight: 50,
//   },

//   confirmButtonDisabled: {
//     opacity: 0.5,
//   },

//   confirmButtonText: {
//     color: "#FFFFFF",
//     fontSize: 15,
//     fontWeight: "700",
//   },

// });

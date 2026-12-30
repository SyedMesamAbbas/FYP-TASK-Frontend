// The "Select Available Slot" dialog, for moving one class.
// side: "Tutor" or "Student". type: "Reschedule" or "Preschedule".
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import colors from "../screens/utils/colors";
import { BASE_URL, apiFetch } from "../config/api";
import ScheduleOptions from "./ScheduleOptions";

const PRIMARY = colors.primary || "#1E8E7E";

export default function RescheduleDialog({ requestId, onClose, onSent, side = "Tutor", type = "Reschedule" }) {
  const [ready, setReady] = useState(false);
  const [availableSlots, setAvailableSlots] = useState([]);
  const [submittingSlot, setSubmittingSlot] = useState(false);
  const selectedRequestId = requestId;
  const actionType = type;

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

  const getResponseData = async (response) => {
    const text = await response.text();

    if (!text) return {};

    try {
      return JSON.parse(text);
    } catch {
      return { message: text || "Invalid server response." };
    }
  };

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

  const loadAvailableSlots = async (requestId, type, token) => {
    try {
      // Important: Send requestType in URL.
      const endpoint =
        `${BASE_URL}/${side}/available-slots/` +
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
      setReady(true);
    } catch (error) {
      console.log("Available Slots Error:", error);

      setReady(true);
      Alert.alert(
        "Unable to Load Slots",
        error.message || "Unable to load available slots."
      );
    }
  };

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
        `${BASE_URL}/${side}/${endpoint}`,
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
        Alert.alert("Success", successMessage);
        onSent();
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

  const closeSlotModal = () => {
    if (submittingSlot) return;
    onClose();
  };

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

  useEffect(() => {
    (async () => {
      const token = await getToken();
      if (token) await loadAvailableSlots(requestId, actionType, token);
      else onClose();
    })();
  }, [requestId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ready) {
    return (
      <Modal visible transparent animationType="fade" onRequestClose={onClose}>
        <View style={[styles.modalOverlay, { justifyContent: "center", alignItems: "center" }]}>
          <ActivityIndicator size="large" color="#FFFFFF" />
          <Text style={{ color: "#FFFFFF", marginTop: 10 }}>Loading available slots...</Text>
        </View>
      </Modal>
    );
  }

  return (
    <Modal
        visible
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
            <ScheduleOptions side={side} requestId={selectedRequestId} type={actionType}
              onSent={onSent}>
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
  );
}

const styles = StyleSheet.create({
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
  emptyContainerModal: {
    paddingVertical: 30,
    alignItems: "center",
  },
  emptyText: {
    textAlign: "center",
    fontSize: 13,
    color: "#64748B",
    lineHeight: 18,
    marginTop: 8,
  },
  submittingBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
  },
  processingText: {
    marginLeft: 8,
    fontSize: 12,
    color: "#64748B",
    fontWeight: "500",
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
});

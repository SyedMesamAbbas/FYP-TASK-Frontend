
import React, { useCallback, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  FlatList,
  RefreshControl,
  TextInput,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Alert,
  Modal,
  StatusBar,
  Platform,
} from "react-native";

import {useFocusEffect} from "@react-navigation/native";
import Icon from "react-native-vector-icons/MaterialIcons";
import AsyncStorage from "@react-native-async-storage/async-storage";

import colors from "../utils/colors";
import {BASE_URL, apiFetch} from "../../config/api";
import ScheduleOptions from "../../components/ScheduleOptions";

const StudentAllClasses = ({ navigation }) => {
  const [classesData, setClassesData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [leavingGroupId, setLeavingGroupId] = useState(null);
  const [cancellingRequestId, setCancellingRequestId] = useState(null);
  const [cancellationRequestId, setCancellationRequestId] = useState(null);
  const [cancellationDialogVisible, setCancellationDialogVisible] = useState(false);
  const [cancellationQuote, setCancellationQuote] = useState(null);
  const [cancellationReason, setCancellationReason] = useState("");
  const [cancellationSubmitting, setCancellationSubmitting] = useState(false);

  // =========================================
  // RE-SCHEDULE / PRE-SCHEDULE STATES
  // =========================================

  const [slotModalVisible, setSlotModalVisible] = useState(false);
  const [availableSlots, setAvailableSlots] = useState([]);

  const [selectedRequestId, setSelectedRequestId] = useState(null);
  const [actionType, setActionType] = useState("");

  const [slotsLoading, setSlotsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState(null);

  // =========================================
  // HELPER: FORMAT DATE
  // =========================================

  const formatDate = (dateValue) => {
    if (!dateValue) return "N/A";

    const dateString = String(dateValue).substring(0, 10);
    const parts = dateString.split("-");

    if (parts.length !== 3) return dateString;

    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  };

  // =========================================
  // HELPER: GET DATE FOR API
  // =========================================

  const getApiDate = (dateValue) => {
    if (!dateValue) return null;

    // Backend DTO expects DateTime.
    // Send the selected date at midnight.
    const dateString = String(dateValue).substring(0, 10);

    return `${dateString}T00:00:00`;
  };

  // =========================================
  // FETCH ALL STUDENT CLASSES
  // =========================================

  const fetchClasses = async () => {
    try {
      setLoading(true);

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert("Error", "User not logged in");
        return;
      }

      const response = await apiFetch(
        `${BASE_URL}/Student/all-classes`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }
      );

      const json = await response.json();

      console.log("STUDENT CLASSES:", json);

      if (response.ok && json.success) {
        setClassesData(json.data || []);
      } else {
        setClassesData([]);

        Alert.alert(
          "Error",
          json.message || "Failed to fetch classes"
        );
      }
    } catch (error) {
      console.log("FETCH CLASSES ERROR:", error);
      Alert.alert("Error", "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchClasses();
      return undefined;
    }, [])
  );

  const requestClassCancellation = async (requestId) => {
    const id = Number(requestId);
    if (!Number.isInteger(id) || id <= 0 || cancellingRequestId !== null) return;
    setCancellingRequestId(id);
    try {
      const token = await AsyncStorage.getItem("token");
      if (!token) throw new Error("Your session has expired. Please sign in again.");
      const response = await apiFetch(`${BASE_URL}/ClassCancellation/quote/${id}`, {
        headers: {Authorization: `Bearer ${token}`, Accept: "application/json"},
      });
      const quote = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(quote?.message || "Could not check the leave time.");
      if (quote.isLate) {
        Alert.alert("Too late for leave",
          `Leave must be asked at least ${quote.allowedHours ?? 24} hours before the class. `
          + "The class stays booked and your attendance decides the fee.");
        return;
      }
      setCancellationQuote(quote);
      setCancellationRequestId(id);
      setCancellationReason("");
      setCancellationDialogVisible(true);
    } catch (error) {
      Alert.alert("Unable to ask for leave", error?.message || "Please try again.");
    } finally {
      setCancellingRequestId(null);
    }
  };

  const submitCancellationRequest = async () => {
    const reason = cancellationReason.trim();
    if (reason.length < 3) {
      Alert.alert("Reason required", "Please enter a reason of at least 3 characters.");
      return;
    }
    const targetId = Number(cancellationQuote?.requestId ?? cancellationQuote?.request_id ?? cancellationRequestId);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      Alert.alert("Unable to send request", "The class request ID is missing. Close this dialog and try again.");
      return;
    }
    try {
      setCancellationSubmitting(true);
      const token = await AsyncStorage.getItem("token");
      if (!token) throw new Error("Your session has expired. Please sign in again.");
      const response = await apiFetch(`${BASE_URL}/ClassCancellation/request/${targetId}`, {
        method: "POST",
        headers: {Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/json"},
        body: JSON.stringify({reason}),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result?.message || "Unable to send your leave.");
      setCancellationDialogVisible(false);
      setCancellationQuote(null);
      setCancellationRequestId(null);
      setCancellationReason("");
      Alert.alert("Leave saved", result?.message || "The class is cancelled and will not be charged.");
      await fetchClasses();
    } catch (error) {
      Alert.alert("Unable to send request", error?.message || "Please try again.");
    } finally {
      setCancellationSubmitting(false);
    }
  };

  const confirmLeaveCourse = item => {
    const groupId = Number(item?.request_group_id);
    if (!Number.isInteger(groupId) || groupId <= 0) {
      Alert.alert("Cannot leave course", "This class is not linked to a leave-enabled course request.");
      return;
    }

    Alert.alert(
      "Leave course?",
      `Leave ${item.course_name || "this course"}? The final fee will include completed classes only. Remaining scheduled classes and this course's selected weekly slots will be released.`,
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
      const token = await AsyncStorage.getItem("token");
      if (!token) {
        Alert.alert("Session expired", "Please log in again before leaving the course.");
        return;
      }

      const response = await apiFetch(`${BASE_URL}/Student/leave-course`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ request_group_id: groupId }),
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result.success) {
        throw new Error(result.message || "The course could not be left.");
      }

      await fetchClasses();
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
  // GET AVAILABLE SLOTS
  //
  // BACKEND:
  // GET available-slots/{requestId}/{requestType}
  //
  // requestType:
  // Reschedule OR Preschedule
  // =========================================

  const getAvailableSlots = async (requestId, type) => {
    try {
      if (slotsLoading) return;

      setSelectedRequestId(requestId);
      setActionType(type);
      setSelectedSlot(null);
      setAvailableSlots([]);
      setSlotsLoading(true);

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert("Error", "User not logged in");
        return;
      }

      const requestType =
        type === "Reschedule" ? "Reschedule" : "Preschedule";

      const url =
        `${BASE_URL}/Student/available-slots/` +
        `${requestId}/${requestType}`;

      console.log("AVAILABLE SLOTS URL:", url);

      const response = await apiFetch(url, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });

      const text = await response.text();

      console.log("AVAILABLE SLOTS RESPONSE:", text);

      let data = {};

      try {
        data = text ? JSON.parse(text) : {};
      } catch (error) {
        console.log("SLOTS JSON PARSE ERROR:", error);
      }

      if (!response.ok) {
        setSlotModalVisible(true);
        Alert.alert(
          "Error",
          data.message || "Failed to fetch available slots"
        );
        return;
      }

      // =========================================
      // IMPORTANT:
      // BACKEND RETURNS:
      //
      // {
      //   requestId: 123,
      //   requestType: "Reschedule",
      //   originalClassDate: "...",
      //   originalDay: "Tuesday",
      //   totalAvailableSlots: 4,
      //   availableSlots: [
      //     {
      //       day: "Tuesday",
      //       time: "12:00 PM - 01:00 PM",
      //       classDate: "2026-12-01T00:00:00"
      //     }
      //   ]
      // }
      // =========================================

      const slots = Array.isArray(data)
        ? data
        : data.availableSlots || [];

      console.log("PARSED AVAILABLE SLOTS:", slots);

      setAvailableSlots(slots);
      setSlotModalVisible(true);

      if (slots.length === 0) {
        console.log("No available slots found.");
      }
    } catch (error) {
      console.log("GET AVAILABLE SLOTS ERROR:", error);

      Alert.alert(
        "Error",
        error.message || "Something went wrong"
      );
    } finally {
      setSlotsLoading(false);
    }
  };

  // =========================================
  // CREATE RE-SCHEDULE / PRE-SCHEDULE
  //
  // BACKEND BODY:
  //
  // {
  //   parentRequestId: 123,
  //   newClassDate: "2026-12-01T00:00:00",
  //   day: "Tuesday",
  //   time: "12:00 PM - 01:00 PM"
  // }
  // =========================================

  const selectSlot = async (slot) => {
    try {
      if (submitting) return;

      if (!selectedRequestId) {
        Alert.alert("Error", "Original request ID is missing");
        return;
      }

      if (!slot || !slot.classDate || !slot.day || !slot.time) {
        Alert.alert(
          "Error",
          "Selected slot information is incomplete."
        );
        return;
      }

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert("Error", "User not logged in");
        return;
      }

      setSubmitting(true);
      setSelectedSlot(slot);

      // =========================================
      // SELECT CORRECT ENDPOINT
      // =========================================

      const endpoint =
        actionType === "Reschedule"
          ? "create-reschedule"
          : "create-preschedule";

      // =========================================
      // PREPARE BACKEND REQUEST BODY
      // =========================================

      const body = {
        parentRequestId: selectedRequestId,
        newClassDate: getApiDate(slot.classDate),
        day: slot.day,
        time: slot.time,
      };

      console.log("SELECTED SLOT:", slot);
      console.log("REQUEST ENDPOINT:", endpoint);
      console.log("REQUEST BODY:", JSON.stringify(body));

      // =========================================
      // SEND POST REQUEST
      // =========================================

      const response = await apiFetch(
        `${BASE_URL}/Student/${endpoint}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(body),
        }
      );

      const text = await response.text();

      console.log("CREATE REQUEST RESPONSE:", text);

      let data = {};

      try {
        data = text ? JSON.parse(text) : {};
      } catch (error) {
        console.log("RESPONSE JSON PARSE ERROR:", error);
      }

      // =========================================
      // SUCCESS
      // =========================================

      if (response.ok) {
        const successMessage =
          actionType === "Reschedule"
            ? "Re-Schedule request sent successfully."
            : "Pre-Schedule request sent successfully.";

        setSlotModalVisible(false);
        setAvailableSlots([]);
        setSelectedSlot(null);
        setSelectedRequestId(null);

        Alert.alert("Success", successMessage, [
          {
            text: "OK",
            onPress: () => fetchClasses(),
          },
        ]);
      } else {
        Alert.alert(
          "Error",
          typeof data === "string"
            ? data
            : data.message || "Operation failed"
        );
      }
    } catch (error) {
      console.log("CREATE SCHEDULE REQUEST ERROR:", error);

      Alert.alert(
        "Error",
        error.message || "Something went wrong"
      );
    } finally {
      setSubmitting(false);
    }
  };

  // =========================================
  // CLOSE SLOT MODAL
  // =========================================

  const closeSlotModal = () => {
    if (submitting) return;

    setSlotModalVisible(false);
    setAvailableSlots([]);
    setSelectedSlot(null);
    setSelectedRequestId(null);
  };

  // =========================================
  // STATUS BADGE COLORS
  // =========================================

  const getStatusBadgeStyle = (status) => {
    switch (status?.toLowerCase()) {
      case "accepted":
        return {
          bg: "#ECFDF5",
          text: "#059669",
          border: "#A7F3D0",
        };

      case "pending":
      case "requestedbystudent":
        return {
          bg: "#FFFBEB",
          text: "#D97706",
          border: "#FDE68A",
        };

      case "rejected":
      case "cancelled":
        return {
          bg: "#FEF2F2",
          text: "#DC2626",
          border: "#FECACA",
        };

      default:
        return {
          bg: "#F1F5F9",
          text: "#475569",
          border: "#E2E8F0",
        };
    }
  };

  // =========================================
  // AVAILABLE SLOT ITEM
  //
  // STUDENT SELECTS COMPLETE SLOT:
  // DATE + DAY + TIME
  //
  // NO SEPARATE DATE PICKER REQUIRED
  // =========================================

  const renderSlot = ({ item, index }) => {
    const isSelected =
      selectedSlot &&
      selectedSlot.classDate === item.classDate &&
      selectedSlot.time === item.time;

    return (
      <TouchableOpacity
        style={[
          styles.slotCard,
          isSelected && styles.selectedSlotCard,
        ]}
        activeOpacity={0.7}
        disabled={submitting}
        onPress={() => selectSlot(item)}
      >
        <View style={styles.slotIconBox}>
          <Icon
            name="event-available"
            size={21}
            color={colors.primary || "#4F46E5"}
          />
        </View>

        <View style={styles.slotDetails}>
          <Text style={styles.slotDate}>
            {formatDate(item.classDate)}
          </Text>

          <Text style={styles.slotDay}>
            {item.day}
          </Text>

          <Text style={styles.slotTime}>
            {item.time}
          </Text>
        </View>

        <View style={styles.slotSelectBtn}>
          {submitting && isSelected ? (
            <ActivityIndicator
              size="small"
              color={colors.primary || "#4F46E5"}
            />
          ) : (
            <>
              <Text style={styles.slotSelectText}>
                Select
              </Text>

              <Icon
                name="chevron-right"
                size={18}
                color={colors.primary || "#4F46E5"}
              />
            </>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  // =========================================
  // CLASS CARD
  // =========================================

  const renderItem = ({ item }) => {
    const statusStyle = getStatusBadgeStyle(item.status);

    const isAccepted =
      item.status?.toLowerCase() === "accepted";

    return (
      <View style={styles.card}>
        {/* CARD HEADER */}

        <View style={styles.cardHeader}>
          <View style={styles.subjectContainer}>
            <View style={styles.subjectIconBox}>
              <Icon
                name="school"
                size={20}
                color={colors.primary || "#4F46E5"}
              />
            </View>

            <View style={styles.headerTitleArea}>
              <Text
                style={styles.subject}
                numberOfLines={1}
              >
                {item.course_name || "Course"}
              </Text>

              <Text style={styles.requestTypeBadge}>
                {item.request_type || "Normal"} Class
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.statusBadge,
              {
                backgroundColor: statusStyle.bg,
                borderColor: statusStyle.border,
              },
            ]}
          >
            <Text
              style={[
                styles.statusText,
                { color: statusStyle.text },
              ]}
            >
              {item.status}
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        {/* CARD BODY */}

        <View style={styles.cardBody}>
          <View style={styles.infoRow}>
            <Icon
              name="person"
              size={16}
              color="#64748B"
              style={styles.infoIcon}
            />

            <Text style={styles.infoLabel}>
              Tutor:
            </Text>

            <Text style={styles.infoValue}>
              {item.tutor_name || "N/A"}
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Icon
              name="calendar-today"
              size={15}
              color="#64748B"
              style={styles.infoIcon}
            />

            <Text style={styles.infoLabel}>
              Date:
            </Text>

            <Text style={styles.infoValue}>
              {formatDate(item.class_date)} ({item.day || "N/A"})
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Icon
              name="access-time"
              size={16}
              color="#64748B"
              style={styles.infoIcon}
            />

            <Text style={styles.infoLabel}>
              Time:
            </Text>

            <Text
              style={[
                styles.infoValue,
                styles.timeHighlight,
              ]}
            >
              {item.time || "Time not set"}
            </Text>
          </View>

          {item.group_name ? (
            <View style={styles.infoRow}>
              <Icon name="groups" size={16} color="#64748B" style={styles.infoIcon} />
              <Text style={styles.infoLabel}>Group:</Text>
              <Text style={styles.infoValue}>{item.group_name}</Text>
            </View>
          ) : null}

          {item.lt_room_name ? (
            <View style={styles.infoRow}>
              <Icon name="meeting-room" size={16} color="#64748B" style={styles.infoIcon} />
              <Text style={styles.infoLabel}>LT Room:</Text>
              <Text style={styles.infoValue}>{item.lt_room_name}</Text>
            </View>
          ) : null}

          {/* RE-SCHEDULE / PRE-SCHEDULE BUTTONS */}

          {isAccepted && (
            <>
            <View style={styles.actionRow}>
              <TouchableOpacity
                style={[
                  styles.actionButton,
                  slotsLoading && styles.disabledButton,
                ]}
                activeOpacity={0.8}
                disabled={slotsLoading || submitting}
                onPress={() =>
                  getAvailableSlots(
                    item.request_id,
                    "Reschedule"
                  )
                }
              >
                {slotsLoading &&
                selectedRequestId === item.request_id &&
                actionType === "Reschedule" ? (
                  <ActivityIndicator
                    size="small"
                    color={colors.primary || "#4F46E5"}
                  />
                ) : (
                  <>
                    <Icon
                      name="edit-calendar"
                      size={16}
                      color={colors.primary || "#4F46E5"}
                    />

                    <Text style={styles.actionButtonText}>
                      Re-Schedule
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.actionButton,
                  styles.actionButtonSecondary,
                  slotsLoading && styles.disabledButton,
                ]}
                activeOpacity={0.8}
                disabled={slotsLoading || submitting}
                onPress={() =>
                  getAvailableSlots(
                    item.request_id,
                    "Preschedule"
                  )
                }
              >
                {slotsLoading &&
                selectedRequestId === item.request_id &&
                actionType === "Preschedule" ? (
                  <ActivityIndicator
                    size="small"
                    color="#0EA5E9"
                  />
                ) : (
                  <>
                    <Icon
                      name="update"
                      size={16}
                      color="#0EA5E9"
                    />

                    <Text
                      style={[
                        styles.actionButtonText,
                        styles.actionTextSecondary,
                      ]}
                    >
                      Pre-Schedule
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              activeOpacity={0.82}
              disabled={cancellingRequestId === Number(item.request_id) || cancellationSubmitting || slotsLoading}
              onPress={() => requestClassCancellation(item.request_id)}
              style={{minHeight: 44, marginTop: 10, borderRadius: 10, borderWidth: 1, borderColor: "#FED7AA", backgroundColor: "#FFF7ED", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, opacity: cancellingRequestId === Number(item.request_id) ? 0.65 : 1}}
            >
              {cancellingRequestId === Number(item.request_id) ? <ActivityIndicator size="small" color="#C2410C"/> : <Icon name="event-busy" size={17} color="#C2410C"/>}
              <Text style={{color: "#9A3412", fontWeight: "700"}}>Ask for Leave</Text>
            </TouchableOpacity>

            {item.request_group_id != null && (
            <TouchableOpacity
              activeOpacity={0.82}
              disabled={leavingGroupId !== null || submitting || slotsLoading}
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
            </>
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
      <StatusBar
        backgroundColor="#FFFFFF"
        barStyle="dark-content"
      />

      {/* HEADER */}

      <View style={styles.header}>
        <TouchableOpacity
          style={styles.iconButton}
          activeOpacity={0.7}
          onPress={() =>
            navigation.navigate("StudentDrawer")
          }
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

        <View style={styles.headerCenter}>
          <Image
            source={require("../../../assets/images/logo.png")}
            style={styles.logoImg}
          />

          <Text style={styles.logoText}>
            House of Tutor
          </Text>
        </View>

        <TouchableOpacity style={styles.iconButton} onPress={() => fetchClasses()} accessibilityRole="button" accessibilityLabel="Refresh classes">
          <Icon name="refresh" size={21} color="#1E293B" />
        </TouchableOpacity>
      </View>

      {/* CONTENT */}

      <View style={styles.content}>
        <View style={styles.pageHeader}>
          <Text style={styles.title}>
            Your Classes
          </Text>

          <Text style={styles.subtitle}>
            Manage and view your upcoming tutoring sessions
          </Text>
        </View>

        {loading ? (
          <View style={styles.loaderContainer}>
            <ActivityIndicator
              size="large"
              color={colors.primary || "#4F46E5"}
            />

            <Text style={styles.loadingText}>
              Fetching your schedule...
            </Text>
          </View>
        ) : (
          <FlatList
            data={classesData}
            keyExtractor={(item, index) =>
              item.request_id?.toString() || index.toString()
            }
            renderItem={renderItem}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.listContainer}
            extraData={{
              slotsLoading,
              submitting,
              selectedRequestId,
              actionType,
            }}
            ListEmptyComponent={
              <View style={styles.emptyCard}>
                <View style={styles.emptyIconCircle}>
                  <Icon
                    name="event-busy"
                    size={36}
                    color="#94A3B8"
                  />
                </View>

                <Text style={styles.emptyTitle}>
                  No Classes Found
                </Text>

                <Text style={styles.emptySubtitle}>
                  You don't have any scheduled sessions at the moment.
                </Text>
              </View>
            }
          />
        )}
      </View>

      <Modal visible={cancellationDialogVisible} transparent animationType="fade" onRequestClose={() => !cancellationSubmitting && setCancellationDialogVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, {maxHeight: "80%"}]}>
            <View style={styles.modalHandle}/>
            <View style={styles.modalHeader}>
              <View style={{flex: 1}}><Text style={styles.modalTitle}>Ask for leave</Text><Text style={styles.modalSubtitle}>The class is cancelled at once and is not charged.</Text></View>
              <TouchableOpacity style={styles.modalCloseIcon} disabled={cancellationSubmitting} onPress={() => setCancellationDialogVisible(false)}><Icon name="close" size={20} color="#64748B"/></TouchableOpacity>
            </View>
            <View style={styles.instructionBox}><Icon name="info-outline" size={18} color="#C2410C"/><Text style={styles.instructionText}>Class starts: {String(cancellationQuote?.classStartsAt || "—").replace("T", " ")}\n{`You are more than ${cancellationQuote?.allowedHours ?? 24} hours ahead, so there is no charge.`}</Text></View>
            <TextInput value={cancellationReason} onChangeText={setCancellationReason} placeholder="Why do you need leave? (at least 3 characters)" placeholderTextColor="#94A3B8" multiline maxLength={1000} editable={!cancellationSubmitting} style={{minHeight: 100, maxHeight: 180, textAlignVertical: "top", borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 10, padding: 12, color: "#1E293B", marginTop: 12}}/>
            <View style={{flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 14}}>
              <TouchableOpacity disabled={cancellationSubmitting} onPress={() => {setCancellationDialogVisible(false); setCancellationRequestId(null);}} style={{paddingHorizontal: 14, paddingVertical: 11}}><Text style={{color: "#64748B", fontWeight: "700"}}>Back</Text></TouchableOpacity>
              <TouchableOpacity disabled={cancellationSubmitting} onPress={submitCancellationRequest} style={{backgroundColor: "#C2410C", borderRadius: 9, paddingHorizontal: 16, paddingVertical: 11, flexDirection: "row", alignItems: "center", gap: 7}}>{cancellationSubmitting && <ActivityIndicator size="small" color="white"/>}<Text style={{color: "white", fontWeight: "800"}}>{cancellationSubmitting ? "Sending…" : "Take leave"}</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* =====================================
          AVAILABLE SLOTS MODAL
      ===================================== */}

      <Modal
        visible={slotModalVisible}
        transparent
        animationType="slide"
        onRequestClose={closeSlotModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHandle} />

            {/* MODAL HEADER */}

            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>
                  {actionType === "Reschedule"
                    ? "Re-Schedule Class"
                    : "Pre-Schedule Class"}
                </Text>

                <Text style={styles.modalSubtitle}>
                  {actionType === "Reschedule"
                    ? "Select a future available date and time."
                    : "Select an earlier available date and time."}
                </Text>
              </View>

              <TouchableOpacity
                style={styles.modalCloseIcon}
                onPress={closeSlotModal}
                disabled={submitting}
              >
                <Icon
                  name="close"
                  size={20}
                  color="#64748B"
                />
              </TouchableOpacity>
            </View>

            {/* ORIGINAL CLASS INFORMATION */}

            <View style={styles.instructionBox}>
              <Icon
                name="info-outline"
                size={18}
                color={colors.primary || "#4F46E5"}
              />

              <Text style={styles.instructionText}>
                Choose one of the dates generated by your tutor's
                and your available schedules. Each option includes
                its exact date, weekday and time.
              </Text>
            </View>

            {/* AVAILABLE SLOTS */}

            <ScheduleOptions side="Student" requestId={selectedRequestId} type={actionType}
              onSent={() => { closeSlotModal(); fetchClasses(); }}>
              <FlatList
              data={availableSlots}
              keyExtractor={(item, index) =>
                `${item.classDate}-${item.time}-${index}`
              }
              renderItem={renderSlot}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{
                paddingVertical: 12,
                flexGrow: 1,
              }}
              ListEmptyComponent={
                <View style={styles.modalEmptyState}>
                  <Icon
                    name="event-busy"
                    size={36}
                    color="#94A3B8"
                  />

                  <Text style={styles.modalEmptyTitle}>
                    No Available Slots
                  </Text>

                  <Text style={styles.modalEmptyText}>
                    No available dates were found for this
                    {actionType === "Reschedule"
                      ? " re-schedule."
                      : " pre-schedule."}
                  </Text>
                </View>
              }
            />
            </ScheduleOptions>

            {/* SUBMITTING INDICATOR */}

            {submitting && (
              <View style={styles.submittingContainer}>
                <ActivityIndicator
                  size="small"
                  color={colors.primary || "#4F46E5"}
                />

                <Text style={styles.submittingText}>
                  Sending your request...
                </Text>
              </View>
            )}

            {/* CANCEL BUTTON */}

            <TouchableOpacity
              style={styles.closeBtn}
              activeOpacity={0.8}
              onPress={closeSlotModal}
              disabled={submitting}
            >
              <Text style={styles.closeBtnText}>
                Cancel
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* BOTTOM NAVIGATION */}

      <View style={styles.bottomNav}>
        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
          onPress={() =>
            navigation.navigate("StudentHome")
          }
        >
          <Icon
            name="calendar-today"
            size={22}
            color="#94A3B8"
          />

          <Text style={styles.navText}>
            Schedule
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
          onPress={() =>
            navigation.navigate("StudentAddCourses")
          }
        >
          <Icon
            name="library-add"
            size={22}
            color="#94A3B8"
          />

          <Text style={styles.navText}>
            Add Courses
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
          onPress={() =>
            navigation.navigate("StudentCourses")
          }
        >
          <Icon
            name="menu-book"
            size={22}
            color="#94A3B8"
          />

          <Text style={styles.navText}>
            Courses
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
        >
          <View style={styles.activeNavIndicator}>
            <Icon
              name="school"
              size={22}
              color={colors.primary || "#4F46E5"}
            />

            <Text style={styles.navTextActive}>
              Classes
            </Text>
          </View>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

export default StudentAllClasses;

// =============================================
// STYLES
// =============================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },

  // HEADER

  header: {
    height: 60,
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },

  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: "#F8FAFC",
    justifyContent: "center",
    alignItems: "center",
  },

  headerCenter: {
    flexDirection: "row",
    alignItems: "center",
  },

  logoImg: {
    width: 26,
    height: 26,
    resizeMode: "contain",
    marginRight: 8,
  },

  logoText: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.primary || "#4F46E5",
    letterSpacing: -0.3,
  },

  // CONTENT

  content: {
    flex: 1,
    paddingHorizontal: 20,
  },

  pageHeader: {
    marginTop: 20,
    marginBottom: 16,
  },

  title: {
    fontSize: 22,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.5,
  },

  subtitle: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 2,
  },

  listContainer: {
    paddingBottom: 100,
  },

  loaderContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 60,
  },

  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: "#64748B",
    fontWeight: "500",
  },

  // CLASS CARD

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    overflow: "hidden",

    ...Platform.select({
      ios: {
        shadowColor: "#0F172A",
        shadowOffset: {
          width: 0,
          height: 3,
        },
        shadowOpacity: 0.05,
        shadowRadius: 10,
      },

      android: {
        elevation: 2,
      },
    }),
  },

  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    paddingBottom: 12,
  },

  subjectContainer: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginRight: 10,
  },

  subjectIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: "#EEF2FF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },

  headerTitleArea: {
    flex: 1,
  },

  subject: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
  },

  requestTypeBadge: {
    fontSize: 11,
    color: "#64748B",
    fontWeight: "500",
    marginTop: 1,
  },

  statusBadge: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 20,
    borderWidth: 1,
  },

  statusText: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
  },

  divider: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginHorizontal: 16,
  },

  cardBody: {
    padding: 16,
    paddingTop: 12,
  },

  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },

  infoIcon: {
    marginRight: 8,
    width: 18,
  },

  infoLabel: {
    fontSize: 13,
    color: "#64748B",
    fontWeight: "500",
    marginRight: 6,
  },

  infoValue: {
    fontSize: 13,
    color: "#1E293B",
    fontWeight: "600",
  },

  timeHighlight: {
    color: "#0284C7",
  },

  // ACTION BUTTONS

  actionRow: {
    flexDirection: "row",
    marginTop: 12,
    gap: 8,
  },

  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EEF2FF",
    borderWidth: 1,
    borderColor: "#C7D2FE",
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 10,
    gap: 6,
  },

  actionButtonSecondary: {
    backgroundColor: "#F0F9FF",
    borderColor: "#BAE6FD",
  },

  disabledButton: {
    opacity: 0.5,
  },

  actionButtonText: {
    color: colors.primary || "#4F46E5",
    fontSize: 12,
    fontWeight: "700",
  },

  actionTextSecondary: {
    color: "#0284C7",
  },

  // EMPTY STATE

  emptyCard: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 48,
    paddingHorizontal: 24,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginTop: 10,
  },

  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 14,
  },

  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1E293B",
  },

  emptySubtitle: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    marginTop: 6,
    lineHeight: 18,
  },

  // MODAL

  modalOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(15, 23, 42, 0.45)",
  },

  modalContent: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: "85%",
    minHeight: "45%",
  },

  modalHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#CBD5E1",
    alignSelf: "center",
    marginBottom: 16,
  },

  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 12,
  },

  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0F172A",
  },

  modalSubtitle: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 4,
    paddingRight: 8,
  },

  modalCloseIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
  },

  // INSTRUCTION

  instructionBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#F0F9FF",
    borderWidth: 1,
    borderColor: "#BAE6FD",
    borderRadius: 10,
    padding: 10,
    gap: 8,
    marginBottom: 8,
  },

  instructionText: {
    flex: 1,
    fontSize: 11,
    color: "#475569",
    lineHeight: 17,
  },

  // SLOT CARD

  slotCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },

  selectedSlotCard: {
    borderColor: colors.primary || "#4F46E5",
    backgroundColor: "#EEF2FF",
  },

  slotIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: "#EEF2FF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },

  slotDetails: {
    flex: 1,
  },

  slotDate: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
  },

  slotDay: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primary || "#4F46E5",
    marginTop: 3,
  },

  slotTime: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 3,
  },

  slotSelectBtn: {
    flexDirection: "row",
    alignItems: "center",
  },

  slotSelectText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primary || "#4F46E5",
    marginRight: 2,
  },

  // MODAL EMPTY STATE

  modalEmptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
  },

  modalEmptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1E293B",
    marginTop: 12,
  },

  modalEmptyText: {
    color: "#64748B",
    fontSize: 13,
    marginTop: 6,
    textAlign: "center",
    lineHeight: 19,
  },

  // SUBMITTING

  submittingContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    gap: 8,
  },

  submittingText: {
    fontSize: 12,
    color: "#64748B",
    fontWeight: "600",
  },

  // CLOSE BUTTON

  closeBtn: {
    backgroundColor: "#F1F5F9",
    paddingVertical: 14,
    alignItems: "center",
    borderRadius: 12,
    marginTop: 8,
  },

  closeBtnText: {
    color: "#475569",
    fontWeight: "700",
    fontSize: 14,
  },

  // BOTTOM NAVIGATION

  bottomNav: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    height: 64,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
  },

  navItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  activeNavIndicator: {
    alignItems: "center",
  },

  navText: {
    fontSize: 11,
    color: "#94A3B8",
    fontWeight: "500",
    marginTop: 3,
  },

  navTextActive: {
    fontSize: 11,
    color: colors.primary || "#4F46E5",
    fontWeight: "700",
    marginTop: 3,
  },
});

















































// import React, { useEffect, useState } from "react";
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
//   Platform,
// } from "react-native";

// import Icon from "react-native-vector-icons/MaterialIcons";
// import AsyncStorage from "@react-native-async-storage/async-storage";

// import colors from "../utils/colors";
// import {BASE_URL, apiFetch} from "../../config/api";

// const StudentAllClasses = ({ navigation }) => {
//   const [classesData, setClassesData] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [leavingGroupId, setLeavingGroupId] = useState(null);

//   // =========================================
//   // RE-SCHEDULE / PRE-SCHEDULE STATES
//   // =========================================

//   const [slotModalVisible, setSlotModalVisible] = useState(false);
//   const [availableSlots, setAvailableSlots] = useState([]);

//   const [selectedRequestId, setSelectedRequestId] = useState(null);
//   const [actionType, setActionType] = useState("");

//   const [slotsLoading, setSlotsLoading] = useState(false);
//   const [submitting, setSubmitting] = useState(false);
//   const [selectedSlot, setSelectedSlot] = useState(null);

//   useEffect(() => {
//     fetchClasses();
//   }, []);

//   // =========================================
//   // HELPER: FORMAT DATE
//   // =========================================

//   const formatDate = (dateValue) => {
//     if (!dateValue) return "N/A";

//     const dateString = String(dateValue).substring(0, 10);
//     const parts = dateString.split("-");

//     if (parts.length !== 3) return dateString;

//     return `${parts[2]}-${parts[1]}-${parts[0]}`;
//   };

//   // =========================================
//   // HELPER: GET DATE FOR API
//   // =========================================

//   const getApiDate = (dateValue) => {
//     if (!dateValue) return null;

//     // Backend DTO expects DateTime.
//     // Send the selected date at midnight.
//     const dateString = String(dateValue).substring(0, 10);

//     return `${dateString}T00:00:00`;
//   };

//   // =========================================
//   // FETCH ALL STUDENT CLASSES
//   // =========================================

//   const fetchClasses = async () => {
//     try {
//       setLoading(true);

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         Alert.alert("Error", "User not logged in");
//         return;
//       }

//       const response = await apiFetch(
//         `${BASE_URL}/Student/all-classes`,
//         {
//           method: "GET",
//           headers: {
//             Authorization: `Bearer ${token}`,
//             "Content-Type": "application/json",
//           },
//         }
//       );

//       const json = await response.json();

//       console.log("STUDENT CLASSES:", json);

//       if (response.ok && json.success) {
//         setClassesData(json.data || []);
//       } else {
//         setClassesData([]);

//         Alert.alert(
//           "Error",
//           json.message || "Failed to fetch classes"
//         );
//       }
//     } catch (error) {
//       console.log("FETCH CLASSES ERROR:", error);
//       Alert.alert("Error", "Something went wrong");
//     } finally {
//       setLoading(false);
//     }
//   };

//   const confirmLeaveCourse = item => {
//     const groupId = Number(item?.request_group_id);
//     if (!Number.isInteger(groupId) || groupId <= 0) {
//       Alert.alert("Cannot leave course", "This class is not linked to a leave-enabled course request.");
//       return;
//     }

//     Alert.alert(
//       "Leave course?",
//       `Leave ${item.course_name || "this course"}? The final fee will include completed classes only. Remaining scheduled classes and this course's selected weekly slots will be released.`,
//       [
//         { text: "Keep course", style: "cancel" },
//         {
//           text: "Leave course",
//           style: "destructive",
//           onPress: () => submitLeaveCourse(groupId),
//         },
//       ],
//       { cancelable: true },
//     );
//   };

//   const submitLeaveCourse = async groupId => {
//     if (leavingGroupId !== null) return;

//     try {
//       setLeavingGroupId(groupId);
//       const token = await AsyncStorage.getItem("token");
//       if (!token) {
//         Alert.alert("Session expired", "Please log in again before leaving the course.");
//         return;
//       }

//       const response = await apiFetch(`${BASE_URL}/Student/leave-course`, {
//         method: "POST",
//         headers: {
//           Authorization: `Bearer ${token}`,
//           "Content-Type": "application/json",
//           Accept: "application/json",
//         },
//         body: JSON.stringify({ request_group_id: groupId }),
//       });
//       const result = await response.json().catch(() => ({}));

//       if (!response.ok || !result.success) {
//         throw new Error(result.message || "The course could not be left.");
//       }

//       await fetchClasses();
//       Alert.alert(
//         result.already_processed ? "Already left" : "Course left",
//         `${result.message || "Course left successfully."}\nCompleted classes: ${result.completed_classes ?? 0}\nAmount payable: Rs ${Number(result.payable_amount || 0).toFixed(2)}`,
//       );
//     } catch (error) {
//       Alert.alert("Unable to leave course", error?.message || "Please try again.");
//     } finally {
//       setLeavingGroupId(null);
//     }
//   };

//   // =========================================
//   // GET AVAILABLE SLOTS
//   //
//   // BACKEND:
//   // GET available-slots/{requestId}/{requestType}
//   //
//   // requestType:
//   // Reschedule OR Preschedule
//   // =========================================

//   const getAvailableSlots = async (requestId, type) => {
//     try {
//       if (slotsLoading) return;

//       setSelectedRequestId(requestId);
//       setActionType(type);
//       setSelectedSlot(null);
//       setAvailableSlots([]);
//       setSlotsLoading(true);

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         Alert.alert("Error", "User not logged in");
//         return;
//       }

//       const requestType =
//         type === "Reschedule" ? "Reschedule" : "Preschedule";

//       const url =
//         `${BASE_URL}/Student/available-slots/` +
//         `${requestId}/${requestType}`;

//       console.log("AVAILABLE SLOTS URL:", url);

//       const response = await apiFetch(url, {
//         method: "GET",
//         headers: {
//           Authorization: `Bearer ${token}`,
//           "Content-Type": "application/json",
//         },
//       });

//       const text = await response.text();

//       console.log("AVAILABLE SLOTS RESPONSE:", text);

//       let data = {};

//       try {
//         data = text ? JSON.parse(text) : {};
//       } catch (error) {
//         console.log("SLOTS JSON PARSE ERROR:", error);
//       }

//       if (!response.ok) {
//         Alert.alert(
//           "Error",
//           data.message || "Failed to fetch available slots"
//         );
//         return;
//       }

//       // =========================================
//       // IMPORTANT:
//       // BACKEND RETURNS:
//       //
//       // {
//       //   requestId: 123,
//       //   requestType: "Reschedule",
//       //   originalClassDate: "...",
//       //   originalDay: "Tuesday",
//       //   totalAvailableSlots: 4,
//       //   availableSlots: [
//       //     {
//       //       day: "Tuesday",
//       //       time: "12:00 PM - 01:00 PM",
//       //       classDate: "2026-12-01T00:00:00"
//       //     }
//       //   ]
//       // }
//       // =========================================

//       const slots = Array.isArray(data)
//         ? data
//         : data.availableSlots || [];

//       console.log("PARSED AVAILABLE SLOTS:", slots);

//       setAvailableSlots(slots);
//       setSlotModalVisible(true);

//       if (slots.length === 0) {
//         console.log("No available slots found.");
//       }
//     } catch (error) {
//       console.log("GET AVAILABLE SLOTS ERROR:", error);

//       Alert.alert(
//         "Error",
//         error.message || "Something went wrong"
//       );
//     } finally {
//       setSlotsLoading(false);
//     }
//   };

//   // =========================================
//   // CREATE RE-SCHEDULE / PRE-SCHEDULE
//   //
//   // BACKEND BODY:
//   //
//   // {
//   //   parentRequestId: 123,
//   //   newClassDate: "2026-12-01T00:00:00",
//   //   day: "Tuesday",
//   //   time: "12:00 PM - 01:00 PM"
//   // }
//   // =========================================

//   const selectSlot = async (slot) => {
//     try {
//       if (submitting) return;

//       if (!selectedRequestId) {
//         Alert.alert("Error", "Original request ID is missing");
//         return;
//       }

//       if (!slot || !slot.classDate || !slot.day || !slot.time) {
//         Alert.alert(
//           "Error",
//           "Selected slot information is incomplete."
//         );
//         return;
//       }

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         Alert.alert("Error", "User not logged in");
//         return;
//       }

//       setSubmitting(true);
//       setSelectedSlot(slot);

//       // =========================================
//       // SELECT CORRECT ENDPOINT
//       // =========================================

//       const endpoint =
//         actionType === "Reschedule"
//           ? "create-reschedule"
//           : "create-preschedule";

//       // =========================================
//       // PREPARE BACKEND REQUEST BODY
//       // =========================================

//       const body = {
//         parentRequestId: selectedRequestId,
//         newClassDate: getApiDate(slot.classDate),
//         day: slot.day,
//         time: slot.time,
//       };

//       console.log("SELECTED SLOT:", slot);
//       console.log("REQUEST ENDPOINT:", endpoint);
//       console.log("REQUEST BODY:", JSON.stringify(body));

//       // =========================================
//       // SEND POST REQUEST
//       // =========================================

//       const response = await apiFetch(
//         `${BASE_URL}/Student/${endpoint}`,
//         {
//           method: "POST",
//           headers: {
//             "Content-Type": "application/json",
//             Authorization: `Bearer ${token}`,
//           },
//           body: JSON.stringify(body),
//         }
//       );

//       const text = await response.text();

//       console.log("CREATE REQUEST RESPONSE:", text);

//       let data = {};

//       try {
//         data = text ? JSON.parse(text) : {};
//       } catch (error) {
//         console.log("RESPONSE JSON PARSE ERROR:", error);
//       }

//       // =========================================
//       // SUCCESS
//       // =========================================

//       if (response.ok) {
//         const successMessage =
//           actionType === "Reschedule"
//             ? "Re-Schedule request sent successfully."
//             : "Pre-Schedule request sent successfully.";

//         setSlotModalVisible(false);
//         setAvailableSlots([]);
//         setSelectedSlot(null);
//         setSelectedRequestId(null);

//         Alert.alert("Success", successMessage, [
//           {
//             text: "OK",
//             onPress: () => fetchClasses(),
//           },
//         ]);
//       } else {
//         Alert.alert(
//           "Error",
//           typeof data === "string"
//             ? data
//             : data.message || "Operation failed"
//         );
//       }
//     } catch (error) {
//       console.log("CREATE SCHEDULE REQUEST ERROR:", error);

//       Alert.alert(
//         "Error",
//         error.message || "Something went wrong"
//       );
//     } finally {
//       setSubmitting(false);
//     }
//   };

//   // =========================================
//   // CLOSE SLOT MODAL
//   // =========================================

//   const closeSlotModal = () => {
//     if (submitting) return;

//     setSlotModalVisible(false);
//     setAvailableSlots([]);
//     setSelectedSlot(null);
//     setSelectedRequestId(null);
//   };

//   // =========================================
//   // STATUS BADGE COLORS
//   // =========================================

//   const getStatusBadgeStyle = (status) => {
//     switch (status?.toLowerCase()) {
//       case "accepted":
//         return {
//           bg: "#ECFDF5",
//           text: "#059669",
//           border: "#A7F3D0",
//         };

//       case "pending":
//       case "requestedbystudent":
//         return {
//           bg: "#FFFBEB",
//           text: "#D97706",
//           border: "#FDE68A",
//         };

//       case "rejected":
//       case "cancelled":
//         return {
//           bg: "#FEF2F2",
//           text: "#DC2626",
//           border: "#FECACA",
//         };

//       default:
//         return {
//           bg: "#F1F5F9",
//           text: "#475569",
//           border: "#E2E8F0",
//         };
//     }
//   };

//   // =========================================
//   // AVAILABLE SLOT ITEM
//   //
//   // STUDENT SELECTS COMPLETE SLOT:
//   // DATE + DAY + TIME
//   //
//   // NO SEPARATE DATE PICKER REQUIRED
//   // =========================================

//   const renderSlot = ({ item, index }) => {
//     const isSelected =
//       selectedSlot &&
//       selectedSlot.classDate === item.classDate &&
//       selectedSlot.time === item.time;

//     return (
//       <TouchableOpacity
//         style={[
//           styles.slotCard,
//           isSelected && styles.selectedSlotCard,
//         ]}
//         activeOpacity={0.7}
//         disabled={submitting}
//         onPress={() => selectSlot(item)}
//       >
//         <View style={styles.slotIconBox}>
//           <Icon
//             name="event-available"
//             size={21}
//             color={colors.primary || "#4F46E5"}
//           />
//         </View>

//         <View style={styles.slotDetails}>
//           <Text style={styles.slotDate}>
//             {formatDate(item.classDate)}
//           </Text>

//           <Text style={styles.slotDay}>
//             {item.day}
//           </Text>

//           <Text style={styles.slotTime}>
//             {item.time}
//           </Text>
//         </View>

//         <View style={styles.slotSelectBtn}>
//           {submitting && isSelected ? (
//             <ActivityIndicator
//               size="small"
//               color={colors.primary || "#4F46E5"}
//             />
//           ) : (
//             <>
//               <Text style={styles.slotSelectText}>
//                 Select
//               </Text>

//               <Icon
//                 name="chevron-right"
//                 size={18}
//                 color={colors.primary || "#4F46E5"}
//               />
//             </>
//           )}
//         </View>
//       </TouchableOpacity>
//     );
//   };

//   // =========================================
//   // CLASS CARD
//   // =========================================

//   const renderItem = ({ item }) => {
//     const statusStyle = getStatusBadgeStyle(item.status);

//     const isAccepted =
//       item.status?.toLowerCase() === "accepted";

//     return (
//       <View style={styles.card}>
//         {/* CARD HEADER */}

//         <View style={styles.cardHeader}>
//           <View style={styles.subjectContainer}>
//             <View style={styles.subjectIconBox}>
//               <Icon
//                 name="school"
//                 size={20}
//                 color={colors.primary || "#4F46E5"}
//               />
//             </View>

//             <View style={styles.headerTitleArea}>
//               <Text
//                 style={styles.subject}
//                 numberOfLines={1}
//               >
//                 {item.course_name || "Course"}
//               </Text>

//               <Text style={styles.requestTypeBadge}>
//                 {item.request_type || "Normal"} Class
//               </Text>
//             </View>
//           </View>

//           <View
//             style={[
//               styles.statusBadge,
//               {
//                 backgroundColor: statusStyle.bg,
//                 borderColor: statusStyle.border,
//               },
//             ]}
//           >
//             <Text
//               style={[
//                 styles.statusText,
//                 { color: statusStyle.text },
//               ]}
//             >
//               {item.status}
//             </Text>
//           </View>
//         </View>

//         <View style={styles.divider} />

//         {/* CARD BODY */}

//         <View style={styles.cardBody}>
//           <View style={styles.infoRow}>
//             <Icon
//               name="person"
//               size={16}
//               color="#64748B"
//               style={styles.infoIcon}
//             />

//             <Text style={styles.infoLabel}>
//               Tutor:
//             </Text>

//             <Text style={styles.infoValue}>
//               {item.tutor_name || "N/A"}
//             </Text>
//           </View>

//           <View style={styles.infoRow}>
//             <Icon
//               name="calendar-today"
//               size={15}
//               color="#64748B"
//               style={styles.infoIcon}
//             />

//             <Text style={styles.infoLabel}>
//               Date:
//             </Text>

//             <Text style={styles.infoValue}>
//               {formatDate(item.class_date)} ({item.day || "N/A"})
//             </Text>
//           </View>

//           <View style={styles.infoRow}>
//             <Icon
//               name="access-time"
//               size={16}
//               color="#64748B"
//               style={styles.infoIcon}
//             />

//             <Text style={styles.infoLabel}>
//               Time:
//             </Text>

//             <Text
//               style={[
//                 styles.infoValue,
//                 styles.timeHighlight,
//               ]}
//             >
//               {item.time || "Time not set"}
//             </Text>
//           </View>

//           {/* RE-SCHEDULE / PRE-SCHEDULE BUTTONS */}

//           {isAccepted && (
//             <>
//             <View style={styles.actionRow}>
//               <TouchableOpacity
//                 style={[
//                   styles.actionButton,
//                   slotsLoading && styles.disabledButton,
//                 ]}
//                 activeOpacity={0.8}
//                 disabled={slotsLoading || submitting}
//                 onPress={() =>
//                   getAvailableSlots(
//                     item.request_id,
//                     "Reschedule"
//                   )
//                 }
//               >
//                 {slotsLoading &&
//                 selectedRequestId === item.request_id &&
//                 actionType === "Reschedule" ? (
//                   <ActivityIndicator
//                     size="small"
//                     color={colors.primary || "#4F46E5"}
//                   />
//                 ) : (
//                   <>
//                     <Icon
//                       name="edit-calendar"
//                       size={16}
//                       color={colors.primary || "#4F46E5"}
//                     />

//                     <Text style={styles.actionButtonText}>
//                       Re-Schedule
//                     </Text>
//                   </>
//                 )}
//               </TouchableOpacity>

//               <TouchableOpacity
//                 style={[
//                   styles.actionButton,
//                   styles.actionButtonSecondary,
//                   slotsLoading && styles.disabledButton,
//                 ]}
//                 activeOpacity={0.8}
//                 disabled={slotsLoading || submitting}
//                 onPress={() =>
//                   getAvailableSlots(
//                     item.request_id,
//                     "Preschedule"
//                   )
//                 }
//               >
//                 {slotsLoading &&
//                 selectedRequestId === item.request_id &&
//                 actionType === "Preschedule" ? (
//                   <ActivityIndicator
//                     size="small"
//                     color="#0EA5E9"
//                   />
//                 ) : (
//                   <>
//                     <Icon
//                       name="update"
//                       size={16}
//                       color="#0EA5E9"
//                     />

//                     <Text
//                       style={[
//                         styles.actionButtonText,
//                         styles.actionTextSecondary,
//                       ]}
//                     >
//                       Pre-Schedule
//                     </Text>
//                   </>
//                 )}
//               </TouchableOpacity>
//             </View>

//             {item.request_group_id != null && (
//             <TouchableOpacity
//               activeOpacity={0.82}
//               disabled={leavingGroupId !== null || submitting || slotsLoading}
//               onPress={() => confirmLeaveCourse(item)}
//               style={{
//                 minHeight: 44,
//                 marginTop: 10,
//                 borderRadius: 10,
//                 borderWidth: 1,
//                 borderColor: "#FECACA",
//                 backgroundColor: "#FEF2F2",
//                 flexDirection: "row",
//                 alignItems: "center",
//                 justifyContent: "center",
//                 gap: 8,
//                 opacity: leavingGroupId !== null ? 0.65 : 1,
//               }}
//             >
//               {leavingGroupId === Number(item.request_group_id) ? (
//                 <ActivityIndicator size="small" color="#DC2626" />
//               ) : (
//                 <Icon name="logout" size={17} color="#DC2626" />
//               )}
//               <Text style={{ color: "#B91C1C", fontWeight: "700" }}>
//                 {leavingGroupId === Number(item.request_group_id) ? "Leaving course…" : "Leave Course"}
//               </Text>
//             </TouchableOpacity>
//             )}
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
//       <StatusBar
//         backgroundColor="#FFFFFF"
//         barStyle="dark-content"
//       />

//       {/* HEADER */}

//       <View style={styles.header}>
//         <TouchableOpacity
//           style={styles.iconButton}
//           activeOpacity={0.7}
//           onPress={() =>
//             navigation.navigate("StudentDrawer")
//           }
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

//         <View style={styles.headerCenter}>
//           <Image
//             source={require("../../../assets/images/logo.png")}
//             style={styles.logoImg}
//           />

//           <Text style={styles.logoText}>
//             House of Tutor
//           </Text>
//         </View>

//         <View style={{ width: 40 }} />
//       </View>

//       {/* CONTENT */}

//       <View style={styles.content}>
//         <View style={styles.pageHeader}>
//           <Text style={styles.title}>
//             Your Classes
//           </Text>

//           <Text style={styles.subtitle}>
//             Manage and view your upcoming tutoring sessions
//           </Text>
//         </View>

//         {loading ? (
//           <View style={styles.loaderContainer}>
//             <ActivityIndicator
//               size="large"
//               color={colors.primary || "#4F46E5"}
//             />

//             <Text style={styles.loadingText}>
//               Fetching your schedule...
//             </Text>
//           </View>
//         ) : (
//           <FlatList
//             data={classesData}
//             keyExtractor={(item, index) =>
//               item.request_id?.toString() || index.toString()
//             }
//             renderItem={renderItem}
//             showsVerticalScrollIndicator={false}
//             contentContainerStyle={styles.listContainer}
//             extraData={{
//               slotsLoading,
//               submitting,
//               selectedRequestId,
//               actionType,
//             }}
//             ListEmptyComponent={
//               <View style={styles.emptyCard}>
//                 <View style={styles.emptyIconCircle}>
//                   <Icon
//                     name="event-busy"
//                     size={36}
//                     color="#94A3B8"
//                   />
//                 </View>

//                 <Text style={styles.emptyTitle}>
//                   No Classes Found
//                 </Text>

//                 <Text style={styles.emptySubtitle}>
//                   You don't have any scheduled sessions at the moment.
//                 </Text>
//               </View>
//             }
//           />
//         )}
//       </View>

//       {/* =====================================
//           AVAILABLE SLOTS MODAL
//       ===================================== */}

//       <Modal
//         visible={slotModalVisible}
//         transparent
//         animationType="slide"
//         onRequestClose={closeSlotModal}
//       >
//         <View style={styles.modalOverlay}>
//           <View style={styles.modalContent}>
//             <View style={styles.modalHandle} />

//             {/* MODAL HEADER */}

//             <View style={styles.modalHeader}>
//               <View style={{ flex: 1 }}>
//                 <Text style={styles.modalTitle}>
//                   {actionType === "Reschedule"
//                     ? "Re-Schedule Class"
//                     : "Pre-Schedule Class"}
//                 </Text>

//                 <Text style={styles.modalSubtitle}>
//                   {actionType === "Reschedule"
//                     ? "Select a future available date and time."
//                     : "Select an earlier available date and time."}
//                 </Text>
//               </View>

//               <TouchableOpacity
//                 style={styles.modalCloseIcon}
//                 onPress={closeSlotModal}
//                 disabled={submitting}
//               >
//                 <Icon
//                   name="close"
//                   size={20}
//                   color="#64748B"
//                 />
//               </TouchableOpacity>
//             </View>

//             {/* ORIGINAL CLASS INFORMATION */}

//             <View style={styles.instructionBox}>
//               <Icon
//                 name="info-outline"
//                 size={18}
//                 color={colors.primary || "#4F46E5"}
//               />

//               <Text style={styles.instructionText}>
//                 Choose one of the dates generated by your tutor's
//                 and your available schedules. Each option includes
//                 its exact date, weekday and time.
//               </Text>
//             </View>

//             {/* AVAILABLE SLOTS */}

//             <FlatList
//               data={availableSlots}
//               keyExtractor={(item, index) =>
//                 `${item.classDate}-${item.time}-${index}`
//               }
//               renderItem={renderSlot}
//               showsVerticalScrollIndicator={false}
//               contentContainerStyle={{
//                 paddingVertical: 12,
//                 flexGrow: 1,
//               }}
//               ListEmptyComponent={
//                 <View style={styles.modalEmptyState}>
//                   <Icon
//                     name="event-busy"
//                     size={36}
//                     color="#94A3B8"
//                   />

//                   <Text style={styles.modalEmptyTitle}>
//                     No Available Slots
//                   </Text>

//                   <Text style={styles.modalEmptyText}>
//                     No available dates were found for this
//                     {actionType === "Reschedule"
//                       ? " re-schedule."
//                       : " pre-schedule."}
//                   </Text>
//                 </View>
//               }
//             />

//             {/* SUBMITTING INDICATOR */}

//             {submitting && (
//               <View style={styles.submittingContainer}>
//                 <ActivityIndicator
//                   size="small"
//                   color={colors.primary || "#4F46E5"}
//                 />

//                 <Text style={styles.submittingText}>
//                   Sending your request...
//                 </Text>
//               </View>
//             )}

//             {/* CANCEL BUTTON */}

//             <TouchableOpacity
//               style={styles.closeBtn}
//               activeOpacity={0.8}
//               onPress={closeSlotModal}
//               disabled={submitting}
//             >
//               <Text style={styles.closeBtnText}>
//                 Cancel
//               </Text>
//             </TouchableOpacity>
//           </View>
//         </View>
//       </Modal>

//       {/* BOTTOM NAVIGATION */}

//       <View style={styles.bottomNav}>
//         <TouchableOpacity
//           style={styles.navItem}
//           activeOpacity={0.7}
//           onPress={() =>
//             navigation.navigate("StudentHome")
//           }
//         >
//           <Icon
//             name="calendar-today"
//             size={22}
//             color="#94A3B8"
//           />

//           <Text style={styles.navText}>
//             Schedule
//           </Text>
//         </TouchableOpacity>

//         <TouchableOpacity
//           style={styles.navItem}
//           activeOpacity={0.7}
//           onPress={() =>
//             navigation.navigate("StudentAddCourses")
//           }
//         >
//           <Icon
//             name="library-add"
//             size={22}
//             color="#94A3B8"
//           />

//           <Text style={styles.navText}>
//             Add Courses
//           </Text>
//         </TouchableOpacity>

//         <TouchableOpacity
//           style={styles.navItem}
//           activeOpacity={0.7}
//           onPress={() =>
//             navigation.navigate("StudentCourses")
//           }
//         >
//           <Icon
//             name="menu-book"
//             size={22}
//             color="#94A3B8"
//           />

//           <Text style={styles.navText}>
//             Courses
//           </Text>
//         </TouchableOpacity>

//         <TouchableOpacity
//           style={styles.navItem}
//           activeOpacity={0.7}
//         >
//           <View style={styles.activeNavIndicator}>
//             <Icon
//               name="school"
//               size={22}
//               color={colors.primary || "#4F46E5"}
//             />

//             <Text style={styles.navTextActive}>
//               Classes
//             </Text>
//           </View>
//         </TouchableOpacity>
//       </View>
//     </SafeAreaView>
//   );
// };

// export default StudentAllClasses;

// // =============================================
// // STYLES
// // =============================================

// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     backgroundColor: "#F8FAFC",
//   },

//   // HEADER

//   header: {
//     height: 60,
//     backgroundColor: "#FFFFFF",
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     paddingHorizontal: 16,
//     borderBottomWidth: 1,
//     borderBottomColor: "#F1F5F9",
//   },

//   iconButton: {
//     width: 40,
//     height: 40,
//     borderRadius: 10,
//     backgroundColor: "#F8FAFC",
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   headerCenter: {
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   logoImg: {
//     width: 26,
//     height: 26,
//     resizeMode: "contain",
//     marginRight: 8,
//   },

//   logoText: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: colors.primary || "#4F46E5",
//     letterSpacing: -0.3,
//   },

//   // CONTENT

//   content: {
//     flex: 1,
//     paddingHorizontal: 20,
//   },

//   pageHeader: {
//     marginTop: 20,
//     marginBottom: 16,
//   },

//   title: {
//     fontSize: 22,
//     fontWeight: "800",
//     color: "#0F172A",
//     letterSpacing: -0.5,
//   },

//   subtitle: {
//     fontSize: 13,
//     color: "#64748B",
//     marginTop: 2,
//   },

//   listContainer: {
//     paddingBottom: 100,
//   },

//   loaderContainer: {
//     flex: 1,
//     justifyContent: "center",
//     alignItems: "center",
//     marginTop: 60,
//   },

//   loadingText: {
//     marginTop: 12,
//     fontSize: 14,
//     color: "#64748B",
//     fontWeight: "500",
//   },

//   // CLASS CARD

//   card: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 16,
//     marginBottom: 14,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     overflow: "hidden",

//     ...Platform.select({
//       ios: {
//         shadowColor: "#0F172A",
//         shadowOffset: {
//           width: 0,
//           height: 3,
//         },
//         shadowOpacity: 0.05,
//         shadowRadius: 10,
//       },

//       android: {
//         elevation: 2,
//       },
//     }),
//   },

//   cardHeader: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     padding: 16,
//     paddingBottom: 12,
//   },

//   subjectContainer: {
//     flexDirection: "row",
//     alignItems: "center",
//     flex: 1,
//     marginRight: 10,
//   },

//   subjectIconBox: {
//     width: 38,
//     height: 38,
//     borderRadius: 10,
//     backgroundColor: "#EEF2FF",
//     justifyContent: "center",
//     alignItems: "center",
//     marginRight: 12,
//   },

//   headerTitleArea: {
//     flex: 1,
//   },

//   subject: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: "#0F172A",
//   },

//   requestTypeBadge: {
//     fontSize: 11,
//     color: "#64748B",
//     fontWeight: "500",
//     marginTop: 1,
//   },

//   statusBadge: {
//     paddingVertical: 4,
//     paddingHorizontal: 10,
//     borderRadius: 20,
//     borderWidth: 1,
//   },

//   statusText: {
//     fontSize: 11,
//     fontWeight: "700",
//     textTransform: "uppercase",
//   },

//   divider: {
//     height: 1,
//     backgroundColor: "#F1F5F9",
//     marginHorizontal: 16,
//   },

//   cardBody: {
//     padding: 16,
//     paddingTop: 12,
//   },

//   infoRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginBottom: 8,
//   },

//   infoIcon: {
//     marginRight: 8,
//     width: 18,
//   },

//   infoLabel: {
//     fontSize: 13,
//     color: "#64748B",
//     fontWeight: "500",
//     marginRight: 6,
//   },

//   infoValue: {
//     fontSize: 13,
//     color: "#1E293B",
//     fontWeight: "600",
//   },

//   timeHighlight: {
//     color: "#0284C7",
//   },

//   // ACTION BUTTONS

//   actionRow: {
//     flexDirection: "row",
//     marginTop: 12,
//     gap: 8,
//   },

//   actionButton: {
//     flex: 1,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     backgroundColor: "#EEF2FF",
//     borderWidth: 1,
//     borderColor: "#C7D2FE",
//     paddingVertical: 9,
//     paddingHorizontal: 8,
//     borderRadius: 10,
//     gap: 6,
//   },

//   actionButtonSecondary: {
//     backgroundColor: "#F0F9FF",
//     borderColor: "#BAE6FD",
//   },

//   disabledButton: {
//     opacity: 0.5,
//   },

//   actionButtonText: {
//     color: colors.primary || "#4F46E5",
//     fontSize: 12,
//     fontWeight: "700",
//   },

//   actionTextSecondary: {
//     color: "#0284C7",
//   },

//   // EMPTY STATE

//   emptyCard: {
//     alignItems: "center",
//     justifyContent: "center",
//     paddingVertical: 48,
//     paddingHorizontal: 24,
//     backgroundColor: "#FFFFFF",
//     borderRadius: 16,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     marginTop: 10,
//   },

//   emptyIconCircle: {
//     width: 64,
//     height: 64,
//     borderRadius: 32,
//     backgroundColor: "#F1F5F9",
//     justifyContent: "center",
//     alignItems: "center",
//     marginBottom: 14,
//   },

//   emptyTitle: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: "#1E293B",
//   },

//   emptySubtitle: {
//     fontSize: 13,
//     color: "#64748B",
//     textAlign: "center",
//     marginTop: 6,
//     lineHeight: 18,
//   },

//   // MODAL

//   modalOverlay: {
//     flex: 1,
//     justifyContent: "flex-end",
//     backgroundColor: "rgba(15, 23, 42, 0.45)",
//   },

//   modalContent: {
//     backgroundColor: "#FFFFFF",
//     borderTopLeftRadius: 24,
//     borderTopRightRadius: 24,
//     padding: 20,
//     maxHeight: "85%",
//     minHeight: "45%",
//   },

//   modalHandle: {
//     width: 36,
//     height: 4,
//     borderRadius: 2,
//     backgroundColor: "#CBD5E1",
//     alignSelf: "center",
//     marginBottom: 16,
//   },

//   modalHeader: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "flex-start",
//     marginBottom: 12,
//   },

//   modalTitle: {
//     fontSize: 18,
//     fontWeight: "700",
//     color: "#0F172A",
//   },

//   modalSubtitle: {
//     fontSize: 12,
//     color: "#64748B",
//     marginTop: 4,
//     paddingRight: 8,
//   },

//   modalCloseIcon: {
//     width: 32,
//     height: 32,
//     borderRadius: 16,
//     backgroundColor: "#F1F5F9",
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   // INSTRUCTION

//   instructionBox: {
//     flexDirection: "row",
//     alignItems: "flex-start",
//     backgroundColor: "#F0F9FF",
//     borderWidth: 1,
//     borderColor: "#BAE6FD",
//     borderRadius: 10,
//     padding: 10,
//     gap: 8,
//     marginBottom: 8,
//   },

//   instructionText: {
//     flex: 1,
//     fontSize: 11,
//     color: "#475569",
//     lineHeight: 17,
//   },

//   // SLOT CARD

//   slotCard: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#F8FAFC",
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     borderRadius: 12,
//     padding: 12,
//     marginBottom: 10,
//   },

//   selectedSlotCard: {
//     borderColor: colors.primary || "#4F46E5",
//     backgroundColor: "#EEF2FF",
//   },

//   slotIconBox: {
//     width: 40,
//     height: 40,
//     borderRadius: 10,
//     backgroundColor: "#EEF2FF",
//     justifyContent: "center",
//     alignItems: "center",
//     marginRight: 12,
//   },

//   slotDetails: {
//     flex: 1,
//   },

//   slotDate: {
//     fontSize: 15,
//     fontWeight: "800",
//     color: "#0F172A",
//   },

//   slotDay: {
//     fontSize: 12,
//     fontWeight: "700",
//     color: colors.primary || "#4F46E5",
//     marginTop: 3,
//   },

//   slotTime: {
//     fontSize: 12,
//     color: "#64748B",
//     marginTop: 3,
//   },

//   slotSelectBtn: {
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   slotSelectText: {
//     fontSize: 12,
//     fontWeight: "700",
//     color: colors.primary || "#4F46E5",
//     marginRight: 2,
//   },

//   // MODAL EMPTY STATE

//   modalEmptyState: {
//     alignItems: "center",
//     justifyContent: "center",
//     paddingVertical: 40,
//   },

//   modalEmptyTitle: {
//     fontSize: 15,
//     fontWeight: "700",
//     color: "#1E293B",
//     marginTop: 12,
//   },

//   modalEmptyText: {
//     color: "#64748B",
//     fontSize: 13,
//     marginTop: 6,
//     textAlign: "center",
//     lineHeight: 19,
//   },

//   // SUBMITTING

//   submittingContainer: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     paddingVertical: 10,
//     gap: 8,
//   },

//   submittingText: {
//     fontSize: 12,
//     color: "#64748B",
//     fontWeight: "600",
//   },

//   // CLOSE BUTTON

//   closeBtn: {
//     backgroundColor: "#F1F5F9",
//     paddingVertical: 14,
//     alignItems: "center",
//     borderRadius: 12,
//     marginTop: 8,
//   },

//   closeBtnText: {
//     color: "#475569",
//     fontWeight: "700",
//     fontSize: 14,
//   },

//   // BOTTOM NAVIGATION

//   bottomNav: {
//     flexDirection: "row",
//     justifyContent: "space-around",
//     alignItems: "center",
//     height: 64,
//     backgroundColor: "#FFFFFF",
//     borderTopWidth: 1,
//     borderTopColor: "#F1F5F9",
//     position: "absolute",
//     bottom: 0,
//     left: 0,
//     right: 0,
//   },

//   navItem: {
//     flex: 1,
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   activeNavIndicator: {
//     alignItems: "center",
//   },

//   navText: {
//     fontSize: 11,
//     color: "#94A3B8",
//     fontWeight: "500",
//     marginTop: 3,
//   },

//   navTextActive: {
//     fontSize: 11,
//     color: colors.primary || "#4F46E5",
//     fontWeight: "700",
//     marginTop: 3,
//   },
// });

















































// // import React, { useEffect, useState } from "react";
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
// //   Platform,
// // } from "react-native";

// // import Icon from "react-native-vector-icons/MaterialIcons";
// // import AsyncStorage from "@react-native-async-storage/async-storage";

// // import colors from "../utils/colors";
// // import {BASE_URL, apiFetch} from "../../config/api";

// // const StudentAllClasses = ({ navigation }) => {
// //   const [classesData, setClassesData] = useState([]);
// //   const [loading, setLoading] = useState(true);

// //   // =========================================
// //   // RE-SCHEDULE / PRE-SCHEDULE STATES
// //   // =========================================

// //   const [slotModalVisible, setSlotModalVisible] = useState(false);
// //   const [availableSlots, setAvailableSlots] = useState([]);

// //   const [selectedRequestId, setSelectedRequestId] = useState(null);
// //   const [actionType, setActionType] = useState("");

// //   const [slotsLoading, setSlotsLoading] = useState(false);
// //   const [submitting, setSubmitting] = useState(false);
// //   const [selectedSlot, setSelectedSlot] = useState(null);

// //   useEffect(() => {
// //     fetchClasses();
// //   }, []);

// //   // =========================================
// //   // HELPER: FORMAT DATE
// //   // =========================================

// //   const formatDate = (dateValue) => {
// //     if (!dateValue) return "N/A";

// //     const dateString = String(dateValue).substring(0, 10);
// //     const parts = dateString.split("-");

// //     if (parts.length !== 3) return dateString;

// //     return `${parts[2]}-${parts[1]}-${parts[0]}`;
// //   };

// //   // =========================================
// //   // HELPER: GET DATE FOR API
// //   // =========================================

// //   const getApiDate = (dateValue) => {
// //     if (!dateValue) return null;

// //     // Backend DTO expects DateTime.
// //     // Send the selected date at midnight.
// //     const dateString = String(dateValue).substring(0, 10);

// //     return `${dateString}T00:00:00`;
// //   };

// //   // =========================================
// //   // FETCH ALL STUDENT CLASSES
// //   // =========================================

// //   const fetchClasses = async () => {
// //     try {
// //       setLoading(true);

// //       const token = await AsyncStorage.getItem("token");

// //       if (!token) {
// //         Alert.alert("Error", "User not logged in");
// //         return;
// //       }

// //       const response = await apiFetch(
// //         `${BASE_URL}/Student/all-classes`,
// //         {
// //           method: "GET",
// //           headers: {
// //             Authorization: `Bearer ${token}`,
// //             "Content-Type": "application/json",
// //           },
// //         }
// //       );

// //       const json = await response.json();

// //       console.log("STUDENT CLASSES:", json);

// //       if (response.ok && json.success) {
// //         setClassesData(json.data || []);
// //       } else {
// //         setClassesData([]);

// //         Alert.alert(
// //           "Error",
// //           json.message || "Failed to fetch classes"
// //         );
// //       }
// //     } catch (error) {
// //       console.log("FETCH CLASSES ERROR:", error);
// //       Alert.alert("Error", "Something went wrong");
// //     } finally {
// //       setLoading(false);
// //     }
// //   };

// //   // =========================================
// //   // GET AVAILABLE SLOTS
// //   //
// //   // BACKEND:
// //   // GET available-slots/{requestId}/{requestType}
// //   //
// //   // requestType:
// //   // Reschedule OR Preschedule
// //   // =========================================

// //   const getAvailableSlots = async (requestId, type) => {
// //     try {
// //       if (slotsLoading) return;

// //       setSelectedRequestId(requestId);
// //       setActionType(type);
// //       setSelectedSlot(null);
// //       setAvailableSlots([]);
// //       setSlotsLoading(true);

// //       const token = await AsyncStorage.getItem("token");

// //       if (!token) {
// //         Alert.alert("Error", "User not logged in");
// //         return;
// //       }

// //       const requestType =
// //         type === "Reschedule" ? "Reschedule" : "Preschedule";

// //       const url =
// //         `${BASE_URL}/Student/available-slots/` +
// //         `${requestId}/${requestType}`;

// //       console.log("AVAILABLE SLOTS URL:", url);

// //       const response = await apiFetch(url, {
// //         method: "GET",
// //         headers: {
// //           Authorization: `Bearer ${token}`,
// //           "Content-Type": "application/json",
// //         },
// //       });

// //       const text = await response.text();

// //       console.log("AVAILABLE SLOTS RESPONSE:", text);

// //       let data = {};

// //       try {
// //         data = text ? JSON.parse(text) : {};
// //       } catch (error) {
// //         console.log("SLOTS JSON PARSE ERROR:", error);
// //       }

// //       if (!response.ok) {
// //         Alert.alert(
// //           "Error",
// //           data.message || "Failed to fetch available slots"
// //         );
// //         return;
// //       }

// //       // =========================================
// //       // IMPORTANT:
// //       // BACKEND RETURNS:
// //       //
// //       // {
// //       //   requestId: 123,
// //       //   requestType: "Reschedule",
// //       //   originalClassDate: "...",
// //       //   originalDay: "Tuesday",
// //       //   totalAvailableSlots: 4,
// //       //   availableSlots: [
// //       //     {
// //       //       day: "Tuesday",
// //       //       time: "12:00 PM - 01:00 PM",
// //       //       classDate: "2026-12-01T00:00:00"
// //       //     }
// //       //   ]
// //       // }
// //       // =========================================

// //       const slots = Array.isArray(data)
// //         ? data
// //         : data.availableSlots || [];

// //       console.log("PARSED AVAILABLE SLOTS:", slots);

// //       setAvailableSlots(slots);
// //       setSlotModalVisible(true);

// //       if (slots.length === 0) {
// //         console.log("No available slots found.");
// //       }
// //     } catch (error) {
// //       console.log("GET AVAILABLE SLOTS ERROR:", error);

// //       Alert.alert(
// //         "Error",
// //         error.message || "Something went wrong"
// //       );
// //     } finally {
// //       setSlotsLoading(false);
// //     }
// //   };

// //   // =========================================
// //   // CREATE RE-SCHEDULE / PRE-SCHEDULE
// //   //
// //   // BACKEND BODY:
// //   //
// //   // {
// //   //   parentRequestId: 123,
// //   //   newClassDate: "2026-12-01T00:00:00",
// //   //   day: "Tuesday",
// //   //   time: "12:00 PM - 01:00 PM"
// //   // }
// //   // =========================================

// //   const selectSlot = async (slot) => {
// //     try {
// //       if (submitting) return;

// //       if (!selectedRequestId) {
// //         Alert.alert("Error", "Original request ID is missing");
// //         return;
// //       }

// //       if (!slot || !slot.classDate || !slot.day || !slot.time) {
// //         Alert.alert(
// //           "Error",
// //           "Selected slot information is incomplete."
// //         );
// //         return;
// //       }

// //       const token = await AsyncStorage.getItem("token");

// //       if (!token) {
// //         Alert.alert("Error", "User not logged in");
// //         return;
// //       }

// //       setSubmitting(true);
// //       setSelectedSlot(slot);

// //       // =========================================
// //       // SELECT CORRECT ENDPOINT
// //       // =========================================

// //       const endpoint =
// //         actionType === "Reschedule"
// //           ? "create-reschedule"
// //           : "create-preschedule";

// //       // =========================================
// //       // PREPARE BACKEND REQUEST BODY
// //       // =========================================

// //       const body = {
// //         parentRequestId: selectedRequestId,
// //         newClassDate: getApiDate(slot.classDate),
// //         day: slot.day,
// //         time: slot.time,
// //       };

// //       console.log("SELECTED SLOT:", slot);
// //       console.log("REQUEST ENDPOINT:", endpoint);
// //       console.log("REQUEST BODY:", JSON.stringify(body));

// //       // =========================================
// //       // SEND POST REQUEST
// //       // =========================================

// //       const response = await apiFetch(
// //         `${BASE_URL}/Student/${endpoint}`,
// //         {
// //           method: "POST",
// //           headers: {
// //             "Content-Type": "application/json",
// //             Authorization: `Bearer ${token}`,
// //           },
// //           body: JSON.stringify(body),
// //         }
// //       );

// //       const text = await response.text();

// //       console.log("CREATE REQUEST RESPONSE:", text);

// //       let data = {};

// //       try {
// //         data = text ? JSON.parse(text) : {};
// //       } catch (error) {
// //         console.log("RESPONSE JSON PARSE ERROR:", error);
// //       }

// //       // =========================================
// //       // SUCCESS
// //       // =========================================

// //       if (response.ok) {
// //         const successMessage =
// //           actionType === "Reschedule"
// //             ? "Re-Schedule request sent successfully."
// //             : "Pre-Schedule request sent successfully.";

// //         setSlotModalVisible(false);
// //         setAvailableSlots([]);
// //         setSelectedSlot(null);
// //         setSelectedRequestId(null);

// //         Alert.alert("Success", successMessage, [
// //           {
// //             text: "OK",
// //             onPress: () => fetchClasses(),
// //           },
// //         ]);
// //       } else {
// //         Alert.alert(
// //           "Error",
// //           typeof data === "string"
// //             ? data
// //             : data.message || "Operation failed"
// //         );
// //       }
// //     } catch (error) {
// //       console.log("CREATE SCHEDULE REQUEST ERROR:", error);

// //       Alert.alert(
// //         "Error",
// //         error.message || "Something went wrong"
// //       );
// //     } finally {
// //       setSubmitting(false);
// //     }
// //   };

// //   // =========================================
// //   // CLOSE SLOT MODAL
// //   // =========================================

// //   const closeSlotModal = () => {
// //     if (submitting) return;

// //     setSlotModalVisible(false);
// //     setAvailableSlots([]);
// //     setSelectedSlot(null);
// //     setSelectedRequestId(null);
// //   };

// //   // =========================================
// //   // STATUS BADGE COLORS
// //   // =========================================

// //   const getStatusBadgeStyle = (status) => {
// //     switch (status?.toLowerCase()) {
// //       case "accepted":
// //         return {
// //           bg: "#ECFDF5",
// //           text: "#059669",
// //           border: "#A7F3D0",
// //         };

// //       case "pending":
// //       case "requestedbystudent":
// //         return {
// //           bg: "#FFFBEB",
// //           text: "#D97706",
// //           border: "#FDE68A",
// //         };

// //       case "rejected":
// //       case "cancelled":
// //         return {
// //           bg: "#FEF2F2",
// //           text: "#DC2626",
// //           border: "#FECACA",
// //         };

// //       default:
// //         return {
// //           bg: "#F1F5F9",
// //           text: "#475569",
// //           border: "#E2E8F0",
// //         };
// //     }
// //   };

// //   // =========================================
// //   // AVAILABLE SLOT ITEM
// //   //
// //   // STUDENT SELECTS COMPLETE SLOT:
// //   // DATE + DAY + TIME
// //   //
// //   // NO SEPARATE DATE PICKER REQUIRED
// //   // =========================================

// //   const renderSlot = ({ item, index }) => {
// //     const isSelected =
// //       selectedSlot &&
// //       selectedSlot.classDate === item.classDate &&
// //       selectedSlot.time === item.time;

// //     return (
// //       <TouchableOpacity
// //         style={[
// //           styles.slotCard,
// //           isSelected && styles.selectedSlotCard,
// //         ]}
// //         activeOpacity={0.7}
// //         disabled={submitting}
// //         onPress={() => selectSlot(item)}
// //       >
// //         <View style={styles.slotIconBox}>
// //           <Icon
// //             name="event-available"
// //             size={21}
// //             color={colors.primary || "#4F46E5"}
// //           />
// //         </View>

// //         <View style={styles.slotDetails}>
// //           <Text style={styles.slotDate}>
// //             {formatDate(item.classDate)}
// //           </Text>

// //           <Text style={styles.slotDay}>
// //             {item.day}
// //           </Text>

// //           <Text style={styles.slotTime}>
// //             {item.time}
// //           </Text>
// //         </View>

// //         <View style={styles.slotSelectBtn}>
// //           {submitting && isSelected ? (
// //             <ActivityIndicator
// //               size="small"
// //               color={colors.primary || "#4F46E5"}
// //             />
// //           ) : (
// //             <>
// //               <Text style={styles.slotSelectText}>
// //                 Select
// //               </Text>

// //               <Icon
// //                 name="chevron-right"
// //                 size={18}
// //                 color={colors.primary || "#4F46E5"}
// //               />
// //             </>
// //           )}
// //         </View>
// //       </TouchableOpacity>
// //     );
// //   };

// //   // =========================================
// //   // CLASS CARD
// //   // =========================================

// //   const renderItem = ({ item }) => {
// //     const statusStyle = getStatusBadgeStyle(item.status);

// //     const isAccepted =
// //       item.status?.toLowerCase() === "accepted";

// //     return (
// //       <View style={styles.card}>
// //         {/* CARD HEADER */}

// //         <View style={styles.cardHeader}>
// //           <View style={styles.subjectContainer}>
// //             <View style={styles.subjectIconBox}>
// //               <Icon
// //                 name="school"
// //                 size={20}
// //                 color={colors.primary || "#4F46E5"}
// //               />
// //             </View>

// //             <View style={styles.headerTitleArea}>
// //               <Text
// //                 style={styles.subject}
// //                 numberOfLines={1}
// //               >
// //                 {item.course_name || "Course"}
// //               </Text>

// //               <Text style={styles.requestTypeBadge}>
// //                 {item.request_type || "Normal"} Class
// //               </Text>
// //             </View>
// //           </View>

// //           <View
// //             style={[
// //               styles.statusBadge,
// //               {
// //                 backgroundColor: statusStyle.bg,
// //                 borderColor: statusStyle.border,
// //               },
// //             ]}
// //           >
// //             <Text
// //               style={[
// //                 styles.statusText,
// //                 { color: statusStyle.text },
// //               ]}
// //             >
// //               {item.status}
// //             </Text>
// //           </View>
// //         </View>

// //         <View style={styles.divider} />

// //         {/* CARD BODY */}

// //         <View style={styles.cardBody}>
// //           <View style={styles.infoRow}>
// //             <Icon
// //               name="person"
// //               size={16}
// //               color="#64748B"
// //               style={styles.infoIcon}
// //             />

// //             <Text style={styles.infoLabel}>
// //               Tutor:
// //             </Text>

// //             <Text style={styles.infoValue}>
// //               {item.tutor_name || "N/A"}
// //             </Text>
// //           </View>

// //           <View style={styles.infoRow}>
// //             <Icon
// //               name="calendar-today"
// //               size={15}
// //               color="#64748B"
// //               style={styles.infoIcon}
// //             />

// //             <Text style={styles.infoLabel}>
// //               Date:
// //             </Text>

// //             <Text style={styles.infoValue}>
// //               {formatDate(item.class_date)} ({item.day || "N/A"})
// //             </Text>
// //           </View>

// //           <View style={styles.infoRow}>
// //             <Icon
// //               name="access-time"
// //               size={16}
// //               color="#64748B"
// //               style={styles.infoIcon}
// //             />

// //             <Text style={styles.infoLabel}>
// //               Time:
// //             </Text>

// //             <Text
// //               style={[
// //                 styles.infoValue,
// //                 styles.timeHighlight,
// //               ]}
// //             >
// //               {item.time || "Time not set"}
// //             </Text>
// //           </View>

// //           {/* RE-SCHEDULE / PRE-SCHEDULE BUTTONS */}

// //           {isAccepted && (
// //             <View style={styles.actionRow}>
// //               <TouchableOpacity
// //                 style={[
// //                   styles.actionButton,
// //                   slotsLoading && styles.disabledButton,
// //                 ]}
// //                 activeOpacity={0.8}
// //                 disabled={slotsLoading || submitting}
// //                 onPress={() =>
// //                   getAvailableSlots(
// //                     item.request_id,
// //                     "Reschedule"
// //                   )
// //                 }
// //               >
// //                 {slotsLoading &&
// //                 selectedRequestId === item.request_id &&
// //                 actionType === "Reschedule" ? (
// //                   <ActivityIndicator
// //                     size="small"
// //                     color={colors.primary || "#4F46E5"}
// //                   />
// //                 ) : (
// //                   <>
// //                     <Icon
// //                       name="edit-calendar"
// //                       size={16}
// //                       color={colors.primary || "#4F46E5"}
// //                     />

// //                     <Text style={styles.actionButtonText}>
// //                       Re-Schedule
// //                     </Text>
// //                   </>
// //                 )}
// //               </TouchableOpacity>

// //               <TouchableOpacity
// //                 style={[
// //                   styles.actionButton,
// //                   styles.actionButtonSecondary,
// //                   slotsLoading && styles.disabledButton,
// //                 ]}
// //                 activeOpacity={0.8}
// //                 disabled={slotsLoading || submitting}
// //                 onPress={() =>
// //                   getAvailableSlots(
// //                     item.request_id,
// //                     "Preschedule"
// //                   )
// //                 }
// //               >
// //                 {slotsLoading &&
// //                 selectedRequestId === item.request_id &&
// //                 actionType === "Preschedule" ? (
// //                   <ActivityIndicator
// //                     size="small"
// //                     color="#0EA5E9"
// //                   />
// //                 ) : (
// //                   <>
// //                     <Icon
// //                       name="update"
// //                       size={16}
// //                       color="#0EA5E9"
// //                     />

// //                     <Text
// //                       style={[
// //                         styles.actionButtonText,
// //                         styles.actionTextSecondary,
// //                       ]}
// //                     >
// //                       Pre-Schedule
// //                     </Text>
// //                   </>
// //                 )}
// //               </TouchableOpacity>
// //             </View>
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
// //       <StatusBar
// //         backgroundColor="#FFFFFF"
// //         barStyle="dark-content"
// //       />

// //       {/* HEADER */}

// //       <View style={styles.header}>
// //         <TouchableOpacity
// //           style={styles.iconButton}
// //           activeOpacity={0.7}
// //           onPress={() =>
// //             navigation.navigate("StudentDrawer")
// //           }
// //           hitSlop={{
// //             top: 10,
// //             bottom: 10,
// //             left: 10,
// //             right: 10,
// //           }}
// //         >
// //           <Icon
// //             name="menu"
// //             size={24}
// //             color="#1E293B"
// //           />
// //         </TouchableOpacity>

// //         <View style={styles.headerCenter}>
// //           <Image
// //             source={require("../../../assets/images/logo.png")}
// //             style={styles.logoImg}
// //           />

// //           <Text style={styles.logoText}>
// //             House of Tutor
// //           </Text>
// //         </View>

// //         <View style={{ width: 40 }} />
// //       </View>

// //       {/* CONTENT */}

// //       <View style={styles.content}>
// //         <View style={styles.pageHeader}>
// //           <Text style={styles.title}>
// //             Your Classes
// //           </Text>

// //           <Text style={styles.subtitle}>
// //             Manage and view your upcoming tutoring sessions
// //           </Text>
// //         </View>

// //         {loading ? (
// //           <View style={styles.loaderContainer}>
// //             <ActivityIndicator
// //               size="large"
// //               color={colors.primary || "#4F46E5"}
// //             />

// //             <Text style={styles.loadingText}>
// //               Fetching your schedule...
// //             </Text>
// //           </View>
// //         ) : (
// //           <FlatList
// //             data={classesData}
// //             keyExtractor={(item, index) =>
// //               item.request_id?.toString() || index.toString()
// //             }
// //             renderItem={renderItem}
// //             showsVerticalScrollIndicator={false}
// //             contentContainerStyle={styles.listContainer}
// //             extraData={{
// //               slotsLoading,
// //               submitting,
// //               selectedRequestId,
// //               actionType,
// //             }}
// //             ListEmptyComponent={
// //               <View style={styles.emptyCard}>
// //                 <View style={styles.emptyIconCircle}>
// //                   <Icon
// //                     name="event-busy"
// //                     size={36}
// //                     color="#94A3B8"
// //                   />
// //                 </View>

// //                 <Text style={styles.emptyTitle}>
// //                   No Classes Found
// //                 </Text>

// //                 <Text style={styles.emptySubtitle}>
// //                   You don't have any scheduled sessions at the moment.
// //                 </Text>
// //               </View>
// //             }
// //           />
// //         )}
// //       </View>

// //       {/* =====================================
// //           AVAILABLE SLOTS MODAL
// //       ===================================== */}

// //       <Modal
// //         visible={slotModalVisible}
// //         transparent
// //         animationType="slide"
// //         onRequestClose={closeSlotModal}
// //       >
// //         <View style={styles.modalOverlay}>
// //           <View style={styles.modalContent}>
// //             <View style={styles.modalHandle} />

// //             {/* MODAL HEADER */}

// //             <View style={styles.modalHeader}>
// //               <View style={{ flex: 1 }}>
// //                 <Text style={styles.modalTitle}>
// //                   {actionType === "Reschedule"
// //                     ? "Re-Schedule Class"
// //                     : "Pre-Schedule Class"}
// //                 </Text>

// //                 <Text style={styles.modalSubtitle}>
// //                   {actionType === "Reschedule"
// //                     ? "Select a future available date and time."
// //                     : "Select an earlier available date and time."}
// //                 </Text>
// //               </View>

// //               <TouchableOpacity
// //                 style={styles.modalCloseIcon}
// //                 onPress={closeSlotModal}
// //                 disabled={submitting}
// //               >
// //                 <Icon
// //                   name="close"
// //                   size={20}
// //                   color="#64748B"
// //                 />
// //               </TouchableOpacity>
// //             </View>

// //             {/* ORIGINAL CLASS INFORMATION */}

// //             <View style={styles.instructionBox}>
// //               <Icon
// //                 name="info-outline"
// //                 size={18}
// //                 color={colors.primary || "#4F46E5"}
// //               />

// //               <Text style={styles.instructionText}>
// //                 Choose one of the dates generated by your tutor's
// //                 and your available schedules. Each option includes
// //                 its exact date, weekday and time.
// //               </Text>
// //             </View>

// //             {/* AVAILABLE SLOTS */}

// //             <FlatList
// //               data={availableSlots}
// //               keyExtractor={(item, index) =>
// //                 `${item.classDate}-${item.time}-${index}`
// //               }
// //               renderItem={renderSlot}
// //               showsVerticalScrollIndicator={false}
// //               contentContainerStyle={{
// //                 paddingVertical: 12,
// //                 flexGrow: 1,
// //               }}
// //               ListEmptyComponent={
// //                 <View style={styles.modalEmptyState}>
// //                   <Icon
// //                     name="event-busy"
// //                     size={36}
// //                     color="#94A3B8"
// //                   />

// //                   <Text style={styles.modalEmptyTitle}>
// //                     No Available Slots
// //                   </Text>

// //                   <Text style={styles.modalEmptyText}>
// //                     No available dates were found for this
// //                     {actionType === "Reschedule"
// //                       ? " re-schedule."
// //                       : " pre-schedule."}
// //                   </Text>
// //                 </View>
// //               }
// //             />

// //             {/* SUBMITTING INDICATOR */}

// //             {submitting && (
// //               <View style={styles.submittingContainer}>
// //                 <ActivityIndicator
// //                   size="small"
// //                   color={colors.primary || "#4F46E5"}
// //                 />

// //                 <Text style={styles.submittingText}>
// //                   Sending your request...
// //                 </Text>
// //               </View>
// //             )}

// //             {/* CANCEL BUTTON */}

// //             <TouchableOpacity
// //               style={styles.closeBtn}
// //               activeOpacity={0.8}
// //               onPress={closeSlotModal}
// //               disabled={submitting}
// //             >
// //               <Text style={styles.closeBtnText}>
// //                 Cancel
// //               </Text>
// //             </TouchableOpacity>
// //           </View>
// //         </View>
// //       </Modal>

// //       {/* BOTTOM NAVIGATION */}

// //       <View style={styles.bottomNav}>
// //         <TouchableOpacity
// //           style={styles.navItem}
// //           activeOpacity={0.7}
// //           onPress={() =>
// //             navigation.navigate("StudentHome")
// //           }
// //         >
// //           <Icon
// //             name="calendar-today"
// //             size={22}
// //             color="#94A3B8"
// //           />

// //           <Text style={styles.navText}>
// //             Schedule
// //           </Text>
// //         </TouchableOpacity>

// //         <TouchableOpacity
// //           style={styles.navItem}
// //           activeOpacity={0.7}
// //           onPress={() =>
// //             navigation.navigate("StudentAddCourses")
// //           }
// //         >
// //           <Icon
// //             name="library-add"
// //             size={22}
// //             color="#94A3B8"
// //           />

// //           <Text style={styles.navText}>
// //             Add Courses
// //           </Text>
// //         </TouchableOpacity>

// //         <TouchableOpacity
// //           style={styles.navItem}
// //           activeOpacity={0.7}
// //           onPress={() =>
// //             navigation.navigate("StudentCourses")
// //           }
// //         >
// //           <Icon
// //             name="menu-book"
// //             size={22}
// //             color="#94A3B8"
// //           />

// //           <Text style={styles.navText}>
// //             Courses
// //           </Text>
// //         </TouchableOpacity>

// //         <TouchableOpacity
// //           style={styles.navItem}
// //           activeOpacity={0.7}
// //         >
// //           <View style={styles.activeNavIndicator}>
// //             <Icon
// //               name="school"
// //               size={22}
// //               color={colors.primary || "#4F46E5"}
// //             />

// //             <Text style={styles.navTextActive}>
// //               Classes
// //             </Text>
// //           </View>
// //         </TouchableOpacity>
// //       </View>
// //     </SafeAreaView>
// //   );
// // };

// // export default StudentAllClasses;

// // // =============================================
// // // STYLES
// // // =============================================

// // const styles = StyleSheet.create({
// //   container: {
// //     flex: 1,
// //     backgroundColor: "#F8FAFC",
// //   },

// //   // HEADER

// //   header: {
// //     height: 60,
// //     backgroundColor: "#FFFFFF",
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "space-between",
// //     paddingHorizontal: 16,
// //     borderBottomWidth: 1,
// //     borderBottomColor: "#F1F5F9",
// //   },

// //   iconButton: {
// //     width: 40,
// //     height: 40,
// //     borderRadius: 10,
// //     backgroundColor: "#F8FAFC",
// //     justifyContent: "center",
// //     alignItems: "center",
// //   },

// //   headerCenter: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //   },

// //   logoImg: {
// //     width: 26,
// //     height: 26,
// //     resizeMode: "contain",
// //     marginRight: 8,
// //   },

// //   logoText: {
// //     fontSize: 16,
// //     fontWeight: "700",
// //     color: colors.primary || "#4F46E5",
// //     letterSpacing: -0.3,
// //   },

// //   // CONTENT

// //   content: {
// //     flex: 1,
// //     paddingHorizontal: 20,
// //   },

// //   pageHeader: {
// //     marginTop: 20,
// //     marginBottom: 16,
// //   },

// //   title: {
// //     fontSize: 22,
// //     fontWeight: "800",
// //     color: "#0F172A",
// //     letterSpacing: -0.5,
// //   },

// //   subtitle: {
// //     fontSize: 13,
// //     color: "#64748B",
// //     marginTop: 2,
// //   },

// //   listContainer: {
// //     paddingBottom: 100,
// //   },

// //   loaderContainer: {
// //     flex: 1,
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginTop: 60,
// //   },

// //   loadingText: {
// //     marginTop: 12,
// //     fontSize: 14,
// //     color: "#64748B",
// //     fontWeight: "500",
// //   },

// //   // CLASS CARD

// //   card: {
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 16,
// //     marginBottom: 14,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     overflow: "hidden",

// //     ...Platform.select({
// //       ios: {
// //         shadowColor: "#0F172A",
// //         shadowOffset: {
// //           width: 0,
// //           height: 3,
// //         },
// //         shadowOpacity: 0.05,
// //         shadowRadius: 10,
// //       },

// //       android: {
// //         elevation: 2,
// //       },
// //     }),
// //   },

// //   cardHeader: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "space-between",
// //     padding: 16,
// //     paddingBottom: 12,
// //   },

// //   subjectContainer: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     flex: 1,
// //     marginRight: 10,
// //   },

// //   subjectIconBox: {
// //     width: 38,
// //     height: 38,
// //     borderRadius: 10,
// //     backgroundColor: "#EEF2FF",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginRight: 12,
// //   },

// //   headerTitleArea: {
// //     flex: 1,
// //   },

// //   subject: {
// //     fontSize: 16,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //   },

// //   requestTypeBadge: {
// //     fontSize: 11,
// //     color: "#64748B",
// //     fontWeight: "500",
// //     marginTop: 1,
// //   },

// //   statusBadge: {
// //     paddingVertical: 4,
// //     paddingHorizontal: 10,
// //     borderRadius: 20,
// //     borderWidth: 1,
// //   },

// //   statusText: {
// //     fontSize: 11,
// //     fontWeight: "700",
// //     textTransform: "uppercase",
// //   },

// //   divider: {
// //     height: 1,
// //     backgroundColor: "#F1F5F9",
// //     marginHorizontal: 16,
// //   },

// //   cardBody: {
// //     padding: 16,
// //     paddingTop: 12,
// //   },

// //   infoRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     marginBottom: 8,
// //   },

// //   infoIcon: {
// //     marginRight: 8,
// //     width: 18,
// //   },

// //   infoLabel: {
// //     fontSize: 13,
// //     color: "#64748B",
// //     fontWeight: "500",
// //     marginRight: 6,
// //   },

// //   infoValue: {
// //     fontSize: 13,
// //     color: "#1E293B",
// //     fontWeight: "600",
// //   },

// //   timeHighlight: {
// //     color: "#0284C7",
// //   },

// //   // ACTION BUTTONS

// //   actionRow: {
// //     flexDirection: "row",
// //     marginTop: 12,
// //     gap: 8,
// //   },

// //   actionButton: {
// //     flex: 1,
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "center",
// //     backgroundColor: "#EEF2FF",
// //     borderWidth: 1,
// //     borderColor: "#C7D2FE",
// //     paddingVertical: 9,
// //     paddingHorizontal: 8,
// //     borderRadius: 10,
// //     gap: 6,
// //   },

// //   actionButtonSecondary: {
// //     backgroundColor: "#F0F9FF",
// //     borderColor: "#BAE6FD",
// //   },

// //   disabledButton: {
// //     opacity: 0.5,
// //   },

// //   actionButtonText: {
// //     color: colors.primary || "#4F46E5",
// //     fontSize: 12,
// //     fontWeight: "700",
// //   },

// //   actionTextSecondary: {
// //     color: "#0284C7",
// //   },

// //   // EMPTY STATE

// //   emptyCard: {
// //     alignItems: "center",
// //     justifyContent: "center",
// //     paddingVertical: 48,
// //     paddingHorizontal: 24,
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 16,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     marginTop: 10,
// //   },

// //   emptyIconCircle: {
// //     width: 64,
// //     height: 64,
// //     borderRadius: 32,
// //     backgroundColor: "#F1F5F9",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginBottom: 14,
// //   },

// //   emptyTitle: {
// //     fontSize: 16,
// //     fontWeight: "700",
// //     color: "#1E293B",
// //   },

// //   emptySubtitle: {
// //     fontSize: 13,
// //     color: "#64748B",
// //     textAlign: "center",
// //     marginTop: 6,
// //     lineHeight: 18,
// //   },

// //   // MODAL

// //   modalOverlay: {
// //     flex: 1,
// //     justifyContent: "flex-end",
// //     backgroundColor: "rgba(15, 23, 42, 0.45)",
// //   },

// //   modalContent: {
// //     backgroundColor: "#FFFFFF",
// //     borderTopLeftRadius: 24,
// //     borderTopRightRadius: 24,
// //     padding: 20,
// //     maxHeight: "85%",
// //     minHeight: "45%",
// //   },

// //   modalHandle: {
// //     width: 36,
// //     height: 4,
// //     borderRadius: 2,
// //     backgroundColor: "#CBD5E1",
// //     alignSelf: "center",
// //     marginBottom: 16,
// //   },

// //   modalHeader: {
// //     flexDirection: "row",
// //     justifyContent: "space-between",
// //     alignItems: "flex-start",
// //     marginBottom: 12,
// //   },

// //   modalTitle: {
// //     fontSize: 18,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //   },

// //   modalSubtitle: {
// //     fontSize: 12,
// //     color: "#64748B",
// //     marginTop: 4,
// //     paddingRight: 8,
// //   },

// //   modalCloseIcon: {
// //     width: 32,
// //     height: 32,
// //     borderRadius: 16,
// //     backgroundColor: "#F1F5F9",
// //     justifyContent: "center",
// //     alignItems: "center",
// //   },

// //   // INSTRUCTION

// //   instructionBox: {
// //     flexDirection: "row",
// //     alignItems: "flex-start",
// //     backgroundColor: "#F0F9FF",
// //     borderWidth: 1,
// //     borderColor: "#BAE6FD",
// //     borderRadius: 10,
// //     padding: 10,
// //     gap: 8,
// //     marginBottom: 8,
// //   },

// //   instructionText: {
// //     flex: 1,
// //     fontSize: 11,
// //     color: "#475569",
// //     lineHeight: 17,
// //   },

// //   // SLOT CARD

// //   slotCard: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: "#F8FAFC",
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     borderRadius: 12,
// //     padding: 12,
// //     marginBottom: 10,
// //   },

// //   selectedSlotCard: {
// //     borderColor: colors.primary || "#4F46E5",
// //     backgroundColor: "#EEF2FF",
// //   },

// //   slotIconBox: {
// //     width: 40,
// //     height: 40,
// //     borderRadius: 10,
// //     backgroundColor: "#EEF2FF",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     marginRight: 12,
// //   },

// //   slotDetails: {
// //     flex: 1,
// //   },

// //   slotDate: {
// //     fontSize: 15,
// //     fontWeight: "800",
// //     color: "#0F172A",
// //   },

// //   slotDay: {
// //     fontSize: 12,
// //     fontWeight: "700",
// //     color: colors.primary || "#4F46E5",
// //     marginTop: 3,
// //   },

// //   slotTime: {
// //     fontSize: 12,
// //     color: "#64748B",
// //     marginTop: 3,
// //   },

// //   slotSelectBtn: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //   },

// //   slotSelectText: {
// //     fontSize: 12,
// //     fontWeight: "700",
// //     color: colors.primary || "#4F46E5",
// //     marginRight: 2,
// //   },

// //   // MODAL EMPTY STATE

// //   modalEmptyState: {
// //     alignItems: "center",
// //     justifyContent: "center",
// //     paddingVertical: 40,
// //   },

// //   modalEmptyTitle: {
// //     fontSize: 15,
// //     fontWeight: "700",
// //     color: "#1E293B",
// //     marginTop: 12,
// //   },

// //   modalEmptyText: {
// //     color: "#64748B",
// //     fontSize: 13,
// //     marginTop: 6,
// //     textAlign: "center",
// //     lineHeight: 19,
// //   },

// //   // SUBMITTING

// //   submittingContainer: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "center",
// //     paddingVertical: 10,
// //     gap: 8,
// //   },

// //   submittingText: {
// //     fontSize: 12,
// //     color: "#64748B",
// //     fontWeight: "600",
// //   },

// //   // CLOSE BUTTON

// //   closeBtn: {
// //     backgroundColor: "#F1F5F9",
// //     paddingVertical: 14,
// //     alignItems: "center",
// //     borderRadius: 12,
// //     marginTop: 8,
// //   },

// //   closeBtnText: {
// //     color: "#475569",
// //     fontWeight: "700",
// //     fontSize: 14,
// //   },

// //   // BOTTOM NAVIGATION

// //   bottomNav: {
// //     flexDirection: "row",
// //     justifyContent: "space-around",
// //     alignItems: "center",
// //     height: 64,
// //     backgroundColor: "#FFFFFF",
// //     borderTopWidth: 1,
// //     borderTopColor: "#F1F5F9",
// //     position: "absolute",
// //     bottom: 0,
// //     left: 0,
// //     right: 0,
// //   },

// //   navItem: {
// //     flex: 1,
// //     alignItems: "center",
// //     justifyContent: "center",
// //   },

// //   activeNavIndicator: {
// //     alignItems: "center",
// //   },

// //   navText: {
// //     fontSize: 11,
// //     color: "#94A3B8",
// //     fontWeight: "500",
// //     marginTop: 3,
// //   },

// //   navTextActive: {
// //     fontSize: 11,
// //     color: colors.primary || "#4F46E5",
// //     fontWeight: "700",
// //     marginTop: 3,
// //   },
// // });

















































// // // import React, { useEffect, useState } from "react";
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

// // // import colors from "../utils/colors";
// // // import { BASE_URL } from "../../config/api";

// // // const StudentAllClasses = ({ navigation }) => {
// // //   const [classesData, setClassesData] = useState([]);
// // //   const [loading, setLoading] = useState(true);

// // //   // =========================================
// // //   // RE-SCHEDULE / PRE-SCHEDULE STATES
// // //   // =========================================

// // //   const [slotModalVisible, setSlotModalVisible] = useState(false);
// // //   const [availableSlots, setAvailableSlots] = useState([]);

// // //   const [selectedRequestId, setSelectedRequestId] = useState(null);
// // //   const [actionType, setActionType] = useState("");

// // //   const [slotsLoading, setSlotsLoading] = useState(false);
// // //   const [submitting, setSubmitting] = useState(false);
// // //   const [selectedSlot, setSelectedSlot] = useState(null);

// // //   useEffect(() => {
// // //     fetchClasses();
// // //   }, []);

// // //   // =========================================
// // //   // HELPER: FORMAT DATE
// // //   // =========================================

// // //   const formatDate = (dateValue) => {
// // //     if (!dateValue) return "N/A";

// // //     const dateString = String(dateValue).substring(0, 10);
// // //     const parts = dateString.split("-");

// // //     if (parts.length !== 3) return dateString;

// // //     return `${parts[2]}-${parts[1]}-${parts[0]}`;
// // //   };

// // //   // =========================================
// // //   // HELPER: GET DATE FOR API
// // //   // =========================================

// // //   const getApiDate = (dateValue) => {
// // //     if (!dateValue) return null;

// // //     // Backend DTO expects DateTime.
// // //     // Send the selected date at midnight.
// // //     const dateString = String(dateValue).substring(0, 10);

// // //     return `${dateString}T00:00:00`;
// // //   };

// // //   // =========================================
// // //   // FETCH ALL STUDENT CLASSES
// // //   // =========================================

// // //   const fetchClasses = async () => {
// // //     try {
// // //       setLoading(true);

// // //       const token = await AsyncStorage.getItem("token");

// // //       if (!token) {
// // //         Alert.alert("Error", "User not logged in");
// // //         return;
// // //       }

// // //       const response = await fetch(
// // //         `${BASE_URL}/Student/all-classes`,
// // //         {
// // //           method: "GET",
// // //           headers: {
// // //             Authorization: `Bearer ${token}`,
// // //             "Content-Type": "application/json",
// // //           },
// // //         }
// // //       );

// // //       const json = await response.json();

// // //       console.log("STUDENT CLASSES:", json);

// // //       if (response.ok && json.success) {
// // //         setClassesData(json.data || []);
// // //       } else {
// // //         setClassesData([]);

// // //         Alert.alert(
// // //           "Error",
// // //           json.message || "Failed to fetch classes"
// // //         );
// // //       }
// // //     } catch (error) {
// // //       console.log("FETCH CLASSES ERROR:", error);
// // //       Alert.alert("Error", "Something went wrong");
// // //     } finally {
// // //       setLoading(false);
// // //     }
// // //   };

// // //   // =========================================
// // //   // GET AVAILABLE SLOTS
// // //   //
// // //   // BACKEND:
// // //   // GET available-slots/{requestId}/{requestType}
// // //   //
// // //   // requestType:
// // //   // Reschedule OR Preschedule
// // //   // =========================================

// // //   const getAvailableSlots = async (requestId, type) => {
// // //     try {
// // //       if (slotsLoading) return;

// // //       setSelectedRequestId(requestId);
// // //       setActionType(type);
// // //       setSelectedSlot(null);
// // //       setAvailableSlots([]);
// // //       setSlotsLoading(true);

// // //       const token = await AsyncStorage.getItem("token");

// // //       if (!token) {
// // //         Alert.alert("Error", "User not logged in");
// // //         return;
// // //       }

// // //       const requestType =
// // //         type === "Reschedule" ? "Reschedule" : "Preschedule";

// // //       const url =
// // //         `${BASE_URL}/Student/available-slots/` +
// // //         `${requestId}/${requestType}`;

// // //       console.log("AVAILABLE SLOTS URL:", url);

// // //       const response = await fetch(url, {
// // //         method: "GET",
// // //         headers: {
// // //           Authorization: `Bearer ${token}`,
// // //           "Content-Type": "application/json",
// // //         },
// // //       });

// // //       const text = await response.text();

// // //       console.log("AVAILABLE SLOTS RESPONSE:", text);

// // //       let data = {};

// // //       try {
// // //         data = text ? JSON.parse(text) : {};
// // //       } catch (error) {
// // //         console.log("SLOTS JSON PARSE ERROR:", error);
// // //       }

// // //       if (!response.ok) {
// // //         Alert.alert(
// // //           "Error",
// // //           data.message || "Failed to fetch available slots"
// // //         );
// // //         return;
// // //       }

// // //       // =========================================
// // //       // IMPORTANT:
// // //       // BACKEND RETURNS:
// // //       //
// // //       // {
// // //       //   requestId: 123,
// // //       //   requestType: "Reschedule",
// // //       //   originalClassDate: "...",
// // //       //   originalDay: "Tuesday",
// // //       //   totalAvailableSlots: 4,
// // //       //   availableSlots: [
// // //       //     {
// // //       //       day: "Tuesday",
// // //       //       time: "12:00 PM - 01:00 PM",
// // //       //       classDate: "2026-12-01T00:00:00"
// // //       //     }
// // //       //   ]
// // //       // }
// // //       // =========================================

// // //       const slots = Array.isArray(data)
// // //         ? data
// // //         : data.availableSlots || [];

// // //       console.log("PARSED AVAILABLE SLOTS:", slots);

// // //       setAvailableSlots(slots);
// // //       setSlotModalVisible(true);

// // //       if (slots.length === 0) {
// // //         console.log("No available slots found.");
// // //       }
// // //     } catch (error) {
// // //       console.log("GET AVAILABLE SLOTS ERROR:", error);

// // //       Alert.alert(
// // //         "Error",
// // //         error.message || "Something went wrong"
// // //       );
// // //     } finally {
// // //       setSlotsLoading(false);
// // //     }
// // //   };

// // //   // =========================================
// // //   // CREATE RE-SCHEDULE / PRE-SCHEDULE
// // //   //
// // //   // BACKEND BODY:
// // //   //
// // //   // {
// // //   //   parentRequestId: 123,
// // //   //   newClassDate: "2026-12-01T00:00:00",
// // //   //   day: "Tuesday",
// // //   //   time: "12:00 PM - 01:00 PM"
// // //   // }
// // //   // =========================================

// // //   const selectSlot = async (slot) => {
// // //     try {
// // //       if (submitting) return;

// // //       if (!selectedRequestId) {
// // //         Alert.alert("Error", "Original request ID is missing");
// // //         return;
// // //       }

// // //       if (!slot || !slot.classDate || !slot.day || !slot.time) {
// // //         Alert.alert(
// // //           "Error",
// // //           "Selected slot information is incomplete."
// // //         );
// // //         return;
// // //       }

// // //       const token = await AsyncStorage.getItem("token");

// // //       if (!token) {
// // //         Alert.alert("Error", "User not logged in");
// // //         return;
// // //       }

// // //       setSubmitting(true);
// // //       setSelectedSlot(slot);

// // //       // =========================================
// // //       // SELECT CORRECT ENDPOINT
// // //       // =========================================

// // //       const endpoint =
// // //         actionType === "Reschedule"
// // //           ? "create-reschedule"
// // //           : "create-preschedule";

// // //       // =========================================
// // //       // PREPARE BACKEND REQUEST BODY
// // //       // =========================================

// // //       const body = {
// // //         parentRequestId: selectedRequestId,
// // //         newClassDate: getApiDate(slot.classDate),
// // //         day: slot.day,
// // //         time: slot.time,
// // //       };

// // //       console.log("SELECTED SLOT:", slot);
// // //       console.log("REQUEST ENDPOINT:", endpoint);
// // //       console.log("REQUEST BODY:", JSON.stringify(body));

// // //       // =========================================
// // //       // SEND POST REQUEST
// // //       // =========================================

// // //       const response = await fetch(
// // //         `${BASE_URL}/Student/${endpoint}`,
// // //         {
// // //           method: "POST",
// // //           headers: {
// // //             "Content-Type": "application/json",
// // //             Authorization: `Bearer ${token}`,
// // //           },
// // //           body: JSON.stringify(body),
// // //         }
// // //       );

// // //       const text = await response.text();

// // //       console.log("CREATE REQUEST RESPONSE:", text);

// // //       let data = {};

// // //       try {
// // //         data = text ? JSON.parse(text) : {};
// // //       } catch (error) {
// // //         console.log("RESPONSE JSON PARSE ERROR:", error);
// // //       }

// // //       // =========================================
// // //       // SUCCESS
// // //       // =========================================

// // //       if (response.ok) {
// // //         const successMessage =
// // //           actionType === "Reschedule"
// // //             ? "Re-Schedule request sent successfully."
// // //             : "Pre-Schedule request sent successfully.";

// // //         setSlotModalVisible(false);
// // //         setAvailableSlots([]);
// // //         setSelectedSlot(null);
// // //         setSelectedRequestId(null);

// // //         Alert.alert("Success", successMessage, [
// // //           {
// // //             text: "OK",
// // //             onPress: () => fetchClasses(),
// // //           },
// // //         ]);
// // //       } else {
// // //         Alert.alert(
// // //           "Error",
// // //           typeof data === "string"
// // //             ? data
// // //             : data.message || "Operation failed"
// // //         );
// // //       }
// // //     } catch (error) {
// // //       console.log("CREATE SCHEDULE REQUEST ERROR:", error);

// // //       Alert.alert(
// // //         "Error",
// // //         error.message || "Something went wrong"
// // //       );
// // //     } finally {
// // //       setSubmitting(false);
// // //     }
// // //   };

// // //   // =========================================
// // //   // CLOSE SLOT MODAL
// // //   // =========================================

// // //   const closeSlotModal = () => {
// // //     if (submitting) return;

// // //     setSlotModalVisible(false);
// // //     setAvailableSlots([]);
// // //     setSelectedSlot(null);
// // //     setSelectedRequestId(null);
// // //   };

// // //   // =========================================
// // //   // STATUS BADGE COLORS
// // //   // =========================================

// // //   const getStatusBadgeStyle = (status) => {
// // //     switch (status?.toLowerCase()) {
// // //       case "accepted":
// // //         return {
// // //           bg: "#ECFDF5",
// // //           text: "#059669",
// // //           border: "#A7F3D0",
// // //         };

// // //       case "pending":
// // //       case "requestedbystudent":
// // //         return {
// // //           bg: "#FFFBEB",
// // //           text: "#D97706",
// // //           border: "#FDE68A",
// // //         };

// // //       case "rejected":
// // //       case "cancelled":
// // //         return {
// // //           bg: "#FEF2F2",
// // //           text: "#DC2626",
// // //           border: "#FECACA",
// // //         };

// // //       default:
// // //         return {
// // //           bg: "#F1F5F9",
// // //           text: "#475569",
// // //           border: "#E2E8F0",
// // //         };
// // //     }
// // //   };

// // //   // =========================================
// // //   // AVAILABLE SLOT ITEM
// // //   //
// // //   // STUDENT SELECTS COMPLETE SLOT:
// // //   // DATE + DAY + TIME
// // //   //
// // //   // NO SEPARATE DATE PICKER REQUIRED
// // //   // =========================================

// // //   const renderSlot = ({ item, index }) => {
// // //     const isSelected =
// // //       selectedSlot &&
// // //       selectedSlot.classDate === item.classDate &&
// // //       selectedSlot.time === item.time;

// // //     return (
// // //       <TouchableOpacity
// // //         style={[
// // //           styles.slotCard,
// // //           isSelected && styles.selectedSlotCard,
// // //         ]}
// // //         activeOpacity={0.7}
// // //         disabled={submitting}
// // //         onPress={() => selectSlot(item)}
// // //       >
// // //         <View style={styles.slotIconBox}>
// // //           <Icon
// // //             name="event-available"
// // //             size={21}
// // //             color={colors.primary || "#4F46E5"}
// // //           />
// // //         </View>

// // //         <View style={styles.slotDetails}>
// // //           <Text style={styles.slotDate}>
// // //             {formatDate(item.classDate)}
// // //           </Text>

// // //           <Text style={styles.slotDay}>
// // //             {item.day}
// // //           </Text>

// // //           <Text style={styles.slotTime}>
// // //             {item.time}
// // //           </Text>
// // //         </View>

// // //         <View style={styles.slotSelectBtn}>
// // //           {submitting && isSelected ? (
// // //             <ActivityIndicator
// // //               size="small"
// // //               color={colors.primary || "#4F46E5"}
// // //             />
// // //           ) : (
// // //             <>
// // //               <Text style={styles.slotSelectText}>
// // //                 Select
// // //               </Text>

// // //               <Icon
// // //                 name="chevron-right"
// // //                 size={18}
// // //                 color={colors.primary || "#4F46E5"}
// // //               />
// // //             </>
// // //           )}
// // //         </View>
// // //       </TouchableOpacity>
// // //     );
// // //   };

// // //   // =========================================
// // //   // CLASS CARD
// // //   // =========================================

// // //   const renderItem = ({ item }) => {
// // //     const statusStyle = getStatusBadgeStyle(item.status);

// // //     const isAccepted =
// // //       item.status?.toLowerCase() === "accepted";

// // //     return (
// // //       <View style={styles.card}>
// // //         {/* CARD HEADER */}

// // //         <View style={styles.cardHeader}>
// // //           <View style={styles.subjectContainer}>
// // //             <View style={styles.subjectIconBox}>
// // //               <Icon
// // //                 name="school"
// // //                 size={20}
// // //                 color={colors.primary || "#4F46E5"}
// // //               />
// // //             </View>

// // //             <View style={styles.headerTitleArea}>
// // //               <Text
// // //                 style={styles.subject}
// // //                 numberOfLines={1}
// // //               >
// // //                 {item.course_name || "Course"}
// // //               </Text>

// // //               <Text style={styles.requestTypeBadge}>
// // //                 {item.request_type || "Normal"} Class
// // //               </Text>
// // //             </View>
// // //           </View>

// // //           <View
// // //             style={[
// // //               styles.statusBadge,
// // //               {
// // //                 backgroundColor: statusStyle.bg,
// // //                 borderColor: statusStyle.border,
// // //               },
// // //             ]}
// // //           >
// // //             <Text
// // //               style={[
// // //                 styles.statusText,
// // //                 { color: statusStyle.text },
// // //               ]}
// // //             >
// // //               {item.status}
// // //             </Text>
// // //           </View>
// // //         </View>

// // //         <View style={styles.divider} />

// // //         {/* CARD BODY */}

// // //         <View style={styles.cardBody}>
// // //           <View style={styles.infoRow}>
// // //             <Icon
// // //               name="person"
// // //               size={16}
// // //               color="#64748B"
// // //               style={styles.infoIcon}
// // //             />

// // //             <Text style={styles.infoLabel}>
// // //               Tutor:
// // //             </Text>

// // //             <Text style={styles.infoValue}>
// // //               {item.tutor_name || "N/A"}
// // //             </Text>
// // //           </View>

// // //           <View style={styles.infoRow}>
// // //             <Icon
// // //               name="calendar-today"
// // //               size={15}
// // //               color="#64748B"
// // //               style={styles.infoIcon}
// // //             />

// // //             <Text style={styles.infoLabel}>
// // //               Date:
// // //             </Text>

// // //             <Text style={styles.infoValue}>
// // //               {formatDate(item.class_date)} ({item.day || "N/A"})
// // //             </Text>
// // //           </View>

// // //           <View style={styles.infoRow}>
// // //             <Icon
// // //               name="access-time"
// // //               size={16}
// // //               color="#64748B"
// // //               style={styles.infoIcon}
// // //             />

// // //             <Text style={styles.infoLabel}>
// // //               Time:
// // //             </Text>

// // //             <Text
// // //               style={[
// // //                 styles.infoValue,
// // //                 styles.timeHighlight,
// // //               ]}
// // //             >
// // //               {item.time || "Time not set"}
// // //             </Text>
// // //           </View>

// // //           {/* RE-SCHEDULE / PRE-SCHEDULE BUTTONS */}

// // //           {isAccepted && (
// // //             <View style={styles.actionRow}>
// // //               <TouchableOpacity
// // //                 style={[
// // //                   styles.actionButton,
// // //                   slotsLoading && styles.disabledButton,
// // //                 ]}
// // //                 activeOpacity={0.8}
// // //                 disabled={slotsLoading || submitting}
// // //                 onPress={() =>
// // //                   getAvailableSlots(
// // //                     item.request_id,
// // //                     "Reschedule"
// // //                   )
// // //                 }
// // //               >
// // //                 {slotsLoading &&
// // //                 selectedRequestId === item.request_id &&
// // //                 actionType === "Reschedule" ? (
// // //                   <ActivityIndicator
// // //                     size="small"
// // //                     color={colors.primary || "#4F46E5"}
// // //                   />
// // //                 ) : (
// // //                   <>
// // //                     <Icon
// // //                       name="edit-calendar"
// // //                       size={16}
// // //                       color={colors.primary || "#4F46E5"}
// // //                     />

// // //                     <Text style={styles.actionButtonText}>
// // //                       Re-Schedule
// // //                     </Text>
// // //                   </>
// // //                 )}
// // //               </TouchableOpacity>

// // //               <TouchableOpacity
// // //                 style={[
// // //                   styles.actionButton,
// // //                   styles.actionButtonSecondary,
// // //                   slotsLoading && styles.disabledButton,
// // //                 ]}
// // //                 activeOpacity={0.8}
// // //                 disabled={slotsLoading || submitting}
// // //                 onPress={() =>
// // //                   getAvailableSlots(
// // //                     item.request_id,
// // //                     "Preschedule"
// // //                   )
// // //                 }
// // //               >
// // //                 {slotsLoading &&
// // //                 selectedRequestId === item.request_id &&
// // //                 actionType === "Preschedule" ? (
// // //                   <ActivityIndicator
// // //                     size="small"
// // //                     color="#0EA5E9"
// // //                   />
// // //                 ) : (
// // //                   <>
// // //                     <Icon
// // //                       name="update"
// // //                       size={16}
// // //                       color="#0EA5E9"
// // //                     />

// // //                     <Text
// // //                       style={[
// // //                         styles.actionButtonText,
// // //                         styles.actionTextSecondary,
// // //                       ]}
// // //                     >
// // //                       Pre-Schedule
// // //                     </Text>
// // //                   </>
// // //                 )}
// // //               </TouchableOpacity>
// // //             </View>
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
// // //       <StatusBar
// // //         backgroundColor="#FFFFFF"
// // //         barStyle="dark-content"
// // //       />

// // //       {/* HEADER */}

// // //       <View style={styles.header}>
// // //         <TouchableOpacity
// // //           style={styles.iconButton}
// // //           activeOpacity={0.7}
// // //           onPress={() =>
// // //             navigation.navigate("StudentDrawer")
// // //           }
// // //           hitSlop={{
// // //             top: 10,
// // //             bottom: 10,
// // //             left: 10,
// // //             right: 10,
// // //           }}
// // //         >
// // //           <Icon
// // //             name="menu"
// // //             size={24}
// // //             color="#1E293B"
// // //           />
// // //         </TouchableOpacity>

// // //         <View style={styles.headerCenter}>
// // //           <Image
// // //             source={require("../../../assets/images/logo.png")}
// // //             style={styles.logoImg}
// // //           />

// // //           <Text style={styles.logoText}>
// // //             House of Tutor
// // //           </Text>
// // //         </View>

// // //         <View style={{ width: 40 }} />
// // //       </View>

// // //       {/* CONTENT */}

// // //       <View style={styles.content}>
// // //         <View style={styles.pageHeader}>
// // //           <Text style={styles.title}>
// // //             Your Classes
// // //           </Text>

// // //           <Text style={styles.subtitle}>
// // //             Manage and view your upcoming tutoring sessions
// // //           </Text>
// // //         </View>

// // //         {loading ? (
// // //           <View style={styles.loaderContainer}>
// // //             <ActivityIndicator
// // //               size="large"
// // //               color={colors.primary || "#4F46E5"}
// // //             />

// // //             <Text style={styles.loadingText}>
// // //               Fetching your schedule...
// // //             </Text>
// // //           </View>
// // //         ) : (
// // //           <FlatList
// // //             data={classesData}
// // //             keyExtractor={(item, index) =>
// // //               item.request_id?.toString() || index.toString()
// // //             }
// // //             renderItem={renderItem}
// // //             showsVerticalScrollIndicator={false}
// // //             contentContainerStyle={styles.listContainer}
// // //             extraData={{
// // //               slotsLoading,
// // //               submitting,
// // //               selectedRequestId,
// // //               actionType,
// // //             }}
// // //             ListEmptyComponent={
// // //               <View style={styles.emptyCard}>
// // //                 <View style={styles.emptyIconCircle}>
// // //                   <Icon
// // //                     name="event-busy"
// // //                     size={36}
// // //                     color="#94A3B8"
// // //                   />
// // //                 </View>

// // //                 <Text style={styles.emptyTitle}>
// // //                   No Classes Found
// // //                 </Text>

// // //                 <Text style={styles.emptySubtitle}>
// // //                   You don't have any scheduled sessions at the moment.
// // //                 </Text>
// // //               </View>
// // //             }
// // //           />
// // //         )}
// // //       </View>

// // //       {/* =====================================
// // //           AVAILABLE SLOTS MODAL
// // //       ===================================== */}

// // //       <Modal
// // //         visible={slotModalVisible}
// // //         transparent
// // //         animationType="slide"
// // //         onRequestClose={closeSlotModal}
// // //       >
// // //         <View style={styles.modalOverlay}>
// // //           <View style={styles.modalContent}>
// // //             <View style={styles.modalHandle} />

// // //             {/* MODAL HEADER */}

// // //             <View style={styles.modalHeader}>
// // //               <View style={{ flex: 1 }}>
// // //                 <Text style={styles.modalTitle}>
// // //                   {actionType === "Reschedule"
// // //                     ? "Re-Schedule Class"
// // //                     : "Pre-Schedule Class"}
// // //                 </Text>

// // //                 <Text style={styles.modalSubtitle}>
// // //                   {actionType === "Reschedule"
// // //                     ? "Select a future available date and time."
// // //                     : "Select an earlier available date and time."}
// // //                 </Text>
// // //               </View>

// // //               <TouchableOpacity
// // //                 style={styles.modalCloseIcon}
// // //                 onPress={closeSlotModal}
// // //                 disabled={submitting}
// // //               >
// // //                 <Icon
// // //                   name="close"
// // //                   size={20}
// // //                   color="#64748B"
// // //                 />
// // //               </TouchableOpacity>
// // //             </View>

// // //             {/* ORIGINAL CLASS INFORMATION */}

// // //             <View style={styles.instructionBox}>
// // //               <Icon
// // //                 name="info-outline"
// // //                 size={18}
// // //                 color={colors.primary || "#4F46E5"}
// // //               />

// // //               <Text style={styles.instructionText}>
// // //                 Choose one of the dates generated by your tutor's
// // //                 and your available schedules. Each option includes
// // //                 its exact date, weekday and time.
// // //               </Text>
// // //             </View>

// // //             {/* AVAILABLE SLOTS */}

// // //             <FlatList
// // //               data={availableSlots}
// // //               keyExtractor={(item, index) =>
// // //                 `${item.classDate}-${item.time}-${index}`
// // //               }
// // //               renderItem={renderSlot}
// // //               showsVerticalScrollIndicator={false}
// // //               contentContainerStyle={{
// // //                 paddingVertical: 12,
// // //                 flexGrow: 1,
// // //               }}
// // //               ListEmptyComponent={
// // //                 <View style={styles.modalEmptyState}>
// // //                   <Icon
// // //                     name="event-busy"
// // //                     size={36}
// // //                     color="#94A3B8"
// // //                   />

// // //                   <Text style={styles.modalEmptyTitle}>
// // //                     No Available Slots
// // //                   </Text>

// // //                   <Text style={styles.modalEmptyText}>
// // //                     No available dates were found for this
// // //                     {actionType === "Reschedule"
// // //                       ? " re-schedule."
// // //                       : " pre-schedule."}
// // //                   </Text>
// // //                 </View>
// // //               }
// // //             />

// // //             {/* SUBMITTING INDICATOR */}

// // //             {submitting && (
// // //               <View style={styles.submittingContainer}>
// // //                 <ActivityIndicator
// // //                   size="small"
// // //                   color={colors.primary || "#4F46E5"}
// // //                 />

// // //                 <Text style={styles.submittingText}>
// // //                   Sending your request...
// // //                 </Text>
// // //               </View>
// // //             )}

// // //             {/* CANCEL BUTTON */}

// // //             <TouchableOpacity
// // //               style={styles.closeBtn}
// // //               activeOpacity={0.8}
// // //               onPress={closeSlotModal}
// // //               disabled={submitting}
// // //             >
// // //               <Text style={styles.closeBtnText}>
// // //                 Cancel
// // //               </Text>
// // //             </TouchableOpacity>
// // //           </View>
// // //         </View>
// // //       </Modal>

// // //       {/* BOTTOM NAVIGATION */}

// // //       <View style={styles.bottomNav}>
// // //         <TouchableOpacity
// // //           style={styles.navItem}
// // //           activeOpacity={0.7}
// // //           onPress={() =>
// // //             navigation.navigate("StudentHome")
// // //           }
// // //         >
// // //           <Icon
// // //             name="calendar-today"
// // //             size={22}
// // //             color="#94A3B8"
// // //           />

// // //           <Text style={styles.navText}>
// // //             Schedule
// // //           </Text>
// // //         </TouchableOpacity>

// // //         <TouchableOpacity
// // //           style={styles.navItem}
// // //           activeOpacity={0.7}
// // //           onPress={() =>
// // //             navigation.navigate("StudentAddCourses")
// // //           }
// // //         >
// // //           <Icon
// // //             name="library-add"
// // //             size={22}
// // //             color="#94A3B8"
// // //           />

// // //           <Text style={styles.navText}>
// // //             Add Courses
// // //           </Text>
// // //         </TouchableOpacity>

// // //         <TouchableOpacity
// // //           style={styles.navItem}
// // //           activeOpacity={0.7}
// // //           onPress={() =>
// // //             navigation.navigate("StudentCourses")
// // //           }
// // //         >
// // //           <Icon
// // //             name="menu-book"
// // //             size={22}
// // //             color="#94A3B8"
// // //           />

// // //           <Text style={styles.navText}>
// // //             Courses
// // //           </Text>
// // //         </TouchableOpacity>

// // //         <TouchableOpacity
// // //           style={styles.navItem}
// // //           activeOpacity={0.7}
// // //         >
// // //           <View style={styles.activeNavIndicator}>
// // //             <Icon
// // //               name="school"
// // //               size={22}
// // //               color={colors.primary || "#4F46E5"}
// // //             />

// // //             <Text style={styles.navTextActive}>
// // //               Classes
// // //             </Text>
// // //           </View>
// // //         </TouchableOpacity>
// // //       </View>
// // //     </SafeAreaView>
// // //   );
// // // };

// // // export default StudentAllClasses;

// // // // =============================================
// // // // STYLES
// // // // =============================================

// // // const styles = StyleSheet.create({
// // //   container: {
// // //     flex: 1,
// // //     backgroundColor: "#F8FAFC",
// // //   },

// // //   // HEADER

// // //   header: {
// // //     height: 60,
// // //     backgroundColor: "#FFFFFF",
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     justifyContent: "space-between",
// // //     paddingHorizontal: 16,
// // //     borderBottomWidth: 1,
// // //     borderBottomColor: "#F1F5F9",
// // //   },

// // //   iconButton: {
// // //     width: 40,
// // //     height: 40,
// // //     borderRadius: 10,
// // //     backgroundColor: "#F8FAFC",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //   },

// // //   headerCenter: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //   },

// // //   logoImg: {
// // //     width: 26,
// // //     height: 26,
// // //     resizeMode: "contain",
// // //     marginRight: 8,
// // //   },

// // //   logoText: {
// // //     fontSize: 16,
// // //     fontWeight: "700",
// // //     color: colors.primary || "#4F46E5",
// // //     letterSpacing: -0.3,
// // //   },

// // //   // CONTENT

// // //   content: {
// // //     flex: 1,
// // //     paddingHorizontal: 20,
// // //   },

// // //   pageHeader: {
// // //     marginTop: 20,
// // //     marginBottom: 16,
// // //   },

// // //   title: {
// // //     fontSize: 22,
// // //     fontWeight: "800",
// // //     color: "#0F172A",
// // //     letterSpacing: -0.5,
// // //   },

// // //   subtitle: {
// // //     fontSize: 13,
// // //     color: "#64748B",
// // //     marginTop: 2,
// // //   },

// // //   listContainer: {
// // //     paddingBottom: 100,
// // //   },

// // //   loaderContainer: {
// // //     flex: 1,
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     marginTop: 60,
// // //   },

// // //   loadingText: {
// // //     marginTop: 12,
// // //     fontSize: 14,
// // //     color: "#64748B",
// // //     fontWeight: "500",
// // //   },

// // //   // CLASS CARD

// // //   card: {
// // //     backgroundColor: "#FFFFFF",
// // //     borderRadius: 16,
// // //     marginBottom: 14,
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //     overflow: "hidden",

// // //     ...Platform.select({
// // //       ios: {
// // //         shadowColor: "#0F172A",
// // //         shadowOffset: {
// // //           width: 0,
// // //           height: 3,
// // //         },
// // //         shadowOpacity: 0.05,
// // //         shadowRadius: 10,
// // //       },

// // //       android: {
// // //         elevation: 2,
// // //       },
// // //     }),
// // //   },

// // //   cardHeader: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     justifyContent: "space-between",
// // //     padding: 16,
// // //     paddingBottom: 12,
// // //   },

// // //   subjectContainer: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     flex: 1,
// // //     marginRight: 10,
// // //   },

// // //   subjectIconBox: {
// // //     width: 38,
// // //     height: 38,
// // //     borderRadius: 10,
// // //     backgroundColor: "#EEF2FF",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     marginRight: 12,
// // //   },

// // //   headerTitleArea: {
// // //     flex: 1,
// // //   },

// // //   subject: {
// // //     fontSize: 16,
// // //     fontWeight: "700",
// // //     color: "#0F172A",
// // //   },

// // //   requestTypeBadge: {
// // //     fontSize: 11,
// // //     color: "#64748B",
// // //     fontWeight: "500",
// // //     marginTop: 1,
// // //   },

// // //   statusBadge: {
// // //     paddingVertical: 4,
// // //     paddingHorizontal: 10,
// // //     borderRadius: 20,
// // //     borderWidth: 1,
// // //   },

// // //   statusText: {
// // //     fontSize: 11,
// // //     fontWeight: "700",
// // //     textTransform: "uppercase",
// // //   },

// // //   divider: {
// // //     height: 1,
// // //     backgroundColor: "#F1F5F9",
// // //     marginHorizontal: 16,
// // //   },

// // //   cardBody: {
// // //     padding: 16,
// // //     paddingTop: 12,
// // //   },

// // //   infoRow: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     marginBottom: 8,
// // //   },

// // //   infoIcon: {
// // //     marginRight: 8,
// // //     width: 18,
// // //   },

// // //   infoLabel: {
// // //     fontSize: 13,
// // //     color: "#64748B",
// // //     fontWeight: "500",
// // //     marginRight: 6,
// // //   },

// // //   infoValue: {
// // //     fontSize: 13,
// // //     color: "#1E293B",
// // //     fontWeight: "600",
// // //   },

// // //   timeHighlight: {
// // //     color: "#0284C7",
// // //   },

// // //   // ACTION BUTTONS

// // //   actionRow: {
// // //     flexDirection: "row",
// // //     marginTop: 12,
// // //     gap: 8,
// // //   },

// // //   actionButton: {
// // //     flex: 1,
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     backgroundColor: "#EEF2FF",
// // //     borderWidth: 1,
// // //     borderColor: "#C7D2FE",
// // //     paddingVertical: 9,
// // //     paddingHorizontal: 8,
// // //     borderRadius: 10,
// // //     gap: 6,
// // //   },

// // //   actionButtonSecondary: {
// // //     backgroundColor: "#F0F9FF",
// // //     borderColor: "#BAE6FD",
// // //   },

// // //   disabledButton: {
// // //     opacity: 0.5,
// // //   },

// // //   actionButtonText: {
// // //     color: colors.primary || "#4F46E5",
// // //     fontSize: 12,
// // //     fontWeight: "700",
// // //   },

// // //   actionTextSecondary: {
// // //     color: "#0284C7",
// // //   },

// // //   // EMPTY STATE

// // //   emptyCard: {
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     paddingVertical: 48,
// // //     paddingHorizontal: 24,
// // //     backgroundColor: "#FFFFFF",
// // //     borderRadius: 16,
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //     marginTop: 10,
// // //   },

// // //   emptyIconCircle: {
// // //     width: 64,
// // //     height: 64,
// // //     borderRadius: 32,
// // //     backgroundColor: "#F1F5F9",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     marginBottom: 14,
// // //   },

// // //   emptyTitle: {
// // //     fontSize: 16,
// // //     fontWeight: "700",
// // //     color: "#1E293B",
// // //   },

// // //   emptySubtitle: {
// // //     fontSize: 13,
// // //     color: "#64748B",
// // //     textAlign: "center",
// // //     marginTop: 6,
// // //     lineHeight: 18,
// // //   },

// // //   // MODAL

// // //   modalOverlay: {
// // //     flex: 1,
// // //     justifyContent: "flex-end",
// // //     backgroundColor: "rgba(15, 23, 42, 0.45)",
// // //   },

// // //   modalContent: {
// // //     backgroundColor: "#FFFFFF",
// // //     borderTopLeftRadius: 24,
// // //     borderTopRightRadius: 24,
// // //     padding: 20,
// // //     maxHeight: "85%",
// // //     minHeight: "45%",
// // //   },

// // //   modalHandle: {
// // //     width: 36,
// // //     height: 4,
// // //     borderRadius: 2,
// // //     backgroundColor: "#CBD5E1",
// // //     alignSelf: "center",
// // //     marginBottom: 16,
// // //   },

// // //   modalHeader: {
// // //     flexDirection: "row",
// // //     justifyContent: "space-between",
// // //     alignItems: "flex-start",
// // //     marginBottom: 12,
// // //   },

// // //   modalTitle: {
// // //     fontSize: 18,
// // //     fontWeight: "700",
// // //     color: "#0F172A",
// // //   },

// // //   modalSubtitle: {
// // //     fontSize: 12,
// // //     color: "#64748B",
// // //     marginTop: 4,
// // //     paddingRight: 8,
// // //   },

// // //   modalCloseIcon: {
// // //     width: 32,
// // //     height: 32,
// // //     borderRadius: 16,
// // //     backgroundColor: "#F1F5F9",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //   },

// // //   // INSTRUCTION

// // //   instructionBox: {
// // //     flexDirection: "row",
// // //     alignItems: "flex-start",
// // //     backgroundColor: "#F0F9FF",
// // //     borderWidth: 1,
// // //     borderColor: "#BAE6FD",
// // //     borderRadius: 10,
// // //     padding: 10,
// // //     gap: 8,
// // //     marginBottom: 8,
// // //   },

// // //   instructionText: {
// // //     flex: 1,
// // //     fontSize: 11,
// // //     color: "#475569",
// // //     lineHeight: 17,
// // //   },

// // //   // SLOT CARD

// // //   slotCard: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     backgroundColor: "#F8FAFC",
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //     borderRadius: 12,
// // //     padding: 12,
// // //     marginBottom: 10,
// // //   },

// // //   selectedSlotCard: {
// // //     borderColor: colors.primary || "#4F46E5",
// // //     backgroundColor: "#EEF2FF",
// // //   },

// // //   slotIconBox: {
// // //     width: 40,
// // //     height: 40,
// // //     borderRadius: 10,
// // //     backgroundColor: "#EEF2FF",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     marginRight: 12,
// // //   },

// // //   slotDetails: {
// // //     flex: 1,
// // //   },

// // //   slotDate: {
// // //     fontSize: 15,
// // //     fontWeight: "800",
// // //     color: "#0F172A",
// // //   },

// // //   slotDay: {
// // //     fontSize: 12,
// // //     fontWeight: "700",
// // //     color: colors.primary || "#4F46E5",
// // //     marginTop: 3,
// // //   },

// // //   slotTime: {
// // //     fontSize: 12,
// // //     color: "#64748B",
// // //     marginTop: 3,
// // //   },

// // //   slotSelectBtn: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //   },

// // //   slotSelectText: {
// // //     fontSize: 12,
// // //     fontWeight: "700",
// // //     color: colors.primary || "#4F46E5",
// // //     marginRight: 2,
// // //   },

// // //   // MODAL EMPTY STATE

// // //   modalEmptyState: {
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     paddingVertical: 40,
// // //   },

// // //   modalEmptyTitle: {
// // //     fontSize: 15,
// // //     fontWeight: "700",
// // //     color: "#1E293B",
// // //     marginTop: 12,
// // //   },

// // //   modalEmptyText: {
// // //     color: "#64748B",
// // //     fontSize: 13,
// // //     marginTop: 6,
// // //     textAlign: "center",
// // //     lineHeight: 19,
// // //   },

// // //   // SUBMITTING

// // //   submittingContainer: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     paddingVertical: 10,
// // //     gap: 8,
// // //   },

// // //   submittingText: {
// // //     fontSize: 12,
// // //     color: "#64748B",
// // //     fontWeight: "600",
// // //   },

// // //   // CLOSE BUTTON

// // //   closeBtn: {
// // //     backgroundColor: "#F1F5F9",
// // //     paddingVertical: 14,
// // //     alignItems: "center",
// // //     borderRadius: 12,
// // //     marginTop: 8,
// // //   },

// // //   closeBtnText: {
// // //     color: "#475569",
// // //     fontWeight: "700",
// // //     fontSize: 14,
// // //   },

// // //   // BOTTOM NAVIGATION

// // //   bottomNav: {
// // //     flexDirection: "row",
// // //     justifyContent: "space-around",
// // //     alignItems: "center",
// // //     height: 64,
// // //     backgroundColor: "#FFFFFF",
// // //     borderTopWidth: 1,
// // //     borderTopColor: "#F1F5F9",
// // //     position: "absolute",
// // //     bottom: 0,
// // //     left: 0,
// // //     right: 0,
// // //   },

// // //   navItem: {
// // //     flex: 1,
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //   },

// // //   activeNavIndicator: {
// // //     alignItems: "center",
// // //   },

// // //   navText: {
// // //     fontSize: 11,
// // //     color: "#94A3B8",
// // //     fontWeight: "500",
// // //     marginTop: 3,
// // //   },

// // //   navTextActive: {
// // //     fontSize: 11,
// // //     color: colors.primary || "#4F46E5",
// // //     fontWeight: "700",
// // //     marginTop: 3,
// // //   },
// // // });

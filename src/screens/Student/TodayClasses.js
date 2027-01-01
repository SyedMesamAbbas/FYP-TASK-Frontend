
import React, { useEffect, useState } from "react";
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
  Platform,
  RefreshControl,
  StatusBar,
} from "react-native";

import Icon from "react-native-vector-icons/MaterialIcons";
import AsyncStorage from "@react-native-async-storage/async-storage";

import colors from "../utils/colors";
import { chosenDay, classesOn, useAppClock } from "../../services/appClock";
import {BASE_URL, apiFetch} from "../../config/api";
import ScheduleOptions from "../../components/ScheduleOptions";

const PRIMARY_COLOR = colors.primary || "#2563EB";

const TodayClasses = ({ navigation }) => {
  const [classesData, setClassesData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // =========================================
  // RE-SCHEDULE STATES
  // =========================================

  const [slotModalVisible, setSlotModalVisible] = useState(false);
  const [availableSlots, setAvailableSlots] = useState([]);
  const [selectedRequestId, setSelectedRequestId] = useState(null);

  const [slotsLoading, setSlotsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // =========================================
  // INITIAL FETCH
  // =========================================

  // Loads again when the app's date is changed.
  const { chosen } = useAppClock();
  useEffect(() => {
    fetchClasses();
  }, [chosen]);

  // =========================================
  // FETCH TODAY'S CLASSES
  // =========================================

  const fetchClasses = async () => {
    try {
      setLoading(true);

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert("Error", "User not logged in");
        return;
      }

      // The API knows only the real today, so a chosen day is picked from all classes.
      const day = chosenDay();
      const response = await apiFetch(
        `${BASE_URL}/Student/${day ? "all-classes" : "today-classes"}`,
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
        setClassesData(day ? classesOn(day, json.data || []) : json.data || []);
      } else {
        setClassesData([]);

        Alert.alert(
          "Error",
          json.message || "Failed to fetch classes"
        );
      }
    } catch (error) {
      console.log("Fetch Classes Error:", error);

      Alert.alert("Error", "Something went wrong");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // =========================================
  // REFRESH CLASSES
  // =========================================

  const onRefresh = () => {
    setRefreshing(true);
    fetchClasses();
  };

  // =========================================
  // GET AVAILABLE RE-SCHEDULE SLOTS
  // BACKEND:
  // GET /Student/available-slots/{requestId}/{requestType}
  // =========================================

  const getAvailableSlots = async (requestId) => {
    try {
      setSelectedRequestId(requestId);
      setAvailableSlots([]);
      setSlotsLoading(true);
      setSlotModalVisible(true);

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        setSlotModalVisible(false);
        Alert.alert("Error", "User not logged in");
        return;
      }

      const response = await apiFetch(
        `${BASE_URL}/Student/available-slots/${requestId}/Reschedule`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }
      );

      const text = await response.text();

      console.log("AVAILABLE SLOTS RESPONSE:", text);

      let data = {};

      try {
        data = text ? JSON.parse(text) : {};
      } catch (error) {
        console.log("Available Slots JSON Error:", error);
      }

      if (!response.ok) {

        Alert.alert(
          "Error",
          data.message || "Failed to fetch available slots"
        );

        return;
      }

      // BACKEND RESPONSE:
      // {
      //   requestId: 123,
      //   requestType: "Reschedule",
      //   originalClassDate: "...",
      //   originalDay: "Monday",
      //   totalAvailableSlots: 4,
      //   availableSlots: [
      //     {
      //       day: "Monday",
      //       time: "12:00 PM - 1:00 PM",
      //       classDate: "2026-12-07T00:00:00"
      //     }
      //   ]
      // }

      const slots = Array.isArray(data.availableSlots)
        ? data.availableSlots
        : [];

      console.log("AVAILABLE SLOT LIST:", slots);

      setAvailableSlots(slots);

      } catch (error) {
      console.log("Get Available Slots Error:", error);

      setSlotModalVisible(false);

      Alert.alert(
        "Error",
        error.message || "Something went wrong"
      );
    } finally {
      setSlotsLoading(false);
    }
  };

  // =========================================
  // FORMAT DATE FOR DISPLAY
  // =========================================

  const formatDate = (dateValue) => {
    if (!dateValue) {
      return "Date not available";
    }

    // Handle ISO date returned by backend
    const date = new Date(dateValue);

    if (isNaN(date.getTime())) {
      return String(dateValue).split("T")[0];
    }

    const day = String(date.getDate()).padStart(2, "0");
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const year = date.getFullYear();

    return `${day}-${month}-${year}`;
  };

  // =========================================
  // CREATE RE-SCHEDULE REQUEST
  // BACKEND:
  // POST /Student/create-reschedule
  // =========================================

  const selectSlot = async (slot) => {
    try {
      if (submitting) {
        return;
      }

      if (!slot.classDate || !slot.day || !slot.time) {
        Alert.alert(
          "Invalid Slot",
          "The selected slot does not contain a valid date, day or time."
        );

        return;
      }

      setSubmitting(true);

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert("Error", "User not logged in");
        return;
      }

      // IMPORTANT:
      // Use the exact classDate returned by backend.
      // Do not create a new date on frontend.

      const body = {
        parentRequestId: selectedRequestId,
        newClassDate: slot.classDate,
        day: slot.day,
        time: slot.time,
      };

      console.log(
        "RESCHEDULE REQUEST BODY:",
        JSON.stringify(body)
      );

      const response = await apiFetch(
        `${BASE_URL}/Student/create-reschedule`,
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

      console.log("RESCHEDULE RESPONSE:", text);

      let data = {};

      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = {};
      }

      if (response.ok) {
        setSlotModalVisible(false);
        setAvailableSlots([]);
        setSelectedRequestId(null);

        Alert.alert(
          "Success",
          data.message ||
            "Re-Schedule request sent successfully.",
          [
            {
              text: "OK",
              onPress: () => {
                fetchClasses();
              },
            },
          ]
        );
      } else {
        Alert.alert(
          "Re-Schedule Failed",
          data.message ||
            (typeof data === "string"
              ? data
              : "Unable to create Re-Schedule request.")
        );
      }
    } catch (error) {
      console.log("Create Re-Schedule Error:", error);

      Alert.alert(
        "Error",
        error.message || "Something went wrong"
      );
    } finally {
      setSubmitting(false);
    }
  };

  // =========================================
  // STATUS BADGE STYLING
  // =========================================

  const getStatusBadgeStyle = (status) => {
    switch (status?.toLowerCase()) {
      case "accepted":
        return {
          bg: "#DCFCE7",
          text: "#15803D",
          border: "#BBF7D0",
        };

      case "pending":
        return {
          bg: "#FEF9C3",
          text: "#A16207",
          border: "#FEF08A",
        };

      case "rejected":
        return {
          bg: "#FEE2E2",
          text: "#B91C1C",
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
  // =========================================

  const renderSlot = ({ item }) => (
    <TouchableOpacity
      style={styles.slotCard}
      activeOpacity={0.7}
      disabled={submitting}
      onPress={() => {
        Alert.alert(
          "Confirm Re-Schedule",
          `Do you want to request this new class schedule?\n\nDate: ${formatDate(
            item.classDate
          )}\nDay: ${item.day}\nTime: ${item.time}`,
          [
            {
              text: "Cancel",
              style: "cancel",
            },
            {
              text: "Confirm",
              onPress: () => selectSlot(item),
            },
          ]
        );
      }}
    >
      <View style={styles.slotIconBox}>
        <Icon
          name="event-available"
          size={22}
          color={PRIMARY_COLOR}
        />
      </View>

      <View style={styles.slotTextContainer}>
        <Text style={styles.slotDate}>
          {formatDate(item.classDate)}
        </Text>

        <Text style={styles.slotDay}>
          {item.day}
        </Text>

        <Text style={styles.slotText}>
          {item.time}
        </Text>
      </View>

      <View style={styles.slotSelectBtn}>
        <Text style={styles.slotSelectText}>
          Select
        </Text>

        <Icon
          name="chevron-right"
          size={20}
          color={PRIMARY_COLOR}
        />
      </View>
    </TouchableOpacity>
  );

  // =========================================
  // CLASS CARD
  // =========================================

  const renderItem = ({ item }) => {
    const statusStyle = getStatusBadgeStyle(item.status);

    return (
      <View style={styles.card}>

        {/* COURSE TITLE & STATUS */}

        <View style={styles.cardHeader}>
          <Text style={styles.subject} numberOfLines={1}>
            {item.course_name || "Course"}
          </Text>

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
              {item.status || "Normal"}
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        {/* CLASS DETAILS */}

        <View style={styles.detailsGrid}>

          <View style={styles.detailRow}>
            <Icon
              name="person-outline"
              size={16}
              color="#64748B"
            />

            <Text style={styles.infoText}>
              Tutor:{" "}
              <Text style={styles.infoValue}>
                {item.tutor_name || "N/A"}
              </Text>
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Icon
              name="event"
              size={16}
              color="#64748B"
            />

            <Text style={styles.infoText}>
              {item.class_date || "N/A"}{" "}
              <Text style={styles.dayText}>
                ({item.day || "N/A"})
              </Text>
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Icon
              name="schedule"
              size={16}
              color={PRIMARY_COLOR}
            />

            <Text style={styles.timeValue}>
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

          <View style={styles.detailRow}>
            <Icon
              name="category"
              size={16}
              color="#64748B"
            />

            <Text style={styles.infoText}>
              Type:{" "}
              <Text style={styles.infoValue}>
                {item.request_type || "Normal"}
              </Text>
            </Text>
          </View>
        </View>

        {/* ONLY RE-SCHEDULE BUTTON */}

        {item.status?.toLowerCase() === "accepted" && (
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={styles.secondaryBtn}
              activeOpacity={0.7}
              onPress={() =>
                getAvailableSlots(item.request_id)
              }
            >
              <Icon
                name="event-repeat"
                size={17}
                color={PRIMARY_COLOR}
              />

              <Text style={styles.secondaryText}>
                Re-Schedule
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  // =========================================
  // MAIN UI
  // =========================================

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor="#FFFFFF"
      />

      {/* HEADER */}

      <View style={styles.header}>
        <TouchableOpacity
          style={styles.iconBtn}
          activeOpacity={0.7}
          onPress={() => navigation.goBack()}
          hitSlop={{
            top: 10,
            bottom: 10,
            left: 10,
            right: 10,
          }}
        >
          <Icon
            name="arrow-back-ios-new"
            size={18}
            color="#0F172A"
          />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Image
            source={require("../../../assets/images/logo.png")}
            style={styles.logoImg}
            resizeMode="contain"
          />

          <Text style={styles.logoText}>
            House of Tutor
          </Text>
        </View>

        <View style={styles.placeholderWidth} />
      </View>

      {/* TITLE */}

      <View style={styles.titleContainer}>
        <Text style={styles.title}>
          Today's Classes
        </Text>

        <Text style={styles.subtitle}>
          Manage and schedule your active tuition sessions
        </Text>
      </View>

      {/* CLASS LIST */}

      {loading && !refreshing ? (
        <View style={styles.loaderContainer}>
          <ActivityIndicator
            size="large"
            color={PRIMARY_COLOR}
          />

          <Text style={styles.loadingText}>
            Loading schedule...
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
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[PRIMARY_COLOR]}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconBox}>
                <Icon
                  name="event-available"
                  size={40}
                  color="#94A3B8"
                />
              </View>

              <Text style={styles.emptyTitle}>
                No Classes Scheduled
              </Text>

              <Text style={styles.emptySubtitle}>
                You have no active class requests for today.
              </Text>
            </View>
          }
        />
      )}

      {/* =========================================
          RE-SCHEDULE SLOT MODAL
      ========================================= */}

      <Modal
        visible={slotModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!submitting) {
            setSlotModalVisible(false);
          }
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>

            <View style={styles.modalHandle} />

            {/* MODAL HEADER */}

            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                Re-Schedule Class
              </Text>

              <Text style={styles.modalSubtitle}>
                Select an available date and time provided by your tutor.
              </Text>
            </View>

            {/* SLOT LOADER */}

            <ScheduleOptions side="Student" requestId={selectedRequestId} type="Reschedule"
              onSent={() => { setSlotModalVisible(false); fetchClasses(); }}>
              {slotsLoading ? (
              <View style={styles.modalLoader}>
                <ActivityIndicator
                  size="large"
                  color={PRIMARY_COLOR}
                />

                <Text style={styles.loadingText}>
                  Finding available dates...
                </Text>
              </View>
            ) : (
              <FlatList
                data={availableSlots}
                keyExtractor={(item, index) =>
                  `${item.classDate}-${item.time}-${index}`
                }
                renderItem={renderSlot}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{
                  paddingVertical: 8,
                  flexGrow: 1,
                }}
                ListEmptyComponent={
                  <View style={styles.emptyModalBox}>
                    <Icon
                      name="event-busy"
                      size={38}
                      color="#94A3B8"
                    />

                    <Text style={styles.emptyText}>
                      No available dates found for Re-Schedule.
                    </Text>
                  </View>
                }
              />
            )}
            </ScheduleOptions>

            {/* SUBMIT LOADER */}

            {submitting && (
              <View style={styles.submittingBox}>
                <ActivityIndicator
                  size="small"
                  color={PRIMARY_COLOR}
                />

                <Text style={styles.submittingText}>
                  Sending Re-Schedule request...
                </Text>
              </View>
            )}

            {/* CLOSE BUTTON */}

            <TouchableOpacity
              style={styles.closeBtn}
              activeOpacity={0.8}
              disabled={submitting}
              onPress={() => {
                setSlotModalVisible(false);
                setAvailableSlots([]);
              }}
            >
              <Text style={styles.closeBtnText}>
                Cancel
              </Text>
            </TouchableOpacity>

          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

export default TodayClasses;

// =========================================
// STYLES
// =========================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },

  // HEADER

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    ...Platform.select({
      ios: {
        shadowColor: "#0F172A",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
      },
      android: {
        elevation: 2,
      },
    }),
  },

  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },

  headerCenter: {
    flexDirection: "row",
    alignItems: "center",
  },

  logoImg: {
    width: 26,
    height: 26,
    marginRight: 8,
  },

  logoText: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.2,
  },

  placeholderWidth: {
    width: 38,
  },

  // TITLE

  titleContainer: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },

  title: {
    fontSize: 22,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.4,
  },

  subtitle: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 2,
  },

  // LIST

  listContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 40,
    flexGrow: 1,
  },

  loaderContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },

  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: "#64748B",
    fontWeight: "500",
  },

  // EMPTY STATE

  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    marginTop: 60,
    paddingHorizontal: 24,
  },

  emptyIconBox: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },

  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
  },

  emptySubtitle: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    marginTop: 4,
  },

  // CLASS CARD

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    ...Platform.select({
      ios: {
        shadowColor: "#0F172A",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.04,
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
  },

  subject: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
    flex: 1,
    marginRight: 10,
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
    marginVertical: 12,
  },

  detailsGrid: {
    gap: 8,
  },

  detailRow: {
    flexDirection: "row",
    alignItems: "center",
  },

  infoText: {
    fontSize: 13,
    color: "#64748B",
    marginLeft: 8,
  },

  infoValue: {
    color: "#0F172A",
    fontWeight: "600",
  },

  dayText: {
    color: "#64748B",
    fontWeight: "400",
  },

  timeValue: {
    fontSize: 13,
    fontWeight: "700",
    color: PRIMARY_COLOR,
    marginLeft: 8,
  },

  // RE-SCHEDULE BUTTON

  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F8FAFC",
    gap: 8,
  },

  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#DBEAFE",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    flex: 1,
  },

  secondaryText: {
    color: PRIMARY_COLOR,
    fontSize: 13,
    fontWeight: "700",
    marginLeft: 7,
  },

  // MODAL

  modalOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(15, 23, 42, 0.4)",
  },

  modalContent: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: "80%",
    minHeight: "40%",
  },

  modalHandle: {
    width: 40,
    height: 4,
    backgroundColor: "#E2E8F0",
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 16,
  },

  modalHeader: {
    marginBottom: 12,
  },

  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
  },

  modalSubtitle: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 4,
  },

  // MODAL LOADER

  modalLoader: {
    minHeight: 180,
    alignItems: "center",
    justifyContent: "center",
  },

  // AVAILABLE SLOT

  slotCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },

  slotIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: "#EFF6FF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },

  slotTextContainer: {
    flex: 1,
  },

  slotDate: {
    fontSize: 14,
    fontWeight: "800",
    color: "#0F172A",
  },

  slotDay: {
    fontSize: 12,
    fontWeight: "600",
    color: PRIMARY_COLOR,
    marginTop: 3,
  },

  slotText: {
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
    color: PRIMARY_COLOR,
  },

  // EMPTY MODAL

  emptyModalBox: {
    paddingVertical: 30,
    alignItems: "center",
    justifyContent: "center",
  },

  emptyText: {
    fontSize: 13,
    color: "#94A3B8",
    textAlign: "center",
    marginTop: 10,
  },

  // SUBMITTING

  submittingBox: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 10,
  },

  submittingText: {
    marginLeft: 8,
    color: "#64748B",
    fontSize: 12,
    fontWeight: "600",
  },

  // CLOSE BUTTON

  closeBtn: {
    backgroundColor: "#F1F5F9",
    paddingVertical: 14,
    alignItems: "center",
    borderRadius: 14,
    marginTop: 12,
  },

  closeBtnText: {
    color: "#475569",
    fontWeight: "700",
    fontSize: 14,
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
//   Platform,
//   RefreshControl,
//   StatusBar,
// } from "react-native";

// import Icon from "react-native-vector-icons/MaterialIcons";
// import AsyncStorage from "@react-native-async-storage/async-storage";

// import colors from "../utils/colors";
// import { BASE_URL } from "../../config/api";

// const PRIMARY_COLOR = colors.primary || "#2563EB";

// const TodayClasses = ({ navigation }) => {
//   const [classesData, setClassesData] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [refreshing, setRefreshing] = useState(false);

//   // =========================================
//   // RE-SCHEDULE STATES
//   // =========================================

//   const [slotModalVisible, setSlotModalVisible] = useState(false);
//   const [availableSlots, setAvailableSlots] = useState([]);
//   const [selectedRequestId, setSelectedRequestId] = useState(null);

//   const [slotsLoading, setSlotsLoading] = useState(false);
//   const [submitting, setSubmitting] = useState(false);

//   // =========================================
//   // INITIAL FETCH
//   // =========================================

//   useEffect(() => {
//     fetchClasses();
//   }, []);

//   // =========================================
//   // FETCH TODAY'S CLASSES
//   // =========================================

//   const fetchClasses = async () => {
//     try {
//       setLoading(true);

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         Alert.alert("Error", "User not logged in");
//         return;
//       }

//       const response = await fetch(
//         `${BASE_URL}/Student/today-classes`,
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
//       console.log("Fetch Classes Error:", error);

//       Alert.alert("Error", "Something went wrong");
//     } finally {
//       setLoading(false);
//       setRefreshing(false);
//     }
//   };

//   // =========================================
//   // REFRESH CLASSES
//   // =========================================

//   const onRefresh = () => {
//     setRefreshing(true);
//     fetchClasses();
//   };

//   // =========================================
//   // GET AVAILABLE RE-SCHEDULE SLOTS
//   // BACKEND:
//   // GET /Student/available-slots/{requestId}/{requestType}
//   // =========================================

//   const getAvailableSlots = async (requestId) => {
//     try {
//       setSelectedRequestId(requestId);
//       setAvailableSlots([]);
//       setSlotsLoading(true);
//       setSlotModalVisible(true);

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         setSlotModalVisible(false);
//         Alert.alert("Error", "User not logged in");
//         return;
//       }

//       const response = await fetch(
//         `${BASE_URL}/Student/available-slots/${requestId}/Reschedule`,
//         {
//           method: "GET",
//           headers: {
//             Authorization: `Bearer ${token}`,
//             "Content-Type": "application/json",
//           },
//         }
//       );

//       const text = await response.text();

//       console.log("AVAILABLE SLOTS RESPONSE:", text);

//       let data = {};

//       try {
//         data = text ? JSON.parse(text) : {};
//       } catch (error) {
//         console.log("Available Slots JSON Error:", error);
//       }

//       if (!response.ok) {
//         setSlotModalVisible(false);

//         Alert.alert(
//           "Error",
//           data.message || "Failed to fetch available slots"
//         );

//         return;
//       }

//       // BACKEND RESPONSE:
//       // {
//       //   requestId: 123,
//       //   requestType: "Reschedule",
//       //   originalClassDate: "...",
//       //   originalDay: "Monday",
//       //   totalAvailableSlots: 4,
//       //   availableSlots: [
//       //     {
//       //       day: "Monday",
//       //       time: "12:00 PM - 1:00 PM",
//       //       classDate: "2026-12-07T00:00:00"
//       //     }
//       //   ]
//       // }

//       const slots = Array.isArray(data.availableSlots)
//         ? data.availableSlots
//         : [];

//       console.log("AVAILABLE SLOT LIST:", slots);

//       setAvailableSlots(slots);

//       if (slots.length === 0) {
//         Alert.alert(
//           "No Available Slots",
//           "No available dates were found for Re-Schedule."
//         );
//       }
//     } catch (error) {
//       console.log("Get Available Slots Error:", error);

//       setSlotModalVisible(false);

//       Alert.alert(
//         "Error",
//         error.message || "Something went wrong"
//       );
//     } finally {
//       setSlotsLoading(false);
//     }
//   };

//   // =========================================
//   // FORMAT DATE FOR DISPLAY
//   // =========================================

//   const formatDate = (dateValue) => {
//     if (!dateValue) {
//       return "Date not available";
//     }

//     // Handle ISO date returned by backend
//     const date = new Date(dateValue);

//     if (isNaN(date.getTime())) {
//       return String(dateValue).split("T")[0];
//     }

//     const day = String(date.getDate()).padStart(2, "0");
//     const month = String(date.getMonth() + 1).padStart(2, "0");
//     const year = date.getFullYear();

//     return `${day}-${month}-${year}`;
//   };

//   // =========================================
//   // CREATE RE-SCHEDULE REQUEST
//   // BACKEND:
//   // POST /Student/create-reschedule
//   // =========================================

//   const selectSlot = async (slot) => {
//     try {
//       if (submitting) {
//         return;
//       }

//       if (!slot.classDate || !slot.day || !slot.time) {
//         Alert.alert(
//           "Invalid Slot",
//           "The selected slot does not contain a valid date, day or time."
//         );

//         return;
//       }

//       setSubmitting(true);

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         Alert.alert("Error", "User not logged in");
//         return;
//       }

//       // IMPORTANT:
//       // Use the exact classDate returned by backend.
//       // Do not create a new date on frontend.

//       const body = {
//         parentRequestId: selectedRequestId,
//         newClassDate: slot.classDate,
//         day: slot.day,
//         time: slot.time,
//       };

//       console.log(
//         "RESCHEDULE REQUEST BODY:",
//         JSON.stringify(body)
//       );

//       const response = await fetch(
//         `${BASE_URL}/Student/create-reschedule`,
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

//       console.log("RESCHEDULE RESPONSE:", text);

//       let data = {};

//       try {
//         data = text ? JSON.parse(text) : {};
//       } catch {
//         data = {};
//       }

//       if (response.ok) {
//         setSlotModalVisible(false);
//         setAvailableSlots([]);
//         setSelectedRequestId(null);

//         Alert.alert(
//           "Success",
//           data.message ||
//             "Re-Schedule request sent successfully.",
//           [
//             {
//               text: "OK",
//               onPress: () => {
//                 fetchClasses();
//               },
//             },
//           ]
//         );
//       } else {
//         Alert.alert(
//           "Re-Schedule Failed",
//           data.message ||
//             (typeof data === "string"
//               ? data
//               : "Unable to create Re-Schedule request.")
//         );
//       }
//     } catch (error) {
//       console.log("Create Re-Schedule Error:", error);

//       Alert.alert(
//         "Error",
//         error.message || "Something went wrong"
//       );
//     } finally {
//       setSubmitting(false);
//     }
//   };

//   // =========================================
//   // STATUS BADGE STYLING
//   // =========================================

//   const getStatusBadgeStyle = (status) => {
//     switch (status?.toLowerCase()) {
//       case "accepted":
//         return {
//           bg: "#DCFCE7",
//           text: "#15803D",
//           border: "#BBF7D0",
//         };

//       case "pending":
//         return {
//           bg: "#FEF9C3",
//           text: "#A16207",
//           border: "#FEF08A",
//         };

//       case "rejected":
//         return {
//           bg: "#FEE2E2",
//           text: "#B91C1C",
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
//   // =========================================

//   const renderSlot = ({ item }) => (
//     <TouchableOpacity
//       style={styles.slotCard}
//       activeOpacity={0.7}
//       disabled={submitting}
//       onPress={() => {
//         Alert.alert(
//           "Confirm Re-Schedule",
//           `Do you want to request this new class schedule?\n\nDate: ${formatDate(
//             item.classDate
//           )}\nDay: ${item.day}\nTime: ${item.time}`,
//           [
//             {
//               text: "Cancel",
//               style: "cancel",
//             },
//             {
//               text: "Confirm",
//               onPress: () => selectSlot(item),
//             },
//           ]
//         );
//       }}
//     >
//       <View style={styles.slotIconBox}>
//         <Icon
//           name="event-available"
//           size={22}
//           color={PRIMARY_COLOR}
//         />
//       </View>

//       <View style={styles.slotTextContainer}>
//         <Text style={styles.slotDate}>
//           {formatDate(item.classDate)}
//         </Text>

//         <Text style={styles.slotDay}>
//           {item.day}
//         </Text>

//         <Text style={styles.slotText}>
//           {item.time}
//         </Text>
//       </View>

//       <View style={styles.slotSelectBtn}>
//         <Text style={styles.slotSelectText}>
//           Select
//         </Text>

//         <Icon
//           name="chevron-right"
//           size={20}
//           color={PRIMARY_COLOR}
//         />
//       </View>
//     </TouchableOpacity>
//   );

//   // =========================================
//   // CLASS CARD
//   // =========================================

//   const renderItem = ({ item }) => {
//     const statusStyle = getStatusBadgeStyle(item.status);

//     return (
//       <View style={styles.card}>

//         {/* COURSE TITLE & STATUS */}

//         <View style={styles.cardHeader}>
//           <Text style={styles.subject} numberOfLines={1}>
//             {item.course_name || "Course"}
//           </Text>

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
//               {item.status || "Normal"}
//             </Text>
//           </View>
//         </View>

//         <View style={styles.divider} />

//         {/* CLASS DETAILS */}

//         <View style={styles.detailsGrid}>

//           <View style={styles.detailRow}>
//             <Icon
//               name="person-outline"
//               size={16}
//               color="#64748B"
//             />

//             <Text style={styles.infoText}>
//               Tutor:{" "}
//               <Text style={styles.infoValue}>
//                 {item.tutor_name || "N/A"}
//               </Text>
//             </Text>
//           </View>

//           <View style={styles.detailRow}>
//             <Icon
//               name="event"
//               size={16}
//               color="#64748B"
//             />

//             <Text style={styles.infoText}>
//               {item.class_date || "N/A"}{" "}
//               <Text style={styles.dayText}>
//                 ({item.day || "N/A"})
//               </Text>
//             </Text>
//           </View>

//           <View style={styles.detailRow}>
//             <Icon
//               name="schedule"
//               size={16}
//               color={PRIMARY_COLOR}
//             />

//             <Text style={styles.timeValue}>
//               {item.time || "Time not set"}
//             </Text>
//           </View>

//           <View style={styles.detailRow}>
//             <Icon
//               name="category"
//               size={16}
//               color="#64748B"
//             />

//             <Text style={styles.infoText}>
//               Type:{" "}
//               <Text style={styles.infoValue}>
//                 {item.request_type || "Normal"}
//               </Text>
//             </Text>
//           </View>
//         </View>

//         {/* ONLY RE-SCHEDULE BUTTON */}

//         {item.status?.toLowerCase() === "accepted" && (
//           <View style={styles.actionRow}>
//             <TouchableOpacity
//               style={styles.secondaryBtn}
//               activeOpacity={0.7}
//               onPress={() =>
//                 getAvailableSlots(item.request_id)
//               }
//             >
//               <Icon
//                 name="event-repeat"
//                 size={17}
//                 color={PRIMARY_COLOR}
//               />

//               <Text style={styles.secondaryText}>
//                 Re-Schedule
//               </Text>
//             </TouchableOpacity>
//           </View>
//         )}
//       </View>
//     );
//   };

//   // =========================================
//   // MAIN UI
//   // =========================================

//   return (
//     <SafeAreaView style={styles.container}>
//       <StatusBar
//         barStyle="dark-content"
//         backgroundColor="#FFFFFF"
//       />

//       {/* HEADER */}

//       <View style={styles.header}>
//         <TouchableOpacity
//           style={styles.iconBtn}
//           activeOpacity={0.7}
//           onPress={() => navigation.goBack()}
//           hitSlop={{
//             top: 10,
//             bottom: 10,
//             left: 10,
//             right: 10,
//           }}
//         >
//           <Icon
//             name="arrow-back-ios-new"
//             size={18}
//             color="#0F172A"
//           />
//         </TouchableOpacity>

//         <View style={styles.headerCenter}>
//           <Image
//             source={require("../../../assets/images/logo.png")}
//             style={styles.logoImg}
//             resizeMode="contain"
//           />

//           <Text style={styles.logoText}>
//             House of Tutor
//           </Text>
//         </View>

//         <View style={styles.placeholderWidth} />
//       </View>

//       {/* TITLE */}

//       <View style={styles.titleContainer}>
//         <Text style={styles.title}>
//           Today's Classes
//         </Text>

//         <Text style={styles.subtitle}>
//           Manage and schedule your active tuition sessions
//         </Text>
//       </View>

//       {/* CLASS LIST */}

//       {loading && !refreshing ? (
//         <View style={styles.loaderContainer}>
//           <ActivityIndicator
//             size="large"
//             color={PRIMARY_COLOR}
//           />

//           <Text style={styles.loadingText}>
//             Loading schedule...
//           </Text>
//         </View>
//       ) : (
//         <FlatList
//           data={classesData}
//           keyExtractor={(item, index) =>
//             item.request_id?.toString() || index.toString()
//           }
//           renderItem={renderItem}
//           showsVerticalScrollIndicator={false}
//           contentContainerStyle={styles.listContent}
//           refreshControl={
//             <RefreshControl
//               refreshing={refreshing}
//               onRefresh={onRefresh}
//               colors={[PRIMARY_COLOR]}
//             />
//           }
//           ListEmptyComponent={
//             <View style={styles.emptyContainer}>
//               <View style={styles.emptyIconBox}>
//                 <Icon
//                   name="event-available"
//                   size={40}
//                   color="#94A3B8"
//                 />
//               </View>

//               <Text style={styles.emptyTitle}>
//                 No Classes Scheduled
//               </Text>

//               <Text style={styles.emptySubtitle}>
//                 You have no active class requests for today.
//               </Text>
//             </View>
//           }
//         />
//       )}

//       {/* =========================================
//           RE-SCHEDULE SLOT MODAL
//       ========================================= */}

//       <Modal
//         visible={slotModalVisible}
//         transparent
//         animationType="slide"
//         onRequestClose={() => {
//           if (!submitting) {
//             setSlotModalVisible(false);
//           }
//         }}
//       >
//         <View style={styles.modalOverlay}>
//           <View style={styles.modalContent}>

//             <View style={styles.modalHandle} />

//             {/* MODAL HEADER */}

//             <View style={styles.modalHeader}>
//               <Text style={styles.modalTitle}>
//                 Re-Schedule Class
//               </Text>

//               <Text style={styles.modalSubtitle}>
//                 Select an available date and time provided by your tutor.
//               </Text>
//             </View>

//             {/* SLOT LOADER */}

//             {slotsLoading ? (
//               <View style={styles.modalLoader}>
//                 <ActivityIndicator
//                   size="large"
//                   color={PRIMARY_COLOR}
//                 />

//                 <Text style={styles.loadingText}>
//                   Finding available dates...
//                 </Text>
//               </View>
//             ) : (
//               <FlatList
//                 data={availableSlots}
//                 keyExtractor={(item, index) =>
//                   `${item.classDate}-${item.time}-${index}`
//                 }
//                 renderItem={renderSlot}
//                 showsVerticalScrollIndicator={false}
//                 contentContainerStyle={{
//                   paddingVertical: 8,
//                   flexGrow: 1,
//                 }}
//                 ListEmptyComponent={
//                   <View style={styles.emptyModalBox}>
//                     <Icon
//                       name="event-busy"
//                       size={38}
//                       color="#94A3B8"
//                     />

//                     <Text style={styles.emptyText}>
//                       No available dates found for Re-Schedule.
//                     </Text>
//                   </View>
//                 }
//               />
//             )}

//             {/* SUBMIT LOADER */}

//             {submitting && (
//               <View style={styles.submittingBox}>
//                 <ActivityIndicator
//                   size="small"
//                   color={PRIMARY_COLOR}
//                 />

//                 <Text style={styles.submittingText}>
//                   Sending Re-Schedule request...
//                 </Text>
//               </View>
//             )}

//             {/* CLOSE BUTTON */}

//             <TouchableOpacity
//               style={styles.closeBtn}
//               activeOpacity={0.8}
//               disabled={submitting}
//               onPress={() => {
//                 setSlotModalVisible(false);
//                 setAvailableSlots([]);
//               }}
//             >
//               <Text style={styles.closeBtnText}>
//                 Cancel
//               </Text>
//             </TouchableOpacity>

//           </View>
//         </View>
//       </Modal>
//     </SafeAreaView>
//   );
// };

// export default TodayClasses;

// // =========================================
// // STYLES
// // =========================================

// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     backgroundColor: "#F8FAFC",
//   },

//   // HEADER

//   header: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     backgroundColor: "#FFFFFF",
//     paddingHorizontal: 16,
//     paddingVertical: 12,
//     borderBottomWidth: 1,
//     borderBottomColor: "#F1F5F9",
//     ...Platform.select({
//       ios: {
//         shadowColor: "#0F172A",
//         shadowOffset: { width: 0, height: 2 },
//         shadowOpacity: 0.04,
//         shadowRadius: 8,
//       },
//       android: {
//         elevation: 2,
//       },
//     }),
//   },

//   iconBtn: {
//     width: 38,
//     height: 38,
//     borderRadius: 12,
//     backgroundColor: "#F1F5F9",
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   headerCenter: {
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   logoImg: {
//     width: 26,
//     height: 26,
//     marginRight: 8,
//   },

//   logoText: {
//     fontSize: 16,
//     fontWeight: "800",
//     color: "#0F172A",
//     letterSpacing: -0.2,
//   },

//   placeholderWidth: {
//     width: 38,
//   },

//   // TITLE

//   titleContainer: {
//     paddingHorizontal: 16,
//     paddingTop: 16,
//     paddingBottom: 8,
//   },

//   title: {
//     fontSize: 22,
//     fontWeight: "800",
//     color: "#0F172A",
//     letterSpacing: -0.4,
//   },

//   subtitle: {
//     fontSize: 13,
//     color: "#64748B",
//     marginTop: 2,
//   },

//   // LIST

//   listContent: {
//     paddingHorizontal: 16,
//     paddingTop: 8,
//     paddingBottom: 40,
//     flexGrow: 1,
//   },

//   loaderContainer: {
//     flex: 1,
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   loadingText: {
//     marginTop: 12,
//     fontSize: 14,
//     color: "#64748B",
//     fontWeight: "500",
//   },

//   // EMPTY STATE

//   emptyContainer: {
//     alignItems: "center",
//     justifyContent: "center",
//     marginTop: 60,
//     paddingHorizontal: 24,
//   },

//   emptyIconBox: {
//     width: 70,
//     height: 70,
//     borderRadius: 35,
//     backgroundColor: "#F1F5F9",
//     alignItems: "center",
//     justifyContent: "center",
//     marginBottom: 16,
//   },

//   emptyTitle: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: "#0F172A",
//   },

//   emptySubtitle: {
//     fontSize: 13,
//     color: "#64748B",
//     textAlign: "center",
//     marginTop: 4,
//   },

//   // CLASS CARD

//   card: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 18,
//     padding: 16,
//     marginBottom: 14,
//     borderWidth: 1,
//     borderColor: "#F1F5F9",
//     ...Platform.select({
//       ios: {
//         shadowColor: "#0F172A",
//         shadowOffset: { width: 0, height: 4 },
//         shadowOpacity: 0.04,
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
//   },

//   subject: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: "#0F172A",
//     flex: 1,
//     marginRight: 10,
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
//     marginVertical: 12,
//   },

//   detailsGrid: {
//     gap: 8,
//   },

//   detailRow: {
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   infoText: {
//     fontSize: 13,
//     color: "#64748B",
//     marginLeft: 8,
//   },

//   infoValue: {
//     color: "#0F172A",
//     fontWeight: "600",
//   },

//   dayText: {
//     color: "#64748B",
//     fontWeight: "400",
//   },

//   timeValue: {
//     fontSize: 13,
//     fontWeight: "700",
//     color: PRIMARY_COLOR,
//     marginLeft: 8,
//   },

//   // RE-SCHEDULE BUTTON

//   actionRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginTop: 14,
//     paddingTop: 12,
//     borderTopWidth: 1,
//     borderTopColor: "#F8FAFC",
//     gap: 8,
//   },

//   secondaryBtn: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     backgroundColor: "#EFF6FF",
//     borderWidth: 1,
//     borderColor: "#DBEAFE",
//     paddingVertical: 10,
//     paddingHorizontal: 16,
//     borderRadius: 12,
//     flex: 1,
//   },

//   secondaryText: {
//     color: PRIMARY_COLOR,
//     fontSize: 13,
//     fontWeight: "700",
//     marginLeft: 7,
//   },

//   // MODAL

//   modalOverlay: {
//     flex: 1,
//     justifyContent: "flex-end",
//     backgroundColor: "rgba(15, 23, 42, 0.4)",
//   },

//   modalContent: {
//     backgroundColor: "#FFFFFF",
//     borderTopLeftRadius: 24,
//     borderTopRightRadius: 24,
//     padding: 20,
//     maxHeight: "80%",
//     minHeight: "40%",
//   },

//   modalHandle: {
//     width: 40,
//     height: 4,
//     backgroundColor: "#E2E8F0",
//     borderRadius: 2,
//     alignSelf: "center",
//     marginBottom: 16,
//   },

//   modalHeader: {
//     marginBottom: 12,
//   },

//   modalTitle: {
//     fontSize: 18,
//     fontWeight: "800",
//     color: "#0F172A",
//   },

//   modalSubtitle: {
//     fontSize: 13,
//     color: "#64748B",
//     marginTop: 4,
//   },

//   // MODAL LOADER

//   modalLoader: {
//     minHeight: 180,
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   // AVAILABLE SLOT

//   slotCard: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#F8FAFC",
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     borderRadius: 14,
//     padding: 12,
//     marginBottom: 10,
//   },

//   slotIconBox: {
//     width: 42,
//     height: 42,
//     borderRadius: 12,
//     backgroundColor: "#EFF6FF",
//     justifyContent: "center",
//     alignItems: "center",
//     marginRight: 12,
//   },

//   slotTextContainer: {
//     flex: 1,
//   },

//   slotDate: {
//     fontSize: 14,
//     fontWeight: "800",
//     color: "#0F172A",
//   },

//   slotDay: {
//     fontSize: 12,
//     fontWeight: "600",
//     color: PRIMARY_COLOR,
//     marginTop: 3,
//   },

//   slotText: {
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
//     color: PRIMARY_COLOR,
//   },

//   // EMPTY MODAL

//   emptyModalBox: {
//     paddingVertical: 30,
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   emptyText: {
//     fontSize: 13,
//     color: "#94A3B8",
//     textAlign: "center",
//     marginTop: 10,
//   },

//   // SUBMITTING

//   submittingBox: {
//     flexDirection: "row",
//     justifyContent: "center",
//     alignItems: "center",
//     paddingVertical: 10,
//   },

//   submittingText: {
//     marginLeft: 8,
//     color: "#64748B",
//     fontSize: 12,
//     fontWeight: "600",
//   },

//   // CLOSE BUTTON

//   closeBtn: {
//     backgroundColor: "#F1F5F9",
//     paddingVertical: 14,
//     alignItems: "center",
//     borderRadius: 14,
//     marginTop: 12,
//   },

//   closeBtnText: {
//     color: "#475569",
//     fontWeight: "700",
//     fontSize: 14,
//   },
// });

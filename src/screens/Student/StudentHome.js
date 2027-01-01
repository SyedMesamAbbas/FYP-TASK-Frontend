import React, { useEffect, useCallback, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
  StatusBar,
  Platform,
  ActivityIndicator,
} from "react-native";

import Icon from "react-native-vector-icons/MaterialIcons";
import DateTimePicker from "@react-native-community/datetimepicker";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { useFocusEffect } from "@react-navigation/native";

import colors from "../utils/colors";
import { appNow } from "../../services/appClock";
import {BASE_URL, apiFetch} from "../../config/api";
import {readApiJson, apiErrorMessage} from "../utils/apiResponse";
import NotificationBell from "../../components/NotificationBell";
import ChatBadgeButton from "../../components/ChatBadgeButton";
import StudyPlanCard from "../../components/StudyPlanCard";
import { StudentLessonCard } from "../../components/LessonCards";
import GoalsCard from "../../components/GoalsCard";
import { TopicHelpCard } from "../../components/TopicStudyBooking";
import { StudentRestrictionCards } from "../../components/CourseRestrictionCards";

const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const timeSlots = [
  "8:00-9:00 am",
  "9:00-10:00 am",
  "10:00-11:00 am",
  "11:00-12:00 pm",
  "12:00-1:00 pm",
  "1:00-2:00 pm",
  "2:00-3:00 pm",
  "3:00-4:00 pm",
  "4:00-5:00 pm",
  "5:00-6:00 pm",
  "6:00-7:00 pm",
  "7:00-8:00 pm",
  "8:00-9:00 pm",
  "9:00-10:00 pm",
];

const PRIMARY_COLOR = colors.primary || "#1E8E7E";

const STATUS_COLORS = {
  green: "#16A34A",
  red: "#EF4444",
  yellow: "#EAB308",
  grey: "#E2E8F0",
};

const StudentHome = ({ navigation }) => {
  // =========================================
  // STATES
  // =========================================

  const [schedule, setSchedule] = useState({});
  const [slotStatuses, setSlotStatuses] = useState({});
  const [slotDetails, setSlotDetails] = useState({});

  const [teachMode, setTeachMode] = useState("full");

  const [startDate, setStartDate] = useState(null);
  const [endDate, setEndDate] = useState(null);

  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);

  const [notificationCount, setNotificationCount] = useState(0);
  const [loadingSchedule, setLoadingSchedule] = useState(false);
  const [saving, setSaving] = useState(false);

  // =========================================
  // NORMALIZE DAY
  // =========================================

  const normalizeDay = (day) => {
    if (!day) return "";

    const value = String(day).trim().toLowerCase();

    if (value.startsWith("mon")) return "Mon";
    if (value.startsWith("tue")) return "Tue";
    if (value.startsWith("wed")) return "Wed";
    if (value.startsWith("thu")) return "Thu";
    if (value.startsWith("fri")) return "Fri";
    if (value.startsWith("sat")) return "Sat";
    if (value.startsWith("sun")) return "Sun";

    return day;
  };

  // =========================================
  // NORMALIZE TIME
  // =========================================

  const normalizeTime = (raw) => {
    if (!raw) return "";

    let value = String(raw).trim().toLowerCase();

    // Remove day prefix if present:
    // Fri, 10:00-11:00 am
    if (value.includes(", ")) {
      value = value.substring(value.indexOf(", ") + 2);
    }

    return value
      .replace(/–/g, "-")
      .replace(/—/g, "-")
      .replace(/\s+/g, "");
  };

  // =========================================
  // GET SLOT KEY
  // =========================================

  const getSlotKey = (day, time) => {
    return `${normalizeDay(day)}-${normalizeTime(time)}`;
  };

  // =========================================
  // GET SLOT STATUS
  // =========================================

  const getSlotStatus = (day, time) => {
    const key = getSlotKey(day, time);

    return slotStatuses[key] || "grey";
  };

  // =========================================
  // LOAD SCHEDULE WHEN SCREEN OPENS
  // =========================================

  useFocusEffect(
    useCallback(() => {
      fetchSchedule();
      fetchNotificationCount();
    }, [])
  );

  // =========================================
  // FETCH STUDENT SCHEDULE
  // =========================================

  const fetchSchedule = async () => {
    try {
      setLoadingSchedule(true);

      const token = await AsyncStorage.getItem("token");

      if (!token) return;

      const response = await apiFetch(
        `${BASE_URL}/Student/get-student-schedules`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        }
      );

      const data = await readApiJson(response, "Student schedule endpoint");

      console.log("FETCHED STUDENT SCHEDULE:", data);

      if (!response.ok) {
        throw new Error(apiErrorMessage(data, `Schedule request failed (HTTP ${response.status}).`));
      }
      if (!Array.isArray(data)) {
        throw new Error(`Student schedule endpoint returned an unexpected JSON shape (HTTP ${response.status}); expected an array.`);
      }

      const loadedSchedule = {};
      const loadedStatuses = {};
      const loadedDetails = {};

      data.forEach((item) => {
        const key = getSlotKey(item.day, item.time);

        // Slot exists in student's saved schedule
        loadedSchedule[key] = true;

        // Backend returns green, red or yellow
        let status = String(item.slot_status || "green").toLowerCase();

        // Fallback if backend returns request_type
        if (
          item.request_type === "Reschedule" ||
          item.request_type === "Preschedule"
        ) {
          status = "yellow";
        } else if (
          item.request_type &&
          item.request_type !== "Normal"
        ) {
          status = status === "green" ? "red" : status;
        }

        if (!["green", "red", "yellow"].includes(status)) {
          status = "green";
        }

        loadedStatuses[key] = status;

        loadedDetails[key] = {
          requestId: item.request_id,
          requestType: item.request_type,
          scheduleId: item.id,
        };
      });

      setSchedule(loadedSchedule);
      setSlotStatuses(loadedStatuses);
      setSlotDetails(loadedDetails);

      const hasSpecificTime = data.some(
        (item) =>
          item.type &&
          item.type.toLowerCase() === "specific time"
      );

      if (hasSpecificTime) {
        setTeachMode("specific");

        const firstSpecific = data.find(
          (item) =>
            item.type &&
            item.type.toLowerCase() === "specific time"
        );

        if (firstSpecific?.startDate) {
          setStartDate(new Date(firstSpecific.startDate));
        }

        if (firstSpecific?.endDate) {
          setEndDate(new Date(firstSpecific.endDate));
        }
      } else {
        setTeachMode("full");
      }
    } catch (error) {
      console.log("FETCH SCHEDULE ERROR:", error);
    } finally {
      setLoadingSchedule(false);
    }
  };

  // =========================================
  // FETCH NOTIFICATION COUNT
  // =========================================

  const fetchNotificationCount = async () => {
    try {
      const token = await AsyncStorage.getItem("token");

      if (!token) return;

      const response = await apiFetch(
        `${BASE_URL}/Student/notification-badge-count`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await readApiJson(response, "Notification count endpoint");

      console.log("Notification Count:", data);

      if (!response.ok) {
        throw new Error(apiErrorMessage(data, `Notification count failed (HTTP ${response.status}).`));
      }
      setNotificationCount(Number(data?.count) || 0);
    } catch (error) {
      console.log("Notification Count Error:", error);
    }
  };

  // =========================================
  // CHECK IF SLOT IS BOOKED
  // =========================================

  const isBookedSlot = (day, time) => {
    const status = getSlotStatus(day, time);

    return status === "red" || status === "yellow";
  };

  // =========================================
  // TOGGLE SINGLE SLOT
  // =========================================

  const toggleSlot = (day, time) => {
    if (isBookedSlot(day, time)) {
      const status = getSlotStatus(day, time);

      Alert.alert(
        "Slot Booked",
        status === "yellow"
          ? "This slot has a Re-Schedule or Pre-Schedule class and cannot be changed."
          : "This slot already has a booked class and cannot be changed."
      );

      return;
    }

    const key = getSlotKey(day, time);

    setSchedule((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  // =========================================
  // TOGGLE ALL SLOTS FOR A DAY
  // =========================================

  const toggleDay = (day) => {
    const editableTimes = timeSlots.filter(
      (time) => !isBookedSlot(day, time)
    );

    if (editableTimes.length === 0) return;

    setSchedule((prev) => {
      const allSelected = editableTimes.every((time) => {
        const key = getSlotKey(day, time);
        return prev[key] === true;
      });

      const updatedSchedule = { ...prev };

      editableTimes.forEach((time) => {
        const key = getSlotKey(day, time);

        updatedSchedule[key] = !allSelected;
      });

      return updatedSchedule;
    });
  };

  // =========================================
  // TOGGLE ALL DAYS FOR A TIME
  // =========================================

  const toggleTime = (time) => {
    const editableDays = days.filter(
      (day) => !isBookedSlot(day, time)
    );

    if (editableDays.length === 0) return;

    setSchedule((prev) => {
      const allSelected = editableDays.every((day) => {
        const key = getSlotKey(day, time);
        return prev[key] === true;
      });

      const updatedSchedule = { ...prev };

      editableDays.forEach((day) => {
        const key = getSlotKey(day, time);

        updatedSchedule[key] = !allSelected;
      });

      return updatedSchedule;
    });
  };

  // =========================================
  // GET SELECTED SLOTS
  // =========================================

  const getSelectedSlots = () => {
    const selected = [];

    Object.keys(schedule).forEach((key) => {
      if (schedule[key]) {
        // Do not send booked slots as editable availability
        if (
          slotStatuses[key] === "red" ||
          slotStatuses[key] === "yellow"
        ) {
          return;
        }

        const separatorIndex = key.indexOf("-");

        const day = key.substring(0, separatorIndex);
        const normalizedTime = key.substring(separatorIndex + 1);

        // Use original grid time value for API payload
        const originalTime = timeSlots.find(
          (time) => normalizeTime(time) === normalizedTime
        );

        if (originalTime) {
          selected.push({
            day,
            time: originalTime,
          });
        }
      }
    });

    return selected;
  };

  // =========================================
  // FORMAT DATE AS "yyyy-MM-dd" (LOCAL)
  // Backend DateOnly fields expect this format.
  // =========================================

  const formatDateOnly = (date) => {
    if (!date) return null;

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  // =========================================
  // SAVE SCHEDULE
  // =========================================

  const handleSave = async () => {
    try {
      if (saving) return;

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert("Error", "User not logged in");
        return;
      }

      const selectedSlots = getSelectedSlots();

      if (selectedSlots.length === 0) {
        Alert.alert("Error", "Please select schedule slots");
        return;
      }

      if (teachMode === "specific") {
        if (!startDate || !endDate) {
          Alert.alert(
            "Error",
            "Please select start and end date"
          );
          return;
        }

        if (endDate < startDate) {
          Alert.alert(
            "Error",
            "End date cannot be earlier than start date"
          );
          return;
        }
      }

      const payload = {
        availabilityType:
          teachMode === "specific" ? "specific" : "full",

        // Backend expects DateOnly ("yyyy-MM-dd").
        // Use LOCAL date parts — toISOString() converts to
        // UTC and can shift the date one day back.
        startDate:
          teachMode === "specific"
            ? formatDateOnly(startDate)
            : null,

        endDate:
          teachMode === "specific"
            ? formatDateOnly(endDate)
            : null,

        slots: selectedSlots,
      };

      console.log("SAVE PAYLOAD:", JSON.stringify(payload));

      setSaving(true);

      const response = await apiFetch(
        `${BASE_URL}/Student/save-student-schedule`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        }
      );

      const text = await response.text();

      console.log("SAVE RESPONSE:", text);

      let data = {};

      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = { message: text };
      }

      if (response.ok) {
        Alert.alert(
          "Success",
          data.message || "Schedule saved successfully."
        );

        await fetchSchedule();
      } else {
        Alert.alert(
          "Error",
          data.message || "Failed to save schedule."
        );
      }
    } catch (error) {
      console.log("SAVE ERROR:", error);
      Alert.alert("Error", error.message);
    } finally {
      setSaving(false);
    }
  };

  // =========================================
  // CLEAR EDITABLE SLOTS
  // =========================================

  const clearAll = () => {
    setSchedule((prev) => {
      const updated = { ...prev };

      Object.keys(updated).forEach((key) => {
        if (
          slotStatuses[key] !== "red" &&
          slotStatuses[key] !== "yellow"
        ) {
          updated[key] = false;
        }
      });

      return updated;
    });
  };

  // =========================================
  // SELECTED SLOT COUNT
  // =========================================

  const selectedCount = Object.keys(schedule).filter((key) => {
    return (
      schedule[key] === true &&
      slotStatuses[key] !== "red" &&
      slotStatuses[key] !== "yellow"
    );
  }).length;

  // =========================================
  // RENDER SLOT CELL
  // =========================================

  const renderCell = (day, time) => {
    const key = getSlotKey(day, time);

    const selected = schedule[key] === true;
    const status = getSlotStatus(day, time);

    let backgroundColor = STATUS_COLORS.grey;
    let iconName = null;
    let iconColor = "#FFFFFF";

    if (status === "green" && selected) {
      backgroundColor = STATUS_COLORS.green;
      iconName = "check";
    } else if (status === "red") {
      backgroundColor = STATUS_COLORS.red;
      iconName = "lock";
    } else if (status === "yellow") {
      backgroundColor = STATUS_COLORS.yellow;
      iconName = "event-repeat";
    } else if (selected) {
      backgroundColor = STATUS_COLORS.green;
      iconName = "check";
    }

    return (
      <TouchableOpacity
        key={key}
        activeOpacity={0.75}
        style={[
          styles.cell,
          { backgroundColor },
        ]}
        onPress={() => toggleSlot(day, time)}
      >
        {iconName ? (
          <Icon
            name={iconName}
            size={13}
            color={iconColor}
          />
        ) : (
          <View style={styles.cellDot} />
        )}
      </TouchableOpacity>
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
          style={styles.iconButton}
          onPress={() => navigation.navigate("StudentDrawer")}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Icon name="menu" size={24} color="#1E293B" />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Image
            source={require("../../../assets/images/logo.png")}
            style={styles.logoImage}
          />

          {/* <Text style={styles.logoText}>
            House of Tutor
          </Text> */}
        </View>

        <View style={styles.rightIconsContainer}>
          <TouchableOpacity
            style={styles.iconButton}
            onPress={() => navigation.navigate("StudentAddFriend")}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Icon name="person-add" size={24} color="#1E293B" />
          </TouchableOpacity>
        <View style={styles.notificationContainer}>
             <TouchableOpacity
              style={styles.iconButton}
              onPress={() => navigation.navigate("Notification")}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Icon
                name="event-note"
                size={24}
                color="#1E293B"
              />
            </TouchableOpacity>

            {notificationCount > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>
                  {notificationCount > 99
                    ? "99+"
                    : notificationCount}
                </Text>
              </View>
            )}
          </View>
          <ChatBadgeButton navigation={navigation} />
          <NotificationBell navigation={navigation} />
        </View>
      </View>

      {/* MAIN CONTENT */}
      <ScrollView
        style={styles.scrollContainer}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <StudentRestrictionCards navigation={navigation} />
        <StudyPlanCard navigation={navigation} />
        <StudentLessonCard navigation={navigation} />
        <GoalsCard navigation={navigation} />
        <TopicHelpCard navigation={navigation} />

        {/* TITLE */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.welcomeTitle}>
              Manage Availability
            </Text>

            <Text style={styles.welcomeSubtitle}>
              Select the time slots you are available for learning
            </Text>
          </View>

          {selectedCount > 0 && (
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>
                {selectedCount} Selected
              </Text>
            </View>
          )}
        </View>

        {/* DATE PICKERS */}
        {teachMode === "specific" && (
          <View style={styles.dateSectionCard}>
            <Text style={styles.cardLabel}>
              SELECT DATE RANGE
            </Text>

            <View style={styles.dateRow}>
              <TouchableOpacity
                style={styles.dateBox}
                activeOpacity={0.7}
                onPress={() => setShowStartPicker(true)}
              >
                <Icon name="event" size={20} color="#64748B" />

                <View style={styles.dateTextContainer}>
                  <Text style={styles.dateLabel}>
                    Start Date
                  </Text>

                  <Text style={styles.dateValueText}>
                    {startDate
                      ? startDate.toDateString()
                      : "Select Date"}
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.dateBox}
                activeOpacity={0.7}
                onPress={() => setShowEndPicker(true)}
              >
                <Icon
                  name="event-available"
                  size={20}
                  color="#64748B"
                />

                <View style={styles.dateTextContainer}>
                  <Text style={styles.dateLabel}>
                    End Date
                  </Text>

                  <Text style={styles.dateValueText}>
                    {endDate
                      ? endDate.toDateString()
                      : "Select Date"}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            {showStartPicker && (
              <DateTimePicker
                value={startDate || appNow()}
                mode="date"
                display="calendar"
                onValueChange={(event, date) => {
                  setShowStartPicker(false);
                  if (date) setStartDate(date);
                }}
                onDismiss={() => setShowStartPicker(false)}
              />
            )}

            {showEndPicker && (
              <DateTimePicker
                value={endDate || appNow()}
                mode="date"
                display="calendar"
                minimumDate={startDate || undefined}
                onValueChange={(event, date) => {
                  setShowEndPicker(false);
                  if (date) setEndDate(date);
                }}
                onDismiss={() => setShowEndPicker(false)}
              />
            )}
          </View>
        )}

        {/* LEGEND */}
        <View style={styles.legendCard}>
          <Text style={styles.cardLabel}>
            SLOT STATUS
          </Text>

          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View
                style={[
                  styles.legendColor,
                  { backgroundColor: STATUS_COLORS.green },
                ]}
              />
              <Text style={styles.legendText}>
                Available
              </Text>
            </View>

            <View style={styles.legendItem}>
              <View
                style={[
                  styles.legendColor,
                  { backgroundColor: STATUS_COLORS.red },
                ]}
              />
              <Text style={styles.legendText}>
                Booked
              </Text>
            </View>

            <View style={styles.legendItem}>
              <View
                style={[
                  styles.legendColor,
                  { backgroundColor: STATUS_COLORS.yellow },
                ]}
              />
              <Text style={styles.legendText}>
                Re/Pre-Schedule
              </Text>
            </View>
          </View>
        </View>

        {/* WEEKLY SCHEDULE */}
        <View style={styles.gridCard}>
          <View style={styles.gridHeaderRow}>
            <Text style={styles.cardLabel}>
              WEEKLY SCHEDULE
            </Text>

            <Text style={styles.gridSubtext}>
              Tap available slots to select
            </Text>
          </View>

          {loadingSchedule ? (
            <View style={styles.scheduleLoader}>
              <ActivityIndicator
                size="large"
                color={PRIMARY_COLOR}
              />

              <Text style={styles.loadingText}>
                Loading schedule...
              </Text>
            </View>
          ) : (
            <>
              {/* DAYS HEADER */}
              <View style={styles.tableHeaderRow}>
                <View style={styles.timeHeaderCol} />

                {days.map((day) => (
                  <TouchableOpacity
                    key={day}
                    style={styles.dayHeaderCol}
                    activeOpacity={0.7}
                    onPress={() => toggleDay(day)}
                  >
                    <Text style={styles.dayHeaderText}>
                      {day}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* TIME ROWS */}
              {timeSlots.map((time) => {
                const shortTime = time
                  .replace(":00", "")
                  .replace(" ", "");

                return (
                  <View key={time} style={styles.tableRow}>
                    <TouchableOpacity
                      style={styles.timeHeaderCol}
                      activeOpacity={0.7}
                      onPress={() => toggleTime(time)}
                    >
                      <Text style={styles.timeText}>
                        {shortTime}
                      </Text>
                    </TouchableOpacity>

                    {days.map((day) =>
                      renderCell(day, time)
                    )}
                  </View>
                );
              })}
            </>
          )}
        </View>

        {/* ACTION BUTTONS */}
        <View style={styles.buttonRow}>
          <TouchableOpacity
            style={styles.secondaryBtn}
            activeOpacity={0.8}
            onPress={clearAll}
            disabled={saving}
          >
            <Text style={styles.secondaryText}>
              Clear All
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.primaryBtn,
              saving && { opacity: 0.6 },
            ]}
            activeOpacity={0.85}
            disabled={saving}
            onPress={handleSave}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Icon
                  name="check-circle"
                  size={18}
                  color="#FFFFFF"
                  style={{ marginRight: 6 }}
                />

                <Text style={styles.primaryText}>
                  Save Schedule
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* BOTTOM NAVIGATION */}
      <View style={styles.bottomNav}>
        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
        >
          <View style={styles.activeTabIndicator}>
            <Icon
              name="calendar-month"
              size={22}
              color={PRIMARY_COLOR}
            />
          </View>

          <Text style={styles.activeTab}>
            Schedule
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
          onPress={() => navigation.navigate("StudentAddCourses")}
        >
          <Icon name="library-add" size={22} color="#94A3B8" />
          <Text style={styles.inactiveTab}>Add Courses</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
          onPress={() => navigation.navigate("StudentCourses")}
        >
          <Icon name="menu-book" size={22} color="#94A3B8" />
          <Text style={styles.inactiveTab}>Courses</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.navItem}
          activeOpacity={0.7}
          onPress={() => navigation.navigate("StudentAllClasses")}
        >
          <Icon name="school" size={22} color="#94A3B8" />
          <Text style={styles.inactiveTab}>Classes</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

export default StudentHome;

// =========================================
// STYLES
// =========================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },

  scrollContainer: {
    flex: 1,
  },

  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 110,
  },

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

  rightIconsContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
  },

  headerCenter: {
    flexDirection: "row",
    alignItems: "center",
  },

  logoImage: {
    width: 32,
    height: 32,
    resizeMode: "contain",
    marginRight: 8,
  },

  logoText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A",
    letterSpacing: -0.3,
  },

  notificationContainer: {
    position: "relative",
  },

  badge: {
    position: "absolute",
    top: 2,
    right: 2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#EF4444",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },

  badgeText: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "700",
  },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },

  welcomeTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.4,
  },

  welcomeSubtitle: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 2,
  },

  countBadge: {
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#DBEAFE",
  },

  countBadgeText: {
    fontSize: 12,
    fontWeight: "600",
    color: PRIMARY_COLOR,
  },

  cardLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#94A3B8",
    letterSpacing: 0.8,
  },

  dateSectionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },

  dateRow: {
    flexDirection: "row",
    marginTop: 10,
    gap: 10,
  },

  dateBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },

  dateTextContainer: {
    marginLeft: 8,
  },

  dateLabel: {
    fontSize: 10,
    color: "#94A3B8",
    fontWeight: "600",
    textTransform: "uppercase",
  },

  dateValueText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#1E293B",
    marginTop: 1,
  },

  legendCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },

  legendRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 12,
    flexWrap: "wrap",
    gap: 10,
  },

  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },

  legendColor: {
    width: 13,
    height: 13,
    borderRadius: 4,
  },

  legendText: {
    fontSize: 11,
    color: "#475569",
    fontWeight: "600",
  },

  gridCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },

  gridHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
    paddingHorizontal: 2,
  },

  gridSubtext: {
    fontSize: 11,
    color: "#94A3B8",
  },

  tableHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    marginBottom: 4,
  },

  timeHeaderCol: {
    width: 62,
    justifyContent: "center",
  },

  dayHeaderCol: {
    flex: 1,
    alignItems: "center",
  },

  dayHeaderText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#475569",
  },

  tableRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 3,
  },

  timeText: {
    fontSize: 10,
    fontWeight: "600",
    color: "#64748B",
  },

  cell: {
    flex: 1,
    height: 30,
    borderRadius: 8,
    marginHorizontal: 2,
    justifyContent: "center",
    alignItems: "center",
  },

  cellDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#CBD5E1",
  },

  scheduleLoader: {
    paddingVertical: 50,
    alignItems: "center",
    justifyContent: "center",
  },

  loadingText: {
    marginTop: 10,
    fontSize: 13,
    color: "#64748B",
  },

  buttonRow: {
    flexDirection: "row",
    marginTop: 20,
    gap: 12,
  },

  primaryBtn: {
    flex: 2,
    flexDirection: "row",
    backgroundColor: PRIMARY_COLOR,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    ...Platform.select({
      ios: {
        shadowColor: PRIMARY_COLOR,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 8,
      },
      android: {
        elevation: 3,
      },
    }),
  },

  secondaryBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },

  primaryText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 14,
  },

  secondaryText: {
    color: "#475569",
    fontWeight: "600",
    fontSize: 14,
  },

  bottomNav: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingVertical: 8,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    position: "absolute",
    bottom: 0,
    width: "100%",
    ...Platform.select({
      ios: {
        shadowColor: "#0F172A",
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
      },
      android: {
        elevation: 8,
      },
    }),
  },

  navItem: {
    alignItems: "center",
    justifyContent: "center",
    flex: 1,
  },

  activeTabIndicator: {
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 12,
    paddingVertical: 2,
    borderRadius: 12,
  },

  activeTab: {
    fontSize: 11,
    color: PRIMARY_COLOR,
    fontWeight: "700",
    marginTop: 3,
  },

  inactiveTab: {
    fontSize: 11,
    color: "#94A3B8",
    fontWeight: "500",
    marginTop: 3,
  },
});
















































// import React, { useEffect, useCallback, useState } from "react";
// import {
//   View,
//   Text,
//   StyleSheet,
//   SafeAreaView,
//   TouchableOpacity,
//   ScrollView,
//   Image,
//   Alert,
//   StatusBar,
//   Platform,
//   ActivityIndicator,
// } from "react-native";

// import Icon from "react-native-vector-icons/MaterialIcons";
// import DateTimePicker from "@react-native-community/datetimepicker";
// import AsyncStorage from "@react-native-async-storage/async-storage";

// import { useFocusEffect } from "@react-navigation/native";

// import colors from "../utils/colors";
// import {BASE_URL, apiFetch} from "../../config/api";
// import {readApiJson, apiErrorMessage} from "../utils/apiResponse";
// import NotificationBell from "../../components/NotificationBell";
// import ChatBadgeButton from "../../components/ChatBadgeButton";

// const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// const timeSlots = [
//   "8:00-9:00 am",
//   "9:00-10:00 am",
//   "10:00-11:00 am",
//   "11:00-12:00 pm",
//   "12:00-1:00 pm",
//   "1:00-2:00 pm",
//   "2:00-3:00 pm",
//   "3:00-4:00 pm",
//   "4:00-5:00 pm",
//   "5:00-6:00 pm",
//   "6:00-7:00 pm",
//   "7:00-8:00 pm",
//   "8:00-9:00 pm",
//   "9:00-10:00 pm",
// ];

// const PRIMARY_COLOR = colors.primary || "#1E8E7E";

// const STATUS_COLORS = {
//   green: "#16A34A",
//   red: "#EF4444",
//   yellow: "#EAB308",
//   grey: "#E2E8F0",
// };

// const StudentHome = ({ navigation }) => {
//   // =========================================
//   // STATES
//   // =========================================

//   const [schedule, setSchedule] = useState({});
//   const [slotStatuses, setSlotStatuses] = useState({});
//   const [slotDetails, setSlotDetails] = useState({});

//   const [teachMode, setTeachMode] = useState("full");

//   const [startDate, setStartDate] = useState(null);
//   const [endDate, setEndDate] = useState(null);

//   const [showStartPicker, setShowStartPicker] = useState(false);
//   const [showEndPicker, setShowEndPicker] = useState(false);

//   const [notificationCount, setNotificationCount] = useState(0);
//   const [loadingSchedule, setLoadingSchedule] = useState(false);
//   const [saving, setSaving] = useState(false);

//   // =========================================
//   // NORMALIZE DAY
//   // =========================================

//   const normalizeDay = (day) => {
//     if (!day) return "";

//     const value = String(day).trim().toLowerCase();

//     if (value.startsWith("mon")) return "Mon";
//     if (value.startsWith("tue")) return "Tue";
//     if (value.startsWith("wed")) return "Wed";
//     if (value.startsWith("thu")) return "Thu";
//     if (value.startsWith("fri")) return "Fri";
//     if (value.startsWith("sat")) return "Sat";
//     if (value.startsWith("sun")) return "Sun";

//     return day;
//   };

//   // =========================================
//   // NORMALIZE TIME
//   // =========================================

//   const normalizeTime = (raw) => {
//     if (!raw) return "";

//     let value = String(raw).trim().toLowerCase();

//     // Remove day prefix if present:
//     // Fri, 10:00-11:00 am
//     if (value.includes(", ")) {
//       value = value.substring(value.indexOf(", ") + 2);
//     }

//     return value
//       .replace(/–/g, "-")
//       .replace(/—/g, "-")
//       .replace(/\s+/g, "");
//   };

//   // =========================================
//   // GET SLOT KEY
//   // =========================================

//   const getSlotKey = (day, time) => {
//     return `${normalizeDay(day)}-${normalizeTime(time)}`;
//   };

//   // =========================================
//   // GET SLOT STATUS
//   // =========================================

//   const getSlotStatus = (day, time) => {
//     const key = getSlotKey(day, time);

//     return slotStatuses[key] || "grey";
//   };

//   // =========================================
//   // LOAD SCHEDULE WHEN SCREEN OPENS
//   // =========================================

//   useFocusEffect(
//     useCallback(() => {
//       fetchSchedule();
//       fetchNotificationCount();
//     }, [])
//   );

//   // =========================================
//   // FETCH STUDENT SCHEDULE
//   // =========================================

//   const fetchSchedule = async () => {
//     try {
//       setLoadingSchedule(true);

//       const token = await AsyncStorage.getItem("token");

//       if (!token) return;

//       const response = await apiFetch(
//         `${BASE_URL}/Student/get-student-schedules`,
//         {
//           method: "GET",
//           headers: {
//             Authorization: `Bearer ${token}`,
//             Accept: "application/json",
//           },
//         }
//       );

//       const data = await readApiJson(response, "Student schedule endpoint");

//       console.log("FETCHED STUDENT SCHEDULE:", data);

//       if (!response.ok) {
//         throw new Error(apiErrorMessage(data, `Schedule request failed (HTTP ${response.status}).`));
//       }
//       if (!Array.isArray(data)) {
//         throw new Error(`Student schedule endpoint returned an unexpected JSON shape (HTTP ${response.status}); expected an array.`);
//       }

//       const loadedSchedule = {};
//       const loadedStatuses = {};
//       const loadedDetails = {};

//       data.forEach((item) => {
//         const key = getSlotKey(item.day, item.time);

//         // Slot exists in student's saved schedule
//         loadedSchedule[key] = true;

//         // Backend returns green, red or yellow
//         let status = String(item.slot_status || "green").toLowerCase();

//         // Fallback if backend returns request_type
//         if (
//           item.request_type === "Reschedule" ||
//           item.request_type === "Preschedule"
//         ) {
//           status = "yellow";
//         } else if (
//           item.request_type &&
//           item.request_type !== "Normal"
//         ) {
//           status = status === "green" ? "red" : status;
//         }

//         if (!["green", "red", "yellow"].includes(status)) {
//           status = "green";
//         }

//         loadedStatuses[key] = status;

//         loadedDetails[key] = {
//           requestId: item.request_id,
//           requestType: item.request_type,
//           scheduleId: item.id,
//         };
//       });

//       setSchedule(loadedSchedule);
//       setSlotStatuses(loadedStatuses);
//       setSlotDetails(loadedDetails);

//       const hasSpecificTime = data.some(
//         (item) =>
//           item.type &&
//           item.type.toLowerCase() === "specific time"
//       );

//       if (hasSpecificTime) {
//         setTeachMode("specific");

//         const firstSpecific = data.find(
//           (item) =>
//             item.type &&
//             item.type.toLowerCase() === "specific time"
//         );

//         if (firstSpecific?.startDate) {
//           setStartDate(new Date(firstSpecific.startDate));
//         }

//         if (firstSpecific?.endDate) {
//           setEndDate(new Date(firstSpecific.endDate));
//         }
//       } else {
//         setTeachMode("full");
//       }
//     } catch (error) {
//       console.log("FETCH SCHEDULE ERROR:", error);
//     } finally {
//       setLoadingSchedule(false);
//     }
//   };

//   // =========================================
//   // FETCH NOTIFICATION COUNT
//   // =========================================

//   const fetchNotificationCount = async () => {
//     try {
//       const token = await AsyncStorage.getItem("token");

//       if (!token) return;

//       const response = await apiFetch(
//         `${BASE_URL}/Student/notification-badge-count`,
//         {
//           method: "GET",
//           headers: {
//             Authorization: `Bearer ${token}`,
//           },
//         }
//       );

//       const data = await readApiJson(response, "Notification count endpoint");

//       console.log("Notification Count:", data);

//       if (!response.ok) {
//         throw new Error(apiErrorMessage(data, `Notification count failed (HTTP ${response.status}).`));
//       }
//       setNotificationCount(Number(data?.count) || 0);
//     } catch (error) {
//       console.log("Notification Count Error:", error);
//     }
//   };

//   // =========================================
//   // CHECK IF SLOT IS BOOKED
//   // =========================================

//   const isBookedSlot = (day, time) => {
//     const status = getSlotStatus(day, time);

//     return status === "red" || status === "yellow";
//   };

//   // =========================================
//   // TOGGLE SINGLE SLOT
//   // =========================================

//   const toggleSlot = (day, time) => {
//     if (isBookedSlot(day, time)) {
//       const status = getSlotStatus(day, time);

//       Alert.alert(
//         "Slot Booked",
//         status === "yellow"
//           ? "This slot has a Re-Schedule or Pre-Schedule class and cannot be changed."
//           : "This slot already has a booked class and cannot be changed."
//       );

//       return;
//     }

//     const key = getSlotKey(day, time);

//     setSchedule((prev) => ({
//       ...prev,
//       [key]: !prev[key],
//     }));
//   };

//   // =========================================
//   // TOGGLE ALL SLOTS FOR A DAY
//   // =========================================

//   const toggleDay = (day) => {
//     const editableTimes = timeSlots.filter(
//       (time) => !isBookedSlot(day, time)
//     );

//     if (editableTimes.length === 0) return;

//     setSchedule((prev) => {
//       const allSelected = editableTimes.every((time) => {
//         const key = getSlotKey(day, time);
//         return prev[key] === true;
//       });

//       const updatedSchedule = { ...prev };

//       editableTimes.forEach((time) => {
//         const key = getSlotKey(day, time);

//         updatedSchedule[key] = !allSelected;
//       });

//       return updatedSchedule;
//     });
//   };

//   // =========================================
//   // TOGGLE ALL DAYS FOR A TIME
//   // =========================================

//   const toggleTime = (time) => {
//     const editableDays = days.filter(
//       (day) => !isBookedSlot(day, time)
//     );

//     if (editableDays.length === 0) return;

//     setSchedule((prev) => {
//       const allSelected = editableDays.every((day) => {
//         const key = getSlotKey(day, time);
//         return prev[key] === true;
//       });

//       const updatedSchedule = { ...prev };

//       editableDays.forEach((day) => {
//         const key = getSlotKey(day, time);

//         updatedSchedule[key] = !allSelected;
//       });

//       return updatedSchedule;
//     });
//   };

//   // =========================================
//   // GET SELECTED SLOTS
//   // =========================================

//   const getSelectedSlots = () => {
//     const selected = [];

//     Object.keys(schedule).forEach((key) => {
//       if (schedule[key]) {
//         // Do not send booked slots as editable availability
//         if (
//           slotStatuses[key] === "red" ||
//           slotStatuses[key] === "yellow"
//         ) {
//           return;
//         }

//         const separatorIndex = key.indexOf("-");

//         const day = key.substring(0, separatorIndex);
//         const normalizedTime = key.substring(separatorIndex + 1);

//         // Use original grid time value for API payload
//         const originalTime = timeSlots.find(
//           (time) => normalizeTime(time) === normalizedTime
//         );

//         if (originalTime) {
//           selected.push({
//             day,
//             time: originalTime,
//           });
//         }
//       }
//     });

//     return selected;
//   };

//   // =========================================
//   // FORMAT DATE AS "yyyy-MM-dd" (LOCAL)
//   // Backend DateOnly fields expect this format.
//   // =========================================

//   const formatDateOnly = (date) => {
//     if (!date) return null;

//     const year = date.getFullYear();
//     const month = String(date.getMonth() + 1).padStart(2, "0");
//     const day = String(date.getDate()).padStart(2, "0");

//     return `${year}-${month}-${day}`;
//   };

//   // =========================================
//   // SAVE SCHEDULE
//   // =========================================

//   const handleSave = async () => {
//     try {
//       if (saving) return;

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         Alert.alert("Error", "User not logged in");
//         return;
//       }

//       const selectedSlots = getSelectedSlots();

//       if (selectedSlots.length === 0) {
//         Alert.alert("Error", "Please select schedule slots");
//         return;
//       }

//       if (teachMode === "specific") {
//         if (!startDate || !endDate) {
//           Alert.alert(
//             "Error",
//             "Please select start and end date"
//           );
//           return;
//         }

//         if (endDate < startDate) {
//           Alert.alert(
//             "Error",
//             "End date cannot be earlier than start date"
//           );
//           return;
//         }
//       }

//       const payload = {
//         availabilityType:
//           teachMode === "specific" ? "specific" : "full",

//         // Backend expects DateOnly ("yyyy-MM-dd").
//         // Use LOCAL date parts — toISOString() converts to
//         // UTC and can shift the date one day back.
//         startDate:
//           teachMode === "specific"
//             ? formatDateOnly(startDate)
//             : null,

//         endDate:
//           teachMode === "specific"
//             ? formatDateOnly(endDate)
//             : null,

//         slots: selectedSlots,
//       };

//       console.log("SAVE PAYLOAD:", JSON.stringify(payload));

//       setSaving(true);

//       const response = await apiFetch(
//         `${BASE_URL}/Student/save-student-schedule`,
//         {
//           method: "POST",
//           headers: {
//             "Content-Type": "application/json",
//             Authorization: `Bearer ${token}`,
//           },
//           body: JSON.stringify(payload),
//         }
//       );

//       const text = await response.text();

//       console.log("SAVE RESPONSE:", text);

//       let data = {};

//       try {
//         data = text ? JSON.parse(text) : {};
//       } catch {
//         data = { message: text };
//       }

//       if (response.ok) {
//         Alert.alert(
//           "Success",
//           data.message || "Schedule saved successfully."
//         );

//         await fetchSchedule();
//       } else {
//         Alert.alert(
//           "Error",
//           data.message || "Failed to save schedule."
//         );
//       }
//     } catch (error) {
//       console.log("SAVE ERROR:", error);
//       Alert.alert("Error", error.message);
//     } finally {
//       setSaving(false);
//     }
//   };

//   // =========================================
//   // CLEAR EDITABLE SLOTS
//   // =========================================

//   const clearAll = () => {
//     setSchedule((prev) => {
//       const updated = { ...prev };

//       Object.keys(updated).forEach((key) => {
//         if (
//           slotStatuses[key] !== "red" &&
//           slotStatuses[key] !== "yellow"
//         ) {
//           updated[key] = false;
//         }
//       });

//       return updated;
//     });
//   };

//   // =========================================
//   // SELECTED SLOT COUNT
//   // =========================================

//   const selectedCount = Object.keys(schedule).filter((key) => {
//     return (
//       schedule[key] === true &&
//       slotStatuses[key] !== "red" &&
//       slotStatuses[key] !== "yellow"
//     );
//   }).length;

//   // =========================================
//   // RENDER SLOT CELL
//   // =========================================

//   const renderCell = (day, time) => {
//     const key = getSlotKey(day, time);

//     const selected = schedule[key] === true;
//     const status = getSlotStatus(day, time);

//     let backgroundColor = STATUS_COLORS.grey;
//     let iconName = null;
//     let iconColor = "#FFFFFF";

//     if (status === "green" && selected) {
//       backgroundColor = STATUS_COLORS.green;
//       iconName = "check";
//     } else if (status === "red") {
//       backgroundColor = STATUS_COLORS.red;
//       iconName = "lock";
//     } else if (status === "yellow") {
//       backgroundColor = STATUS_COLORS.yellow;
//       iconName = "event-repeat";
//     } else if (selected) {
//       backgroundColor = STATUS_COLORS.green;
//       iconName = "check";
//     }

//     return (
//       <TouchableOpacity
//         key={key}
//         activeOpacity={0.75}
//         style={[
//           styles.cell,
//           { backgroundColor },
//         ]}
//         onPress={() => toggleSlot(day, time)}
//       >
//         {iconName ? (
//           <Icon
//             name={iconName}
//             size={13}
//             color={iconColor}
//           />
//         ) : (
//           <View style={styles.cellDot} />
//         )}
//       </TouchableOpacity>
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
//           style={styles.iconButton}
//           onPress={() => navigation.navigate("StudentDrawer")}
//           hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
//         >
//           <Icon name="menu" size={24} color="#1E293B" />
//         </TouchableOpacity>

//         <View style={styles.headerCenter}>
//           <Image
//             source={require("../../../assets/images/logo.png")}
//             style={styles.logoImage}
//           />

//           {/* <Text style={styles.logoText}>
//             House of Tutor
//           </Text> */}
//         </View>

//         <View style={styles.rightIconsContainer}>
//           <TouchableOpacity
//             style={styles.iconButton}
//             onPress={() => navigation.navigate("StudentAddFiend")}
//             hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
//           >
//             <Icon name="person-add" size={24} color="#1E293B" />
//           </TouchableOpacity>
//         <View style={styles.notificationContainer}>
//              <TouchableOpacity
//               style={styles.iconButton}
//               onPress={() => navigation.navigate("Notification")}
//               hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
//             >
//               <Icon
//                 name="event-note"
//                 size={24}
//                 color="#1E293B"
//               />
//             </TouchableOpacity>

//             {notificationCount > 0 && (
//               <View style={styles.badge}>
//                 <Text style={styles.badgeText}>
//                   {notificationCount > 99
//                     ? "99+"
//                     : notificationCount}
//                 </Text>
//               </View>
//             )}
//           </View>
//           <ChatBadgeButton navigation={navigation} />
//           <NotificationBell navigation={navigation} />
//         </View>
//       </View>

//       {/* MAIN CONTENT */}
//       <ScrollView
//         style={styles.scrollContainer}
//         contentContainerStyle={styles.scrollContent}
//         showsVerticalScrollIndicator={false}
//       >
//         {/* TITLE */}
//         <View style={styles.sectionHeader}>
//           <View>
//             <Text style={styles.welcomeTitle}>
//               Manage Availability
//             </Text>

//             <Text style={styles.welcomeSubtitle}>
//               Select the time slots you are available for learning
//             </Text>
//           </View>

//           {selectedCount > 0 && (
//             <View style={styles.countBadge}>
//               <Text style={styles.countBadgeText}>
//                 {selectedCount} Selected
//               </Text>
//             </View>
//           )}
//         </View>

//         {/* DATE PICKERS */}
//         {teachMode === "specific" && (
//           <View style={styles.dateSectionCard}>
//             <Text style={styles.cardLabel}>
//               SELECT DATE RANGE
//             </Text>

//             <View style={styles.dateRow}>
//               <TouchableOpacity
//                 style={styles.dateBox}
//                 activeOpacity={0.7}
//                 onPress={() => setShowStartPicker(true)}
//               >
//                 <Icon name="event" size={20} color="#64748B" />

//                 <View style={styles.dateTextContainer}>
//                   <Text style={styles.dateLabel}>
//                     Start Date
//                   </Text>

//                   <Text style={styles.dateValueText}>
//                     {startDate
//                       ? startDate.toDateString()
//                       : "Select Date"}
//                   </Text>
//                 </View>
//               </TouchableOpacity>

//               <TouchableOpacity
//                 style={styles.dateBox}
//                 activeOpacity={0.7}
//                 onPress={() => setShowEndPicker(true)}
//               >
//                 <Icon
//                   name="event-available"
//                   size={20}
//                   color="#64748B"
//                 />

//                 <View style={styles.dateTextContainer}>
//                   <Text style={styles.dateLabel}>
//                     End Date
//                   </Text>

//                   <Text style={styles.dateValueText}>
//                     {endDate
//                       ? endDate.toDateString()
//                       : "Select Date"}
//                   </Text>
//                 </View>
//               </TouchableOpacity>
//             </View>

//             {showStartPicker && (
//               <DateTimePicker
//                 value={startDate || new Date()}
//                 mode="date"
//                 display="calendar"
//                 onChange={(event, date) => {
//                   setShowStartPicker(false);
//                   if (date) setStartDate(date);
//                 }}
//               />
//             )}

//             {showEndPicker && (
//               <DateTimePicker
//                 value={endDate || new Date()}
//                 mode="date"
//                 display="calendar"
//                 minimumDate={startDate || undefined}
//                 onChange={(event, date) => {
//                   setShowEndPicker(false);
//                   if (date) setEndDate(date);
//                 }}
//               />
//             )}
//           </View>
//         )}

//         {/* LEGEND */}
//         <View style={styles.legendCard}>
//           <Text style={styles.cardLabel}>
//             SLOT STATUS
//           </Text>

//           <View style={styles.legendRow}>
//             <View style={styles.legendItem}>
//               <View
//                 style={[
//                   styles.legendColor,
//                   { backgroundColor: STATUS_COLORS.green },
//                 ]}
//               />
//               <Text style={styles.legendText}>
//                 Available
//               </Text>
//             </View>

//             <View style={styles.legendItem}>
//               <View
//                 style={[
//                   styles.legendColor,
//                   { backgroundColor: STATUS_COLORS.red },
//                 ]}
//               />
//               <Text style={styles.legendText}>
//                 Booked
//               </Text>
//             </View>

//             <View style={styles.legendItem}>
//               <View
//                 style={[
//                   styles.legendColor,
//                   { backgroundColor: STATUS_COLORS.yellow },
//                 ]}
//               />
//               <Text style={styles.legendText}>
//                 Re/Pre-Schedule
//               </Text>
//             </View>
//           </View>
//         </View>

//         {/* WEEKLY SCHEDULE */}
//         <View style={styles.gridCard}>
//           <View style={styles.gridHeaderRow}>
//             <Text style={styles.cardLabel}>
//               WEEKLY SCHEDULE
//             </Text>

//             <Text style={styles.gridSubtext}>
//               Tap available slots to select
//             </Text>
//           </View>

//           {loadingSchedule ? (
//             <View style={styles.scheduleLoader}>
//               <ActivityIndicator
//                 size="large"
//                 color={PRIMARY_COLOR}
//               />

//               <Text style={styles.loadingText}>
//                 Loading schedule...
//               </Text>
//             </View>
//           ) : (
//             <>
//               {/* DAYS HEADER */}
//               <View style={styles.tableHeaderRow}>
//                 <View style={styles.timeHeaderCol} />

//                 {days.map((day) => (
//                   <TouchableOpacity
//                     key={day}
//                     style={styles.dayHeaderCol}
//                     activeOpacity={0.7}
//                     onPress={() => toggleDay(day)}
//                   >
//                     <Text style={styles.dayHeaderText}>
//                       {day}
//                     </Text>
//                   </TouchableOpacity>
//                 ))}
//               </View>

//               {/* TIME ROWS */}
//               {timeSlots.map((time) => {
//                 const shortTime = time
//                   .replace(":00", "")
//                   .replace(" ", "");

//                 return (
//                   <View key={time} style={styles.tableRow}>
//                     <TouchableOpacity
//                       style={styles.timeHeaderCol}
//                       activeOpacity={0.7}
//                       onPress={() => toggleTime(time)}
//                     >
//                       <Text style={styles.timeText}>
//                         {shortTime}
//                       </Text>
//                     </TouchableOpacity>

//                     {days.map((day) =>
//                       renderCell(day, time)
//                     )}
//                   </View>
//                 );
//               })}
//             </>
//           )}
//         </View>

//         {/* ACTION BUTTONS */}
//         <View style={styles.buttonRow}>
//           <TouchableOpacity
//             style={styles.secondaryBtn}
//             activeOpacity={0.8}
//             onPress={clearAll}
//             disabled={saving}
//           >
//             <Text style={styles.secondaryText}>
//               Clear All
//             </Text>
//           </TouchableOpacity>

//           <TouchableOpacity
//             style={[
//               styles.primaryBtn,
//               saving && { opacity: 0.6 },
//             ]}
//             activeOpacity={0.85}
//             disabled={saving}
//             onPress={handleSave}
//           >
//             {saving ? (
//               <ActivityIndicator color="#FFFFFF" />
//             ) : (
//               <>
//                 <Icon
//                   name="check-circle"
//                   size={18}
//                   color="#FFFFFF"
//                   style={{ marginRight: 6 }}
//                 />

//                 <Text style={styles.primaryText}>
//                   Save Schedule
//                 </Text>
//               </>
//             )}
//           </TouchableOpacity>
//         </View>
//       </ScrollView>

//       {/* BOTTOM NAVIGATION */}
//       <View style={styles.bottomNav}>
//         <TouchableOpacity
//           style={styles.navItem}
//           activeOpacity={0.7}
//         >
//           <View style={styles.activeTabIndicator}>
//             <Icon
//               name="calendar-month"
//               size={22}
//               color={PRIMARY_COLOR}
//             />
//           </View>

//           <Text style={styles.activeTab}>
//             Schedule
//           </Text>
//         </TouchableOpacity>

//         <TouchableOpacity
//           style={styles.navItem}
//           activeOpacity={0.7}
//           onPress={() => navigation.navigate("StudentAddCourses")}
//         >
//           <Icon name="library-add" size={22} color="#94A3B8" />
//           <Text style={styles.inactiveTab}>Add Courses</Text>
//         </TouchableOpacity>

//         <TouchableOpacity
//           style={styles.navItem}
//           activeOpacity={0.7}
//           onPress={() => navigation.navigate("StudentCourses")}
//         >
//           <Icon name="menu-book" size={22} color="#94A3B8" />
//           <Text style={styles.inactiveTab}>Courses</Text>
//         </TouchableOpacity>

//         <TouchableOpacity
//           style={styles.navItem}
//           activeOpacity={0.7}
//           onPress={() => navigation.navigate("StudentAllClasses")}
//         >
//           <Icon name="school" size={22} color="#94A3B8" />
//           <Text style={styles.inactiveTab}>Classes</Text>
//         </TouchableOpacity>
//       </View>
//     </SafeAreaView>
//   );
// };

// export default StudentHome;

// // =========================================
// // STYLES
// // =========================================

// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     backgroundColor: "#F8FAFC",
//   },

//   scrollContainer: {
//     flex: 1,
//   },

//   scrollContent: {
//     paddingHorizontal: 16,
//     paddingTop: 16,
//     paddingBottom: 110,
//   },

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

//   rightIconsContainer: {
//     flexDirection: "row",
//     alignItems: "center",
//     gap: 8,
//   },

//   iconButton: {
//     width: 40,
//     height: 40,
//     borderRadius: 12,
//     backgroundColor: "#F8FAFC",
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   headerCenter: {
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   logoImage: {
//     width: 32,
//     height: 32,
//     resizeMode: "contain",
//     marginRight: 8,
//   },

//   logoText: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: "#0F172A",
//     letterSpacing: -0.3,
//   },

//   notificationContainer: {
//     position: "relative",
//   },

//   badge: {
//     position: "absolute",
//     top: 2,
//     right: 2,
//     minWidth: 18,
//     height: 18,
//     borderRadius: 9,
//     backgroundColor: "#EF4444",
//     justifyContent: "center",
//     alignItems: "center",
//     paddingHorizontal: 4,
//     borderWidth: 2,
//     borderColor: "#FFFFFF",
//   },

//   badgeText: {
//     color: "#FFFFFF",
//     fontSize: 9,
//     fontWeight: "700",
//   },

//   sectionHeader: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     marginBottom: 16,
//   },

//   welcomeTitle: {
//     fontSize: 20,
//     fontWeight: "800",
//     color: "#0F172A",
//     letterSpacing: -0.4,
//   },

//   welcomeSubtitle: {
//     fontSize: 13,
//     color: "#64748B",
//     marginTop: 2,
//   },

//   countBadge: {
//     backgroundColor: "#EFF6FF",
//     paddingHorizontal: 10,
//     paddingVertical: 6,
//     borderRadius: 20,
//     borderWidth: 1,
//     borderColor: "#DBEAFE",
//   },

//   countBadgeText: {
//     fontSize: 12,
//     fontWeight: "600",
//     color: PRIMARY_COLOR,
//   },

//   cardLabel: {
//     fontSize: 11,
//     fontWeight: "700",
//     color: "#94A3B8",
//     letterSpacing: 0.8,
//   },

//   dateSectionCard: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 16,
//     padding: 14,
//     marginBottom: 16,
//     borderWidth: 1,
//     borderColor: "#F1F5F9",
//   },

//   dateRow: {
//     flexDirection: "row",
//     marginTop: 10,
//     gap: 10,
//   },

//   dateBox: {
//     flex: 1,
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#F8FAFC",
//     paddingVertical: 10,
//     paddingHorizontal: 12,
//     borderRadius: 12,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//   },

//   dateTextContainer: {
//     marginLeft: 8,
//   },

//   dateLabel: {
//     fontSize: 10,
//     color: "#94A3B8",
//     fontWeight: "600",
//     textTransform: "uppercase",
//   },

//   dateValueText: {
//     fontSize: 12,
//     fontWeight: "600",
//     color: "#1E293B",
//     marginTop: 1,
//   },

//   legendCard: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 16,
//     padding: 14,
//     marginBottom: 16,
//     borderWidth: 1,
//     borderColor: "#F1F5F9",
//   },

//   legendRow: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//     marginTop: 12,
//     flexWrap: "wrap",
//     gap: 10,
//   },

//   legendItem: {
//     flexDirection: "row",
//     alignItems: "center",
//     gap: 6,
//   },

//   legendColor: {
//     width: 13,
//     height: 13,
//     borderRadius: 4,
//   },

//   legendText: {
//     fontSize: 11,
//     color: "#475569",
//     fontWeight: "600",
//   },

//   gridCard: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 16,
//     padding: 12,
//     borderWidth: 1,
//     borderColor: "#F1F5F9",
//   },

//   gridHeaderRow: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//     marginBottom: 12,
//     paddingHorizontal: 2,
//   },

//   gridSubtext: {
//     fontSize: 11,
//     color: "#94A3B8",
//   },

//   tableHeaderRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     paddingBottom: 8,
//     borderBottomWidth: 1,
//     borderBottomColor: "#F1F5F9",
//     marginBottom: 4,
//   },

//   timeHeaderCol: {
//     width: 62,
//     justifyContent: "center",
//   },

//   dayHeaderCol: {
//     flex: 1,
//     alignItems: "center",
//   },

//   dayHeaderText: {
//     fontSize: 11,
//     fontWeight: "700",
//     color: "#475569",
//   },

//   tableRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     paddingVertical: 3,
//   },

//   timeText: {
//     fontSize: 10,
//     fontWeight: "600",
//     color: "#64748B",
//   },

//   cell: {
//     flex: 1,
//     height: 30,
//     borderRadius: 8,
//     marginHorizontal: 2,
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   cellDot: {
//     width: 4,
//     height: 4,
//     borderRadius: 2,
//     backgroundColor: "#CBD5E1",
//   },

//   scheduleLoader: {
//     paddingVertical: 50,
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   loadingText: {
//     marginTop: 10,
//     fontSize: 13,
//     color: "#64748B",
//   },

//   buttonRow: {
//     flexDirection: "row",
//     marginTop: 20,
//     gap: 12,
//   },

//   primaryBtn: {
//     flex: 2,
//     flexDirection: "row",
//     backgroundColor: PRIMARY_COLOR,
//     paddingVertical: 14,
//     borderRadius: 12,
//     alignItems: "center",
//     justifyContent: "center",
//     ...Platform.select({
//       ios: {
//         shadowColor: PRIMARY_COLOR,
//         shadowOffset: { width: 0, height: 4 },
//         shadowOpacity: 0.25,
//         shadowRadius: 8,
//       },
//       android: {
//         elevation: 3,
//       },
//     }),
//   },

//   secondaryBtn: {
//     flex: 1,
//     borderWidth: 1,
//     borderColor: "#CBD5E1",
//     backgroundColor: "#FFFFFF",
//     paddingVertical: 14,
//     borderRadius: 12,
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   primaryText: {
//     color: "#FFFFFF",
//     fontWeight: "700",
//     fontSize: 14,
//   },

//   secondaryText: {
//     color: "#475569",
//     fontWeight: "600",
//     fontSize: 14,
//   },

//   bottomNav: {
//     flexDirection: "row",
//     justifyContent: "space-around",
//     alignItems: "center",
//     paddingVertical: 8,
//     backgroundColor: "#FFFFFF",
//     borderTopWidth: 1,
//     borderTopColor: "#F1F5F9",
//     position: "absolute",
//     bottom: 0,
//     width: "100%",
//     ...Platform.select({
//       ios: {
//         shadowColor: "#0F172A",
//         shadowOffset: { width: 0, height: -4 },
//         shadowOpacity: 0.04,
//         shadowRadius: 8,
//       },
//       android: {
//         elevation: 8,
//       },
//     }),
//   },

//   navItem: {
//     alignItems: "center",
//     justifyContent: "center",
//     flex: 1,
//   },

//   activeTabIndicator: {
//     backgroundColor: "#EFF6FF",
//     paddingHorizontal: 12,
//     paddingVertical: 2,
//     borderRadius: 12,
//   },

//   activeTab: {
//     fontSize: 11,
//     color: PRIMARY_COLOR,
//     fontWeight: "700",
//     marginTop: 3,
//   },

//   inactiveTab: {
//     fontSize: 11,
//     color: "#94A3B8",
//     fontWeight: "500",
//     marginTop: 3,
//   },
// });


















































// // import React, { useEffect, useCallback, useState } from "react";
// // import {
// //   View,
// //   Text,
// //   StyleSheet,
// //   SafeAreaView,
// //   TouchableOpacity,
// //   ScrollView,
// //   Image,
// //   Alert,
// //   StatusBar,
// //   Platform,
// //   ActivityIndicator,
// // } from "react-native";

// // import Icon from "react-native-vector-icons/MaterialIcons";
// // import DateTimePicker from "@react-native-community/datetimepicker";
// // import AsyncStorage from "@react-native-async-storage/async-storage";

// // import { useFocusEffect } from "@react-navigation/native";

// // import colors from "../utils/colors";
// // import {BASE_URL, apiFetch} from "../../config/api";
// // import NotificationBell from "../../components/NotificationBell";

// // const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// // const timeSlots = [
// //   "8:00-9:00 am",
// //   "9:00-10:00 am",
// //   "10:00-11:00 am",
// //   "11:00-12:00 pm",
// //   "12:00-1:00 pm",
// //   "1:00-2:00 pm",
// //   "2:00-3:00 pm",
// //   "3:00-4:00 pm",
// //   "4:00-5:00 pm",
// //   "5:00-6:00 pm",
// //   "6:00-7:00 pm",
// //   "7:00-8:00 pm",
// //   "8:00-9:00 pm",
// //   "9:00-10:00 pm",
// // ];

// // const PRIMARY_COLOR = colors.primary || "#1E8E7E";

// // const STATUS_COLORS = {
// //   green: "#16A34A",
// //   red: "#EF4444",
// //   yellow: "#EAB308",
// //   grey: "#E2E8F0",
// // };

// // const StudentHome = ({ navigation }) => {
// //   // =========================================
// //   // STATES
// //   // =========================================

// //   const [schedule, setSchedule] = useState({});
// //   const [slotStatuses, setSlotStatuses] = useState({});
// //   const [slotDetails, setSlotDetails] = useState({});

// //   const [teachMode, setTeachMode] = useState("full");

// //   const [startDate, setStartDate] = useState(null);
// //   const [endDate, setEndDate] = useState(null);

// //   const [showStartPicker, setShowStartPicker] = useState(false);
// //   const [showEndPicker, setShowEndPicker] = useState(false);

// //   const [notificationCount, setNotificationCount] = useState(0);
// //   const [loadingSchedule, setLoadingSchedule] = useState(false);
// //   const [saving, setSaving] = useState(false);

// //   // =========================================
// //   // NORMALIZE DAY
// //   // =========================================

// //   const normalizeDay = (day) => {
// //     if (!day) return "";

// //     const value = String(day).trim().toLowerCase();

// //     if (value.startsWith("mon")) return "Mon";
// //     if (value.startsWith("tue")) return "Tue";
// //     if (value.startsWith("wed")) return "Wed";
// //     if (value.startsWith("thu")) return "Thu";
// //     if (value.startsWith("fri")) return "Fri";
// //     if (value.startsWith("sat")) return "Sat";
// //     if (value.startsWith("sun")) return "Sun";

// //     return day;
// //   };

// //   // =========================================
// //   // NORMALIZE TIME
// //   // =========================================

// //   const normalizeTime = (raw) => {
// //     if (!raw) return "";

// //     let value = String(raw).trim().toLowerCase();

// //     // Remove day prefix if present:
// //     // Fri, 10:00-11:00 am
// //     if (value.includes(", ")) {
// //       value = value.substring(value.indexOf(", ") + 2);
// //     }

// //     return value
// //       .replace(/–/g, "-")
// //       .replace(/—/g, "-")
// //       .replace(/\s+/g, "");
// //   };

// //   // =========================================
// //   // GET SLOT KEY
// //   // =========================================

// //   const getSlotKey = (day, time) => {
// //     return `${normalizeDay(day)}-${normalizeTime(time)}`;
// //   };

// //   // =========================================
// //   // GET SLOT STATUS
// //   // =========================================

// //   const getSlotStatus = (day, time) => {
// //     const key = getSlotKey(day, time);

// //     return slotStatuses[key] || "grey";
// //   };

// //   // =========================================
// //   // LOAD SCHEDULE WHEN SCREEN OPENS
// //   // =========================================

// //   useFocusEffect(
// //     useCallback(() => {
// //       fetchSchedule();
// //       fetchNotificationCount();
// //     }, [])
// //   );

// //   // =========================================
// //   // FETCH STUDENT SCHEDULE
// //   // =========================================

// //   const fetchSchedule = async () => {
// //     try {
// //       setLoadingSchedule(true);

// //       const token = await AsyncStorage.getItem("token");

// //       if (!token) return;

// //       const response = await apiFetch(
// //         `${BASE_URL}/Student/get-student-schedules`,
// //         {
// //           method: "GET",
// //           headers: {
// //             Authorization: `Bearer ${token}`,
// //             Accept: "application/json",
// //           },
// //         }
// //       );

// //       const data = await response.json();

// //       console.log("FETCHED STUDENT SCHEDULE:", data);

// //       if (!response.ok || !Array.isArray(data)) {
// //         console.log("Unable to load student schedule:", data);
// //         return;
// //       }

// //       const loadedSchedule = {};
// //       const loadedStatuses = {};
// //       const loadedDetails = {};

// //       data.forEach((item) => {
// //         const key = getSlotKey(item.day, item.time);

// //         // Slot exists in student's saved schedule
// //         loadedSchedule[key] = true;

// //         // Backend returns green, red or yellow
// //         let status = String(item.slot_status || "green").toLowerCase();

// //         // Fallback if backend returns request_type
// //         if (
// //           item.request_type === "Reschedule" ||
// //           item.request_type === "Preschedule"
// //         ) {
// //           status = "yellow";
// //         } else if (
// //           item.request_type &&
// //           item.request_type !== "Normal"
// //         ) {
// //           status = status === "green" ? "red" : status;
// //         }

// //         if (!["green", "red", "yellow"].includes(status)) {
// //           status = "green";
// //         }

// //         loadedStatuses[key] = status;

// //         loadedDetails[key] = {
// //           requestId: item.request_id,
// //           requestType: item.request_type,
// //           scheduleId: item.id,
// //         };
// //       });

// //       setSchedule(loadedSchedule);
// //       setSlotStatuses(loadedStatuses);
// //       setSlotDetails(loadedDetails);

// //       const hasSpecificTime = data.some(
// //         (item) =>
// //           item.type &&
// //           item.type.toLowerCase() === "specific time"
// //       );

// //       if (hasSpecificTime) {
// //         setTeachMode("specific");

// //         const firstSpecific = data.find(
// //           (item) =>
// //             item.type &&
// //             item.type.toLowerCase() === "specific time"
// //         );

// //         if (firstSpecific?.startDate) {
// //           setStartDate(new Date(firstSpecific.startDate));
// //         }

// //         if (firstSpecific?.endDate) {
// //           setEndDate(new Date(firstSpecific.endDate));
// //         }
// //       } else {
// //         setTeachMode("full");
// //       }
// //     } catch (error) {
// //       console.log("FETCH SCHEDULE ERROR:", error);
// //     } finally {
// //       setLoadingSchedule(false);
// //     }
// //   };

// //   // =========================================
// //   // FETCH NOTIFICATION COUNT
// //   // =========================================

// //   const fetchNotificationCount = async () => {
// //     try {
// //       const token = await AsyncStorage.getItem("token");

// //       if (!token) return;

// //       const response = await apiFetch(
// //         `${BASE_URL}/Student/notification-badge-count`,
// //         {
// //           method: "GET",
// //           headers: {
// //             Authorization: `Bearer ${token}`,
// //           },
// //         }
// //       );

// //       const data = await response.json();

// //       console.log("Notification Count:", data);

// //       if (response.ok) {
// //         setNotificationCount(data.count || 0);
// //       }
// //     } catch (error) {
// //       console.log("Notification Count Error:", error);
// //     }
// //   };

// //   // =========================================
// //   // CHECK IF SLOT IS BOOKED
// //   // =========================================

// //   const isBookedSlot = (day, time) => {
// //     const status = getSlotStatus(day, time);

// //     return status === "red" || status === "yellow";
// //   };

// //   // =========================================
// //   // TOGGLE SINGLE SLOT
// //   // =========================================

// //   const toggleSlot = (day, time) => {
// //     if (isBookedSlot(day, time)) {
// //       const status = getSlotStatus(day, time);

// //       Alert.alert(
// //         "Slot Booked",
// //         status === "yellow"
// //           ? "This slot has a Re-Schedule or Pre-Schedule class and cannot be changed."
// //           : "This slot already has a booked class and cannot be changed."
// //       );

// //       return;
// //     }

// //     const key = getSlotKey(day, time);

// //     setSchedule((prev) => ({
// //       ...prev,
// //       [key]: !prev[key],
// //     }));
// //   };

// //   // =========================================
// //   // TOGGLE ALL SLOTS FOR A DAY
// //   // =========================================

// //   const toggleDay = (day) => {
// //     const editableTimes = timeSlots.filter(
// //       (time) => !isBookedSlot(day, time)
// //     );

// //     if (editableTimes.length === 0) return;

// //     setSchedule((prev) => {
// //       const allSelected = editableTimes.every((time) => {
// //         const key = getSlotKey(day, time);
// //         return prev[key] === true;
// //       });

// //       const updatedSchedule = { ...prev };

// //       editableTimes.forEach((time) => {
// //         const key = getSlotKey(day, time);

// //         updatedSchedule[key] = !allSelected;
// //       });

// //       return updatedSchedule;
// //     });
// //   };

// //   // =========================================
// //   // TOGGLE ALL DAYS FOR A TIME
// //   // =========================================

// //   const toggleTime = (time) => {
// //     const editableDays = days.filter(
// //       (day) => !isBookedSlot(day, time)
// //     );

// //     if (editableDays.length === 0) return;

// //     setSchedule((prev) => {
// //       const allSelected = editableDays.every((day) => {
// //         const key = getSlotKey(day, time);
// //         return prev[key] === true;
// //       });

// //       const updatedSchedule = { ...prev };

// //       editableDays.forEach((day) => {
// //         const key = getSlotKey(day, time);

// //         updatedSchedule[key] = !allSelected;
// //       });

// //       return updatedSchedule;
// //     });
// //   };

// //   // =========================================
// //   // GET SELECTED SLOTS
// //   // =========================================

// //   const getSelectedSlots = () => {
// //     const selected = [];

// //     Object.keys(schedule).forEach((key) => {
// //       if (schedule[key]) {
// //         // Do not send booked slots as editable availability
// //         if (
// //           slotStatuses[key] === "red" ||
// //           slotStatuses[key] === "yellow"
// //         ) {
// //           return;
// //         }

// //         const separatorIndex = key.indexOf("-");

// //         const day = key.substring(0, separatorIndex);
// //         const normalizedTime = key.substring(separatorIndex + 1);

// //         // Use original grid time value for API payload
// //         const originalTime = timeSlots.find(
// //           (time) => normalizeTime(time) === normalizedTime
// //         );

// //         if (originalTime) {
// //           selected.push({
// //             day,
// //             time: originalTime,
// //           });
// //         }
// //       }
// //     });

// //     return selected;
// //   };

// //   // =========================================
// //   // FORMAT DATE AS "yyyy-MM-dd" (LOCAL)
// //   // Backend DateOnly fields expect this format.
// //   // =========================================

// //   const formatDateOnly = (date) => {
// //     if (!date) return null;

// //     const year = date.getFullYear();
// //     const month = String(date.getMonth() + 1).padStart(2, "0");
// //     const day = String(date.getDate()).padStart(2, "0");

// //     return `${year}-${month}-${day}`;
// //   };

// //   // =========================================
// //   // SAVE SCHEDULE
// //   // =========================================

// //   const handleSave = async () => {
// //     try {
// //       if (saving) return;

// //       const token = await AsyncStorage.getItem("token");

// //       if (!token) {
// //         Alert.alert("Error", "User not logged in");
// //         return;
// //       }

// //       const selectedSlots = getSelectedSlots();

// //       if (selectedSlots.length === 0) {
// //         Alert.alert("Error", "Please select schedule slots");
// //         return;
// //       }

// //       if (teachMode === "specific") {
// //         if (!startDate || !endDate) {
// //           Alert.alert(
// //             "Error",
// //             "Please select start and end date"
// //           );
// //           return;
// //         }

// //         if (endDate < startDate) {
// //           Alert.alert(
// //             "Error",
// //             "End date cannot be earlier than start date"
// //           );
// //           return;
// //         }
// //       }

// //       const payload = {
// //         availabilityType:
// //           teachMode === "specific" ? "specific" : "full",

// //         // Backend expects DateOnly ("yyyy-MM-dd").
// //         // Use LOCAL date parts — toISOString() converts to
// //         // UTC and can shift the date one day back.
// //         startDate:
// //           teachMode === "specific"
// //             ? formatDateOnly(startDate)
// //             : null,

// //         endDate:
// //           teachMode === "specific"
// //             ? formatDateOnly(endDate)
// //             : null,

// //         slots: selectedSlots,
// //       };

// //       console.log("SAVE PAYLOAD:", JSON.stringify(payload));

// //       setSaving(true);

// //       const response = await apiFetch(
// //         `${BASE_URL}/Student/save-student-schedule`,
// //         {
// //           method: "POST",
// //           headers: {
// //             "Content-Type": "application/json",
// //             Authorization: `Bearer ${token}`,
// //           },
// //           body: JSON.stringify(payload),
// //         }
// //       );

// //       const text = await response.text();

// //       console.log("SAVE RESPONSE:", text);

// //       let data = {};

// //       try {
// //         data = text ? JSON.parse(text) : {};
// //       } catch {
// //         data = { message: text };
// //       }

// //       if (response.ok) {
// //         Alert.alert(
// //           "Success",
// //           data.message || "Schedule saved successfully."
// //         );

// //         await fetchSchedule();
// //       } else {
// //         Alert.alert(
// //           "Error",
// //           data.message || "Failed to save schedule."
// //         );
// //       }
// //     } catch (error) {
// //       console.log("SAVE ERROR:", error);
// //       Alert.alert("Error", error.message);
// //     } finally {
// //       setSaving(false);
// //     }
// //   };

// //   // =========================================
// //   // CLEAR EDITABLE SLOTS
// //   // =========================================

// //   const clearAll = () => {
// //     setSchedule((prev) => {
// //       const updated = { ...prev };

// //       Object.keys(updated).forEach((key) => {
// //         if (
// //           slotStatuses[key] !== "red" &&
// //           slotStatuses[key] !== "yellow"
// //         ) {
// //           updated[key] = false;
// //         }
// //       });

// //       return updated;
// //     });
// //   };

// //   // =========================================
// //   // SELECTED SLOT COUNT
// //   // =========================================

// //   const selectedCount = Object.keys(schedule).filter((key) => {
// //     return (
// //       schedule[key] === true &&
// //       slotStatuses[key] !== "red" &&
// //       slotStatuses[key] !== "yellow"
// //     );
// //   }).length;

// //   // =========================================
// //   // RENDER SLOT CELL
// //   // =========================================

// //   const renderCell = (day, time) => {
// //     const key = getSlotKey(day, time);

// //     const selected = schedule[key] === true;
// //     const status = getSlotStatus(day, time);

// //     let backgroundColor = STATUS_COLORS.grey;
// //     let iconName = null;
// //     let iconColor = "#FFFFFF";

// //     if (status === "green" && selected) {
// //       backgroundColor = STATUS_COLORS.green;
// //       iconName = "check";
// //     } else if (status === "red") {
// //       backgroundColor = STATUS_COLORS.red;
// //       iconName = "lock";
// //     } else if (status === "yellow") {
// //       backgroundColor = STATUS_COLORS.yellow;
// //       iconName = "event-repeat";
// //     } else if (selected) {
// //       backgroundColor = STATUS_COLORS.green;
// //       iconName = "check";
// //     }

// //     return (
// //       <TouchableOpacity
// //         key={key}
// //         activeOpacity={0.75}
// //         style={[
// //           styles.cell,
// //           { backgroundColor },
// //         ]}
// //         onPress={() => toggleSlot(day, time)}
// //       >
// //         {iconName ? (
// //           <Icon
// //             name={iconName}
// //             size={13}
// //             color={iconColor}
// //           />
// //         ) : (
// //           <View style={styles.cellDot} />
// //         )}
// //       </TouchableOpacity>
// //     );
// //   };

// //   // =========================================
// //   // MAIN UI
// //   // =========================================

// //   return (
// //     <SafeAreaView style={styles.container}>
// //       <StatusBar
// //         barStyle="dark-content"
// //         backgroundColor="#FFFFFF"
// //       />

// //       {/* HEADER */}
// //       <View style={styles.header}>
// //         <TouchableOpacity
// //           style={styles.iconButton}
// //           onPress={() => navigation.navigate("StudentDrawer")}
// //           hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// //         >
// //           <Icon name="menu" size={24} color="#1E293B" />
// //         </TouchableOpacity>

// //         <View style={styles.headerCenter}>
// //           <Image
// //             source={require("../../../assets/images/logo.png")}
// //             style={styles.logoImage}
// //           />

// //           <Text style={styles.logoText}>
// //             House of Tutor
// //           </Text>
// //         </View>

// //         <View style={styles.rightIconsContainer}>
// //           <TouchableOpacity
// //             style={styles.iconButton}
// //             onPress={() => navigation.navigate("StudentAddFiend")}
// //             hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// //           >
// //             <Icon name="person-add" size={24} color="#1E293B" />
// //           </TouchableOpacity>
// //         <View style={styles.notificationContainer}>
// //              <TouchableOpacity
// //               style={styles.iconButton}
// //               onPress={() => navigation.navigate("Notification")}
// //               hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// //             >
// //               <Icon
// //                 name="event-note"
// //                 size={24}
// //                 color="#1E293B"
// //               />
// //             </TouchableOpacity>

// //             {notificationCount > 0 && (
// //               <View style={styles.badge}>
// //                 <Text style={styles.badgeText}>
// //                   {notificationCount > 99
// //                     ? "99+"
// //                     : notificationCount}
// //                 </Text>
// //               </View>
// //             )}
// //           </View>
// //           <NotificationBell navigation={navigation} />
// //         </View>
// //       </View>

// //       {/* MAIN CONTENT */}
// //       <ScrollView
// //         style={styles.scrollContainer}
// //         contentContainerStyle={styles.scrollContent}
// //         showsVerticalScrollIndicator={false}
// //       >
// //         {/* TITLE */}
// //         <View style={styles.sectionHeader}>
// //           <View>
// //             <Text style={styles.welcomeTitle}>
// //               Manage Availability
// //             </Text>

// //             <Text style={styles.welcomeSubtitle}>
// //               Select the time slots you are available for learning
// //             </Text>
// //           </View>

// //           {selectedCount > 0 && (
// //             <View style={styles.countBadge}>
// //               <Text style={styles.countBadgeText}>
// //                 {selectedCount} Selected
// //               </Text>
// //             </View>
// //           )}
// //         </View>

// //         {/* DATE PICKERS */}
// //         {teachMode === "specific" && (
// //           <View style={styles.dateSectionCard}>
// //             <Text style={styles.cardLabel}>
// //               SELECT DATE RANGE
// //             </Text>

// //             <View style={styles.dateRow}>
// //               <TouchableOpacity
// //                 style={styles.dateBox}
// //                 activeOpacity={0.7}
// //                 onPress={() => setShowStartPicker(true)}
// //               >
// //                 <Icon name="event" size={20} color="#64748B" />

// //                 <View style={styles.dateTextContainer}>
// //                   <Text style={styles.dateLabel}>
// //                     Start Date
// //                   </Text>

// //                   <Text style={styles.dateValueText}>
// //                     {startDate
// //                       ? startDate.toDateString()
// //                       : "Select Date"}
// //                   </Text>
// //                 </View>
// //               </TouchableOpacity>

// //               <TouchableOpacity
// //                 style={styles.dateBox}
// //                 activeOpacity={0.7}
// //                 onPress={() => setShowEndPicker(true)}
// //               >
// //                 <Icon
// //                   name="event-available"
// //                   size={20}
// //                   color="#64748B"
// //                 />

// //                 <View style={styles.dateTextContainer}>
// //                   <Text style={styles.dateLabel}>
// //                     End Date
// //                   </Text>

// //                   <Text style={styles.dateValueText}>
// //                     {endDate
// //                       ? endDate.toDateString()
// //                       : "Select Date"}
// //                   </Text>
// //                 </View>
// //               </TouchableOpacity>
// //             </View>

// //             {showStartPicker && (
// //               <DateTimePicker
// //                 value={startDate || new Date()}
// //                 mode="date"
// //                 display="calendar"
// //                 onChange={(event, date) => {
// //                   setShowStartPicker(false);
// //                   if (date) setStartDate(date);
// //                 }}
// //               />
// //             )}

// //             {showEndPicker && (
// //               <DateTimePicker
// //                 value={endDate || new Date()}
// //                 mode="date"
// //                 display="calendar"
// //                 minimumDate={startDate || undefined}
// //                 onChange={(event, date) => {
// //                   setShowEndPicker(false);
// //                   if (date) setEndDate(date);
// //                 }}
// //               />
// //             )}
// //           </View>
// //         )}

// //         {/* LEGEND */}
// //         <View style={styles.legendCard}>
// //           <Text style={styles.cardLabel}>
// //             SLOT STATUS
// //           </Text>

// //           <View style={styles.legendRow}>
// //             <View style={styles.legendItem}>
// //               <View
// //                 style={[
// //                   styles.legendColor,
// //                   { backgroundColor: STATUS_COLORS.green },
// //                 ]}
// //               />
// //               <Text style={styles.legendText}>
// //                 Available
// //               </Text>
// //             </View>

// //             <View style={styles.legendItem}>
// //               <View
// //                 style={[
// //                   styles.legendColor,
// //                   { backgroundColor: STATUS_COLORS.red },
// //                 ]}
// //               />
// //               <Text style={styles.legendText}>
// //                 Booked
// //               </Text>
// //             </View>

// //             <View style={styles.legendItem}>
// //               <View
// //                 style={[
// //                   styles.legendColor,
// //                   { backgroundColor: STATUS_COLORS.yellow },
// //                 ]}
// //               />
// //               <Text style={styles.legendText}>
// //                 Re/Pre-Schedule
// //               </Text>
// //             </View>
// //           </View>
// //         </View>

// //         {/* WEEKLY SCHEDULE */}
// //         <View style={styles.gridCard}>
// //           <View style={styles.gridHeaderRow}>
// //             <Text style={styles.cardLabel}>
// //               WEEKLY SCHEDULE
// //             </Text>

// //             <Text style={styles.gridSubtext}>
// //               Tap available slots to select
// //             </Text>
// //           </View>

// //           {loadingSchedule ? (
// //             <View style={styles.scheduleLoader}>
// //               <ActivityIndicator
// //                 size="large"
// //                 color={PRIMARY_COLOR}
// //               />

// //               <Text style={styles.loadingText}>
// //                 Loading schedule...
// //               </Text>
// //             </View>
// //           ) : (
// //             <>
// //               {/* DAYS HEADER */}
// //               <View style={styles.tableHeaderRow}>
// //                 <View style={styles.timeHeaderCol} />

// //                 {days.map((day) => (
// //                   <TouchableOpacity
// //                     key={day}
// //                     style={styles.dayHeaderCol}
// //                     activeOpacity={0.7}
// //                     onPress={() => toggleDay(day)}
// //                   >
// //                     <Text style={styles.dayHeaderText}>
// //                       {day}
// //                     </Text>
// //                   </TouchableOpacity>
// //                 ))}
// //               </View>

// //               {/* TIME ROWS */}
// //               {timeSlots.map((time) => {
// //                 const shortTime = time
// //                   .replace(":00", "")
// //                   .replace(" ", "");

// //                 return (
// //                   <View key={time} style={styles.tableRow}>
// //                     <TouchableOpacity
// //                       style={styles.timeHeaderCol}
// //                       activeOpacity={0.7}
// //                       onPress={() => toggleTime(time)}
// //                     >
// //                       <Text style={styles.timeText}>
// //                         {shortTime}
// //                       </Text>
// //                     </TouchableOpacity>

// //                     {days.map((day) =>
// //                       renderCell(day, time)
// //                     )}
// //                   </View>
// //                 );
// //               })}
// //             </>
// //           )}
// //         </View>

// //         {/* ACTION BUTTONS */}
// //         <View style={styles.buttonRow}>
// //           <TouchableOpacity
// //             style={styles.secondaryBtn}
// //             activeOpacity={0.8}
// //             onPress={clearAll}
// //             disabled={saving}
// //           >
// //             <Text style={styles.secondaryText}>
// //               Clear All
// //             </Text>
// //           </TouchableOpacity>

// //           <TouchableOpacity
// //             style={[
// //               styles.primaryBtn,
// //               saving && { opacity: 0.6 },
// //             ]}
// //             activeOpacity={0.85}
// //             disabled={saving}
// //             onPress={handleSave}
// //           >
// //             {saving ? (
// //               <ActivityIndicator color="#FFFFFF" />
// //             ) : (
// //               <>
// //                 <Icon
// //                   name="check-circle"
// //                   size={18}
// //                   color="#FFFFFF"
// //                   style={{ marginRight: 6 }}
// //                 />

// //                 <Text style={styles.primaryText}>
// //                   Save Schedule
// //                 </Text>
// //               </>
// //             )}
// //           </TouchableOpacity>
// //         </View>
// //       </ScrollView>

// //       {/* BOTTOM NAVIGATION */}
// //       <View style={styles.bottomNav}>
// //         <TouchableOpacity
// //           style={styles.navItem}
// //           activeOpacity={0.7}
// //         >
// //           <View style={styles.activeTabIndicator}>
// //             <Icon
// //               name="calendar-month"
// //               size={22}
// //               color={PRIMARY_COLOR}
// //             />
// //           </View>

// //           <Text style={styles.activeTab}>
// //             Schedule
// //           </Text>
// //         </TouchableOpacity>

// //         <TouchableOpacity
// //           style={styles.navItem}
// //           activeOpacity={0.7}
// //           onPress={() => navigation.navigate("StudentAddCourses")}
// //         >
// //           <Icon name="library-add" size={22} color="#94A3B8" />
// //           <Text style={styles.inactiveTab}>Add Courses</Text>
// //         </TouchableOpacity>

// //         <TouchableOpacity
// //           style={styles.navItem}
// //           activeOpacity={0.7}
// //           onPress={() => navigation.navigate("StudentCourses")}
// //         >
// //           <Icon name="menu-book" size={22} color="#94A3B8" />
// //           <Text style={styles.inactiveTab}>Courses</Text>
// //         </TouchableOpacity>

// //         <TouchableOpacity
// //           style={styles.navItem}
// //           activeOpacity={0.7}
// //           onPress={() => navigation.navigate("StudentAllClasses")}
// //         >
// //           <Icon name="school" size={22} color="#94A3B8" />
// //           <Text style={styles.inactiveTab}>Classes</Text>
// //         </TouchableOpacity>
// //       </View>
// //     </SafeAreaView>
// //   );
// // };

// // export default StudentHome;

// // // =========================================
// // // STYLES
// // // =========================================

// // const styles = StyleSheet.create({
// //   container: {
// //     flex: 1,
// //     backgroundColor: "#F8FAFC",
// //   },

// //   scrollContainer: {
// //     flex: 1,
// //   },

// //   scrollContent: {
// //     paddingHorizontal: 16,
// //     paddingTop: 16,
// //     paddingBottom: 110,
// //   },

// //   header: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "space-between",
// //     backgroundColor: "#FFFFFF",
// //     paddingHorizontal: 16,
// //     paddingVertical: 12,
// //     borderBottomWidth: 1,
// //     borderBottomColor: "#F1F5F9",
// //     ...Platform.select({
// //       ios: {
// //         shadowColor: "#0F172A",
// //         shadowOffset: { width: 0, height: 2 },
// //         shadowOpacity: 0.04,
// //         shadowRadius: 8,
// //       },
// //       android: {
// //         elevation: 2,
// //       },
// //     }),
// //   },

// //   rightIconsContainer: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     gap: 8,
// //   },

// //   iconButton: {
// //     width: 40,
// //     height: 40,
// //     borderRadius: 12,
// //     backgroundColor: "#F8FAFC",
// //     alignItems: "center",
// //     justifyContent: "center",
// //   },

// //   headerCenter: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //   },

// //   logoImage: {
// //     width: 32,
// //     height: 32,
// //     resizeMode: "contain",
// //     marginRight: 8,
// //   },

// //   logoText: {
// //     fontSize: 16,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //     letterSpacing: -0.3,
// //   },

// //   notificationContainer: {
// //     position: "relative",
// //   },

// //   badge: {
// //     position: "absolute",
// //     top: 2,
// //     right: 2,
// //     minWidth: 18,
// //     height: 18,
// //     borderRadius: 9,
// //     backgroundColor: "#EF4444",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     paddingHorizontal: 4,
// //     borderWidth: 2,
// //     borderColor: "#FFFFFF",
// //   },

// //   badgeText: {
// //     color: "#FFFFFF",
// //     fontSize: 9,
// //     fontWeight: "700",
// //   },

// //   sectionHeader: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "space-between",
// //     marginBottom: 16,
// //   },

// //   welcomeTitle: {
// //     fontSize: 20,
// //     fontWeight: "800",
// //     color: "#0F172A",
// //     letterSpacing: -0.4,
// //   },

// //   welcomeSubtitle: {
// //     fontSize: 13,
// //     color: "#64748B",
// //     marginTop: 2,
// //   },

// //   countBadge: {
// //     backgroundColor: "#EFF6FF",
// //     paddingHorizontal: 10,
// //     paddingVertical: 6,
// //     borderRadius: 20,
// //     borderWidth: 1,
// //     borderColor: "#DBEAFE",
// //   },

// //   countBadgeText: {
// //     fontSize: 12,
// //     fontWeight: "600",
// //     color: PRIMARY_COLOR,
// //   },

// //   cardLabel: {
// //     fontSize: 11,
// //     fontWeight: "700",
// //     color: "#94A3B8",
// //     letterSpacing: 0.8,
// //   },

// //   dateSectionCard: {
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 16,
// //     padding: 14,
// //     marginBottom: 16,
// //     borderWidth: 1,
// //     borderColor: "#F1F5F9",
// //   },

// //   dateRow: {
// //     flexDirection: "row",
// //     marginTop: 10,
// //     gap: 10,
// //   },

// //   dateBox: {
// //     flex: 1,
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: "#F8FAFC",
// //     paddingVertical: 10,
// //     paddingHorizontal: 12,
// //     borderRadius: 12,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //   },

// //   dateTextContainer: {
// //     marginLeft: 8,
// //   },

// //   dateLabel: {
// //     fontSize: 10,
// //     color: "#94A3B8",
// //     fontWeight: "600",
// //     textTransform: "uppercase",
// //   },

// //   dateValueText: {
// //     fontSize: 12,
// //     fontWeight: "600",
// //     color: "#1E293B",
// //     marginTop: 1,
// //   },

// //   legendCard: {
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 16,
// //     padding: 14,
// //     marginBottom: 16,
// //     borderWidth: 1,
// //     borderColor: "#F1F5F9",
// //   },

// //   legendRow: {
// //     flexDirection: "row",
// //     justifyContent: "space-between",
// //     alignItems: "center",
// //     marginTop: 12,
// //     flexWrap: "wrap",
// //     gap: 10,
// //   },

// //   legendItem: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     gap: 6,
// //   },

// //   legendColor: {
// //     width: 13,
// //     height: 13,
// //     borderRadius: 4,
// //   },

// //   legendText: {
// //     fontSize: 11,
// //     color: "#475569",
// //     fontWeight: "600",
// //   },

// //   gridCard: {
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 16,
// //     padding: 12,
// //     borderWidth: 1,
// //     borderColor: "#F1F5F9",
// //   },

// //   gridHeaderRow: {
// //     flexDirection: "row",
// //     justifyContent: "space-between",
// //     alignItems: "center",
// //     marginBottom: 12,
// //     paddingHorizontal: 2,
// //   },

// //   gridSubtext: {
// //     fontSize: 11,
// //     color: "#94A3B8",
// //   },

// //   tableHeaderRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     paddingBottom: 8,
// //     borderBottomWidth: 1,
// //     borderBottomColor: "#F1F5F9",
// //     marginBottom: 4,
// //   },

// //   timeHeaderCol: {
// //     width: 62,
// //     justifyContent: "center",
// //   },

// //   dayHeaderCol: {
// //     flex: 1,
// //     alignItems: "center",
// //   },

// //   dayHeaderText: {
// //     fontSize: 11,
// //     fontWeight: "700",
// //     color: "#475569",
// //   },

// //   tableRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     paddingVertical: 3,
// //   },

// //   timeText: {
// //     fontSize: 10,
// //     fontWeight: "600",
// //     color: "#64748B",
// //   },

// //   cell: {
// //     flex: 1,
// //     height: 30,
// //     borderRadius: 8,
// //     marginHorizontal: 2,
// //     justifyContent: "center",
// //     alignItems: "center",
// //   },

// //   cellDot: {
// //     width: 4,
// //     height: 4,
// //     borderRadius: 2,
// //     backgroundColor: "#CBD5E1",
// //   },

// //   scheduleLoader: {
// //     paddingVertical: 50,
// //     alignItems: "center",
// //     justifyContent: "center",
// //   },

// //   loadingText: {
// //     marginTop: 10,
// //     fontSize: 13,
// //     color: "#64748B",
// //   },

// //   buttonRow: {
// //     flexDirection: "row",
// //     marginTop: 20,
// //     gap: 12,
// //   },

// //   primaryBtn: {
// //     flex: 2,
// //     flexDirection: "row",
// //     backgroundColor: PRIMARY_COLOR,
// //     paddingVertical: 14,
// //     borderRadius: 12,
// //     alignItems: "center",
// //     justifyContent: "center",
// //     ...Platform.select({
// //       ios: {
// //         shadowColor: PRIMARY_COLOR,
// //         shadowOffset: { width: 0, height: 4 },
// //         shadowOpacity: 0.25,
// //         shadowRadius: 8,
// //       },
// //       android: {
// //         elevation: 3,
// //       },
// //     }),
// //   },

// //   secondaryBtn: {
// //     flex: 1,
// //     borderWidth: 1,
// //     borderColor: "#CBD5E1",
// //     backgroundColor: "#FFFFFF",
// //     paddingVertical: 14,
// //     borderRadius: 12,
// //     alignItems: "center",
// //     justifyContent: "center",
// //   },

// //   primaryText: {
// //     color: "#FFFFFF",
// //     fontWeight: "700",
// //     fontSize: 14,
// //   },

// //   secondaryText: {
// //     color: "#475569",
// //     fontWeight: "600",
// //     fontSize: 14,
// //   },

// //   bottomNav: {
// //     flexDirection: "row",
// //     justifyContent: "space-around",
// //     alignItems: "center",
// //     paddingVertical: 8,
// //     backgroundColor: "#FFFFFF",
// //     borderTopWidth: 1,
// //     borderTopColor: "#F1F5F9",
// //     position: "absolute",
// //     bottom: 0,
// //     width: "100%",
// //     ...Platform.select({
// //       ios: {
// //         shadowColor: "#0F172A",
// //         shadowOffset: { width: 0, height: -4 },
// //         shadowOpacity: 0.04,
// //         shadowRadius: 8,
// //       },
// //       android: {
// //         elevation: 8,
// //       },
// //     }),
// //   },

// //   navItem: {
// //     alignItems: "center",
// //     justifyContent: "center",
// //     flex: 1,
// //   },

// //   activeTabIndicator: {
// //     backgroundColor: "#EFF6FF",
// //     paddingHorizontal: 12,
// //     paddingVertical: 2,
// //     borderRadius: 12,
// //   },

// //   activeTab: {
// //     fontSize: 11,
// //     color: PRIMARY_COLOR,
// //     fontWeight: "700",
// //     marginTop: 3,
// //   },

// //   inactiveTab: {
// //     fontSize: 11,
// //     color: "#94A3B8",
// //     fontWeight: "500",
// //     marginTop: 3,
// //   },
// // });

















































// // // import React, { useEffect, useCallback, useState } from "react";
// // // import {
// // //   View,
// // //   Text,
// // //   StyleSheet,
// // //   SafeAreaView,
// // //   TouchableOpacity,
// // //   ScrollView,
// // //   Image,
// // //   Alert,
// // //   StatusBar,
// // //   Platform,
// // //   ActivityIndicator,
// // // } from "react-native";

// // // import Icon from "react-native-vector-icons/MaterialIcons";
// // // import DateTimePicker from "@react-native-community/datetimepicker";
// // // import AsyncStorage from "@react-native-async-storage/async-storage";

// // // import { useFocusEffect } from "@react-navigation/native";

// // // import colors from "../utils/colors";
// // // import {BASE_URL, apiFetch} from "../../config/api";

// // // const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// // // const timeSlots = [
// // //   "8:00-9:00 am",
// // //   "9:00-10:00 am",
// // //   "10:00-11:00 am",
// // //   "11:00-12:00 pm",
// // //   "12:00-1:00 pm",
// // //   "1:00-2:00 pm",
// // //   "2:00-3:00 pm",
// // //   "3:00-4:00 pm",
// // //   "4:00-5:00 pm",
// // //   "5:00-6:00 pm",
// // //   "6:00-7:00 pm",
// // //   "7:00-8:00 pm",
// // //   "8:00-9:00 pm",
// // //   "9:00-10:00 pm",
// // // ];

// // // const PRIMARY_COLOR = colors.primary || "#1E8E7E";

// // // const STATUS_COLORS = {
// // //   green: "#16A34A",
// // //   red: "#EF4444",
// // //   yellow: "#EAB308",
// // //   grey: "#E2E8F0",
// // // };

// // // const StudentHome = ({ navigation }) => {
// // //   // =========================================
// // //   // STATES
// // //   // =========================================

// // //   const [schedule, setSchedule] = useState({});
// // //   const [slotStatuses, setSlotStatuses] = useState({});
// // //   const [slotDetails, setSlotDetails] = useState({});

// // //   const [teachMode, setTeachMode] = useState("full");

// // //   const [startDate, setStartDate] = useState(null);
// // //   const [endDate, setEndDate] = useState(null);

// // //   const [showStartPicker, setShowStartPicker] = useState(false);
// // //   const [showEndPicker, setShowEndPicker] = useState(false);

// // //   const [notificationCount, setNotificationCount] = useState(0);
// // //   const [loadingSchedule, setLoadingSchedule] = useState(false);
// // //   const [saving, setSaving] = useState(false);

// // //   // =========================================
// // //   // NORMALIZE DAY
// // //   // =========================================

// // //   const normalizeDay = (day) => {
// // //     if (!day) return "";

// // //     const value = String(day).trim().toLowerCase();

// // //     if (value.startsWith("mon")) return "Mon";
// // //     if (value.startsWith("tue")) return "Tue";
// // //     if (value.startsWith("wed")) return "Wed";
// // //     if (value.startsWith("thu")) return "Thu";
// // //     if (value.startsWith("fri")) return "Fri";
// // //     if (value.startsWith("sat")) return "Sat";
// // //     if (value.startsWith("sun")) return "Sun";

// // //     return day;
// // //   };

// // //   // =========================================
// // //   // NORMALIZE TIME
// // //   // =========================================

// // //   const normalizeTime = (raw) => {
// // //     if (!raw) return "";

// // //     let value = String(raw).trim().toLowerCase();

// // //     // Remove day prefix if present:
// // //     // Fri, 10:00-11:00 am
// // //     if (value.includes(", ")) {
// // //       value = value.substring(value.indexOf(", ") + 2);
// // //     }

// // //     return value
// // //       .replace(/–/g, "-")
// // //       .replace(/—/g, "-")
// // //       .replace(/\s+/g, "");
// // //   };

// // //   // =========================================
// // //   // GET SLOT KEY
// // //   // =========================================

// // //   const getSlotKey = (day, time) => {
// // //     return `${normalizeDay(day)}-${normalizeTime(time)}`;
// // //   };

// // //   // =========================================
// // //   // GET SLOT STATUS
// // //   // =========================================

// // //   const getSlotStatus = (day, time) => {
// // //     const key = getSlotKey(day, time);

// // //     return slotStatuses[key] || "grey";
// // //   };

// // //   // =========================================
// // //   // LOAD SCHEDULE WHEN SCREEN OPENS
// // //   // =========================================

// // //   useFocusEffect(
// // //     useCallback(() => {
// // //       fetchSchedule();
// // //       fetchNotificationCount();
// // //     }, [])
// // //   );

// // //   // =========================================
// // //   // FETCH STUDENT SCHEDULE
// // //   // =========================================

// // //   const fetchSchedule = async () => {
// // //     try {
// // //       setLoadingSchedule(true);

// // //       const token = await AsyncStorage.getItem("token");

// // //       if (!token) return;

// // //       const response = await apiFetch(
// // //         `${BASE_URL}/Student/get-student-schedules`,
// // //         {
// // //           method: "GET",
// // //           headers: {
// // //             Authorization: `Bearer ${token}`,
// // //             Accept: "application/json",
// // //           },
// // //         }
// // //       );

// // //       const data = await response.json();

// // //       console.log("FETCHED STUDENT SCHEDULE:", data);

// // //       if (!response.ok || !Array.isArray(data)) {
// // //         console.log("Unable to load student schedule:", data);
// // //         return;
// // //       }

// // //       const loadedSchedule = {};
// // //       const loadedStatuses = {};
// // //       const loadedDetails = {};

// // //       data.forEach((item) => {
// // //         const key = getSlotKey(item.day, item.time);

// // //         // Slot exists in student's saved schedule
// // //         loadedSchedule[key] = true;

// // //         // Backend returns green, red or yellow
// // //         let status = String(item.slot_status || "green").toLowerCase();

// // //         // Fallback if backend returns request_type
// // //         if (
// // //           item.request_type === "Reschedule" ||
// // //           item.request_type === "Preschedule"
// // //         ) {
// // //           status = "yellow";
// // //         } else if (
// // //           item.request_type &&
// // //           item.request_type !== "Normal"
// // //         ) {
// // //           status = status === "green" ? "red" : status;
// // //         }

// // //         if (!["green", "red", "yellow"].includes(status)) {
// // //           status = "green";
// // //         }

// // //         loadedStatuses[key] = status;

// // //         loadedDetails[key] = {
// // //           requestId: item.request_id,
// // //           requestType: item.request_type,
// // //           scheduleId: item.id,
// // //         };
// // //       });

// // //       setSchedule(loadedSchedule);
// // //       setSlotStatuses(loadedStatuses);
// // //       setSlotDetails(loadedDetails);

// // //       const hasSpecificTime = data.some(
// // //         (item) =>
// // //           item.type &&
// // //           item.type.toLowerCase() === "specific time"
// // //       );

// // //       if (hasSpecificTime) {
// // //         setTeachMode("specific");

// // //         const firstSpecific = data.find(
// // //           (item) =>
// // //             item.type &&
// // //             item.type.toLowerCase() === "specific time"
// // //         );

// // //         if (firstSpecific?.startDate) {
// // //           setStartDate(new Date(firstSpecific.startDate));
// // //         }

// // //         if (firstSpecific?.endDate) {
// // //           setEndDate(new Date(firstSpecific.endDate));
// // //         }
// // //       } else {
// // //         setTeachMode("full");
// // //       }
// // //     } catch (error) {
// // //       console.log("FETCH SCHEDULE ERROR:", error);
// // //     } finally {
// // //       setLoadingSchedule(false);
// // //     }
// // //   };

// // //   // =========================================
// // //   // FETCH NOTIFICATION COUNT
// // //   // =========================================

// // //   const fetchNotificationCount = async () => {
// // //     try {
// // //       const token = await AsyncStorage.getItem("token");

// // //       if (!token) return;

// // //       const response = await apiFetch(
// // //         `${BASE_URL}/Student/notification-badge-count`,
// // //         {
// // //           method: "GET",
// // //           headers: {
// // //             Authorization: `Bearer ${token}`,
// // //           },
// // //         }
// // //       );

// // //       const data = await response.json();

// // //       console.log("Notification Count:", data);

// // //       if (response.ok) {
// // //         setNotificationCount(data.count || 0);
// // //       }
// // //     } catch (error) {
// // //       console.log("Notification Count Error:", error);
// // //     }
// // //   };

// // //   // =========================================
// // //   // CHECK IF SLOT IS BOOKED
// // //   // =========================================

// // //   const isBookedSlot = (day, time) => {
// // //     const status = getSlotStatus(day, time);

// // //     return status === "red" || status === "yellow";
// // //   };

// // //   // =========================================
// // //   // TOGGLE SINGLE SLOT
// // //   // =========================================

// // //   const toggleSlot = (day, time) => {
// // //     if (isBookedSlot(day, time)) {
// // //       const status = getSlotStatus(day, time);

// // //       Alert.alert(
// // //         "Slot Booked",
// // //         status === "yellow"
// // //           ? "This slot has a Re-Schedule or Pre-Schedule class and cannot be changed."
// // //           : "This slot already has a booked class and cannot be changed."
// // //       );

// // //       return;
// // //     }

// // //     const key = getSlotKey(day, time);

// // //     setSchedule((prev) => ({
// // //       ...prev,
// // //       [key]: !prev[key],
// // //     }));
// // //   };

// // //   // =========================================
// // //   // TOGGLE ALL SLOTS FOR A DAY
// // //   // =========================================

// // //   const toggleDay = (day) => {
// // //     const editableTimes = timeSlots.filter(
// // //       (time) => !isBookedSlot(day, time)
// // //     );

// // //     if (editableTimes.length === 0) return;

// // //     setSchedule((prev) => {
// // //       const allSelected = editableTimes.every((time) => {
// // //         const key = getSlotKey(day, time);
// // //         return prev[key] === true;
// // //       });

// // //       const updatedSchedule = { ...prev };

// // //       editableTimes.forEach((time) => {
// // //         const key = getSlotKey(day, time);

// // //         updatedSchedule[key] = !allSelected;
// // //       });

// // //       return updatedSchedule;
// // //     });
// // //   };

// // //   // =========================================
// // //   // TOGGLE ALL DAYS FOR A TIME
// // //   // =========================================

// // //   const toggleTime = (time) => {
// // //     const editableDays = days.filter(
// // //       (day) => !isBookedSlot(day, time)
// // //     );

// // //     if (editableDays.length === 0) return;

// // //     setSchedule((prev) => {
// // //       const allSelected = editableDays.every((day) => {
// // //         const key = getSlotKey(day, time);
// // //         return prev[key] === true;
// // //       });

// // //       const updatedSchedule = { ...prev };

// // //       editableDays.forEach((day) => {
// // //         const key = getSlotKey(day, time);

// // //         updatedSchedule[key] = !allSelected;
// // //       });

// // //       return updatedSchedule;
// // //     });
// // //   };

// // //   // =========================================
// // //   // GET SELECTED SLOTS
// // //   // =========================================

// // //   const getSelectedSlots = () => {
// // //     const selected = [];

// // //     Object.keys(schedule).forEach((key) => {
// // //       if (schedule[key]) {
// // //         // Do not send booked slots as editable availability
// // //         if (
// // //           slotStatuses[key] === "red" ||
// // //           slotStatuses[key] === "yellow"
// // //         ) {
// // //           return;
// // //         }

// // //         const separatorIndex = key.indexOf("-");

// // //         const day = key.substring(0, separatorIndex);
// // //         const normalizedTime = key.substring(separatorIndex + 1);

// // //         // Use original grid time value for API payload
// // //         const originalTime = timeSlots.find(
// // //           (time) => normalizeTime(time) === normalizedTime
// // //         );

// // //         if (originalTime) {
// // //           selected.push({
// // //             day,
// // //             time: originalTime,
// // //           });
// // //         }
// // //       }
// // //     });

// // //     return selected;
// // //   };

// // //   // =========================================
// // //   // FORMAT DATE AS "yyyy-MM-dd" (LOCAL)
// // //   // Backend DateOnly fields expect this format.
// // //   // =========================================

// // //   const formatDateOnly = (date) => {
// // //     if (!date) return null;

// // //     const year = date.getFullYear();
// // //     const month = String(date.getMonth() + 1).padStart(2, "0");
// // //     const day = String(date.getDate()).padStart(2, "0");

// // //     return `${year}-${month}-${day}`;
// // //   };

// // //   // =========================================
// // //   // SAVE SCHEDULE
// // //   // =========================================

// // //   const handleSave = async () => {
// // //     try {
// // //       if (saving) return;

// // //       const token = await AsyncStorage.getItem("token");

// // //       if (!token) {
// // //         Alert.alert("Error", "User not logged in");
// // //         return;
// // //       }

// // //       const selectedSlots = getSelectedSlots();

// // //       if (selectedSlots.length === 0) {
// // //         Alert.alert("Error", "Please select schedule slots");
// // //         return;
// // //       }

// // //       if (teachMode === "specific") {
// // //         if (!startDate || !endDate) {
// // //           Alert.alert(
// // //             "Error",
// // //             "Please select start and end date"
// // //           );
// // //           return;
// // //         }

// // //         if (endDate < startDate) {
// // //           Alert.alert(
// // //             "Error",
// // //             "End date cannot be earlier than start date"
// // //           );
// // //           return;
// // //         }
// // //       }

// // //       const payload = {
// // //         availabilityType:
// // //           teachMode === "specific" ? "specific" : "full",

// // //         // Backend expects DateOnly ("yyyy-MM-dd").
// // //         // Use LOCAL date parts — toISOString() converts to
// // //         // UTC and can shift the date one day back.
// // //         startDate:
// // //           teachMode === "specific"
// // //             ? formatDateOnly(startDate)
// // //             : null,

// // //         endDate:
// // //           teachMode === "specific"
// // //             ? formatDateOnly(endDate)
// // //             : null,

// // //         slots: selectedSlots,
// // //       };

// // //       console.log("SAVE PAYLOAD:", JSON.stringify(payload));

// // //       setSaving(true);

// // //       const response = await apiFetch(
// // //         `${BASE_URL}/Student/save-student-schedule`,
// // //         {
// // //           method: "POST",
// // //           headers: {
// // //             "Content-Type": "application/json",
// // //             Authorization: `Bearer ${token}`,
// // //           },
// // //           body: JSON.stringify(payload),
// // //         }
// // //       );

// // //       const text = await response.text();

// // //       console.log("SAVE RESPONSE:", text);

// // //       let data = {};

// // //       try {
// // //         data = text ? JSON.parse(text) : {};
// // //       } catch {
// // //         data = { message: text };
// // //       }

// // //       if (response.ok) {
// // //         Alert.alert(
// // //           "Success",
// // //           data.message || "Schedule saved successfully."
// // //         );

// // //         await fetchSchedule();
// // //       } else {
// // //         Alert.alert(
// // //           "Error",
// // //           data.message || "Failed to save schedule."
// // //         );
// // //       }
// // //     } catch (error) {
// // //       console.log("SAVE ERROR:", error);
// // //       Alert.alert("Error", error.message);
// // //     } finally {
// // //       setSaving(false);
// // //     }
// // //   };

// // //   // =========================================
// // //   // CLEAR EDITABLE SLOTS
// // //   // =========================================

// // //   const clearAll = () => {
// // //     setSchedule((prev) => {
// // //       const updated = { ...prev };

// // //       Object.keys(updated).forEach((key) => {
// // //         if (
// // //           slotStatuses[key] !== "red" &&
// // //           slotStatuses[key] !== "yellow"
// // //         ) {
// // //           updated[key] = false;
// // //         }
// // //       });

// // //       return updated;
// // //     });
// // //   };

// // //   // =========================================
// // //   // SELECTED SLOT COUNT
// // //   // =========================================

// // //   const selectedCount = Object.keys(schedule).filter((key) => {
// // //     return (
// // //       schedule[key] === true &&
// // //       slotStatuses[key] !== "red" &&
// // //       slotStatuses[key] !== "yellow"
// // //     );
// // //   }).length;

// // //   // =========================================
// // //   // RENDER SLOT CELL
// // //   // =========================================

// // //   const renderCell = (day, time) => {
// // //     const key = getSlotKey(day, time);

// // //     const selected = schedule[key] === true;
// // //     const status = getSlotStatus(day, time);

// // //     let backgroundColor = STATUS_COLORS.grey;
// // //     let iconName = null;
// // //     let iconColor = "#FFFFFF";

// // //     if (status === "green" && selected) {
// // //       backgroundColor = STATUS_COLORS.green;
// // //       iconName = "check";
// // //     } else if (status === "red") {
// // //       backgroundColor = STATUS_COLORS.red;
// // //       iconName = "lock";
// // //     } else if (status === "yellow") {
// // //       backgroundColor = STATUS_COLORS.yellow;
// // //       iconName = "event-repeat";
// // //     } else if (selected) {
// // //       backgroundColor = STATUS_COLORS.green;
// // //       iconName = "check";
// // //     }

// // //     return (
// // //       <TouchableOpacity
// // //         key={key}
// // //         activeOpacity={0.75}
// // //         style={[
// // //           styles.cell,
// // //           { backgroundColor },
// // //         ]}
// // //         onPress={() => toggleSlot(day, time)}
// // //       >
// // //         {iconName ? (
// // //           <Icon
// // //             name={iconName}
// // //             size={13}
// // //             color={iconColor}
// // //           />
// // //         ) : (
// // //           <View style={styles.cellDot} />
// // //         )}
// // //       </TouchableOpacity>
// // //     );
// // //   };

// // //   // =========================================
// // //   // MAIN UI
// // //   // =========================================

// // //   return (
// // //     <SafeAreaView style={styles.container}>
// // //       <StatusBar
// // //         barStyle="dark-content"
// // //         backgroundColor="#FFFFFF"
// // //       />

// // //       {/* HEADER */}
// // //       <View style={styles.header}>
// // //         <TouchableOpacity
// // //           style={styles.iconButton}
// // //           onPress={() => navigation.navigate("StudentDrawer")}
// // //           hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // //         >
// // //           <Icon name="menu" size={24} color="#1E293B" />
// // //         </TouchableOpacity>

// // //         <View style={styles.headerCenter}>
// // //           <Image
// // //             source={require("../../../assets/images/logo.png")}
// // //             style={styles.logoImage}
// // //           />

// // //           <Text style={styles.logoText}>
// // //             House of Tutor
// // //           </Text>
// // //         </View>

// // //         <View style={styles.rightIconsContainer}>
// // //           <TouchableOpacity
// // //             style={styles.iconButton}
// // //             onPress={() => navigation.navigate("StudentAddFiend")}
// // //             hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // //           >
// // //             <Icon name="person-add" size={24} color="#1E293B" />
// // //           </TouchableOpacity>

// // //           <View style={styles.notificationContainer}>
// // //             <TouchableOpacity
// // //               style={styles.iconButton}
// // //               onPress={() => navigation.navigate("Notification")}
// // //               hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // //             >
// // //               <Icon
// // //                 name="notifications-none"
// // //                 size={24}
// // //                 color="#1E293B"
// // //               />
// // //             </TouchableOpacity>

// // //             {notificationCount > 0 && (
// // //               <View style={styles.badge}>
// // //                 <Text style={styles.badgeText}>
// // //                   {notificationCount > 99
// // //                     ? "99+"
// // //                     : notificationCount}
// // //                 </Text>
// // //               </View>
// // //             )}
// // //           </View>
// // //         </View>
// // //       </View>

// // //       {/* MAIN CONTENT */}
// // //       <ScrollView
// // //         style={styles.scrollContainer}
// // //         contentContainerStyle={styles.scrollContent}
// // //         showsVerticalScrollIndicator={false}
// // //       >
// // //         {/* TITLE */}
// // //         <View style={styles.sectionHeader}>
// // //           <View>
// // //             <Text style={styles.welcomeTitle}>
// // //               Manage Availability
// // //             </Text>

// // //             <Text style={styles.welcomeSubtitle}>
// // //               Select the time slots you are available for learning
// // //             </Text>
// // //           </View>

// // //           {selectedCount > 0 && (
// // //             <View style={styles.countBadge}>
// // //               <Text style={styles.countBadgeText}>
// // //                 {selectedCount} Selected
// // //               </Text>
// // //             </View>
// // //           )}
// // //         </View>

// // //         {/* DATE PICKERS */}
// // //         {teachMode === "specific" && (
// // //           <View style={styles.dateSectionCard}>
// // //             <Text style={styles.cardLabel}>
// // //               SELECT DATE RANGE
// // //             </Text>

// // //             <View style={styles.dateRow}>
// // //               <TouchableOpacity
// // //                 style={styles.dateBox}
// // //                 activeOpacity={0.7}
// // //                 onPress={() => setShowStartPicker(true)}
// // //               >
// // //                 <Icon name="event" size={20} color="#64748B" />

// // //                 <View style={styles.dateTextContainer}>
// // //                   <Text style={styles.dateLabel}>
// // //                     Start Date
// // //                   </Text>

// // //                   <Text style={styles.dateValueText}>
// // //                     {startDate
// // //                       ? startDate.toDateString()
// // //                       : "Select Date"}
// // //                   </Text>
// // //                 </View>
// // //               </TouchableOpacity>

// // //               <TouchableOpacity
// // //                 style={styles.dateBox}
// // //                 activeOpacity={0.7}
// // //                 onPress={() => setShowEndPicker(true)}
// // //               >
// // //                 <Icon
// // //                   name="event-available"
// // //                   size={20}
// // //                   color="#64748B"
// // //                 />

// // //                 <View style={styles.dateTextContainer}>
// // //                   <Text style={styles.dateLabel}>
// // //                     End Date
// // //                   </Text>

// // //                   <Text style={styles.dateValueText}>
// // //                     {endDate
// // //                       ? endDate.toDateString()
// // //                       : "Select Date"}
// // //                   </Text>
// // //                 </View>
// // //               </TouchableOpacity>
// // //             </View>

// // //             {showStartPicker && (
// // //               <DateTimePicker
// // //                 value={startDate || new Date()}
// // //                 mode="date"
// // //                 display="calendar"
// // //                 onChange={(event, date) => {
// // //                   setShowStartPicker(false);
// // //                   if (date) setStartDate(date);
// // //                 }}
// // //               />
// // //             )}

// // //             {showEndPicker && (
// // //               <DateTimePicker
// // //                 value={endDate || new Date()}
// // //                 mode="date"
// // //                 display="calendar"
// // //                 minimumDate={startDate || undefined}
// // //                 onChange={(event, date) => {
// // //                   setShowEndPicker(false);
// // //                   if (date) setEndDate(date);
// // //                 }}
// // //               />
// // //             )}
// // //           </View>
// // //         )}

// // //         {/* LEGEND */}
// // //         <View style={styles.legendCard}>
// // //           <Text style={styles.cardLabel}>
// // //             SLOT STATUS
// // //           </Text>

// // //           <View style={styles.legendRow}>
// // //             <View style={styles.legendItem}>
// // //               <View
// // //                 style={[
// // //                   styles.legendColor,
// // //                   { backgroundColor: STATUS_COLORS.green },
// // //                 ]}
// // //               />
// // //               <Text style={styles.legendText}>
// // //                 Available
// // //               </Text>
// // //             </View>

// // //             <View style={styles.legendItem}>
// // //               <View
// // //                 style={[
// // //                   styles.legendColor,
// // //                   { backgroundColor: STATUS_COLORS.red },
// // //                 ]}
// // //               />
// // //               <Text style={styles.legendText}>
// // //                 Booked
// // //               </Text>
// // //             </View>

// // //             <View style={styles.legendItem}>
// // //               <View
// // //                 style={[
// // //                   styles.legendColor,
// // //                   { backgroundColor: STATUS_COLORS.yellow },
// // //                 ]}
// // //               />
// // //               <Text style={styles.legendText}>
// // //                 Re/Pre-Schedule
// // //               </Text>
// // //             </View>
// // //           </View>
// // //         </View>

// // //         {/* WEEKLY SCHEDULE */}
// // //         <View style={styles.gridCard}>
// // //           <View style={styles.gridHeaderRow}>
// // //             <Text style={styles.cardLabel}>
// // //               WEEKLY SCHEDULE
// // //             </Text>

// // //             <Text style={styles.gridSubtext}>
// // //               Tap available slots to select
// // //             </Text>
// // //           </View>

// // //           {loadingSchedule ? (
// // //             <View style={styles.scheduleLoader}>
// // //               <ActivityIndicator
// // //                 size="large"
// // //                 color={PRIMARY_COLOR}
// // //               />

// // //               <Text style={styles.loadingText}>
// // //                 Loading schedule...
// // //               </Text>
// // //             </View>
// // //           ) : (
// // //             <>
// // //               {/* DAYS HEADER */}
// // //               <View style={styles.tableHeaderRow}>
// // //                 <View style={styles.timeHeaderCol} />

// // //                 {days.map((day) => (
// // //                   <TouchableOpacity
// // //                     key={day}
// // //                     style={styles.dayHeaderCol}
// // //                     activeOpacity={0.7}
// // //                     onPress={() => toggleDay(day)}
// // //                   >
// // //                     <Text style={styles.dayHeaderText}>
// // //                       {day}
// // //                     </Text>
// // //                   </TouchableOpacity>
// // //                 ))}
// // //               </View>

// // //               {/* TIME ROWS */}
// // //               {timeSlots.map((time) => {
// // //                 const shortTime = time
// // //                   .replace(":00", "")
// // //                   .replace(" ", "");

// // //                 return (
// // //                   <View key={time} style={styles.tableRow}>
// // //                     <TouchableOpacity
// // //                       style={styles.timeHeaderCol}
// // //                       activeOpacity={0.7}
// // //                       onPress={() => toggleTime(time)}
// // //                     >
// // //                       <Text style={styles.timeText}>
// // //                         {shortTime}
// // //                       </Text>
// // //                     </TouchableOpacity>

// // //                     {days.map((day) =>
// // //                       renderCell(day, time)
// // //                     )}
// // //                   </View>
// // //                 );
// // //               })}
// // //             </>
// // //           )}
// // //         </View>

// // //         {/* ACTION BUTTONS */}
// // //         <View style={styles.buttonRow}>
// // //           <TouchableOpacity
// // //             style={styles.secondaryBtn}
// // //             activeOpacity={0.8}
// // //             onPress={clearAll}
// // //             disabled={saving}
// // //           >
// // //             <Text style={styles.secondaryText}>
// // //               Clear All
// // //             </Text>
// // //           </TouchableOpacity>

// // //           <TouchableOpacity
// // //             style={[
// // //               styles.primaryBtn,
// // //               saving && { opacity: 0.6 },
// // //             ]}
// // //             activeOpacity={0.85}
// // //             disabled={saving}
// // //             onPress={handleSave}
// // //           >
// // //             {saving ? (
// // //               <ActivityIndicator color="#FFFFFF" />
// // //             ) : (
// // //               <>
// // //                 <Icon
// // //                   name="check-circle"
// // //                   size={18}
// // //                   color="#FFFFFF"
// // //                   style={{ marginRight: 6 }}
// // //                 />

// // //                 <Text style={styles.primaryText}>
// // //                   Save Schedule
// // //                 </Text>
// // //               </>
// // //             )}
// // //           </TouchableOpacity>
// // //         </View>
// // //       </ScrollView>

// // //       {/* BOTTOM NAVIGATION */}
// // //       <View style={styles.bottomNav}>
// // //         <TouchableOpacity
// // //           style={styles.navItem}
// // //           activeOpacity={0.7}
// // //         >
// // //           <View style={styles.activeTabIndicator}>
// // //             <Icon
// // //               name="calendar-month"
// // //               size={22}
// // //               color={PRIMARY_COLOR}
// // //             />
// // //           </View>

// // //           <Text style={styles.activeTab}>
// // //             Schedule
// // //           </Text>
// // //         </TouchableOpacity>

// // //         <TouchableOpacity
// // //           style={styles.navItem}
// // //           activeOpacity={0.7}
// // //           onPress={() => navigation.navigate("StudentAddCourses")}
// // //         >
// // //           <Icon name="library-add" size={22} color="#94A3B8" />
// // //           <Text style={styles.inactiveTab}>Add Courses</Text>
// // //         </TouchableOpacity>

// // //         <TouchableOpacity
// // //           style={styles.navItem}
// // //           activeOpacity={0.7}
// // //           onPress={() => navigation.navigate("StudentCourses")}
// // //         >
// // //           <Icon name="menu-book" size={22} color="#94A3B8" />
// // //           <Text style={styles.inactiveTab}>Courses</Text>
// // //         </TouchableOpacity>

// // //         <TouchableOpacity
// // //           style={styles.navItem}
// // //           activeOpacity={0.7}
// // //           onPress={() => navigation.navigate("StudentAllClasses")}
// // //         >
// // //           <Icon name="school" size={22} color="#94A3B8" />
// // //           <Text style={styles.inactiveTab}>Classes</Text>
// // //         </TouchableOpacity>
// // //       </View>
// // //     </SafeAreaView>
// // //   );
// // // };

// // // export default StudentHome;

// // // // =========================================
// // // // STYLES
// // // // =========================================

// // // const styles = StyleSheet.create({
// // //   container: {
// // //     flex: 1,
// // //     backgroundColor: "#F8FAFC",
// // //   },

// // //   scrollContainer: {
// // //     flex: 1,
// // //   },

// // //   scrollContent: {
// // //     paddingHorizontal: 16,
// // //     paddingTop: 16,
// // //     paddingBottom: 110,
// // //   },

// // //   header: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     justifyContent: "space-between",
// // //     backgroundColor: "#FFFFFF",
// // //     paddingHorizontal: 16,
// // //     paddingVertical: 12,
// // //     borderBottomWidth: 1,
// // //     borderBottomColor: "#F1F5F9",
// // //     ...Platform.select({
// // //       ios: {
// // //         shadowColor: "#0F172A",
// // //         shadowOffset: { width: 0, height: 2 },
// // //         shadowOpacity: 0.04,
// // //         shadowRadius: 8,
// // //       },
// // //       android: {
// // //         elevation: 2,
// // //       },
// // //     }),
// // //   },

// // //   rightIconsContainer: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     gap: 8,
// // //   },

// // //   iconButton: {
// // //     width: 40,
// // //     height: 40,
// // //     borderRadius: 12,
// // //     backgroundColor: "#F8FAFC",
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //   },

// // //   headerCenter: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //   },

// // //   logoImage: {
// // //     width: 32,
// // //     height: 32,
// // //     resizeMode: "contain",
// // //     marginRight: 8,
// // //   },

// // //   logoText: {
// // //     fontSize: 16,
// // //     fontWeight: "700",
// // //     color: "#0F172A",
// // //     letterSpacing: -0.3,
// // //   },

// // //   notificationContainer: {
// // //     position: "relative",
// // //   },

// // //   badge: {
// // //     position: "absolute",
// // //     top: 2,
// // //     right: 2,
// // //     minWidth: 18,
// // //     height: 18,
// // //     borderRadius: 9,
// // //     backgroundColor: "#EF4444",
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //     paddingHorizontal: 4,
// // //     borderWidth: 2,
// // //     borderColor: "#FFFFFF",
// // //   },

// // //   badgeText: {
// // //     color: "#FFFFFF",
// // //     fontSize: 9,
// // //     fontWeight: "700",
// // //   },

// // //   sectionHeader: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     justifyContent: "space-between",
// // //     marginBottom: 16,
// // //   },

// // //   welcomeTitle: {
// // //     fontSize: 20,
// // //     fontWeight: "800",
// // //     color: "#0F172A",
// // //     letterSpacing: -0.4,
// // //   },

// // //   welcomeSubtitle: {
// // //     fontSize: 13,
// // //     color: "#64748B",
// // //     marginTop: 2,
// // //   },

// // //   countBadge: {
// // //     backgroundColor: "#EFF6FF",
// // //     paddingHorizontal: 10,
// // //     paddingVertical: 6,
// // //     borderRadius: 20,
// // //     borderWidth: 1,
// // //     borderColor: "#DBEAFE",
// // //   },

// // //   countBadgeText: {
// // //     fontSize: 12,
// // //     fontWeight: "600",
// // //     color: PRIMARY_COLOR,
// // //   },

// // //   cardLabel: {
// // //     fontSize: 11,
// // //     fontWeight: "700",
// // //     color: "#94A3B8",
// // //     letterSpacing: 0.8,
// // //   },

// // //   dateSectionCard: {
// // //     backgroundColor: "#FFFFFF",
// // //     borderRadius: 16,
// // //     padding: 14,
// // //     marginBottom: 16,
// // //     borderWidth: 1,
// // //     borderColor: "#F1F5F9",
// // //   },

// // //   dateRow: {
// // //     flexDirection: "row",
// // //     marginTop: 10,
// // //     gap: 10,
// // //   },

// // //   dateBox: {
// // //     flex: 1,
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     backgroundColor: "#F8FAFC",
// // //     paddingVertical: 10,
// // //     paddingHorizontal: 12,
// // //     borderRadius: 12,
// // //     borderWidth: 1,
// // //     borderColor: "#E2E8F0",
// // //   },

// // //   dateTextContainer: {
// // //     marginLeft: 8,
// // //   },

// // //   dateLabel: {
// // //     fontSize: 10,
// // //     color: "#94A3B8",
// // //     fontWeight: "600",
// // //     textTransform: "uppercase",
// // //   },

// // //   dateValueText: {
// // //     fontSize: 12,
// // //     fontWeight: "600",
// // //     color: "#1E293B",
// // //     marginTop: 1,
// // //   },

// // //   legendCard: {
// // //     backgroundColor: "#FFFFFF",
// // //     borderRadius: 16,
// // //     padding: 14,
// // //     marginBottom: 16,
// // //     borderWidth: 1,
// // //     borderColor: "#F1F5F9",
// // //   },

// // //   legendRow: {
// // //     flexDirection: "row",
// // //     justifyContent: "space-between",
// // //     alignItems: "center",
// // //     marginTop: 12,
// // //     flexWrap: "wrap",
// // //     gap: 10,
// // //   },

// // //   legendItem: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     gap: 6,
// // //   },

// // //   legendColor: {
// // //     width: 13,
// // //     height: 13,
// // //     borderRadius: 4,
// // //   },

// // //   legendText: {
// // //     fontSize: 11,
// // //     color: "#475569",
// // //     fontWeight: "600",
// // //   },

// // //   gridCard: {
// // //     backgroundColor: "#FFFFFF",
// // //     borderRadius: 16,
// // //     padding: 12,
// // //     borderWidth: 1,
// // //     borderColor: "#F1F5F9",
// // //   },

// // //   gridHeaderRow: {
// // //     flexDirection: "row",
// // //     justifyContent: "space-between",
// // //     alignItems: "center",
// // //     marginBottom: 12,
// // //     paddingHorizontal: 2,
// // //   },

// // //   gridSubtext: {
// // //     fontSize: 11,
// // //     color: "#94A3B8",
// // //   },

// // //   tableHeaderRow: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     paddingBottom: 8,
// // //     borderBottomWidth: 1,
// // //     borderBottomColor: "#F1F5F9",
// // //     marginBottom: 4,
// // //   },

// // //   timeHeaderCol: {
// // //     width: 62,
// // //     justifyContent: "center",
// // //   },

// // //   dayHeaderCol: {
// // //     flex: 1,
// // //     alignItems: "center",
// // //   },

// // //   dayHeaderText: {
// // //     fontSize: 11,
// // //     fontWeight: "700",
// // //     color: "#475569",
// // //   },

// // //   tableRow: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     paddingVertical: 3,
// // //   },

// // //   timeText: {
// // //     fontSize: 10,
// // //     fontWeight: "600",
// // //     color: "#64748B",
// // //   },

// // //   cell: {
// // //     flex: 1,
// // //     height: 30,
// // //     borderRadius: 8,
// // //     marginHorizontal: 2,
// // //     justifyContent: "center",
// // //     alignItems: "center",
// // //   },

// // //   cellDot: {
// // //     width: 4,
// // //     height: 4,
// // //     borderRadius: 2,
// // //     backgroundColor: "#CBD5E1",
// // //   },

// // //   scheduleLoader: {
// // //     paddingVertical: 50,
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //   },

// // //   loadingText: {
// // //     marginTop: 10,
// // //     fontSize: 13,
// // //     color: "#64748B",
// // //   },

// // //   buttonRow: {
// // //     flexDirection: "row",
// // //     marginTop: 20,
// // //     gap: 12,
// // //   },

// // //   primaryBtn: {
// // //     flex: 2,
// // //     flexDirection: "row",
// // //     backgroundColor: PRIMARY_COLOR,
// // //     paddingVertical: 14,
// // //     borderRadius: 12,
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     ...Platform.select({
// // //       ios: {
// // //         shadowColor: PRIMARY_COLOR,
// // //         shadowOffset: { width: 0, height: 4 },
// // //         shadowOpacity: 0.25,
// // //         shadowRadius: 8,
// // //       },
// // //       android: {
// // //         elevation: 3,
// // //       },
// // //     }),
// // //   },

// // //   secondaryBtn: {
// // //     flex: 1,
// // //     borderWidth: 1,
// // //     borderColor: "#CBD5E1",
// // //     backgroundColor: "#FFFFFF",
// // //     paddingVertical: 14,
// // //     borderRadius: 12,
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //   },

// // //   primaryText: {
// // //     color: "#FFFFFF",
// // //     fontWeight: "700",
// // //     fontSize: 14,
// // //   },

// // //   secondaryText: {
// // //     color: "#475569",
// // //     fontWeight: "600",
// // //     fontSize: 14,
// // //   },

// // //   bottomNav: {
// // //     flexDirection: "row",
// // //     justifyContent: "space-around",
// // //     alignItems: "center",
// // //     paddingVertical: 8,
// // //     backgroundColor: "#FFFFFF",
// // //     borderTopWidth: 1,
// // //     borderTopColor: "#F1F5F9",
// // //     position: "absolute",
// // //     bottom: 0,
// // //     width: "100%",
// // //     ...Platform.select({
// // //       ios: {
// // //         shadowColor: "#0F172A",
// // //         shadowOffset: { width: 0, height: -4 },
// // //         shadowOpacity: 0.04,
// // //         shadowRadius: 8,
// // //       },
// // //       android: {
// // //         elevation: 8,
// // //       },
// // //     }),
// // //   },

// // //   navItem: {
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     flex: 1,
// // //   },

// // //   activeTabIndicator: {
// // //     backgroundColor: "#EFF6FF",
// // //     paddingHorizontal: 12,
// // //     paddingVertical: 2,
// // //     borderRadius: 12,
// // //   },

// // //   activeTab: {
// // //     fontSize: 11,
// // //     color: PRIMARY_COLOR,
// // //     fontWeight: "700",
// // //     marginTop: 3,
// // //   },

// // //   inactiveTab: {
// // //     fontSize: 11,
// // //     color: "#94A3B8",
// // //     fontWeight: "500",
// // //     marginTop: 3,
// // //   },
// // // });

















































// // // // import React, { useEffect, useCallback, useState } from "react";
// // // // import {
// // // //   View,
// // // //   Text,
// // // //   StyleSheet,
// // // //   SafeAreaView,
// // // //   TouchableOpacity,
// // // //   ScrollView,
// // // //   Image,
// // // //   Alert,
// // // //   StatusBar,
// // // //   Platform,
// // // //   ActivityIndicator,
// // // // } from "react-native";

// // // // import Icon from "react-native-vector-icons/MaterialIcons";
// // // // import DateTimePicker from "@react-native-community/datetimepicker";
// // // // import AsyncStorage from "@react-native-async-storage/async-storage";

// // // // import { useFocusEffect } from "@react-navigation/native";

// // // // import colors from "../utils/colors";
// // // // import { BASE_URL } from "../../config/api";

// // // // const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// // // // const timeSlots = [
// // // //   "8:00-9:00 am",
// // // //   "9:00-10:00 am",
// // // //   "10:00-11:00 am",
// // // //   "11:00-12:00 pm",
// // // //   "12:00-1:00 pm",
// // // //   "1:00-2:00 pm",
// // // //   "2:00-3:00 pm",
// // // //   "3:00-4:00 pm",
// // // //   "4:00-5:00 pm",
// // // //   "5:00-6:00 pm",
// // // //   "6:00-7:00 pm",
// // // //   "7:00-8:00 pm",
// // // //   "8:00-9:00 pm",
// // // //   "9:00-10:00 pm",
// // // // ];

// // // // const PRIMARY_COLOR = colors.primary || "#1E8E7E";

// // // // const STATUS_COLORS = {
// // // //   green: "#16A34A",
// // // //   red: "#EF4444",
// // // //   yellow: "#EAB308",
// // // //   grey: "#E2E8F0",
// // // // };

// // // // const StudentHome = ({ navigation }) => {
// // // //   // =========================================
// // // //   // STATES
// // // //   // =========================================

// // // //   const [schedule, setSchedule] = useState({});
// // // //   const [slotStatuses, setSlotStatuses] = useState({});
// // // //   const [slotDetails, setSlotDetails] = useState({});

// // // //   const [teachMode, setTeachMode] = useState("full");

// // // //   const [startDate, setStartDate] = useState(null);
// // // //   const [endDate, setEndDate] = useState(null);

// // // //   const [showStartPicker, setShowStartPicker] = useState(false);
// // // //   const [showEndPicker, setShowEndPicker] = useState(false);

// // // //   const [notificationCount, setNotificationCount] = useState(0);
// // // //   const [loadingSchedule, setLoadingSchedule] = useState(false);
// // // //   const [saving, setSaving] = useState(false);

// // // //   // =========================================
// // // //   // NORMALIZE DAY
// // // //   // =========================================

// // // //   const normalizeDay = (day) => {
// // // //     if (!day) return "";

// // // //     const value = String(day).trim().toLowerCase();

// // // //     if (value.startsWith("mon")) return "Mon";
// // // //     if (value.startsWith("tue")) return "Tue";
// // // //     if (value.startsWith("wed")) return "Wed";
// // // //     if (value.startsWith("thu")) return "Thu";
// // // //     if (value.startsWith("fri")) return "Fri";
// // // //     if (value.startsWith("sat")) return "Sat";
// // // //     if (value.startsWith("sun")) return "Sun";

// // // //     return day;
// // // //   };

// // // //   // =========================================
// // // //   // NORMALIZE TIME
// // // //   // =========================================

// // // //   const normalizeTime = (raw) => {
// // // //     if (!raw) return "";

// // // //     let value = String(raw).trim().toLowerCase();

// // // //     // Remove day prefix if present:
// // // //     // Fri, 10:00-11:00 am
// // // //     if (value.includes(", ")) {
// // // //       value = value.substring(value.indexOf(", ") + 2);
// // // //     }

// // // //     return value
// // // //       .replace(/–/g, "-")
// // // //       .replace(/—/g, "-")
// // // //       .replace(/\s+/g, "");
// // // //   };

// // // //   // =========================================
// // // //   // GET SLOT KEY
// // // //   // =========================================

// // // //   const getSlotKey = (day, time) => {
// // // //     return `${normalizeDay(day)}-${normalizeTime(time)}`;
// // // //   };

// // // //   // =========================================
// // // //   // GET SLOT STATUS
// // // //   // =========================================

// // // //   const getSlotStatus = (day, time) => {
// // // //     const key = getSlotKey(day, time);

// // // //     return slotStatuses[key] || "grey";
// // // //   };

// // // //   // =========================================
// // // //   // LOAD SCHEDULE WHEN SCREEN OPENS
// // // //   // =========================================

// // // //   useFocusEffect(
// // // //     useCallback(() => {
// // // //       fetchSchedule();
// // // //       fetchNotificationCount();
// // // //     }, [])
// // // //   );

// // // //   // =========================================
// // // //   // FETCH STUDENT SCHEDULE
// // // //   // =========================================

// // // //   const fetchSchedule = async () => {
// // // //     try {
// // // //       setLoadingSchedule(true);

// // // //       const token = await AsyncStorage.getItem("token");

// // // //       if (!token) return;

// // // //       const response = await fetch(
// // // //         `${BASE_URL}/Student/get-student-schedules`,
// // // //         {
// // // //           method: "GET",
// // // //           headers: {
// // // //             Authorization: `Bearer ${token}`,
// // // //             Accept: "application/json",
// // // //           },
// // // //         }
// // // //       );

// // // //       const data = await response.json();

// // // //       console.log("FETCHED STUDENT SCHEDULE:", data);

// // // //       if (!response.ok || !Array.isArray(data)) {
// // // //         console.log("Unable to load student schedule:", data);
// // // //         return;
// // // //       }

// // // //       const loadedSchedule = {};
// // // //       const loadedStatuses = {};
// // // //       const loadedDetails = {};

// // // //       data.forEach((item) => {
// // // //         const key = getSlotKey(item.day, item.time);

// // // //         // Slot exists in student's saved schedule
// // // //         loadedSchedule[key] = true;

// // // //         // Backend returns green, red or yellow
// // // //         let status = String(item.slot_status || "green").toLowerCase();

// // // //         // Fallback if backend returns request_type
// // // //         if (
// // // //           item.request_type === "Reschedule" ||
// // // //           item.request_type === "Preschedule"
// // // //         ) {
// // // //           status = "yellow";
// // // //         } else if (
// // // //           item.request_type &&
// // // //           item.request_type !== "Normal"
// // // //         ) {
// // // //           status = status === "green" ? "red" : status;
// // // //         }

// // // //         if (!["green", "red", "yellow"].includes(status)) {
// // // //           status = "green";
// // // //         }

// // // //         loadedStatuses[key] = status;

// // // //         loadedDetails[key] = {
// // // //           requestId: item.request_id,
// // // //           requestType: item.request_type,
// // // //           scheduleId: item.id,
// // // //         };
// // // //       });

// // // //       setSchedule(loadedSchedule);
// // // //       setSlotStatuses(loadedStatuses);
// // // //       setSlotDetails(loadedDetails);

// // // //       const hasSpecificTime = data.some(
// // // //         (item) =>
// // // //           item.type &&
// // // //           item.type.toLowerCase() === "specific time"
// // // //       );

// // // //       if (hasSpecificTime) {
// // // //         setTeachMode("specific");

// // // //         const firstSpecific = data.find(
// // // //           (item) =>
// // // //             item.type &&
// // // //             item.type.toLowerCase() === "specific time"
// // // //         );

// // // //         if (firstSpecific?.startDate) {
// // // //           setStartDate(new Date(firstSpecific.startDate));
// // // //         }

// // // //         if (firstSpecific?.endDate) {
// // // //           setEndDate(new Date(firstSpecific.endDate));
// // // //         }
// // // //       } else {
// // // //         setTeachMode("full");
// // // //       }
// // // //     } catch (error) {
// // // //       console.log("FETCH SCHEDULE ERROR:", error);
// // // //     } finally {
// // // //       setLoadingSchedule(false);
// // // //     }
// // // //   };

// // // //   // =========================================
// // // //   // FETCH NOTIFICATION COUNT
// // // //   // =========================================

// // // //   const fetchNotificationCount = async () => {
// // // //     try {
// // // //       const token = await AsyncStorage.getItem("token");

// // // //       if (!token) return;

// // // //       const response = await fetch(
// // // //         `${BASE_URL}/Student/notification-badge-count`,
// // // //         {
// // // //           method: "GET",
// // // //           headers: {
// // // //             Authorization: `Bearer ${token}`,
// // // //           },
// // // //         }
// // // //       );

// // // //       const data = await response.json();

// // // //       console.log("Notification Count:", data);

// // // //       if (response.ok) {
// // // //         setNotificationCount(data.count || 0);
// // // //       }
// // // //     } catch (error) {
// // // //       console.log("Notification Count Error:", error);
// // // //     }
// // // //   };

// // // //   // =========================================
// // // //   // CHECK IF SLOT IS BOOKED
// // // //   // =========================================

// // // //   const isBookedSlot = (day, time) => {
// // // //     const status = getSlotStatus(day, time);

// // // //     return status === "red" || status === "yellow";
// // // //   };

// // // //   // =========================================
// // // //   // TOGGLE SINGLE SLOT
// // // //   // =========================================

// // // //   const toggleSlot = (day, time) => {
// // // //     if (isBookedSlot(day, time)) {
// // // //       const status = getSlotStatus(day, time);

// // // //       Alert.alert(
// // // //         "Slot Booked",
// // // //         status === "yellow"
// // // //           ? "This slot has a Re-Schedule or Pre-Schedule class and cannot be changed."
// // // //           : "This slot already has a booked class and cannot be changed."
// // // //       );

// // // //       return;
// // // //     }

// // // //     const key = getSlotKey(day, time);

// // // //     setSchedule((prev) => ({
// // // //       ...prev,
// // // //       [key]: !prev[key],
// // // //     }));
// // // //   };

// // // //   // =========================================
// // // //   // TOGGLE ALL SLOTS FOR A DAY
// // // //   // =========================================

// // // //   const toggleDay = (day) => {
// // // //     const editableTimes = timeSlots.filter(
// // // //       (time) => !isBookedSlot(day, time)
// // // //     );

// // // //     if (editableTimes.length === 0) return;

// // // //     setSchedule((prev) => {
// // // //       const allSelected = editableTimes.every((time) => {
// // // //         const key = getSlotKey(day, time);
// // // //         return prev[key] === true;
// // // //       });

// // // //       const updatedSchedule = { ...prev };

// // // //       editableTimes.forEach((time) => {
// // // //         const key = getSlotKey(day, time);

// // // //         updatedSchedule[key] = !allSelected;
// // // //       });

// // // //       return updatedSchedule;
// // // //     });
// // // //   };

// // // //   // =========================================
// // // //   // TOGGLE ALL DAYS FOR A TIME
// // // //   // =========================================

// // // //   const toggleTime = (time) => {
// // // //     const editableDays = days.filter(
// // // //       (day) => !isBookedSlot(day, time)
// // // //     );

// // // //     if (editableDays.length === 0) return;

// // // //     setSchedule((prev) => {
// // // //       const allSelected = editableDays.every((day) => {
// // // //         const key = getSlotKey(day, time);
// // // //         return prev[key] === true;
// // // //       });

// // // //       const updatedSchedule = { ...prev };

// // // //       editableDays.forEach((day) => {
// // // //         const key = getSlotKey(day, time);

// // // //         updatedSchedule[key] = !allSelected;
// // // //       });

// // // //       return updatedSchedule;
// // // //     });
// // // //   };

// // // //   // =========================================
// // // //   // GET SELECTED SLOTS
// // // //   // =========================================

// // // //   const getSelectedSlots = () => {
// // // //     const selected = [];

// // // //     Object.keys(schedule).forEach((key) => {
// // // //       if (schedule[key]) {
// // // //         // Do not send booked slots as editable availability
// // // //         if (
// // // //           slotStatuses[key] === "red" ||
// // // //           slotStatuses[key] === "yellow"
// // // //         ) {
// // // //           return;
// // // //         }

// // // //         const separatorIndex = key.indexOf("-");

// // // //         const day = key.substring(0, separatorIndex);
// // // //         const normalizedTime = key.substring(separatorIndex + 1);

// // // //         // Use original grid time value for API payload
// // // //         const originalTime = timeSlots.find(
// // // //           (time) => normalizeTime(time) === normalizedTime
// // // //         );

// // // //         if (originalTime) {
// // // //           selected.push({
// // // //             day,
// // // //             time: originalTime,
// // // //           });
// // // //         }
// // // //       }
// // // //     });

// // // //     return selected;
// // // //   };

// // // //   // =========================================
// // // //   // FORMAT DATE AS "yyyy-MM-dd" (LOCAL)
// // // //   // Backend DateOnly fields expect this format.
// // // //   // =========================================

// // // //   const formatDateOnly = (date) => {
// // // //     if (!date) return null;

// // // //     const year = date.getFullYear();
// // // //     const month = String(date.getMonth() + 1).padStart(2, "0");
// // // //     const day = String(date.getDate()).padStart(2, "0");

// // // //     return `${year}-${month}-${day}`;
// // // //   };

// // // //   // =========================================
// // // //   // SAVE SCHEDULE
// // // //   // =========================================

// // // //   const handleSave = async () => {
// // // //     try {
// // // //       if (saving) return;

// // // //       const token = await AsyncStorage.getItem("token");

// // // //       if (!token) {
// // // //         Alert.alert("Error", "User not logged in");
// // // //         return;
// // // //       }

// // // //       const selectedSlots = getSelectedSlots();

// // // //       if (selectedSlots.length === 0) {
// // // //         Alert.alert("Error", "Please select schedule slots");
// // // //         return;
// // // //       }

// // // //       if (teachMode === "specific") {
// // // //         if (!startDate || !endDate) {
// // // //           Alert.alert(
// // // //             "Error",
// // // //             "Please select start and end date"
// // // //           );
// // // //           return;
// // // //         }

// // // //         if (endDate < startDate) {
// // // //           Alert.alert(
// // // //             "Error",
// // // //             "End date cannot be earlier than start date"
// // // //           );
// // // //           return;
// // // //         }
// // // //       }

// // // //       const payload = {
// // // //         availabilityType:
// // // //           teachMode === "specific" ? "specific" : "full",

// // // //         // Backend expects DateOnly ("yyyy-MM-dd").
// // // //         // Use LOCAL date parts — toISOString() converts to
// // // //         // UTC and can shift the date one day back.
// // // //         startDate:
// // // //           teachMode === "specific"
// // // //             ? formatDateOnly(startDate)
// // // //             : null,

// // // //         endDate:
// // // //           teachMode === "specific"
// // // //             ? formatDateOnly(endDate)
// // // //             : null,

// // // //         slots: selectedSlots,
// // // //       };

// // // //       console.log("SAVE PAYLOAD:", JSON.stringify(payload));

// // // //       setSaving(true);

// // // //       const response = await fetch(
// // // //         `${BASE_URL}/Student/save-student-schedule`,
// // // //         {
// // // //           method: "POST",
// // // //           headers: {
// // // //             "Content-Type": "application/json",
// // // //             Authorization: `Bearer ${token}`,
// // // //           },
// // // //           body: JSON.stringify(payload),
// // // //         }
// // // //       );

// // // //       const text = await response.text();

// // // //       console.log("SAVE RESPONSE:", text);

// // // //       let data = {};

// // // //       try {
// // // //         data = text ? JSON.parse(text) : {};
// // // //       } catch {
// // // //         data = { message: text };
// // // //       }

// // // //       if (response.ok) {
// // // //         Alert.alert(
// // // //           "Success",
// // // //           data.message || "Schedule saved successfully."
// // // //         );

// // // //         await fetchSchedule();
// // // //       } else {
// // // //         Alert.alert(
// // // //           "Error",
// // // //           data.message || "Failed to save schedule."
// // // //         );
// // // //       }
// // // //     } catch (error) {
// // // //       console.log("SAVE ERROR:", error);
// // // //       Alert.alert("Error", error.message);
// // // //     } finally {
// // // //       setSaving(false);
// // // //     }
// // // //   };

// // // //   // =========================================
// // // //   // CLEAR EDITABLE SLOTS
// // // //   // =========================================

// // // //   const clearAll = () => {
// // // //     setSchedule((prev) => {
// // // //       const updated = { ...prev };

// // // //       Object.keys(updated).forEach((key) => {
// // // //         if (
// // // //           slotStatuses[key] !== "red" &&
// // // //           slotStatuses[key] !== "yellow"
// // // //         ) {
// // // //           updated[key] = false;
// // // //         }
// // // //       });

// // // //       return updated;
// // // //     });
// // // //   };

// // // //   // =========================================
// // // //   // SELECTED SLOT COUNT
// // // //   // =========================================

// // // //   const selectedCount = Object.keys(schedule).filter((key) => {
// // // //     return (
// // // //       schedule[key] === true &&
// // // //       slotStatuses[key] !== "red" &&
// // // //       slotStatuses[key] !== "yellow"
// // // //     );
// // // //   }).length;

// // // //   // =========================================
// // // //   // RENDER SLOT CELL
// // // //   // =========================================

// // // //   const renderCell = (day, time) => {
// // // //     const key = getSlotKey(day, time);

// // // //     const selected = schedule[key] === true;
// // // //     const status = getSlotStatus(day, time);

// // // //     let backgroundColor = STATUS_COLORS.grey;
// // // //     let iconName = null;
// // // //     let iconColor = "#FFFFFF";

// // // //     if (status === "green" && selected) {
// // // //       backgroundColor = STATUS_COLORS.green;
// // // //       iconName = "check";
// // // //     } else if (status === "red") {
// // // //       backgroundColor = STATUS_COLORS.red;
// // // //       iconName = "lock";
// // // //     } else if (status === "yellow") {
// // // //       backgroundColor = STATUS_COLORS.yellow;
// // // //       iconName = "event-repeat";
// // // //     } else if (selected) {
// // // //       backgroundColor = STATUS_COLORS.green;
// // // //       iconName = "check";
// // // //     }

// // // //     return (
// // // //       <TouchableOpacity
// // // //         key={key}
// // // //         activeOpacity={0.75}
// // // //         style={[
// // // //           styles.cell,
// // // //           { backgroundColor },
// // // //         ]}
// // // //         onPress={() => toggleSlot(day, time)}
// // // //       >
// // // //         {iconName ? (
// // // //           <Icon
// // // //             name={iconName}
// // // //             size={13}
// // // //             color={iconColor}
// // // //           />
// // // //         ) : (
// // // //           <View style={styles.cellDot} />
// // // //         )}
// // // //       </TouchableOpacity>
// // // //     );
// // // //   };

// // // //   // =========================================
// // // //   // MAIN UI
// // // //   // =========================================

// // // //   return (
// // // //     <SafeAreaView style={styles.container}>
// // // //       <StatusBar
// // // //         barStyle="dark-content"
// // // //         backgroundColor="#FFFFFF"
// // // //       />

// // // //       {/* HEADER */}
// // // //       <View style={styles.header}>
// // // //         <TouchableOpacity
// // // //           style={styles.iconButton}
// // // //           onPress={() => navigation.navigate("StudentDrawer")}
// // // //           hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // // //         >
// // // //           <Icon name="menu" size={24} color="#1E293B" />
// // // //         </TouchableOpacity>

// // // //         <View style={styles.headerCenter}>
// // // //           <Image
// // // //             source={require("../../../assets/images/logo.png")}
// // // //             style={styles.logoImage}
// // // //           />

// // // //           <Text style={styles.logoText}>
// // // //             House of Tutor
// // // //           </Text>
// // // //         </View>

// // // //         <View style={styles.rightIconsContainer}>
// // // //           <TouchableOpacity
// // // //             style={styles.iconButton}
// // // //             onPress={() => navigation.navigate("StudentAddFiend")}
// // // //             hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // // //           >
// // // //             <Icon name="person-add" size={24} color="#1E293B" />
// // // //           </TouchableOpacity>

// // // //           <View style={styles.notificationContainer}>
// // // //             <TouchableOpacity
// // // //               style={styles.iconButton}
// // // //               onPress={() => navigation.navigate("Notification")}
// // // //               hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // // //             >
// // // //               <Icon
// // // //                 name="notifications-none"
// // // //                 size={24}
// // // //                 color="#1E293B"
// // // //               />
// // // //             </TouchableOpacity>

// // // //             {notificationCount > 0 && (
// // // //               <View style={styles.badge}>
// // // //                 <Text style={styles.badgeText}>
// // // //                   {notificationCount > 99
// // // //                     ? "99+"
// // // //                     : notificationCount}
// // // //                 </Text>
// // // //               </View>
// // // //             )}
// // // //           </View>
// // // //         </View>
// // // //       </View>

// // // //       {/* MAIN CONTENT */}
// // // //       <ScrollView
// // // //         style={styles.scrollContainer}
// // // //         contentContainerStyle={styles.scrollContent}
// // // //         showsVerticalScrollIndicator={false}
// // // //       >
// // // //         {/* TITLE */}
// // // //         <View style={styles.sectionHeader}>
// // // //           <View>
// // // //             <Text style={styles.welcomeTitle}>
// // // //               Manage Availability
// // // //             </Text>

// // // //             <Text style={styles.welcomeSubtitle}>
// // // //               Select the time slots you are available for learning
// // // //             </Text>
// // // //           </View>

// // // //           {selectedCount > 0 && (
// // // //             <View style={styles.countBadge}>
// // // //               <Text style={styles.countBadgeText}>
// // // //                 {selectedCount} Selected
// // // //               </Text>
// // // //             </View>
// // // //           )}
// // // //         </View>

// // // //         {/* DATE PICKERS */}
// // // //         {teachMode === "specific" && (
// // // //           <View style={styles.dateSectionCard}>
// // // //             <Text style={styles.cardLabel}>
// // // //               SELECT DATE RANGE
// // // //             </Text>

// // // //             <View style={styles.dateRow}>
// // // //               <TouchableOpacity
// // // //                 style={styles.dateBox}
// // // //                 activeOpacity={0.7}
// // // //                 onPress={() => setShowStartPicker(true)}
// // // //               >
// // // //                 <Icon name="event" size={20} color="#64748B" />

// // // //                 <View style={styles.dateTextContainer}>
// // // //                   <Text style={styles.dateLabel}>
// // // //                     Start Date
// // // //                   </Text>

// // // //                   <Text style={styles.dateValueText}>
// // // //                     {startDate
// // // //                       ? startDate.toDateString()
// // // //                       : "Select Date"}
// // // //                   </Text>
// // // //                 </View>
// // // //               </TouchableOpacity>

// // // //               <TouchableOpacity
// // // //                 style={styles.dateBox}
// // // //                 activeOpacity={0.7}
// // // //                 onPress={() => setShowEndPicker(true)}
// // // //               >
// // // //                 <Icon
// // // //                   name="event-available"
// // // //                   size={20}
// // // //                   color="#64748B"
// // // //                 />

// // // //                 <View style={styles.dateTextContainer}>
// // // //                   <Text style={styles.dateLabel}>
// // // //                     End Date
// // // //                   </Text>

// // // //                   <Text style={styles.dateValueText}>
// // // //                     {endDate
// // // //                       ? endDate.toDateString()
// // // //                       : "Select Date"}
// // // //                   </Text>
// // // //                 </View>
// // // //               </TouchableOpacity>
// // // //             </View>

// // // //             {showStartPicker && (
// // // //               <DateTimePicker
// // // //                 value={startDate || new Date()}
// // // //                 mode="date"
// // // //                 display="calendar"
// // // //                 onChange={(event, date) => {
// // // //                   setShowStartPicker(false);
// // // //                   if (date) setStartDate(date);
// // // //                 }}
// // // //               />
// // // //             )}

// // // //             {showEndPicker && (
// // // //               <DateTimePicker
// // // //                 value={endDate || new Date()}
// // // //                 mode="date"
// // // //                 display="calendar"
// // // //                 minimumDate={startDate || undefined}
// // // //                 onChange={(event, date) => {
// // // //                   setShowEndPicker(false);
// // // //                   if (date) setEndDate(date);
// // // //                 }}
// // // //               />
// // // //             )}
// // // //           </View>
// // // //         )}

// // // //         {/* LEGEND */}
// // // //         <View style={styles.legendCard}>
// // // //           <Text style={styles.cardLabel}>
// // // //             SLOT STATUS
// // // //           </Text>

// // // //           <View style={styles.legendRow}>
// // // //             <View style={styles.legendItem}>
// // // //               <View
// // // //                 style={[
// // // //                   styles.legendColor,
// // // //                   { backgroundColor: STATUS_COLORS.green },
// // // //                 ]}
// // // //               />
// // // //               <Text style={styles.legendText}>
// // // //                 Available
// // // //               </Text>
// // // //             </View>

// // // //             <View style={styles.legendItem}>
// // // //               <View
// // // //                 style={[
// // // //                   styles.legendColor,
// // // //                   { backgroundColor: STATUS_COLORS.red },
// // // //                 ]}
// // // //               />
// // // //               <Text style={styles.legendText}>
// // // //                 Booked
// // // //               </Text>
// // // //             </View>

// // // //             <View style={styles.legendItem}>
// // // //               <View
// // // //                 style={[
// // // //                   styles.legendColor,
// // // //                   { backgroundColor: STATUS_COLORS.yellow },
// // // //                 ]}
// // // //               />
// // // //               <Text style={styles.legendText}>
// // // //                 Re/Pre-Schedule
// // // //               </Text>
// // // //             </View>
// // // //           </View>
// // // //         </View>

// // // //         {/* WEEKLY SCHEDULE */}
// // // //         <View style={styles.gridCard}>
// // // //           <View style={styles.gridHeaderRow}>
// // // //             <Text style={styles.cardLabel}>
// // // //               WEEKLY SCHEDULE
// // // //             </Text>

// // // //             <Text style={styles.gridSubtext}>
// // // //               Tap available slots to select
// // // //             </Text>
// // // //           </View>

// // // //           {loadingSchedule ? (
// // // //             <View style={styles.scheduleLoader}>
// // // //               <ActivityIndicator
// // // //                 size="large"
// // // //                 color={PRIMARY_COLOR}
// // // //               />

// // // //               <Text style={styles.loadingText}>
// // // //                 Loading schedule...
// // // //               </Text>
// // // //             </View>
// // // //           ) : (
// // // //             <>
// // // //               {/* DAYS HEADER */}
// // // //               <View style={styles.tableHeaderRow}>
// // // //                 <View style={styles.timeHeaderCol} />

// // // //                 {days.map((day) => (
// // // //                   <TouchableOpacity
// // // //                     key={day}
// // // //                     style={styles.dayHeaderCol}
// // // //                     activeOpacity={0.7}
// // // //                     onPress={() => toggleDay(day)}
// // // //                   >
// // // //                     <Text style={styles.dayHeaderText}>
// // // //                       {day}
// // // //                     </Text>
// // // //                   </TouchableOpacity>
// // // //                 ))}
// // // //               </View>

// // // //               {/* TIME ROWS */}
// // // //               {timeSlots.map((time) => {
// // // //                 const shortTime = time
// // // //                   .replace(":00", "")
// // // //                   .replace(" ", "");

// // // //                 return (
// // // //                   <View key={time} style={styles.tableRow}>
// // // //                     <TouchableOpacity
// // // //                       style={styles.timeHeaderCol}
// // // //                       activeOpacity={0.7}
// // // //                       onPress={() => toggleTime(time)}
// // // //                     >
// // // //                       <Text style={styles.timeText}>
// // // //                         {shortTime}
// // // //                       </Text>
// // // //                     </TouchableOpacity>

// // // //                     {days.map((day) =>
// // // //                       renderCell(day, time)
// // // //                     )}
// // // //                   </View>
// // // //                 );
// // // //               })}
// // // //             </>
// // // //           )}
// // // //         </View>

// // // //         {/* ACTION BUTTONS */}
// // // //         <View style={styles.buttonRow}>
// // // //           <TouchableOpacity
// // // //             style={styles.secondaryBtn}
// // // //             activeOpacity={0.8}
// // // //             onPress={clearAll}
// // // //             disabled={saving}
// // // //           >
// // // //             <Text style={styles.secondaryText}>
// // // //               Clear All
// // // //             </Text>
// // // //           </TouchableOpacity>

// // // //           <TouchableOpacity
// // // //             style={[
// // // //               styles.primaryBtn,
// // // //               saving && { opacity: 0.6 },
// // // //             ]}
// // // //             activeOpacity={0.85}
// // // //             disabled={saving}
// // // //             onPress={handleSave}
// // // //           >
// // // //             {saving ? (
// // // //               <ActivityIndicator color="#FFFFFF" />
// // // //             ) : (
// // // //               <>
// // // //                 <Icon
// // // //                   name="check-circle"
// // // //                   size={18}
// // // //                   color="#FFFFFF"
// // // //                   style={{ marginRight: 6 }}
// // // //                 />

// // // //                 <Text style={styles.primaryText}>
// // // //                   Save Schedule
// // // //                 </Text>
// // // //               </>
// // // //             )}
// // // //           </TouchableOpacity>
// // // //         </View>
// // // //       </ScrollView>

// // // //       {/* BOTTOM NAVIGATION */}
// // // //       <View style={styles.bottomNav}>
// // // //         <TouchableOpacity
// // // //           style={styles.navItem}
// // // //           activeOpacity={0.7}
// // // //         >
// // // //           <View style={styles.activeTabIndicator}>
// // // //             <Icon
// // // //               name="calendar-month"
// // // //               size={22}
// // // //               color={PRIMARY_COLOR}
// // // //             />
// // // //           </View>

// // // //           <Text style={styles.activeTab}>
// // // //             Schedule
// // // //           </Text>
// // // //         </TouchableOpacity>

// // // //         <TouchableOpacity
// // // //           style={styles.navItem}
// // // //           activeOpacity={0.7}
// // // //           onPress={() => navigation.navigate("StudentAddCourses")}
// // // //         >
// // // //           <Icon name="library-add" size={22} color="#94A3B8" />
// // // //           <Text style={styles.inactiveTab}>Add Courses</Text>
// // // //         </TouchableOpacity>

// // // //         <TouchableOpacity
// // // //           style={styles.navItem}
// // // //           activeOpacity={0.7}
// // // //           onPress={() => navigation.navigate("StudentCourses")}
// // // //         >
// // // //           <Icon name="menu-book" size={22} color="#94A3B8" />
// // // //           <Text style={styles.inactiveTab}>Courses</Text>
// // // //         </TouchableOpacity>

// // // //         <TouchableOpacity
// // // //           style={styles.navItem}
// // // //           activeOpacity={0.7}
// // // //           onPress={() => navigation.navigate("StudentAllClasses")}
// // // //         >
// // // //           <Icon name="school" size={22} color="#94A3B8" />
// // // //           <Text style={styles.inactiveTab}>Classes</Text>
// // // //         </TouchableOpacity>
// // // //       </View>
// // // //     </SafeAreaView>
// // // //   );
// // // // };

// // // // export default StudentHome;

// // // // // =========================================
// // // // // STYLES
// // // // // =========================================

// // // // const styles = StyleSheet.create({
// // // //   container: {
// // // //     flex: 1,
// // // //     backgroundColor: "#F8FAFC",
// // // //   },

// // // //   scrollContainer: {
// // // //     flex: 1,
// // // //   },

// // // //   scrollContent: {
// // // //     paddingHorizontal: 16,
// // // //     paddingTop: 16,
// // // //     paddingBottom: 110,
// // // //   },

// // // //   header: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     justifyContent: "space-between",
// // // //     backgroundColor: "#FFFFFF",
// // // //     paddingHorizontal: 16,
// // // //     paddingVertical: 12,
// // // //     borderBottomWidth: 1,
// // // //     borderBottomColor: "#F1F5F9",
// // // //     ...Platform.select({
// // // //       ios: {
// // // //         shadowColor: "#0F172A",
// // // //         shadowOffset: { width: 0, height: 2 },
// // // //         shadowOpacity: 0.04,
// // // //         shadowRadius: 8,
// // // //       },
// // // //       android: {
// // // //         elevation: 2,
// // // //       },
// // // //     }),
// // // //   },

// // // //   rightIconsContainer: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     gap: 8,
// // // //   },

// // // //   iconButton: {
// // // //     width: 40,
// // // //     height: 40,
// // // //     borderRadius: 12,
// // // //     backgroundColor: "#F8FAFC",
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //   },

// // // //   headerCenter: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //   },

// // // //   logoImage: {
// // // //     width: 32,
// // // //     height: 32,
// // // //     resizeMode: "contain",
// // // //     marginRight: 8,
// // // //   },

// // // //   logoText: {
// // // //     fontSize: 16,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //     letterSpacing: -0.3,
// // // //   },

// // // //   notificationContainer: {
// // // //     position: "relative",
// // // //   },

// // // //   badge: {
// // // //     position: "absolute",
// // // //     top: 2,
// // // //     right: 2,
// // // //     minWidth: 18,
// // // //     height: 18,
// // // //     borderRadius: 9,
// // // //     backgroundColor: "#EF4444",
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //     paddingHorizontal: 4,
// // // //     borderWidth: 2,
// // // //     borderColor: "#FFFFFF",
// // // //   },

// // // //   badgeText: {
// // // //     color: "#FFFFFF",
// // // //     fontSize: 9,
// // // //     fontWeight: "700",
// // // //   },

// // // //   sectionHeader: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     justifyContent: "space-between",
// // // //     marginBottom: 16,
// // // //   },

// // // //   welcomeTitle: {
// // // //     fontSize: 20,
// // // //     fontWeight: "800",
// // // //     color: "#0F172A",
// // // //     letterSpacing: -0.4,
// // // //   },

// // // //   welcomeSubtitle: {
// // // //     fontSize: 13,
// // // //     color: "#64748B",
// // // //     marginTop: 2,
// // // //   },

// // // //   countBadge: {
// // // //     backgroundColor: "#EFF6FF",
// // // //     paddingHorizontal: 10,
// // // //     paddingVertical: 6,
// // // //     borderRadius: 20,
// // // //     borderWidth: 1,
// // // //     borderColor: "#DBEAFE",
// // // //   },

// // // //   countBadgeText: {
// // // //     fontSize: 12,
// // // //     fontWeight: "600",
// // // //     color: PRIMARY_COLOR,
// // // //   },

// // // //   cardLabel: {
// // // //     fontSize: 11,
// // // //     fontWeight: "700",
// // // //     color: "#94A3B8",
// // // //     letterSpacing: 0.8,
// // // //   },

// // // //   dateSectionCard: {
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderRadius: 16,
// // // //     padding: 14,
// // // //     marginBottom: 16,
// // // //     borderWidth: 1,
// // // //     borderColor: "#F1F5F9",
// // // //   },

// // // //   dateRow: {
// // // //     flexDirection: "row",
// // // //     marginTop: 10,
// // // //     gap: 10,
// // // //   },

// // // //   dateBox: {
// // // //     flex: 1,
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     backgroundColor: "#F8FAFC",
// // // //     paddingVertical: 10,
// // // //     paddingHorizontal: 12,
// // // //     borderRadius: 12,
// // // //     borderWidth: 1,
// // // //     borderColor: "#E2E8F0",
// // // //   },

// // // //   dateTextContainer: {
// // // //     marginLeft: 8,
// // // //   },

// // // //   dateLabel: {
// // // //     fontSize: 10,
// // // //     color: "#94A3B8",
// // // //     fontWeight: "600",
// // // //     textTransform: "uppercase",
// // // //   },

// // // //   dateValueText: {
// // // //     fontSize: 12,
// // // //     fontWeight: "600",
// // // //     color: "#1E293B",
// // // //     marginTop: 1,
// // // //   },

// // // //   legendCard: {
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderRadius: 16,
// // // //     padding: 14,
// // // //     marginBottom: 16,
// // // //     borderWidth: 1,
// // // //     borderColor: "#F1F5F9",
// // // //   },

// // // //   legendRow: {
// // // //     flexDirection: "row",
// // // //     justifyContent: "space-between",
// // // //     alignItems: "center",
// // // //     marginTop: 12,
// // // //     flexWrap: "wrap",
// // // //     gap: 10,
// // // //   },

// // // //   legendItem: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     gap: 6,
// // // //   },

// // // //   legendColor: {
// // // //     width: 13,
// // // //     height: 13,
// // // //     borderRadius: 4,
// // // //   },

// // // //   legendText: {
// // // //     fontSize: 11,
// // // //     color: "#475569",
// // // //     fontWeight: "600",
// // // //   },

// // // //   gridCard: {
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderRadius: 16,
// // // //     padding: 12,
// // // //     borderWidth: 1,
// // // //     borderColor: "#F1F5F9",
// // // //   },

// // // //   gridHeaderRow: {
// // // //     flexDirection: "row",
// // // //     justifyContent: "space-between",
// // // //     alignItems: "center",
// // // //     marginBottom: 12,
// // // //     paddingHorizontal: 2,
// // // //   },

// // // //   gridSubtext: {
// // // //     fontSize: 11,
// // // //     color: "#94A3B8",
// // // //   },

// // // //   tableHeaderRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     paddingBottom: 8,
// // // //     borderBottomWidth: 1,
// // // //     borderBottomColor: "#F1F5F9",
// // // //     marginBottom: 4,
// // // //   },

// // // //   timeHeaderCol: {
// // // //     width: 62,
// // // //     justifyContent: "center",
// // // //   },

// // // //   dayHeaderCol: {
// // // //     flex: 1,
// // // //     alignItems: "center",
// // // //   },

// // // //   dayHeaderText: {
// // // //     fontSize: 11,
// // // //     fontWeight: "700",
// // // //     color: "#475569",
// // // //   },

// // // //   tableRow: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     paddingVertical: 3,
// // // //   },

// // // //   timeText: {
// // // //     fontSize: 10,
// // // //     fontWeight: "600",
// // // //     color: "#64748B",
// // // //   },

// // // //   cell: {
// // // //     flex: 1,
// // // //     height: 30,
// // // //     borderRadius: 8,
// // // //     marginHorizontal: 2,
// // // //     justifyContent: "center",
// // // //     alignItems: "center",
// // // //   },

// // // //   cellDot: {
// // // //     width: 4,
// // // //     height: 4,
// // // //     borderRadius: 2,
// // // //     backgroundColor: "#CBD5E1",
// // // //   },

// // // //   scheduleLoader: {
// // // //     paddingVertical: 50,
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //   },

// // // //   loadingText: {
// // // //     marginTop: 10,
// // // //     fontSize: 13,
// // // //     color: "#64748B",
// // // //   },

// // // //   buttonRow: {
// // // //     flexDirection: "row",
// // // //     marginTop: 20,
// // // //     gap: 12,
// // // //   },

// // // //   primaryBtn: {
// // // //     flex: 2,
// // // //     flexDirection: "row",
// // // //     backgroundColor: PRIMARY_COLOR,
// // // //     paddingVertical: 14,
// // // //     borderRadius: 12,
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //     ...Platform.select({
// // // //       ios: {
// // // //         shadowColor: PRIMARY_COLOR,
// // // //         shadowOffset: { width: 0, height: 4 },
// // // //         shadowOpacity: 0.25,
// // // //         shadowRadius: 8,
// // // //       },
// // // //       android: {
// // // //         elevation: 3,
// // // //       },
// // // //     }),
// // // //   },

// // // //   secondaryBtn: {
// // // //     flex: 1,
// // // //     borderWidth: 1,
// // // //     borderColor: "#CBD5E1",
// // // //     backgroundColor: "#FFFFFF",
// // // //     paddingVertical: 14,
// // // //     borderRadius: 12,
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //   },

// // // //   primaryText: {
// // // //     color: "#FFFFFF",
// // // //     fontWeight: "700",
// // // //     fontSize: 14,
// // // //   },

// // // //   secondaryText: {
// // // //     color: "#475569",
// // // //     fontWeight: "600",
// // // //     fontSize: 14,
// // // //   },

// // // //   bottomNav: {
// // // //     flexDirection: "row",
// // // //     justifyContent: "space-around",
// // // //     alignItems: "center",
// // // //     paddingVertical: 8,
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderTopWidth: 1,
// // // //     borderTopColor: "#F1F5F9",
// // // //     position: "absolute",
// // // //     bottom: 0,
// // // //     width: "100%",
// // // //     ...Platform.select({
// // // //       ios: {
// // // //         shadowColor: "#0F172A",
// // // //         shadowOffset: { width: 0, height: -4 },
// // // //         shadowOpacity: 0.04,
// // // //         shadowRadius: 8,
// // // //       },
// // // //       android: {
// // // //         elevation: 8,
// // // //       },
// // // //     }),
// // // //   },

// // // //   navItem: {
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //     flex: 1,
// // // //   },

// // // //   activeTabIndicator: {
// // // //     backgroundColor: "#EFF6FF",
// // // //     paddingHorizontal: 12,
// // // //     paddingVertical: 2,
// // // //     borderRadius: 12,
// // // //   },

// // // //   activeTab: {
// // // //     fontSize: 11,
// // // //     color: PRIMARY_COLOR,
// // // //     fontWeight: "700",
// // // //     marginTop: 3,
// // // //   },

// // // //   inactiveTab: {
// // // //     fontSize: 11,
// // // //     color: "#94A3B8",
// // // //     fontWeight: "500",
// // // //     marginTop: 3,
// // // //   },
// // // // });



















































// // // // // import React, { useEffect, useCallback, useState } from "react";
// // // // // import {
// // // // //   View,
// // // // //   Text,
// // // // //   StyleSheet,
// // // // //   SafeAreaView,
// // // // //   TouchableOpacity,
// // // // //   ScrollView,
// // // // //   Image,
// // // // //   Alert,
// // // // //   StatusBar,
// // // // //   Platform,
// // // // //   ActivityIndicator,
// // // // // } from "react-native";

// // // // // import Icon from "react-native-vector-icons/MaterialIcons";
// // // // // import DateTimePicker from "@react-native-community/datetimepicker";
// // // // // import AsyncStorage from "@react-native-async-storage/async-storage";

// // // // // import { useFocusEffect } from "@react-navigation/native";

// // // // // import colors from "../utils/colors";
// // // // // import { BASE_URL } from "../../config/api";

// // // // // const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// // // // // const timeSlots = [
// // // // //   "8:00-9:00 am",
// // // // //   "9:00-10:00 am",
// // // // //   "10:00-11:00 am",
// // // // //   "11:00-12:00 pm",
// // // // //   "12:00-1:00 pm",
// // // // //   "1:00-2:00 pm",
// // // // //   "2:00-3:00 pm",
// // // // //   "3:00-4:00 pm",
// // // // //   "4:00-5:00 pm",
// // // // //   "5:00-6:00 pm",
// // // // //   "6:00-7:00 pm",
// // // // //   "7:00-8:00 pm",
// // // // //   "8:00-9:00 pm",
// // // // //   "9:00-10:00 pm",
// // // // // ];

// // // // // const PRIMARY_COLOR = colors.primary || "#1E8E7E";

// // // // // const STATUS_COLORS = {
// // // // //   green: "#16A34A",
// // // // //   red: "#EF4444",
// // // // //   yellow: "#EAB308",
// // // // //   grey: "#E2E8F0",
// // // // // };

// // // // // const StudentHome = ({ navigation }) => {
// // // // //   // =========================================
// // // // //   // STATES
// // // // //   // =========================================

// // // // //   const [schedule, setSchedule] = useState({});
// // // // //   const [slotStatuses, setSlotStatuses] = useState({});
// // // // //   const [slotDetails, setSlotDetails] = useState({});

// // // // //   const [teachMode, setTeachMode] = useState("full");

// // // // //   const [startDate, setStartDate] = useState(null);
// // // // //   const [endDate, setEndDate] = useState(null);

// // // // //   const [showStartPicker, setShowStartPicker] = useState(false);
// // // // //   const [showEndPicker, setShowEndPicker] = useState(false);

// // // // //   const [notificationCount, setNotificationCount] = useState(0);
// // // // //   const [loadingSchedule, setLoadingSchedule] = useState(false);
// // // // //   const [saving, setSaving] = useState(false);

// // // // //   // =========================================
// // // // //   // NORMALIZE DAY
// // // // //   // =========================================

// // // // //   const normalizeDay = (day) => {
// // // // //     if (!day) return "";

// // // // //     const value = String(day).trim().toLowerCase();

// // // // //     if (value.startsWith("mon")) return "Mon";
// // // // //     if (value.startsWith("tue")) return "Tue";
// // // // //     if (value.startsWith("wed")) return "Wed";
// // // // //     if (value.startsWith("thu")) return "Thu";
// // // // //     if (value.startsWith("fri")) return "Fri";
// // // // //     if (value.startsWith("sat")) return "Sat";
// // // // //     if (value.startsWith("sun")) return "Sun";

// // // // //     return day;
// // // // //   };

// // // // //   // =========================================
// // // // //   // NORMALIZE TIME
// // // // //   // =========================================

// // // // //   const normalizeTime = (raw) => {
// // // // //     if (!raw) return "";

// // // // //     let value = String(raw).trim().toLowerCase();

// // // // //     // Remove day prefix if present:
// // // // //     // Fri, 10:00-11:00 am
// // // // //     if (value.includes(", ")) {
// // // // //       value = value.substring(value.indexOf(", ") + 2);
// // // // //     }

// // // // //     return value
// // // // //       .replace(/–/g, "-")
// // // // //       .replace(/—/g, "-")
// // // // //       .replace(/\s+/g, "");
// // // // //   };

// // // // //   // =========================================
// // // // //   // GET SLOT KEY
// // // // //   // =========================================

// // // // //   const getSlotKey = (day, time) => {
// // // // //     return `${normalizeDay(day)}-${normalizeTime(time)}`;
// // // // //   };

// // // // //   // =========================================
// // // // //   // GET SLOT STATUS
// // // // //   // =========================================

// // // // //   const getSlotStatus = (day, time) => {
// // // // //     const key = getSlotKey(day, time);

// // // // //     return slotStatuses[key] || "grey";
// // // // //   };

// // // // //   // =========================================
// // // // //   // LOAD SCHEDULE WHEN SCREEN OPENS
// // // // //   // =========================================

// // // // //   useFocusEffect(
// // // // //     useCallback(() => {
// // // // //       fetchSchedule();
// // // // //       fetchNotificationCount();
// // // // //     }, [])
// // // // //   );

// // // // //   // =========================================
// // // // //   // FETCH STUDENT SCHEDULE
// // // // //   // =========================================

// // // // //   const fetchSchedule = async () => {
// // // // //     try {
// // // // //       setLoadingSchedule(true);

// // // // //       const token = await AsyncStorage.getItem("token");

// // // // //       if (!token) return;

// // // // //       const response = await fetch(
// // // // //         `${BASE_URL}/Student/get-student-schedules`,
// // // // //         {
// // // // //           method: "GET",
// // // // //           headers: {
// // // // //             Authorization: `Bearer ${token}`,
// // // // //             Accept: "application/json",
// // // // //           },
// // // // //         }
// // // // //       );

// // // // //       const data = await response.json();

// // // // //       console.log("FETCHED STUDENT SCHEDULE:", data);

// // // // //       if (!response.ok || !Array.isArray(data)) {
// // // // //         console.log("Unable to load student schedule:", data);
// // // // //         return;
// // // // //       }

// // // // //       const loadedSchedule = {};
// // // // //       const loadedStatuses = {};
// // // // //       const loadedDetails = {};

// // // // //       data.forEach((item) => {
// // // // //         const key = getSlotKey(item.day, item.time);

// // // // //         // Slot exists in student's saved schedule
// // // // //         loadedSchedule[key] = true;

// // // // //         // Backend returns green, red or yellow
// // // // //         let status = String(item.slot_status || "green").toLowerCase();

// // // // //         // Fallback if backend returns request_type
// // // // //         if (
// // // // //           item.request_type === "Reschedule" ||
// // // // //           item.request_type === "Preschedule"
// // // // //         ) {
// // // // //           status = "yellow";
// // // // //         } else if (
// // // // //           item.request_type &&
// // // // //           item.request_type !== "Normal"
// // // // //         ) {
// // // // //           status = status === "green" ? "red" : status;
// // // // //         }

// // // // //         if (!["green", "red", "yellow"].includes(status)) {
// // // // //           status = "green";
// // // // //         }

// // // // //         loadedStatuses[key] = status;

// // // // //         loadedDetails[key] = {
// // // // //           requestId: item.request_id,
// // // // //           requestType: item.request_type,
// // // // //           scheduleId: item.id,
// // // // //         };
// // // // //       });

// // // // //       setSchedule(loadedSchedule);
// // // // //       setSlotStatuses(loadedStatuses);
// // // // //       setSlotDetails(loadedDetails);

// // // // //       const hasSpecificTime = data.some(
// // // // //         (item) =>
// // // // //           item.type &&
// // // // //           item.type.toLowerCase() === "specific time"
// // // // //       );

// // // // //       if (hasSpecificTime) {
// // // // //         setTeachMode("specific");

// // // // //         const firstSpecific = data.find(
// // // // //           (item) =>
// // // // //             item.type &&
// // // // //             item.type.toLowerCase() === "specific time"
// // // // //         );

// // // // //         if (firstSpecific?.startDate) {
// // // // //           setStartDate(new Date(firstSpecific.startDate));
// // // // //         }

// // // // //         if (firstSpecific?.endDate) {
// // // // //           setEndDate(new Date(firstSpecific.endDate));
// // // // //         }
// // // // //       } else {
// // // // //         setTeachMode("full");
// // // // //       }
// // // // //     } catch (error) {
// // // // //       console.log("FETCH SCHEDULE ERROR:", error);
// // // // //     } finally {
// // // // //       setLoadingSchedule(false);
// // // // //     }
// // // // //   };

// // // // //   // =========================================
// // // // //   // FETCH NOTIFICATION COUNT
// // // // //   // =========================================

// // // // //   const fetchNotificationCount = async () => {
// // // // //     try {
// // // // //       const token = await AsyncStorage.getItem("token");

// // // // //       if (!token) return;

// // // // //       const response = await fetch(
// // // // //         `${BASE_URL}/Student/notification-badge-count`,
// // // // //         {
// // // // //           method: "GET",
// // // // //           headers: {
// // // // //             Authorization: `Bearer ${token}`,
// // // // //           },
// // // // //         }
// // // // //       );

// // // // //       const data = await response.json();

// // // // //       console.log("Notification Count:", data);

// // // // //       if (response.ok) {
// // // // //         setNotificationCount(data.count || 0);
// // // // //       }
// // // // //     } catch (error) {
// // // // //       console.log("Notification Count Error:", error);
// // // // //     }
// // // // //   };

// // // // //   // =========================================
// // // // //   // CHECK IF SLOT IS BOOKED
// // // // //   // =========================================

// // // // //   const isBookedSlot = (day, time) => {
// // // // //     const status = getSlotStatus(day, time);

// // // // //     return status === "red" || status === "yellow";
// // // // //   };

// // // // //   // =========================================
// // // // //   // TOGGLE SINGLE SLOT
// // // // //   // =========================================

// // // // //   const toggleSlot = (day, time) => {
// // // // //     if (isBookedSlot(day, time)) {
// // // // //       const status = getSlotStatus(day, time);

// // // // //       Alert.alert(
// // // // //         "Slot Booked",
// // // // //         status === "yellow"
// // // // //           ? "This slot has a Re-Schedule or Pre-Schedule class and cannot be changed."
// // // // //           : "This slot already has a booked class and cannot be changed."
// // // // //       );

// // // // //       return;
// // // // //     }

// // // // //     const key = getSlotKey(day, time);

// // // // //     setSchedule((prev) => ({
// // // // //       ...prev,
// // // // //       [key]: !prev[key],
// // // // //     }));
// // // // //   };

// // // // //   // =========================================
// // // // //   // TOGGLE ALL SLOTS FOR A DAY
// // // // //   // =========================================

// // // // //   const toggleDay = (day) => {
// // // // //     const editableTimes = timeSlots.filter(
// // // // //       (time) => !isBookedSlot(day, time)
// // // // //     );

// // // // //     if (editableTimes.length === 0) return;

// // // // //     setSchedule((prev) => {
// // // // //       const allSelected = editableTimes.every((time) => {
// // // // //         const key = getSlotKey(day, time);
// // // // //         return prev[key] === true;
// // // // //       });

// // // // //       const updatedSchedule = { ...prev };

// // // // //       editableTimes.forEach((time) => {
// // // // //         const key = getSlotKey(day, time);

// // // // //         updatedSchedule[key] = !allSelected;
// // // // //       });

// // // // //       return updatedSchedule;
// // // // //     });
// // // // //   };

// // // // //   // =========================================
// // // // //   // TOGGLE ALL DAYS FOR A TIME
// // // // //   // =========================================

// // // // //   const toggleTime = (time) => {
// // // // //     const editableDays = days.filter(
// // // // //       (day) => !isBookedSlot(day, time)
// // // // //     );

// // // // //     if (editableDays.length === 0) return;

// // // // //     setSchedule((prev) => {
// // // // //       const allSelected = editableDays.every((day) => {
// // // // //         const key = getSlotKey(day, time);
// // // // //         return prev[key] === true;
// // // // //       });

// // // // //       const updatedSchedule = { ...prev };

// // // // //       editableDays.forEach((day) => {
// // // // //         const key = getSlotKey(day, time);

// // // // //         updatedSchedule[key] = !allSelected;
// // // // //       });

// // // // //       return updatedSchedule;
// // // // //     });
// // // // //   };

// // // // //   // =========================================
// // // // //   // GET SELECTED SLOTS
// // // // //   // =========================================

// // // // //   const getSelectedSlots = () => {
// // // // //     const selected = [];

// // // // //     Object.keys(schedule).forEach((key) => {
// // // // //       if (schedule[key]) {
// // // // //         // Do not send booked slots as editable availability
// // // // //         if (
// // // // //           slotStatuses[key] === "red" ||
// // // // //           slotStatuses[key] === "yellow"
// // // // //         ) {
// // // // //           return;
// // // // //         }

// // // // //         const separatorIndex = key.indexOf("-");

// // // // //         const day = key.substring(0, separatorIndex);
// // // // //         const normalizedTime = key.substring(separatorIndex + 1);

// // // // //         // Use original grid time value for API payload
// // // // //         const originalTime = timeSlots.find(
// // // // //           (time) => normalizeTime(time) === normalizedTime
// // // // //         );

// // // // //         if (originalTime) {
// // // // //           selected.push({
// // // // //             day,
// // // // //             time: originalTime,
// // // // //           });
// // // // //         }
// // // // //       }
// // // // //     });

// // // // //     return selected;
// // // // //   };

// // // // //   // =========================================
// // // // //   // SAVE SCHEDULE
// // // // //   // =========================================

// // // // //   const handleSave = async () => {
// // // // //     try {
// // // // //       if (saving) return;

// // // // //       const token = await AsyncStorage.getItem("token");

// // // // //       if (!token) {
// // // // //         Alert.alert("Error", "User not logged in");
// // // // //         return;
// // // // //       }

// // // // //       const selectedSlots = getSelectedSlots();

// // // // //       if (selectedSlots.length === 0) {
// // // // //         Alert.alert("Error", "Please select schedule slots");
// // // // //         return;
// // // // //       }

// // // // //       if (teachMode === "specific") {
// // // // //         if (!startDate || !endDate) {
// // // // //           Alert.alert(
// // // // //             "Error",
// // // // //             "Please select start and end date"
// // // // //           );
// // // // //           return;
// // // // //         }

// // // // //         if (endDate < startDate) {
// // // // //           Alert.alert(
// // // // //             "Error",
// // // // //             "End date cannot be earlier than start date"
// // // // //           );
// // // // //           return;
// // // // //         }
// // // // //       }

// // // // //       const payload = {
// // // // //         availabilityType:
// // // // //           teachMode === "specific" ? "specific" : "full",

// // // // //         startDate:
// // // // //           teachMode === "specific"
// // // // //             ? startDate.toISOString()
// // // // //             : null,

// // // // //         endDate:
// // // // //           teachMode === "specific"
// // // // //             ? endDate.toISOString()
// // // // //             : null,

// // // // //         slots: selectedSlots,
// // // // //       };

// // // // //       console.log("SAVE PAYLOAD:", JSON.stringify(payload));

// // // // //       setSaving(true);

// // // // //       const response = await fetch(
// // // // //         `${BASE_URL}/Student/save-student-schedule`,
// // // // //         {
// // // // //           method: "POST",
// // // // //           headers: {
// // // // //             "Content-Type": "application/json",
// // // // //             Authorization: `Bearer ${token}`,
// // // // //           },
// // // // //           body: JSON.stringify(payload),
// // // // //         }
// // // // //       );

// // // // //       const text = await response.text();

// // // // //       console.log("SAVE RESPONSE:", text);

// // // // //       let data = {};

// // // // //       try {
// // // // //         data = text ? JSON.parse(text) : {};
// // // // //       } catch {
// // // // //         data = { message: text };
// // // // //       }

// // // // //       if (response.ok) {
// // // // //         Alert.alert(
// // // // //           "Success",
// // // // //           data.message || "Schedule saved successfully."
// // // // //         );

// // // // //         await fetchSchedule();
// // // // //       } else {
// // // // //         Alert.alert(
// // // // //           "Error",
// // // // //           data.message || "Failed to save schedule."
// // // // //         );
// // // // //       }
// // // // //     } catch (error) {
// // // // //       console.log("SAVE ERROR:", error);
// // // // //       Alert.alert("Error", error.message);
// // // // //     } finally {
// // // // //       setSaving(false);
// // // // //     }
// // // // //   };

// // // // //   // =========================================
// // // // //   // CLEAR EDITABLE SLOTS
// // // // //   // =========================================

// // // // //   const clearAll = () => {
// // // // //     setSchedule((prev) => {
// // // // //       const updated = { ...prev };

// // // // //       Object.keys(updated).forEach((key) => {
// // // // //         if (
// // // // //           slotStatuses[key] !== "red" &&
// // // // //           slotStatuses[key] !== "yellow"
// // // // //         ) {
// // // // //           updated[key] = false;
// // // // //         }
// // // // //       });

// // // // //       return updated;
// // // // //     });
// // // // //   };

// // // // //   // =========================================
// // // // //   // SELECTED SLOT COUNT
// // // // //   // =========================================

// // // // //   const selectedCount = Object.keys(schedule).filter((key) => {
// // // // //     return (
// // // // //       schedule[key] === true &&
// // // // //       slotStatuses[key] !== "red" &&
// // // // //       slotStatuses[key] !== "yellow"
// // // // //     );
// // // // //   }).length;

// // // // //   // =========================================
// // // // //   // RENDER SLOT CELL
// // // // //   // =========================================

// // // // //   const renderCell = (day, time) => {
// // // // //     const key = getSlotKey(day, time);

// // // // //     const selected = schedule[key] === true;
// // // // //     const status = getSlotStatus(day, time);

// // // // //     let backgroundColor = STATUS_COLORS.grey;
// // // // //     let iconName = null;
// // // // //     let iconColor = "#FFFFFF";

// // // // //     if (status === "green" && selected) {
// // // // //       backgroundColor = STATUS_COLORS.green;
// // // // //       iconName = "check";
// // // // //     } else if (status === "red") {
// // // // //       backgroundColor = STATUS_COLORS.red;
// // // // //       iconName = "lock";
// // // // //     } else if (status === "yellow") {
// // // // //       backgroundColor = STATUS_COLORS.yellow;
// // // // //       iconName = "event-repeat";
// // // // //     } else if (selected) {
// // // // //       backgroundColor = STATUS_COLORS.green;
// // // // //       iconName = "check";
// // // // //     }

// // // // //     return (
// // // // //       <TouchableOpacity
// // // // //         key={key}
// // // // //         activeOpacity={0.75}
// // // // //         style={[
// // // // //           styles.cell,
// // // // //           { backgroundColor },
// // // // //         ]}
// // // // //         onPress={() => toggleSlot(day, time)}
// // // // //       >
// // // // //         {iconName ? (
// // // // //           <Icon
// // // // //             name={iconName}
// // // // //             size={13}
// // // // //             color={iconColor}
// // // // //           />
// // // // //         ) : (
// // // // //           <View style={styles.cellDot} />
// // // // //         )}
// // // // //       </TouchableOpacity>
// // // // //     );
// // // // //   };

// // // // //   // =========================================
// // // // //   // MAIN UI
// // // // //   // =========================================

// // // // //   return (
// // // // //     <SafeAreaView style={styles.container}>
// // // // //       <StatusBar
// // // // //         barStyle="dark-content"
// // // // //         backgroundColor="#FFFFFF"
// // // // //       />

// // // // //       {/* HEADER */}
// // // // //       <View style={styles.header}>
// // // // //         <TouchableOpacity
// // // // //           style={styles.iconButton}
// // // // //           onPress={() => navigation.navigate("StudentDrawer")}
// // // // //           hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // // // //         >
// // // // //           <Icon name="menu" size={24} color="#1E293B" />
// // // // //         </TouchableOpacity>

// // // // //         <View style={styles.headerCenter}>
// // // // //           <Image
// // // // //             source={require("../../../assets/images/logo.png")}
// // // // //             style={styles.logoImage}
// // // // //           />

// // // // //           <Text style={styles.logoText}>
// // // // //             House of Tutor
// // // // //           </Text>
// // // // //         </View>

// // // // //         <View style={styles.rightIconsContainer}>
// // // // //           <TouchableOpacity
// // // // //             style={styles.iconButton}
// // // // //             onPress={() => navigation.navigate("StudentAddFiend")}
// // // // //             hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // // // //           >
// // // // //             <Icon name="person-add" size={24} color="#1E293B" />
// // // // //           </TouchableOpacity>

// // // // //           <View style={styles.notificationContainer}>
// // // // //             <TouchableOpacity
// // // // //               style={styles.iconButton}
// // // // //               onPress={() => navigation.navigate("Notification")}
// // // // //               hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // // // //             >
// // // // //               <Icon
// // // // //                 name="notifications-none"
// // // // //                 size={24}
// // // // //                 color="#1E293B"
// // // // //               />
// // // // //             </TouchableOpacity>

// // // // //             {notificationCount > 0 && (
// // // // //               <View style={styles.badge}>
// // // // //                 <Text style={styles.badgeText}>
// // // // //                   {notificationCount > 99
// // // // //                     ? "99+"
// // // // //                     : notificationCount}
// // // // //                 </Text>
// // // // //               </View>
// // // // //             )}
// // // // //           </View>
// // // // //         </View>
// // // // //       </View>

// // // // //       {/* MAIN CONTENT */}
// // // // //       <ScrollView
// // // // //         style={styles.scrollContainer}
// // // // //         contentContainerStyle={styles.scrollContent}
// // // // //         showsVerticalScrollIndicator={false}
// // // // //       >
// // // // //         {/* TITLE */}
// // // // //         <View style={styles.sectionHeader}>
// // // // //           <View>
// // // // //             <Text style={styles.welcomeTitle}>
// // // // //               Manage Availability
// // // // //             </Text>

// // // // //             <Text style={styles.welcomeSubtitle}>
// // // // //               Select the time slots you are available for learning
// // // // //             </Text>
// // // // //           </View>

// // // // //           {selectedCount > 0 && (
// // // // //             <View style={styles.countBadge}>
// // // // //               <Text style={styles.countBadgeText}>
// // // // //                 {selectedCount} Selected
// // // // //               </Text>
// // // // //             </View>
// // // // //           )}
// // // // //         </View>

// // // // //         {/* DATE PICKERS */}
// // // // //         {teachMode === "specific" && (
// // // // //           <View style={styles.dateSectionCard}>
// // // // //             <Text style={styles.cardLabel}>
// // // // //               SELECT DATE RANGE
// // // // //             </Text>

// // // // //             <View style={styles.dateRow}>
// // // // //               <TouchableOpacity
// // // // //                 style={styles.dateBox}
// // // // //                 activeOpacity={0.7}
// // // // //                 onPress={() => setShowStartPicker(true)}
// // // // //               >
// // // // //                 <Icon name="event" size={20} color="#64748B" />

// // // // //                 <View style={styles.dateTextContainer}>
// // // // //                   <Text style={styles.dateLabel}>
// // // // //                     Start Date
// // // // //                   </Text>

// // // // //                   <Text style={styles.dateValueText}>
// // // // //                     {startDate
// // // // //                       ? startDate.toDateString()
// // // // //                       : "Select Date"}
// // // // //                   </Text>
// // // // //                 </View>
// // // // //               </TouchableOpacity>

// // // // //               <TouchableOpacity
// // // // //                 style={styles.dateBox}
// // // // //                 activeOpacity={0.7}
// // // // //                 onPress={() => setShowEndPicker(true)}
// // // // //               >
// // // // //                 <Icon
// // // // //                   name="event-available"
// // // // //                   size={20}
// // // // //                   color="#64748B"
// // // // //                 />

// // // // //                 <View style={styles.dateTextContainer}>
// // // // //                   <Text style={styles.dateLabel}>
// // // // //                     End Date
// // // // //                   </Text>

// // // // //                   <Text style={styles.dateValueText}>
// // // // //                     {endDate
// // // // //                       ? endDate.toDateString()
// // // // //                       : "Select Date"}
// // // // //                   </Text>
// // // // //                 </View>
// // // // //               </TouchableOpacity>
// // // // //             </View>

// // // // //             {showStartPicker && (
// // // // //               <DateTimePicker
// // // // //                 value={startDate || new Date()}
// // // // //                 mode="date"
// // // // //                 display="calendar"
// // // // //                 onChange={(event, date) => {
// // // // //                   setShowStartPicker(false);
// // // // //                   if (date) setStartDate(date);
// // // // //                 }}
// // // // //               />
// // // // //             )}

// // // // //             {showEndPicker && (
// // // // //               <DateTimePicker
// // // // //                 value={endDate || new Date()}
// // // // //                 mode="date"
// // // // //                 display="calendar"
// // // // //                 minimumDate={startDate || undefined}
// // // // //                 onChange={(event, date) => {
// // // // //                   setShowEndPicker(false);
// // // // //                   if (date) setEndDate(date);
// // // // //                 }}
// // // // //               />
// // // // //             )}
// // // // //           </View>
// // // // //         )}

// // // // //         {/* LEGEND */}
// // // // //         <View style={styles.legendCard}>
// // // // //           <Text style={styles.cardLabel}>
// // // // //             SLOT STATUS
// // // // //           </Text>

// // // // //           <View style={styles.legendRow}>
// // // // //             <View style={styles.legendItem}>
// // // // //               <View
// // // // //                 style={[
// // // // //                   styles.legendColor,
// // // // //                   { backgroundColor: STATUS_COLORS.green },
// // // // //                 ]}
// // // // //               />
// // // // //               <Text style={styles.legendText}>
// // // // //                 Available
// // // // //               </Text>
// // // // //             </View>

// // // // //             <View style={styles.legendItem}>
// // // // //               <View
// // // // //                 style={[
// // // // //                   styles.legendColor,
// // // // //                   { backgroundColor: STATUS_COLORS.red },
// // // // //                 ]}
// // // // //               />
// // // // //               <Text style={styles.legendText}>
// // // // //                 Booked
// // // // //               </Text>
// // // // //             </View>

// // // // //             <View style={styles.legendItem}>
// // // // //               <View
// // // // //                 style={[
// // // // //                   styles.legendColor,
// // // // //                   { backgroundColor: STATUS_COLORS.yellow },
// // // // //                 ]}
// // // // //               />
// // // // //               <Text style={styles.legendText}>
// // // // //                 Re/Pre-Schedule
// // // // //               </Text>
// // // // //             </View>
// // // // //           </View>
// // // // //         </View>

// // // // //         {/* WEEKLY SCHEDULE */}
// // // // //         <View style={styles.gridCard}>
// // // // //           <View style={styles.gridHeaderRow}>
// // // // //             <Text style={styles.cardLabel}>
// // // // //               WEEKLY SCHEDULE
// // // // //             </Text>

// // // // //             <Text style={styles.gridSubtext}>
// // // // //               Tap available slots to select
// // // // //             </Text>
// // // // //           </View>

// // // // //           {loadingSchedule ? (
// // // // //             <View style={styles.scheduleLoader}>
// // // // //               <ActivityIndicator
// // // // //                 size="large"
// // // // //                 color={PRIMARY_COLOR}
// // // // //               />

// // // // //               <Text style={styles.loadingText}>
// // // // //                 Loading schedule...
// // // // //               </Text>
// // // // //             </View>
// // // // //           ) : (
// // // // //             <>
// // // // //               {/* DAYS HEADER */}
// // // // //               <View style={styles.tableHeaderRow}>
// // // // //                 <View style={styles.timeHeaderCol} />

// // // // //                 {days.map((day) => (
// // // // //                   <TouchableOpacity
// // // // //                     key={day}
// // // // //                     style={styles.dayHeaderCol}
// // // // //                     activeOpacity={0.7}
// // // // //                     onPress={() => toggleDay(day)}
// // // // //                   >
// // // // //                     <Text style={styles.dayHeaderText}>
// // // // //                       {day}
// // // // //                     </Text>
// // // // //                   </TouchableOpacity>
// // // // //                 ))}
// // // // //               </View>

// // // // //               {/* TIME ROWS */}
// // // // //               {timeSlots.map((time) => {
// // // // //                 const shortTime = time
// // // // //                   .replace(":00", "")
// // // // //                   .replace(" ", "");

// // // // //                 return (
// // // // //                   <View key={time} style={styles.tableRow}>
// // // // //                     <TouchableOpacity
// // // // //                       style={styles.timeHeaderCol}
// // // // //                       activeOpacity={0.7}
// // // // //                       onPress={() => toggleTime(time)}
// // // // //                     >
// // // // //                       <Text style={styles.timeText}>
// // // // //                         {shortTime}
// // // // //                       </Text>
// // // // //                     </TouchableOpacity>

// // // // //                     {days.map((day) =>
// // // // //                       renderCell(day, time)
// // // // //                     )}
// // // // //                   </View>
// // // // //                 );
// // // // //               })}
// // // // //             </>
// // // // //           )}
// // // // //         </View>

// // // // //         {/* ACTION BUTTONS */}
// // // // //         <View style={styles.buttonRow}>
// // // // //           <TouchableOpacity
// // // // //             style={styles.secondaryBtn}
// // // // //             activeOpacity={0.8}
// // // // //             onPress={clearAll}
// // // // //             disabled={saving}
// // // // //           >
// // // // //             <Text style={styles.secondaryText}>
// // // // //               Clear All
// // // // //             </Text>
// // // // //           </TouchableOpacity>

// // // // //           <TouchableOpacity
// // // // //             style={[
// // // // //               styles.primaryBtn,
// // // // //               saving && { opacity: 0.6 },
// // // // //             ]}
// // // // //             activeOpacity={0.85}
// // // // //             disabled={saving}
// // // // //             onPress={handleSave}
// // // // //           >
// // // // //             {saving ? (
// // // // //               <ActivityIndicator color="#FFFFFF" />
// // // // //             ) : (
// // // // //               <>
// // // // //                 <Icon
// // // // //                   name="check-circle"
// // // // //                   size={18}
// // // // //                   color="#FFFFFF"
// // // // //                   style={{ marginRight: 6 }}
// // // // //                 />

// // // // //                 <Text style={styles.primaryText}>
// // // // //                   Save Schedule
// // // // //                 </Text>
// // // // //               </>
// // // // //             )}
// // // // //           </TouchableOpacity>
// // // // //         </View>
// // // // //       </ScrollView>

// // // // //       {/* BOTTOM NAVIGATION */}
// // // // //       <View style={styles.bottomNav}>
// // // // //         <TouchableOpacity
// // // // //           style={styles.navItem}
// // // // //           activeOpacity={0.7}
// // // // //         >
// // // // //           <View style={styles.activeTabIndicator}>
// // // // //             <Icon
// // // // //               name="calendar-month"
// // // // //               size={22}
// // // // //               color={PRIMARY_COLOR}
// // // // //             />
// // // // //           </View>

// // // // //           <Text style={styles.activeTab}>
// // // // //             Schedule
// // // // //           </Text>
// // // // //         </TouchableOpacity>

// // // // //         <TouchableOpacity
// // // // //           style={styles.navItem}
// // // // //           activeOpacity={0.7}
// // // // //           onPress={() => navigation.navigate("StudentAddCourses")}
// // // // //         >
// // // // //           <Icon name="library-add" size={22} color="#94A3B8" />
// // // // //           <Text style={styles.inactiveTab}>Add Courses</Text>
// // // // //         </TouchableOpacity>

// // // // //         <TouchableOpacity
// // // // //           style={styles.navItem}
// // // // //           activeOpacity={0.7}
// // // // //           onPress={() => navigation.navigate("StudentCourses")}
// // // // //         >
// // // // //           <Icon name="menu-book" size={22} color="#94A3B8" />
// // // // //           <Text style={styles.inactiveTab}>Courses</Text>
// // // // //         </TouchableOpacity>

// // // // //         <TouchableOpacity
// // // // //           style={styles.navItem}
// // // // //           activeOpacity={0.7}
// // // // //           onPress={() => navigation.navigate("StudentAllClasses")}
// // // // //         >
// // // // //           <Icon name="school" size={22} color="#94A3B8" />
// // // // //           <Text style={styles.inactiveTab}>Classes</Text>
// // // // //         </TouchableOpacity>
// // // // //       </View>
// // // // //     </SafeAreaView>
// // // // //   );
// // // // // };

// // // // // export default StudentHome;

// // // // // // =========================================
// // // // // // STYLES
// // // // // // =========================================

// // // // // const styles = StyleSheet.create({
// // // // //   container: {
// // // // //     flex: 1,
// // // // //     backgroundColor: "#F8FAFC",
// // // // //   },

// // // // //   scrollContainer: {
// // // // //     flex: 1,
// // // // //   },

// // // // //   scrollContent: {
// // // // //     paddingHorizontal: 16,
// // // // //     paddingTop: 16,
// // // // //     paddingBottom: 110,
// // // // //   },

// // // // //   header: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "space-between",
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     paddingHorizontal: 16,
// // // // //     paddingVertical: 12,
// // // // //     borderBottomWidth: 1,
// // // // //     borderBottomColor: "#F1F5F9",
// // // // //     ...Platform.select({
// // // // //       ios: {
// // // // //         shadowColor: "#0F172A",
// // // // //         shadowOffset: { width: 0, height: 2 },
// // // // //         shadowOpacity: 0.04,
// // // // //         shadowRadius: 8,
// // // // //       },
// // // // //       android: {
// // // // //         elevation: 2,
// // // // //       },
// // // // //     }),
// // // // //   },

// // // // //   rightIconsContainer: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     gap: 8,
// // // // //   },

// // // // //   iconButton: {
// // // // //     width: 40,
// // // // //     height: 40,
// // // // //     borderRadius: 12,
// // // // //     backgroundColor: "#F8FAFC",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //   },

// // // // //   headerCenter: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //   },

// // // // //   logoImage: {
// // // // //     width: 32,
// // // // //     height: 32,
// // // // //     resizeMode: "contain",
// // // // //     marginRight: 8,
// // // // //   },

// // // // //   logoText: {
// // // // //     fontSize: 16,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F172A",
// // // // //     letterSpacing: -0.3,
// // // // //   },

// // // // //   notificationContainer: {
// // // // //     position: "relative",
// // // // //   },

// // // // //   badge: {
// // // // //     position: "absolute",
// // // // //     top: 2,
// // // // //     right: 2,
// // // // //     minWidth: 18,
// // // // //     height: 18,
// // // // //     borderRadius: 9,
// // // // //     backgroundColor: "#EF4444",
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //     paddingHorizontal: 4,
// // // // //     borderWidth: 2,
// // // // //     borderColor: "#FFFFFF",
// // // // //   },

// // // // //   badgeText: {
// // // // //     color: "#FFFFFF",
// // // // //     fontSize: 9,
// // // // //     fontWeight: "700",
// // // // //   },

// // // // //   sectionHeader: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "space-between",
// // // // //     marginBottom: 16,
// // // // //   },

// // // // //   welcomeTitle: {
// // // // //     fontSize: 20,
// // // // //     fontWeight: "800",
// // // // //     color: "#0F172A",
// // // // //     letterSpacing: -0.4,
// // // // //   },

// // // // //   welcomeSubtitle: {
// // // // //     fontSize: 13,
// // // // //     color: "#64748B",
// // // // //     marginTop: 2,
// // // // //   },

// // // // //   countBadge: {
// // // // //     backgroundColor: "#EFF6FF",
// // // // //     paddingHorizontal: 10,
// // // // //     paddingVertical: 6,
// // // // //     borderRadius: 20,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#DBEAFE",
// // // // //   },

// // // // //   countBadgeText: {
// // // // //     fontSize: 12,
// // // // //     fontWeight: "600",
// // // // //     color: PRIMARY_COLOR,
// // // // //   },

// // // // //   cardLabel: {
// // // // //     fontSize: 11,
// // // // //     fontWeight: "700",
// // // // //     color: "#94A3B8",
// // // // //     letterSpacing: 0.8,
// // // // //   },

// // // // //   dateSectionCard: {
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     borderRadius: 16,
// // // // //     padding: 14,
// // // // //     marginBottom: 16,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#F1F5F9",
// // // // //   },

// // // // //   dateRow: {
// // // // //     flexDirection: "row",
// // // // //     marginTop: 10,
// // // // //     gap: 10,
// // // // //   },

// // // // //   dateBox: {
// // // // //     flex: 1,
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     backgroundColor: "#F8FAFC",
// // // // //     paddingVertical: 10,
// // // // //     paddingHorizontal: 12,
// // // // //     borderRadius: 12,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#E2E8F0",
// // // // //   },

// // // // //   dateTextContainer: {
// // // // //     marginLeft: 8,
// // // // //   },

// // // // //   dateLabel: {
// // // // //     fontSize: 10,
// // // // //     color: "#94A3B8",
// // // // //     fontWeight: "600",
// // // // //     textTransform: "uppercase",
// // // // //   },

// // // // //   dateValueText: {
// // // // //     fontSize: 12,
// // // // //     fontWeight: "600",
// // // // //     color: "#1E293B",
// // // // //     marginTop: 1,
// // // // //   },

// // // // //   legendCard: {
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     borderRadius: 16,
// // // // //     padding: 14,
// // // // //     marginBottom: 16,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#F1F5F9",
// // // // //   },

// // // // //   legendRow: {
// // // // //     flexDirection: "row",
// // // // //     justifyContent: "space-between",
// // // // //     alignItems: "center",
// // // // //     marginTop: 12,
// // // // //     flexWrap: "wrap",
// // // // //     gap: 10,
// // // // //   },

// // // // //   legendItem: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     gap: 6,
// // // // //   },

// // // // //   legendColor: {
// // // // //     width: 13,
// // // // //     height: 13,
// // // // //     borderRadius: 4,
// // // // //   },

// // // // //   legendText: {
// // // // //     fontSize: 11,
// // // // //     color: "#475569",
// // // // //     fontWeight: "600",
// // // // //   },

// // // // //   gridCard: {
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     borderRadius: 16,
// // // // //     padding: 12,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#F1F5F9",
// // // // //   },

// // // // //   gridHeaderRow: {
// // // // //     flexDirection: "row",
// // // // //     justifyContent: "space-between",
// // // // //     alignItems: "center",
// // // // //     marginBottom: 12,
// // // // //     paddingHorizontal: 2,
// // // // //   },

// // // // //   gridSubtext: {
// // // // //     fontSize: 11,
// // // // //     color: "#94A3B8",
// // // // //   },

// // // // //   tableHeaderRow: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     paddingBottom: 8,
// // // // //     borderBottomWidth: 1,
// // // // //     borderBottomColor: "#F1F5F9",
// // // // //     marginBottom: 4,
// // // // //   },

// // // // //   timeHeaderCol: {
// // // // //     width: 62,
// // // // //     justifyContent: "center",
// // // // //   },

// // // // //   dayHeaderCol: {
// // // // //     flex: 1,
// // // // //     alignItems: "center",
// // // // //   },

// // // // //   dayHeaderText: {
// // // // //     fontSize: 11,
// // // // //     fontWeight: "700",
// // // // //     color: "#475569",
// // // // //   },

// // // // //   tableRow: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     paddingVertical: 3,
// // // // //   },

// // // // //   timeText: {
// // // // //     fontSize: 10,
// // // // //     fontWeight: "600",
// // // // //     color: "#64748B",
// // // // //   },

// // // // //   cell: {
// // // // //     flex: 1,
// // // // //     height: 30,
// // // // //     borderRadius: 8,
// // // // //     marginHorizontal: 2,
// // // // //     justifyContent: "center",
// // // // //     alignItems: "center",
// // // // //   },

// // // // //   cellDot: {
// // // // //     width: 4,
// // // // //     height: 4,
// // // // //     borderRadius: 2,
// // // // //     backgroundColor: "#CBD5E1",
// // // // //   },

// // // // //   scheduleLoader: {
// // // // //     paddingVertical: 50,
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //   },

// // // // //   loadingText: {
// // // // //     marginTop: 10,
// // // // //     fontSize: 13,
// // // // //     color: "#64748B",
// // // // //   },

// // // // //   buttonRow: {
// // // // //     flexDirection: "row",
// // // // //     marginTop: 20,
// // // // //     gap: 12,
// // // // //   },

// // // // //   primaryBtn: {
// // // // //     flex: 2,
// // // // //     flexDirection: "row",
// // // // //     backgroundColor: PRIMARY_COLOR,
// // // // //     paddingVertical: 14,
// // // // //     borderRadius: 12,
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //     ...Platform.select({
// // // // //       ios: {
// // // // //         shadowColor: PRIMARY_COLOR,
// // // // //         shadowOffset: { width: 0, height: 4 },
// // // // //         shadowOpacity: 0.25,
// // // // //         shadowRadius: 8,
// // // // //       },
// // // // //       android: {
// // // // //         elevation: 3,
// // // // //       },
// // // // //     }),
// // // // //   },

// // // // //   secondaryBtn: {
// // // // //     flex: 1,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#CBD5E1",
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     paddingVertical: 14,
// // // // //     borderRadius: 12,
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //   },

// // // // //   primaryText: {
// // // // //     color: "#FFFFFF",
// // // // //     fontWeight: "700",
// // // // //     fontSize: 14,
// // // // //   },

// // // // //   secondaryText: {
// // // // //     color: "#475569",
// // // // //     fontWeight: "600",
// // // // //     fontSize: 14,
// // // // //   },

// // // // //   bottomNav: {
// // // // //     flexDirection: "row",
// // // // //     justifyContent: "space-around",
// // // // //     alignItems: "center",
// // // // //     paddingVertical: 8,
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     borderTopWidth: 1,
// // // // //     borderTopColor: "#F1F5F9",
// // // // //     position: "absolute",
// // // // //     bottom: 0,
// // // // //     width: "100%",
// // // // //     ...Platform.select({
// // // // //       ios: {
// // // // //         shadowColor: "#0F172A",
// // // // //         shadowOffset: { width: 0, height: -4 },
// // // // //         shadowOpacity: 0.04,
// // // // //         shadowRadius: 8,
// // // // //       },
// // // // //       android: {
// // // // //         elevation: 8,
// // // // //       },
// // // // //     }),
// // // // //   },

// // // // //   navItem: {
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //     flex: 1,
// // // // //   },

// // // // //   activeTabIndicator: {
// // // // //     backgroundColor: "#EFF6FF",
// // // // //     paddingHorizontal: 12,
// // // // //     paddingVertical: 2,
// // // // //     borderRadius: 12,
// // // // //   },

// // // // //   activeTab: {
// // // // //     fontSize: 11,
// // // // //     color: PRIMARY_COLOR,
// // // // //     fontWeight: "700",
// // // // //     marginTop: 3,
// // // // //   },

// // // // //   inactiveTab: {
// // // // //     fontSize: 11,
// // // // //     color: "#94A3B8",
// // // // //     fontWeight: "500",
// // // // //     marginTop: 3,
// // // // //   },
// // // // // });

















































// // // // // // import React, { useEffect, useState } from "react";
// // // // // // import {
// // // // // //   View,
// // // // // //   Text,
// // // // // //   StyleSheet,
// // // // // //   SafeAreaView,
// // // // // //   TouchableOpacity,
// // // // // //   ScrollView,
// // // // // //   Image,
// // // // // //   Alert,
// // // // // //   StatusBar,
// // // // // //   Platform,
// // // // // // } from "react-native";

// // // // // // import Icon from "react-native-vector-icons/MaterialIcons";
// // // // // // import DateTimePicker from "@react-native-community/datetimepicker";
// // // // // // import AsyncStorage from "@react-native-async-storage/async-storage";

// // // // // // import colors from "../utils/colors";
// // // // // // import { BASE_URL } from "../../config/api";

// // // // // // const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// // // // // // const timeSlots = [
// // // // // //   "8:00-9:00 am",
// // // // // //   "9:00-10:00 am",
// // // // // //   "10:00-11:00 am",
// // // // // //   "11:00-12:00 pm",
// // // // // //   "12:00-1:00 pm",
// // // // // //   "1:00-2:00 pm",
// // // // // //   "2:00-3:00 pm",
// // // // // //   "3:00-4:00 pm",
// // // // // //   "4:00-5:00 pm",
// // // // // //   "5:00-6:00 pm",
// // // // // //   "6:00-7:00 pm",
// // // // // //   "7:00-8:00 pm",
// // // // // //   "8:00-9:00 pm",
// // // // // //   "9:00-10:00 pm",
// // // // // // ];

// // // // // // const StudentHome = ({ navigation }) => {
// // // // // //   // =========================================
// // // // // //   // STATES (Logic intact)
// // // // // //   // =========================================
// // // // // //   const [schedule, setSchedule] = useState({});
// // // // // //   const [teachMode, setTeachMode] = useState("full");
// // // // // //   const [startDate, setStartDate] = useState(null);
// // // // // //   const [endDate, setEndDate] = useState(null);
// // // // // //   const [showStartPicker, setShowStartPicker] = useState(false);
// // // // // //   const [showEndPicker, setShowEndPicker] = useState(false);
// // // // // //   const [notificationCount, setNotificationCount] = useState(0);

// // // // // //   // =========================================
// // // // // //   // LOAD SCHEDULE & NOTIFICATIONS
// // // // // //   // =========================================
// // // // // //   useEffect(() => {
// // // // // //     fetchSchedule();
// // // // // //     fetchNotificationCount();
// // // // // //   }, []);

// // // // // //   const fetchSchedule = async () => {
// // // // // //     try {
// // // // // //       const token = await AsyncStorage.getItem("token");
// // // // // //       if (!token) return;

// // // // // //       const response = await fetch(
// // // // // //         `${BASE_URL}/Student/get-student-schedules`,
// // // // // //         {
// // // // // //           method: "GET",
// // // // // //           headers: {
// // // // // //             Authorization: `Bearer ${token}`,
// // // // // //           },
// // // // // //         }
// // // // // //       );

// // // // // //       const data = await response.json();
// // // // // //       console.log("FETCHED STUDENT SCHEDULE:", data);

// // // // // //       if (response.ok && Array.isArray(data)) {
// // // // // //         const loadedSchedule = {};

// // // // // //         data.forEach((item) => {
// // // // // //           const key = `${item.day}-${item.time}`;
// // // // // //           loadedSchedule[key] = true;
// // // // // //         });

// // // // // //         setSchedule(loadedSchedule);

// // // // // //         const hasSpecificTime = data.some(
// // // // // //           (x) => x.type?.toLowerCase() === "specific time"
// // // // // //         );

// // // // // //         if (hasSpecificTime) {
// // // // // //           setTeachMode("specific");

// // // // // //           if (data[0]?.startDate) {
// // // // // //             setStartDate(new Date(data[0].startDate));
// // // // // //           }

// // // // // //           if (data[0]?.endDate) {
// // // // // //             setEndDate(new Date(data[0].endDate));
// // // // // //           }
// // // // // //         } else {
// // // // // //           setTeachMode("full");
// // // // // //         }
// // // // // //       }
// // // // // //     } catch (error) {
// // // // // //       console.log("FETCH SCHEDULE ERROR:", error);
// // // // // //     }
// // // // // //   };

// // // // // //   const fetchNotificationCount = async () => {
// // // // // //     try {
// // // // // //       const token = await AsyncStorage.getItem("token");
// // // // // //       if (!token) return;

// // // // // //       const response = await fetch(
// // // // // //         `${BASE_URL}/Student/notification-badge-count`,
// // // // // //         {
// // // // // //           method: "GET",
// // // // // //           headers: {
// // // // // //             Authorization: `Bearer ${token}`,
// // // // // //           },
// // // // // //         }
// // // // // //       );

// // // // // //       const data = await response.json();
// // // // // //       console.log("Notification Count:", data);

// // // // // //       if (response.ok) {
// // // // // //         setNotificationCount(data.count || 0);
// // // // // //       }
// // // // // //     } catch (error) {
// // // // // //       console.log("Notification Count Error:", error);
// // // // // //     }
// // // // // //   };

// // // // // //   // =========================================
// // // // // //   // TOGGLE & HELPER LOGIC
// // // // // //   // =========================================
// // // // // //   const toggleSlot = (day, time) => {
// // // // // //     const key = `${day}-${time}`;
// // // // // //     setSchedule((prev) => ({
// // // // // //       ...prev,
// // // // // //       [key]: !prev[key],
// // // // // //     }));
// // // // // //   };

// // // // // //   // Select or deselect all time slots for the clicked day
// // // // // //   const toggleDay = (day) => {
// // // // // //     setSchedule((prev) => {
// // // // // //       const allSelected = timeSlots.every(
// // // // // //         (time) => prev[`${day}-${time}`] === true
// // // // // //       );

// // // // // //       const updatedSchedule = { ...prev };

// // // // // //       timeSlots.forEach((time) => {
// // // // // //         updatedSchedule[`${day}-${time}`] = !allSelected;
// // // // // //       });

// // // // // //       return updatedSchedule;
// // // // // //     });
// // // // // //   };

// // // // // //   // Select or deselect the clicked time slot for all days
// // // // // //   const toggleTime = (time) => {
// // // // // //     setSchedule((prev) => {
// // // // // //       const allSelected = days.every(
// // // // // //         (day) => prev[`${day}-${time}`] === true
// // // // // //       );

// // // // // //       const updatedSchedule = { ...prev };

// // // // // //       days.forEach((day) => {
// // // // // //         updatedSchedule[`${day}-${time}`] = !allSelected;
// // // // // //       });

// // // // // //       return updatedSchedule;
// // // // // //     });
// // // // // //   };

// // // // // //   const getSelectedSlots = () => {
// // // // // //     const selected = [];
// // // // // //     Object.keys(schedule).forEach((key) => {
// // // // // //       if (schedule[key]) {
// // // // // //         const parts = key.split("-");
// // // // // //         const day = parts[0];
// // // // // //         const time = parts.slice(1).join("-");
// // // // // //         selected.push({ day, time });
// // // // // //       }
// // // // // //     });
// // // // // //     return selected;
// // // // // //   };

// // // // // //   const handleSave = async () => {
// // // // // //     try {
// // // // // //       const token = await AsyncStorage.getItem("token");

// // // // // //       if (!token) {
// // // // // //         Alert.alert("Error", "User not logged in");
// // // // // //         return;
// // // // // //       }

// // // // // //       const selectedSlots = getSelectedSlots();

// // // // // //       if (selectedSlots.length === 0) {
// // // // // //         Alert.alert("Error", "Please select schedule slots");
// // // // // //         return;
// // // // // //       }

// // // // // //       if (teachMode === "specific") {
// // // // // //         if (!startDate || !endDate) {
// // // // // //           Alert.alert("Error", "Please select start and end date");
// // // // // //           return;
// // // // // //         }
// // // // // //       }

// // // // // //       const payload = {
// // // // // //         availabilityType: teachMode === "specific" ? "specific" : "full",
// // // // // //         startDate:
// // // // // //           teachMode === "specific" ? startDate.toISOString() : null,
// // // // // //         endDate: teachMode === "specific" ? endDate.toISOString() : null,
// // // // // //         slots: selectedSlots,
// // // // // //       };

// // // // // //       console.log("SAVE PAYLOAD:", JSON.stringify(payload));

// // // // // //       const response = await fetch(
// // // // // //         `${BASE_URL}/Student/save-student-schedule`,
// // // // // //         {
// // // // // //           method: "POST",
// // // // // //           headers: {
// // // // // //             "Content-Type": "application/json",
// // // // // //             Authorization: `Bearer ${token}`,
// // // // // //           },
// // // // // //           body: JSON.stringify(payload),
// // // // // //         }
// // // // // //       );

// // // // // //       const text = await response.text();
// // // // // //       console.log("RAW RESPONSE:", text);

// // // // // //       let data = {};
// // // // // //       try {
// // // // // //         data = text ? JSON.parse(text) : {};
// // // // // //       } catch {
// // // // // //         data = { message: text };
// // // // // //       }

// // // // // //       if (response.ok) {
// // // // // //         Alert.alert("Success", data.message || "Schedule saved successfully");
// // // // // //         await fetchSchedule();
// // // // // //       } else {
// // // // // //         Alert.alert("Error", data.message || "Failed to save schedule");
// // // // // //       }
// // // // // //     } catch (error) {
// // // // // //       console.log("SAVE ERROR:", error);
// // // // // //       Alert.alert("Error", error.message);
// // // // // //     }
// // // // // //   };

// // // // // //   const selectedCount = Object.values(schedule).filter(Boolean).length;

// // // // // //   // =========================================
// // // // // //   // CELL RENDERER
// // // // // //   // =========================================
// // // // // //   const renderCell = (day, time) => {
// // // // // //     const key = `${day}-${time}`;
// // // // // //     const selected = schedule[key];

// // // // // //     return (
// // // // // //       <TouchableOpacity
// // // // // //         key={key}
// // // // // //         activeOpacity={0.7}
// // // // // //         style={[styles.cell, selected && styles.activeCell]}
// // // // // //         onPress={() => toggleSlot(day, time)}
// // // // // //       >
// // // // // //         {selected ? (
// // // // // //           <Icon name="check" size={13} color="#FFFFFF" />
// // // // // //         ) : (
// // // // // //           <View style={styles.cellDot} />
// // // // // //         )}
// // // // // //       </TouchableOpacity>
// // // // // //     );
// // // // // //   };

// // // // // //   return (
// // // // // //     <SafeAreaView style={styles.container}>
// // // // // //       <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

// // // // // //       {/* HEADER */}
// // // // // //       {/*<View style={styles.header}>
// // // // // //         <TouchableOpacity
// // // // // //           style={styles.iconButton}
// // // // // //           onPress={() => navigation.navigate("StudentDrawer")}
// // // // // //           hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // // // // //         >
// // // // // //           <Icon name="menu" size={24} color="#1E293B" />
// // // // // //         </TouchableOpacity>

// // // // // //         <View style={styles.headerCenter}>
// // // // // //           <Image
// // // // // //             source={require("../../../assets/images/logo.png")}
// // // // // //             style={styles.logoImage}
// // // // // //           />
// // // // // //           <Text style={styles.logoText}>House of Tutor</Text>
// // // // // //         </View>

// // // // // //         <View style={styles.notificationContainer}>
// // // // // //           <TouchableOpacity
// // // // // //             style={styles.iconButton}
// // // // // //             onPress={() => navigation.navigate("Notification")}
// // // // // //             hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // // // // //           >
// // // // // //             <Icon name="notifications-none" size={24} color="#1E293B" />
// // // // // //           </TouchableOpacity>

// // // // // //           {notificationCount > 0 && (
// // // // // //             <View style={styles.badge}>
// // // // // //               <Text style={styles.badgeText}>
// // // // // //                 {notificationCount > 99 ? "99+" : notificationCount}
// // // // // //               </Text>
// // // // // //             </View>
// // // // // //           )}
// // // // // //         </View>
// // // // // //       </View>*/}
// // // // // //       <View style={styles.header}>
// // // // // //         <TouchableOpacity
// // // // // //           style={styles.iconButton}
// // // // // //           onPress={() => navigation.navigate("StudentDrawer")}
// // // // // //           hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // // // // //         >
// // // // // //           <Icon name="menu" size={24} color="#1E293B" />
// // // // // //         </TouchableOpacity>

// // // // // //         <View style={styles.headerCenter}>
// // // // // //           <Image
// // // // // //             source={require("../../../assets/images/logo.png")}
// // // // // //             style={styles.logoImage}
// // // // // //           />
// // // // // //           <Text style={styles.logoText}>House of Tutor</Text>
// // // // // //         </View>

// // // // // //         {/* Right Header Action Icons */}
// // // // // //         <View style={styles.rightIconsContainer}>
// // // // // //           <TouchableOpacity
// // // // // //             style={styles.iconButton}
// // // // // //             onPress={() => navigation.navigate("StudentAddFiend")}
// // // // // //             hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // // // // //           >
// // // // // //             <Icon name="person-add" size={24} color="#1E293B" />
// // // // // //           </TouchableOpacity>

// // // // // //           <View style={styles.notificationContainer}>
// // // // // //             <TouchableOpacity
// // // // // //               style={styles.iconButton}
// // // // // //               onPress={() => navigation.navigate("Notification")}
// // // // // //               hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // // // // //             >
// // // // // //               <Icon name="notifications-none" size={24} color="#1E293B" />
// // // // // //             </TouchableOpacity>

// // // // // //             {notificationCount > 0 && (
// // // // // //               <View style={styles.badge}>
// // // // // //                 <Text style={styles.badgeText}>
// // // // // //                   {notificationCount > 99 ? "99+" : notificationCount}
// // // // // //                 </Text>
// // // // // //               </View>
// // // // // //             )}
// // // // // //           </View>
// // // // // //         </View>
// // // // // //       </View>

// // // // // //       {/* MAIN CONTENT */}
// // // // // //       <ScrollView
// // // // // //         style={styles.scrollContainer}
// // // // // //         contentContainerStyle={styles.scrollContent}
// // // // // //         showsVerticalScrollIndicator={false}
// // // // // //       >
// // // // // //         {/* TITLE SECTION */}
// // // // // //         <View style={styles.sectionHeader}>
// // // // // //           <View>
// // // // // //             <Text style={styles.welcomeTitle}>Manage Availability</Text>
// // // // // //             <Text style={styles.welcomeSubtitle}>
// // // // // //               Select the time slots you are available for learning
// // // // // //             </Text>
// // // // // //           </View>
// // // // // //           {selectedCount > 0 && (
// // // // // //             <View style={styles.countBadge}>
// // // // // //               <Text style={styles.countBadgeText}>{selectedCount} Selected</Text>
// // // // // //             </View>
// // // // // //           )}
// // // // // //         </View>

// // // // // //         {/* MODE TOGGLE */}
// // // // // //         {/*<View style={styles.toggleContainer}>
// // // // // //           <TouchableOpacity
// // // // // //             activeOpacity={0.8}
// // // // // //             style={[
// // // // // //               styles.toggleBtn,
// // // // // //               teachMode === "full" && styles.toggleActive,
// // // // // //             ]}
// // // // // //             onPress={() => setTeachMode("full")}
// // // // // //           >
// // // // // //             <Icon
// // // // // //               name="all-inclusive"
// // // // // //               size={18}
// // // // // //               color={teachMode === "full" ? colors.primary || "#2563EB" : "#64748B"}
// // // // // //               style={styles.toggleIcon}
// // // // // //             />
// // // // // //             <Text
// // // // // //               style={[
// // // // // //                 styles.toggleText,
// // // // // //                 teachMode === "full" && styles.toggleTextActive,
// // // // // //               ]}
// // // // // //             >
// // // // // //               Full Time
// // // // // //             </Text>
// // // // // //           </TouchableOpacity>

// // // // // //           <TouchableOpacity
// // // // // //             activeOpacity={0.8}
// // // // // //             style={[
// // // // // //               styles.toggleBtn,
// // // // // //               teachMode === "specific" && styles.toggleActive,
// // // // // //             ]}
// // // // // //             onPress={() => setTeachMode("specific")}
// // // // // //           >
// // // // // //             <Icon
// // // // // //               name="date-range"
// // // // // //               size={18}
// // // // // //               color={teachMode === "specific" ? colors.primary || "#2563EB" : "#64748B"}
// // // // // //               style={styles.toggleIcon}
// // // // // //             />
// // // // // //             <Text
// // // // // //               style={[
// // // // // //                 styles.toggleText,
// // // // // //                 teachMode === "specific" && styles.toggleTextActive,
// // // // // //               ]}
// // // // // //             >
// // // // // //               Specific Range
// // // // // //             </Text>
// // // // // //           </TouchableOpacity>
// // // // // //         </View>*/}

// // // // // //         {/* DATE PICKERS CARD */}
// // // // // //         {teachMode === "specific" && (
// // // // // //           <View style={styles.dateSectionCard}>
// // // // // //             <Text style={styles.cardLabel}>SELECT DATE RANGE</Text>
// // // // // //             <View style={styles.dateRow}>
// // // // // //               <TouchableOpacity
// // // // // //                 style={styles.dateBox}
// // // // // //                 activeOpacity={0.7}
// // // // // //                 onPress={() => setShowStartPicker(true)}
// // // // // //               >
// // // // // //                 <Icon name="event" size={20} color="#64748B" />
// // // // // //                 <View style={styles.dateTextContainer}>
// // // // // //                   <Text style={styles.dateLabel}>Start Date</Text>
// // // // // //                   <Text style={styles.dateValueText}>
// // // // // //                     {startDate ? startDate.toDateString() : "Select Date"}
// // // // // //                   </Text>
// // // // // //                 </View>
// // // // // //               </TouchableOpacity>

// // // // // //               <TouchableOpacity
// // // // // //                 style={styles.dateBox}
// // // // // //                 activeOpacity={0.7}
// // // // // //                 onPress={() => setShowEndPicker(true)}
// // // // // //               >
// // // // // //                 <Icon name="event-available" size={20} color="#64748B" />
// // // // // //                 <View style={styles.dateTextContainer}>
// // // // // //                   <Text style={styles.dateLabel}>End Date</Text>
// // // // // //                   <Text style={styles.dateValueText}>
// // // // // //                     {endDate ? endDate.toDateString() : "Select Date"}
// // // // // //                   </Text>
// // // // // //                 </View>
// // // // // //               </TouchableOpacity>
// // // // // //             </View>

// // // // // //             {showStartPicker && (
// // // // // //               <DateTimePicker
// // // // // //                 value={startDate || new Date()}
// // // // // //                 mode="date"
// // // // // //                 display="calendar"
// // // // // //                 onChange={(e, date) => {
// // // // // //                   setShowStartPicker(false);
// // // // // //                   if (date) setStartDate(date);
// // // // // //                 }}
// // // // // //               />
// // // // // //             )}

// // // // // //             {showEndPicker && (
// // // // // //               <DateTimePicker
// // // // // //                 value={endDate || new Date()}
// // // // // //                 mode="date"
// // // // // //                 display="calendar"
// // // // // //                 onChange={(e, date) => {
// // // // // //                   setShowEndPicker(false);
// // // // // //                   if (date) setEndDate(date);
// // // // // //                 }}
// // // // // //               />
// // // // // //             )}
// // // // // //           </View>
// // // // // //         )}

// // // // // //         {/* TIMETABLE GRID CARD */}
// // // // // //         <View style={styles.gridCard}>
// // // // // //           <View style={styles.gridHeaderRow}>
// // // // // //             <Text style={styles.cardLabel}>WEEKLY SCHEDULE</Text>
// // // // // //             <Text style={styles.gridSubtext}>Tap to select/deselect</Text>
// // // // // //           </View>

// // // // // //           {/* Days Header */}
// // // // // //           <View style={styles.tableHeaderRow}>
// // // // // //             <View style={styles.timeHeaderCol} />
// // // // // //             {days.map((day) => (
// // // // // //               <TouchableOpacity
// // // // // //                 key={day}
// // // // // //                 style={styles.dayHeaderCol}
// // // // // //                 activeOpacity={0.7}
// // // // // //                 onPress={() => toggleDay(day)}
// // // // // //               >
// // // // // //                 <Text style={styles.dayHeaderText}>{day}</Text>
// // // // // //               </TouchableOpacity>
// // // // // //             ))}
// // // // // //           </View>

// // // // // //           {/* Time Rows */}
// // // // // //           {timeSlots.map((time) => {
// // // // // //             const shortTime = time.replace(":00", "").replace(" ", "");
// // // // // //             return (
// // // // // //               <View key={time} style={styles.tableRow}>
// // // // // //                 <TouchableOpacity
// // // // // //                   style={styles.timeHeaderCol}
// // // // // //                   activeOpacity={0.7}
// // // // // //                   onPress={() => toggleTime(time)}
// // // // // //                 >
// // // // // //                   <Text style={styles.timeText}>{shortTime}</Text>
// // // // // //                 </TouchableOpacity>
// // // // // //                 {days.map((day) => renderCell(day, time))}
// // // // // //               </View>
// // // // // //             );
// // // // // //           })}
// // // // // //         </View>

// // // // // //         {/* ACTION BUTTONS */}
// // // // // //         <View style={styles.buttonRow}>
// // // // // //           <TouchableOpacity
// // // // // //             style={styles.secondaryBtn}
// // // // // //             activeOpacity={0.8}
// // // // // //             onPress={() => {
// // // // // //               setSchedule({});
// // // // // //               setTeachMode("full");
// // // // // //               setStartDate(null);
// // // // // //               setEndDate(null);
// // // // // //             }}
// // // // // //           >
// // // // // //             <Text style={styles.secondaryText}>Clear All</Text>
// // // // // //           </TouchableOpacity>

// // // // // //           <TouchableOpacity
// // // // // //             style={styles.primaryBtn}
// // // // // //             activeOpacity={0.85}
// // // // // //             onPress={handleSave}
// // // // // //           >
// // // // // //             <Icon name="check-circle" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
// // // // // //             <Text style={styles.primaryText}>Save Schedule</Text>
// // // // // //           </TouchableOpacity>
// // // // // //         </View>
// // // // // //       </ScrollView>

// // // // // //       {/* BOTTOM NAVIGATION */}
// // // // // //       <View style={styles.bottomNav}>
// // // // // //         <TouchableOpacity style={styles.navItem} activeOpacity={0.7}>
// // // // // //           <View style={styles.activeTabIndicator}>
// // // // // //             <Icon name="calendar-month" size={22} color={colors.primary || "#2563EB"} />
// // // // // //           </View>
// // // // // //           <Text style={styles.activeTab}>Schedule</Text>
// // // // // //         </TouchableOpacity>

// // // // // //         <TouchableOpacity
// // // // // //           style={styles.navItem}
// // // // // //           activeOpacity={0.7}
// // // // // //           onPress={() => navigation.navigate("StudentAddCourses")}
// // // // // //         >
// // // // // //           <Icon name="library-add" size={22} color="#94A3B8" />
// // // // // //           <Text style={styles.inactiveTab}>Add Courses</Text>
// // // // // //         </TouchableOpacity>

// // // // // //         <TouchableOpacity
// // // // // //           style={styles.navItem}
// // // // // //           activeOpacity={0.7}
// // // // // //           onPress={() => navigation.navigate("StudentCourses")}
// // // // // //         >
// // // // // //           <Icon name="menu-book" size={22} color="#94A3B8" />
// // // // // //           <Text style={styles.inactiveTab}>Courses</Text>
// // // // // //         </TouchableOpacity>

// // // // // //         <TouchableOpacity
// // // // // //           style={styles.navItem}
// // // // // //           activeOpacity={0.7}
// // // // // //           onPress={() => navigation.navigate("StudentAllClasses")}
// // // // // //         >
// // // // // //           <Icon name="school" size={22} color="#94A3B8" />
// // // // // //           <Text style={styles.inactiveTab}>Classes</Text>
// // // // // //         </TouchableOpacity>
// // // // // //       </View>
// // // // // //     </SafeAreaView>
// // // // // //   );
// // // // // // };

// // // // // // export default StudentHome;

// // // // // // // =========================================
// // // // // // // MODERN STYLESHEET
// // // // // // // =========================================
// // // // // // const PRIMARY_COLOR = colors.primary || "#2563EB";

// // // // // // const styles = StyleSheet.create({
// // // // // //   container: {
// // // // // //     flex: 1,
// // // // // //     backgroundColor: "#F8FAFC",
// // // // // //   },
// // // // // //   scrollContainer: {
// // // // // //     flex: 1,
// // // // // //   },
// // // // // //   scrollContent: {
// // // // // //     paddingHorizontal: 16,
// // // // // //     paddingTop: 16,
// // // // // //     paddingBottom: 110,
// // // // // //   },

// // // // // //   // HEADER
// // // // // //   header: {
// // // // // //     flexDirection: "row",
// // // // // //     alignItems: "center",
// // // // // //     justifyContent: "space-between",
// // // // // //     backgroundColor: "#FFFFFF",
// // // // // //     paddingHorizontal: 16,
// // // // // //     paddingVertical: 12,
// // // // // //     borderBottomWidth: 1,
// // // // // //     borderBottomColor: "#F1F5F9",
// // // // // //     ...Platform.select({
// // // // // //       ios: {
// // // // // //         shadowColor: "#0F172A",
// // // // // //         shadowOffset: { width: 0, height: 2 },
// // // // // //         shadowOpacity: 0.04,
// // // // // //         shadowRadius: 8,
// // // // // //       },
// // // // // //       android: {
// // // // // //         elevation: 2,
// // // // // //       },
// // // // // //     }),
// // // // // //   },
// // // // // //   rightIconsContainer: {
// // // // // //     flexDirection: 'row',
// // // // // //     alignItems: 'center',
// // // // // //     gap: 8, // Adjust spacing between the icons as needed
// // // // // //   },
// // // // // //   iconButton: {
// // // // // //     width: 40,
// // // // // //     height: 40,
// // // // // //     borderRadius: 12,
// // // // // //     backgroundColor: "#F8FAFC",
// // // // // //     alignItems: "center",
// // // // // //     justifyContent: "center",
// // // // // //   },
// // // // // //   headerCenter: {
// // // // // //     flexDirection: "row",
// // // // // //     alignItems: "center",
// // // // // //   },
// // // // // //   logoImage: {
// // // // // //     width: 32,
// // // // // //     height: 32,
// // // // // //     resizeMode: "contain",
// // // // // //     marginRight: 8,
// // // // // //   },
// // // // // //   logoText: {
// // // // // //     fontSize: 16,
// // // // // //     fontWeight: "700",
// // // // // //     color: "#0F172A",
// // // // // //     letterSpacing: -0.3,
// // // // // //   },
// // // // // //   notificationContainer: {
// // // // // //     position: "relative",
// // // // // //   },
// // // // // //   badge: {
// // // // // //     position: "absolute",
// // // // // //     top: 2,
// // // // // //     right: 2,
// // // // // //     minWidth: 18,
// // // // // //     height: 18,
// // // // // //     borderRadius: 9,
// // // // // //     backgroundColor: "#EF4444",
// // // // // //     justifyContent: "center",
// // // // // //     alignItems: "center",
// // // // // //     paddingHorizontal: 4,
// // // // // //     borderWidth: 2,
// // // // // //     borderColor: "#FFFFFF",
// // // // // //   },
// // // // // //   badgeText: {
// // // // // //     color: "#FFFFFF",
// // // // // //     fontSize: 9,
// // // // // //     fontWeight: "700",
// // // // // //   },

// // // // // //   // SECTION HEADER
// // // // // //   sectionHeader: {
// // // // // //     flexDirection: "row",
// // // // // //     alignItems: "center",
// // // // // //     justifyContent: "space-between",
// // // // // //     marginBottom: 16,
// // // // // //   },
// // // // // //   welcomeTitle: {
// // // // // //     fontSize: 20,
// // // // // //     fontWeight: "800",
// // // // // //     color: "#0F172A",
// // // // // //     letterSpacing: -0.4,
// // // // // //   },
// // // // // //   welcomeSubtitle: {
// // // // // //     fontSize: 13,
// // // // // //     color: "#64748B",
// // // // // //     marginTop: 2,
// // // // // //   },
// // // // // //   countBadge: {
// // // // // //     backgroundColor: "#EFF6FF",
// // // // // //     paddingHorizontal: 10,
// // // // // //     paddingVertical: 6,
// // // // // //     borderRadius: 20,
// // // // // //     borderWidth: 1,
// // // // // //     borderColor: "#DBEAFE",
// // // // // //   },
// // // // // //   countBadgeText: {
// // // // // //     fontSize: 12,
// // // // // //     fontWeight: "600",
// // // // // //     color: PRIMARY_COLOR,
// // // // // //   },

// // // // // //   // TOGGLE
// // // // // //   toggleContainer: {
// // // // // //     flexDirection: "row",
// // // // // //     backgroundColor: "#E2E8F0",
// // // // // //     borderRadius: 14,
// // // // // //     padding: 4,
// // // // // //     marginBottom: 16,
// // // // // //   },
// // // // // //   toggleBtn: {
// // // // // //     flex: 1,
// // // // // //     flexDirection: "row",
// // // // // //     paddingVertical: 10,
// // // // // //     borderRadius: 10,
// // // // // //     alignItems: "center",
// // // // // //     justifyContent: "center",
// // // // // //   },
// // // // // //   toggleActive: {
// // // // // //     backgroundColor: "#FFFFFF",
// // // // // //     ...Platform.select({
// // // // // //       ios: {
// // // // // //         shadowColor: "#0F172A",
// // // // // //         shadowOffset: { width: 0, height: 2 },
// // // // // //         shadowOpacity: 0.08,
// // // // // //         shadowRadius: 4,
// // // // // //       },
// // // // // //       android: {
// // // // // //         elevation: 2,
// // // // // //       },
// // // // // //     }),
// // // // // //   },
// // // // // //   toggleIcon: {
// // // // // //     marginRight: 6,
// // // // // //   },
// // // // // //   toggleText: {
// // // // // //     fontSize: 13,
// // // // // //     fontWeight: "600",
// // // // // //     color: "#64748B",
// // // // // //   },
// // // // // //   toggleTextActive: {
// // // // // //     color: "#0F172A",
// // // // // //     fontWeight: "700",
// // // // // //   },

// // // // // //   // DATE SECTION CARD
// // // // // //   dateSectionCard: {
// // // // // //     backgroundColor: "#FFFFFF",
// // // // // //     borderRadius: 16,
// // // // // //     padding: 14,
// // // // // //     marginBottom: 16,
// // // // // //     borderWidth: 1,
// // // // // //     borderColor: "#F1F5F9",
// // // // // //     ...Platform.select({
// // // // // //       ios: {
// // // // // //         shadowColor: "#0F172A",
// // // // // //         shadowOffset: { width: 0, height: 2 },
// // // // // //         shadowOpacity: 0.04,
// // // // // //         shadowRadius: 6,
// // // // // //       },
// // // // // //       android: {
// // // // // //         elevation: 1,
// // // // // //       },
// // // // // //     }),
// // // // // //   },
// // // // // //   cardLabel: {
// // // // // //     fontSize: 11,
// // // // // //     fontWeight: "700",
// // // // // //     color: "#94A3B8",
// // // // // //     letterSpacing: 0.8,
// // // // // //   },
// // // // // //   dateRow: {
// // // // // //     flexDirection: "row",
// // // // // //     marginTop: 10,
// // // // // //     gap: 10,
// // // // // //   },
// // // // // //   dateBox: {
// // // // // //     flex: 1,
// // // // // //     flexDirection: "row",
// // // // // //     alignItems: "center",
// // // // // //     backgroundColor: "#F8FAFC",
// // // // // //     paddingVertical: 10,
// // // // // //     paddingHorizontal: 12,
// // // // // //     borderRadius: 12,
// // // // // //     borderWidth: 1,
// // // // // //     borderColor: "#E2E8F0",
// // // // // //   },
// // // // // //   dateTextContainer: {
// // // // // //     marginLeft: 8,
// // // // // //   },
// // // // // //   dateLabel: {
// // // // // //     fontSize: 10,
// // // // // //     color: "#94A3B8",
// // // // // //     fontWeight: "600",
// // // // // //     textTransform: "uppercase",
// // // // // //   },
// // // // // //   dateValueText: {
// // // // // //     fontSize: 12,
// // // // // //     fontWeight: "600",
// // // // // //     color: "#1E293B",
// // // // // //     marginTop: 1,
// // // // // //   },

// // // // // //   // GRID CARD
// // // // // //   gridCard: {
// // // // // //     backgroundColor: "#FFFFFF",
// // // // // //     borderRadius: 16,
// // // // // //     padding: 12,
// // // // // //     borderWidth: 1,
// // // // // //     borderColor: "#F1F5F9",
// // // // // //     ...Platform.select({
// // // // // //       ios: {
// // // // // //         shadowColor: "#0F172A",
// // // // // //         shadowOffset: { width: 0, height: 2 },
// // // // // //         shadowOpacity: 0.04,
// // // // // //         shadowRadius: 6,
// // // // // //       },
// // // // // //       android: {
// // // // // //         elevation: 1,
// // // // // //       },
// // // // // //     }),
// // // // // //   },
// // // // // //   gridHeaderRow: {
// // // // // //     flexDirection: "row",
// // // // // //     justifyContent: "space-between",
// // // // // //     alignItems: "center",
// // // // // //     marginBottom: 12,
// // // // // //     paddingHorizontal: 2,
// // // // // //   },
// // // // // //   gridSubtext: {
// // // // // //     fontSize: 11,
// // // // // //     color: "#94A3B8",
// // // // // //   },
// // // // // //   tableHeaderRow: {
// // // // // //     flexDirection: "row",
// // // // // //     alignItems: "center",
// // // // // //     paddingBottom: 8,
// // // // // //     borderBottomWidth: 1,
// // // // // //     borderBottomColor: "#F1F5F9",
// // // // // //     marginBottom: 4,
// // // // // //   },
// // // // // //   timeHeaderCol: {
// // // // // //     width: 62,
// // // // // //     justifyContent: "center",
// // // // // //   },
// // // // // //   dayHeaderCol: {
// // // // // //     flex: 1,
// // // // // //     alignItems: "center",
// // // // // //   },
// // // // // //   dayHeaderText: {
// // // // // //     fontSize: 11,
// // // // // //     fontWeight: "700",
// // // // // //     color: "#475569",
// // // // // //   },
// // // // // //   tableRow: {
// // // // // //     flexDirection: "row",
// // // // // //     alignItems: "center",
// // // // // //     paddingVertical: 3,
// // // // // //   },
// // // // // //   timeText: {
// // // // // //     fontSize: 10,
// // // // // //     fontWeight: "600",
// // // // // //     color: "#64748B",
// // // // // //   },
// // // // // //   cell: {
// // // // // //     flex: 1,
// // // // // //     height: 30,
// // // // // //     borderRadius: 8,
// // // // // //     marginHorizontal: 2,
// // // // // //     backgroundColor: "#F1F5F9",
// // // // // //     justifyContent: "center",
// // // // // //     alignItems: "center",
// // // // // //   },
// // // // // //   activeCell: {
// // // // // //     backgroundColor: PRIMARY_COLOR,
// // // // // //     ...Platform.select({
// // // // // //       ios: {
// // // // // //         shadowColor: PRIMARY_COLOR,
// // // // // //         shadowOffset: { width: 0, height: 2 },
// // // // // //         shadowOpacity: 0.3,
// // // // // //         shadowRadius: 3,
// // // // // //       },
// // // // // //       android: {
// // // // // //         elevation: 2,
// // // // // //       },
// // // // // //     }),
// // // // // //   },
// // // // // //   cellDot: {
// // // // // //     width: 4,
// // // // // //     height: 4,
// // // // // //     borderRadius: 2,
// // // // // //     backgroundColor: "#CBD5E1",
// // // // // //   },

// // // // // //   // BUTTONS
// // // // // //   buttonRow: {
// // // // // //     flexDirection: "row",
// // // // // //     marginTop: 20,
// // // // // //     gap: 12,
// // // // // //   },
// // // // // //   primaryBtn: {
// // // // // //     flex: 2,
// // // // // //     flexDirection: "row",
// // // // // //     backgroundColor: PRIMARY_COLOR,
// // // // // //     paddingVertical: 14,
// // // // // //     borderRadius: 12,
// // // // // //     alignItems: "center",
// // // // // //     justifyContent: "center",
// // // // // //     ...Platform.select({
// // // // // //       ios: {
// // // // // //         shadowColor: PRIMARY_COLOR,
// // // // // //         shadowOffset: { width: 0, height: 4 },
// // // // // //         shadowOpacity: 0.25,
// // // // // //         shadowRadius: 8,
// // // // // //       },
// // // // // //       android: {
// // // // // //         elevation: 3,
// // // // // //       },
// // // // // //     }),
// // // // // //   },
// // // // // //   secondaryBtn: {
// // // // // //     flex: 1,
// // // // // //     borderWidth: 1,
// // // // // //     borderColor: "#CBD5E1",
// // // // // //     backgroundColor: "#FFFFFF",
// // // // // //     paddingVertical: 14,
// // // // // //     borderRadius: 12,
// // // // // //     alignItems: "center",
// // // // // //     justifyContent: "center",
// // // // // //   },
// // // // // //   primaryText: {
// // // // // //     color: "#FFFFFF",
// // // // // //     fontWeight: "700",
// // // // // //     fontSize: 14,
// // // // // //   },
// // // // // //   secondaryText: {
// // // // // //     color: "#475569",
// // // // // //     fontWeight: "600",
// // // // // //     fontSize: 14,
// // // // // //   },

// // // // // //   // BOTTOM NAVIGATION
// // // // // //   bottomNav: {
// // // // // //     flexDirection: "row",
// // // // // //     justifyContent: "space-around",
// // // // // //     alignItems: "center",
// // // // // //     paddingVertical: 8,
// // // // // //     backgroundColor: "#FFFFFF",
// // // // // //     borderTopWidth: 1,
// // // // // //     borderTopColor: "#F1F5F9",
// // // // // //     position: "absolute",
// // // // // //     bottom: 0,
// // // // // //     width: "100%",
// // // // // //     ...Platform.select({
// // // // // //       ios: {
// // // // // //         shadowColor: "#0F172A",
// // // // // //         shadowOffset: { width: 0, height: -4 },
// // // // // //         shadowOpacity: 0.04,
// // // // // //         shadowRadius: 8,
// // // // // //       },
// // // // // //       android: {
// // // // // //         elevation: 8,
// // // // // //       },
// // // // // //     }),
// // // // // //   },
// // // // // //   navItem: {
// // // // // //     alignItems: "center",
// // // // // //     justifyContent: "center",
// // // // // //     flex: 1,
// // // // // //   },
// // // // // //   activeTabIndicator: {
// // // // // //     backgroundColor: "#EFF6FF",
// // // // // //     paddingHorizontal: 12,
// // // // // //     paddingVertical: 2,
// // // // // //     borderRadius: 12,
// // // // // //   },
// // // // // //   activeTab: {
// // // // // //     fontSize: 11,
// // // // // //     color: PRIMARY_COLOR,
// // // // // //     fontWeight: "700",
// // // // // //     marginTop: 3,
// // // // // //   },
// // // // // //   inactiveTab: {
// // // // // //     fontSize: 11,
// // // // // //     color: "#94A3B8",
// // // // // //     fontWeight: "500",
// // // // // //     marginTop: 3,
// // // // // //   },
// // // // // // });

















































// // // // // // // import React, { useEffect, useState } from "react";
// // // // // // // import {
// // // // // // //   View,
// // // // // // //   Text,
// // // // // // //   StyleSheet,
// // // // // // //   SafeAreaView,
// // // // // // //   TouchableOpacity,
// // // // // // //   ScrollView,
// // // // // // //   Image,
// // // // // // //   Alert,
// // // // // // //   StatusBar,
// // // // // // //   Platform,
// // // // // // // } from "react-native";

// // // // // // // import Icon from "react-native-vector-icons/MaterialIcons";
// // // // // // // import DateTimePicker from "@react-native-community/datetimepicker";
// // // // // // // import AsyncStorage from "@react-native-async-storage/async-storage";

// // // // // // // import colors from "../utils/colors";
// // // // // // // import { BASE_URL } from "../../config/api";

// // // // // // // const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// // // // // // // const timeSlots = [
// // // // // // //   "8:00-9:00 am",
// // // // // // //   "9:00-10:00 am",
// // // // // // //   "10:00-11:00 am",
// // // // // // //   "11:00-12:00 pm",
// // // // // // //   "12:00-1:00 pm",
// // // // // // //   "1:00-2:00 pm",
// // // // // // //   "2:00-3:00 pm",
// // // // // // //   "3:00-4:00 pm",
// // // // // // //   "4:00-5:00 pm",
// // // // // // //   "5:00-6:00 pm",
// // // // // // //   "6:00-7:00 pm",
// // // // // // //   "7:00-8:00 pm",
// // // // // // //   "8:00-9:00 pm",
// // // // // // //   "9:00-10:00 pm",
// // // // // // // ];

// // // // // // // const StudentHome = ({ navigation }) => {
// // // // // // //   // =========================================
// // // // // // //   // STATES (Logic intact)
// // // // // // //   // =========================================
// // // // // // //   const [schedule, setSchedule] = useState({});
// // // // // // //   const [teachMode, setTeachMode] = useState("full");
// // // // // // //   const [startDate, setStartDate] = useState(null);
// // // // // // //   const [endDate, setEndDate] = useState(null);
// // // // // // //   const [showStartPicker, setShowStartPicker] = useState(false);
// // // // // // //   const [showEndPicker, setShowEndPicker] = useState(false);
// // // // // // //   const [notificationCount, setNotificationCount] = useState(0);

// // // // // // //   // =========================================
// // // // // // //   // LOAD SCHEDULE & NOTIFICATIONS
// // // // // // //   // =========================================
// // // // // // //   useEffect(() => {
// // // // // // //     fetchSchedule();
// // // // // // //     fetchNotificationCount();
// // // // // // //   }, []);

// // // // // // //   const fetchSchedule = async () => {
// // // // // // //     try {
// // // // // // //       const token = await AsyncStorage.getItem("token");
// // // // // // //       if (!token) return;

// // // // // // //       const response = await fetch(
// // // // // // //         `${BASE_URL}/Student/get-student-schedules`,
// // // // // // //         {
// // // // // // //           method: "GET",
// // // // // // //           headers: {
// // // // // // //             Authorization: `Bearer ${token}`,
// // // // // // //           },
// // // // // // //         }
// // // // // // //       );

// // // // // // //       const data = await response.json();
// // // // // // //       console.log("FETCHED STUDENT SCHEDULE:", data);

// // // // // // //       if (response.ok && Array.isArray(data)) {
// // // // // // //         const loadedSchedule = {};

// // // // // // //         data.forEach((item) => {
// // // // // // //           const key = `${item.day}-${item.time}`;
// // // // // // //           loadedSchedule[key] = true;
// // // // // // //         });

// // // // // // //         setSchedule(loadedSchedule);

// // // // // // //         const hasSpecificTime = data.some(
// // // // // // //           (x) => x.type?.toLowerCase() === "specific time"
// // // // // // //         );

// // // // // // //         if (hasSpecificTime) {
// // // // // // //           setTeachMode("specific");

// // // // // // //           if (data[0]?.startDate) {
// // // // // // //             setStartDate(new Date(data[0].startDate));
// // // // // // //           }

// // // // // // //           if (data[0]?.endDate) {
// // // // // // //             setEndDate(new Date(data[0].endDate));
// // // // // // //           }
// // // // // // //         } else {
// // // // // // //           setTeachMode("full");
// // // // // // //         }
// // // // // // //       }
// // // // // // //     } catch (error) {
// // // // // // //       console.log("FETCH SCHEDULE ERROR:", error);
// // // // // // //     }
// // // // // // //   };

// // // // // // //   const fetchNotificationCount = async () => {
// // // // // // //     try {
// // // // // // //       const token = await AsyncStorage.getItem("token");
// // // // // // //       if (!token) return;

// // // // // // //       const response = await fetch(
// // // // // // //         `${BASE_URL}/Student/notification-badge-count`,
// // // // // // //         {
// // // // // // //           method: "GET",
// // // // // // //           headers: {
// // // // // // //             Authorization: `Bearer ${token}`,
// // // // // // //           },
// // // // // // //         }
// // // // // // //       );

// // // // // // //       const data = await response.json();
// // // // // // //       console.log("Notification Count:", data);

// // // // // // //       if (response.ok) {
// // // // // // //         setNotificationCount(data.count || 0);
// // // // // // //       }
// // // // // // //     } catch (error) {
// // // // // // //       console.log("Notification Count Error:", error);
// // // // // // //     }
// // // // // // //   };

// // // // // // //   // =========================================
// // // // // // //   // TOGGLE & HELPER LOGIC
// // // // // // //   // =========================================
// // // // // // //   const toggleSlot = (day, time) => {
// // // // // // //     const key = `${day}-${time}`;
// // // // // // //     setSchedule((prev) => ({
// // // // // // //       ...prev,
// // // // // // //       [key]: !prev[key],
// // // // // // //     }));
// // // // // // //   };

// // // // // // //   const getSelectedSlots = () => {
// // // // // // //     const selected = [];
// // // // // // //     Object.keys(schedule).forEach((key) => {
// // // // // // //       if (schedule[key]) {
// // // // // // //         const parts = key.split("-");
// // // // // // //         const day = parts[0];
// // // // // // //         const time = parts.slice(1).join("-");
// // // // // // //         selected.push({ day, time });
// // // // // // //       }
// // // // // // //     });
// // // // // // //     return selected;
// // // // // // //   };

// // // // // // //   const handleSave = async () => {
// // // // // // //     try {
// // // // // // //       const token = await AsyncStorage.getItem("token");

// // // // // // //       if (!token) {
// // // // // // //         Alert.alert("Error", "User not logged in");
// // // // // // //         return;
// // // // // // //       }

// // // // // // //       const selectedSlots = getSelectedSlots();

// // // // // // //       if (selectedSlots.length === 0) {
// // // // // // //         Alert.alert("Error", "Please select schedule slots");
// // // // // // //         return;
// // // // // // //       }

// // // // // // //       if (teachMode === "specific") {
// // // // // // //         if (!startDate || !endDate) {
// // // // // // //           Alert.alert("Error", "Please select start and end date");
// // // // // // //           return;
// // // // // // //         }
// // // // // // //       }

// // // // // // //       const payload = {
// // // // // // //         availabilityType: teachMode === "specific" ? "specific" : "full",
// // // // // // //         startDate:
// // // // // // //           teachMode === "specific" ? startDate.toISOString() : null,
// // // // // // //         endDate: teachMode === "specific" ? endDate.toISOString() : null,
// // // // // // //         slots: selectedSlots,
// // // // // // //       };

// // // // // // //       console.log("SAVE PAYLOAD:", JSON.stringify(payload));

// // // // // // //       const response = await fetch(
// // // // // // //         `${BASE_URL}/Student/save-student-schedule`,
// // // // // // //         {
// // // // // // //           method: "POST",
// // // // // // //           headers: {
// // // // // // //             "Content-Type": "application/json",
// // // // // // //             Authorization: `Bearer ${token}`,
// // // // // // //           },
// // // // // // //           body: JSON.stringify(payload),
// // // // // // //         }
// // // // // // //       );

// // // // // // //       const text = await response.text();
// // // // // // //       console.log("RAW RESPONSE:", text);

// // // // // // //       let data = {};
// // // // // // //       try {
// // // // // // //         data = text ? JSON.parse(text) : {};
// // // // // // //       } catch {
// // // // // // //         data = { message: text };
// // // // // // //       }

// // // // // // //       if (response.ok) {
// // // // // // //         Alert.alert("Success", data.message || "Schedule saved successfully");
// // // // // // //         await fetchSchedule();
// // // // // // //       } else {
// // // // // // //         Alert.alert("Error", data.message || "Failed to save schedule");
// // // // // // //       }
// // // // // // //     } catch (error) {
// // // // // // //       console.log("SAVE ERROR:", error);
// // // // // // //       Alert.alert("Error", error.message);
// // // // // // //     }
// // // // // // //   };

// // // // // // //   const selectedCount = Object.values(schedule).filter(Boolean).length;

// // // // // // //   // =========================================
// // // // // // //   // CELL RENDERER
// // // // // // //   // =========================================
// // // // // // //   const renderCell = (day, time) => {
// // // // // // //     const key = `${day}-${time}`;
// // // // // // //     const selected = schedule[key];

// // // // // // //     return (
// // // // // // //       <TouchableOpacity
// // // // // // //         key={key}
// // // // // // //         activeOpacity={0.7}
// // // // // // //         style={[styles.cell, selected && styles.activeCell]}
// // // // // // //         onPress={() => toggleSlot(day, time)}
// // // // // // //       >
// // // // // // //         {selected ? (
// // // // // // //           <Icon name="check" size={13} color="#FFFFFF" />
// // // // // // //         ) : (
// // // // // // //           <View style={styles.cellDot} />
// // // // // // //         )}
// // // // // // //       </TouchableOpacity>
// // // // // // //     );
// // // // // // //   };

// // // // // // //   return (
// // // // // // //     <SafeAreaView style={styles.container}>
// // // // // // //       <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

// // // // // // //       {/* HEADER */}
// // // // // // //       {/*<View style={styles.header}>
// // // // // // //         <TouchableOpacity
// // // // // // //           style={styles.iconButton}
// // // // // // //           onPress={() => navigation.navigate("StudentDrawer")}
// // // // // // //           hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // // // // // //         >
// // // // // // //           <Icon name="menu" size={24} color="#1E293B" />
// // // // // // //         </TouchableOpacity>

// // // // // // //         <View style={styles.headerCenter}>
// // // // // // //           <Image
// // // // // // //             source={require("../../../assets/images/logo.png")}
// // // // // // //             style={styles.logoImage}
// // // // // // //           />
// // // // // // //           <Text style={styles.logoText}>House of Tutor</Text>
// // // // // // //         </View>

// // // // // // //         <View style={styles.notificationContainer}>
// // // // // // //           <TouchableOpacity
// // // // // // //             style={styles.iconButton}
// // // // // // //             onPress={() => navigation.navigate("Notification")}
// // // // // // //             hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // // // // // //           >
// // // // // // //             <Icon name="notifications-none" size={24} color="#1E293B" />
// // // // // // //           </TouchableOpacity>

// // // // // // //           {notificationCount > 0 && (
// // // // // // //             <View style={styles.badge}>
// // // // // // //               <Text style={styles.badgeText}>
// // // // // // //                 {notificationCount > 99 ? "99+" : notificationCount}
// // // // // // //               </Text>
// // // // // // //             </View>
// // // // // // //           )}
// // // // // // //         </View>
// // // // // // //       </View>*/}
// // // // // // //       <View style={styles.header}>
// // // // // // //         <TouchableOpacity
// // // // // // //           style={styles.iconButton}
// // // // // // //           onPress={() => navigation.navigate("StudentDrawer")}
// // // // // // //           hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // // // // // //         >
// // // // // // //           <Icon name="menu" size={24} color="#1E293B" />
// // // // // // //         </TouchableOpacity>

// // // // // // //         <View style={styles.headerCenter}>
// // // // // // //           <Image
// // // // // // //             source={require("../../../assets/images/logo.png")}
// // // // // // //             style={styles.logoImage}
// // // // // // //           />
// // // // // // //           <Text style={styles.logoText}>House of Tutor</Text>
// // // // // // //         </View>

// // // // // // //         {/* Right Header Action Icons */}
// // // // // // //         <View style={styles.rightIconsContainer}>
// // // // // // //           <TouchableOpacity
// // // // // // //             style={styles.iconButton}
// // // // // // //             onPress={() => navigation.navigate("StudentAddFiend")}
// // // // // // //             hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // // // // // //           >
// // // // // // //             <Icon name="person-add" size={24} color="#1E293B" />
// // // // // // //           </TouchableOpacity>

// // // // // // //           <View style={styles.notificationContainer}>
// // // // // // //             <TouchableOpacity
// // // // // // //               style={styles.iconButton}
// // // // // // //               onPress={() => navigation.navigate("Notification")}
// // // // // // //               hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// // // // // // //             >
// // // // // // //               <Icon name="notifications-none" size={24} color="#1E293B" />
// // // // // // //             </TouchableOpacity>

// // // // // // //             {notificationCount > 0 && (
// // // // // // //               <View style={styles.badge}>
// // // // // // //                 <Text style={styles.badgeText}>
// // // // // // //                   {notificationCount > 99 ? "99+" : notificationCount}
// // // // // // //                 </Text>
// // // // // // //               </View>
// // // // // // //             )}
// // // // // // //           </View>
// // // // // // //         </View>
// // // // // // //       </View>

// // // // // // //       {/* MAIN CONTENT */}
// // // // // // //       <ScrollView
// // // // // // //         style={styles.scrollContainer}
// // // // // // //         contentContainerStyle={styles.scrollContent}
// // // // // // //         showsVerticalScrollIndicator={false}
// // // // // // //       >
// // // // // // //         {/* TITLE SECTION */}
// // // // // // //         <View style={styles.sectionHeader}>
// // // // // // //           <View>
// // // // // // //             <Text style={styles.welcomeTitle}>Manage Availability</Text>
// // // // // // //             <Text style={styles.welcomeSubtitle}>
// // // // // // //               Select the time slots you are available for learning
// // // // // // //             </Text>
// // // // // // //           </View>
// // // // // // //           {selectedCount > 0 && (
// // // // // // //             <View style={styles.countBadge}>
// // // // // // //               <Text style={styles.countBadgeText}>{selectedCount} Selected</Text>
// // // // // // //             </View>
// // // // // // //           )}
// // // // // // //         </View>

// // // // // // //         {/* MODE TOGGLE */}
// // // // // // //         {/*<View style={styles.toggleContainer}>
// // // // // // //           <TouchableOpacity
// // // // // // //             activeOpacity={0.8}
// // // // // // //             style={[
// // // // // // //               styles.toggleBtn,
// // // // // // //               teachMode === "full" && styles.toggleActive,
// // // // // // //             ]}
// // // // // // //             onPress={() => setTeachMode("full")}
// // // // // // //           >
// // // // // // //             <Icon
// // // // // // //               name="all-inclusive"
// // // // // // //               size={18}
// // // // // // //               color={teachMode === "full" ? colors.primary || "#2563EB" : "#64748B"}
// // // // // // //               style={styles.toggleIcon}
// // // // // // //             />
// // // // // // //             <Text
// // // // // // //               style={[
// // // // // // //                 styles.toggleText,
// // // // // // //                 teachMode === "full" && styles.toggleTextActive,
// // // // // // //               ]}
// // // // // // //             >
// // // // // // //               Full Time
// // // // // // //             </Text>
// // // // // // //           </TouchableOpacity>

// // // // // // //           <TouchableOpacity
// // // // // // //             activeOpacity={0.8}
// // // // // // //             style={[
// // // // // // //               styles.toggleBtn,
// // // // // // //               teachMode === "specific" && styles.toggleActive,
// // // // // // //             ]}
// // // // // // //             onPress={() => setTeachMode("specific")}
// // // // // // //           >
// // // // // // //             <Icon
// // // // // // //               name="date-range"
// // // // // // //               size={18}
// // // // // // //               color={teachMode === "specific" ? colors.primary || "#2563EB" : "#64748B"}
// // // // // // //               style={styles.toggleIcon}
// // // // // // //             />
// // // // // // //             <Text
// // // // // // //               style={[
// // // // // // //                 styles.toggleText,
// // // // // // //                 teachMode === "specific" && styles.toggleTextActive,
// // // // // // //               ]}
// // // // // // //             >
// // // // // // //               Specific Range
// // // // // // //             </Text>
// // // // // // //           </TouchableOpacity>
// // // // // // //         </View>*/}

// // // // // // //         {/* DATE PICKERS CARD */}
// // // // // // //         {teachMode === "specific" && (
// // // // // // //           <View style={styles.dateSectionCard}>
// // // // // // //             <Text style={styles.cardLabel}>SELECT DATE RANGE</Text>
// // // // // // //             <View style={styles.dateRow}>
// // // // // // //               <TouchableOpacity
// // // // // // //                 style={styles.dateBox}
// // // // // // //                 activeOpacity={0.7}
// // // // // // //                 onPress={() => setShowStartPicker(true)}
// // // // // // //               >
// // // // // // //                 <Icon name="event" size={20} color="#64748B" />
// // // // // // //                 <View style={styles.dateTextContainer}>
// // // // // // //                   <Text style={styles.dateLabel}>Start Date</Text>
// // // // // // //                   <Text style={styles.dateValueText}>
// // // // // // //                     {startDate ? startDate.toDateString() : "Select Date"}
// // // // // // //                   </Text>
// // // // // // //                 </View>
// // // // // // //               </TouchableOpacity>

// // // // // // //               <TouchableOpacity
// // // // // // //                 style={styles.dateBox}
// // // // // // //                 activeOpacity={0.7}
// // // // // // //                 onPress={() => setShowEndPicker(true)}
// // // // // // //               >
// // // // // // //                 <Icon name="event-available" size={20} color="#64748B" />
// // // // // // //                 <View style={styles.dateTextContainer}>
// // // // // // //                   <Text style={styles.dateLabel}>End Date</Text>
// // // // // // //                   <Text style={styles.dateValueText}>
// // // // // // //                     {endDate ? endDate.toDateString() : "Select Date"}
// // // // // // //                   </Text>
// // // // // // //                 </View>
// // // // // // //               </TouchableOpacity>
// // // // // // //             </View>

// // // // // // //             {showStartPicker && (
// // // // // // //               <DateTimePicker
// // // // // // //                 value={startDate || new Date()}
// // // // // // //                 mode="date"
// // // // // // //                 display="calendar"
// // // // // // //                 onChange={(e, date) => {
// // // // // // //                   setShowStartPicker(false);
// // // // // // //                   if (date) setStartDate(date);
// // // // // // //                 }}
// // // // // // //               />
// // // // // // //             )}

// // // // // // //             {showEndPicker && (
// // // // // // //               <DateTimePicker
// // // // // // //                 value={endDate || new Date()}
// // // // // // //                 mode="date"
// // // // // // //                 display="calendar"
// // // // // // //                 onChange={(e, date) => {
// // // // // // //                   setShowEndPicker(false);
// // // // // // //                   if (date) setEndDate(date);
// // // // // // //                 }}
// // // // // // //               />
// // // // // // //             )}
// // // // // // //           </View>
// // // // // // //         )}

// // // // // // //         {/* TIMETABLE GRID CARD */}
// // // // // // //         <View style={styles.gridCard}>
// // // // // // //           <View style={styles.gridHeaderRow}>
// // // // // // //             <Text style={styles.cardLabel}>WEEKLY SCHEDULE</Text>
// // // // // // //             <Text style={styles.gridSubtext}>Tap to select/deselect</Text>
// // // // // // //           </View>

// // // // // // //           {/* Days Header */}
// // // // // // //           <View style={styles.tableHeaderRow}>
// // // // // // //             <View style={styles.timeHeaderCol} />
// // // // // // //             {days.map((day) => (
// // // // // // //               <View key={day} style={styles.dayHeaderCol}>
// // // // // // //                 <Text style={styles.dayHeaderText}>{day}</Text>
// // // // // // //               </View>
// // // // // // //             ))}
// // // // // // //           </View>

// // // // // // //           {/* Time Rows */}
// // // // // // //           {timeSlots.map((time) => {
// // // // // // //             const shortTime = time.replace(":00", "").replace(" ", "");
// // // // // // //             return (
// // // // // // //               <View key={time} style={styles.tableRow}>
// // // // // // //                 <View style={styles.timeHeaderCol}>
// // // // // // //                   <Text style={styles.timeText}>{shortTime}</Text>
// // // // // // //                 </View>
// // // // // // //                 {days.map((day) => renderCell(day, time))}
// // // // // // //               </View>
// // // // // // //             );
// // // // // // //           })}
// // // // // // //         </View>

// // // // // // //         {/* ACTION BUTTONS */}
// // // // // // //         <View style={styles.buttonRow}>
// // // // // // //           <TouchableOpacity
// // // // // // //             style={styles.secondaryBtn}
// // // // // // //             activeOpacity={0.8}
// // // // // // //             onPress={() => {
// // // // // // //               setSchedule({});
// // // // // // //               setTeachMode("full");
// // // // // // //               setStartDate(null);
// // // // // // //               setEndDate(null);
// // // // // // //             }}
// // // // // // //           >
// // // // // // //             <Text style={styles.secondaryText}>Clear All</Text>
// // // // // // //           </TouchableOpacity>

// // // // // // //           <TouchableOpacity
// // // // // // //             style={styles.primaryBtn}
// // // // // // //             activeOpacity={0.85}
// // // // // // //             onPress={handleSave}
// // // // // // //           >
// // // // // // //             <Icon name="check-circle" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
// // // // // // //             <Text style={styles.primaryText}>Save Schedule</Text>
// // // // // // //           </TouchableOpacity>
// // // // // // //         </View>
// // // // // // //       </ScrollView>

// // // // // // //       {/* BOTTOM NAVIGATION */}
// // // // // // //       <View style={styles.bottomNav}>
// // // // // // //         <TouchableOpacity style={styles.navItem} activeOpacity={0.7}>
// // // // // // //           <View style={styles.activeTabIndicator}>
// // // // // // //             <Icon name="calendar-month" size={22} color={colors.primary || "#2563EB"} />
// // // // // // //           </View>
// // // // // // //           <Text style={styles.activeTab}>Schedule</Text>
// // // // // // //         </TouchableOpacity>

// // // // // // //         <TouchableOpacity
// // // // // // //           style={styles.navItem}
// // // // // // //           activeOpacity={0.7}
// // // // // // //           onPress={() => navigation.navigate("StudentAddCourses")}
// // // // // // //         >
// // // // // // //           <Icon name="library-add" size={22} color="#94A3B8" />
// // // // // // //           <Text style={styles.inactiveTab}>Add Courses</Text>
// // // // // // //         </TouchableOpacity>

// // // // // // //         <TouchableOpacity
// // // // // // //           style={styles.navItem}
// // // // // // //           activeOpacity={0.7}
// // // // // // //           onPress={() => navigation.navigate("StudentCourses")}
// // // // // // //         >
// // // // // // //           <Icon name="menu-book" size={22} color="#94A3B8" />
// // // // // // //           <Text style={styles.inactiveTab}>Courses</Text>
// // // // // // //         </TouchableOpacity>

// // // // // // //         <TouchableOpacity
// // // // // // //           style={styles.navItem}
// // // // // // //           activeOpacity={0.7}
// // // // // // //           onPress={() => navigation.navigate("StudentAllClasses")}
// // // // // // //         >
// // // // // // //           <Icon name="school" size={22} color="#94A3B8" />
// // // // // // //           <Text style={styles.inactiveTab}>Classes</Text>
// // // // // // //         </TouchableOpacity>
// // // // // // //       </View>
// // // // // // //     </SafeAreaView>
// // // // // // //   );
// // // // // // // };

// // // // // // // export default StudentHome;

// // // // // // // // =========================================
// // // // // // // // MODERN STYLESHEET
// // // // // // // // =========================================
// // // // // // // const PRIMARY_COLOR = colors.primary || "#2563EB";

// // // // // // // const styles = StyleSheet.create({
// // // // // // //   container: {
// // // // // // //     flex: 1,
// // // // // // //     backgroundColor: "#F8FAFC",
// // // // // // //   },
// // // // // // //   scrollContainer: {
// // // // // // //     flex: 1,
// // // // // // //   },
// // // // // // //   scrollContent: {
// // // // // // //     paddingHorizontal: 16,
// // // // // // //     paddingTop: 16,
// // // // // // //     paddingBottom: 110,
// // // // // // //   },

// // // // // // //   // HEADER
// // // // // // //   header: {
// // // // // // //     flexDirection: "row",
// // // // // // //     alignItems: "center",
// // // // // // //     justifyContent: "space-between",
// // // // // // //     backgroundColor: "#FFFFFF",
// // // // // // //     paddingHorizontal: 16,
// // // // // // //     paddingVertical: 12,
// // // // // // //     borderBottomWidth: 1,
// // // // // // //     borderBottomColor: "#F1F5F9",
// // // // // // //     ...Platform.select({
// // // // // // //       ios: {
// // // // // // //         shadowColor: "#0F172A",
// // // // // // //         shadowOffset: { width: 0, height: 2 },
// // // // // // //         shadowOpacity: 0.04,
// // // // // // //         shadowRadius: 8,
// // // // // // //       },
// // // // // // //       android: {
// // // // // // //         elevation: 2,
// // // // // // //       },
// // // // // // //     }),
// // // // // // //   },
// // // // // // //   rightIconsContainer: {
// // // // // // //     flexDirection: 'row',
// // // // // // //     alignItems: 'center',
// // // // // // //     gap: 8, // Adjust spacing between the icons as needed
// // // // // // //   },
// // // // // // //   iconButton: {
// // // // // // //     width: 40,
// // // // // // //     height: 40,
// // // // // // //     borderRadius: 12,
// // // // // // //     backgroundColor: "#F8FAFC",
// // // // // // //     alignItems: "center",
// // // // // // //     justifyContent: "center",
// // // // // // //   },
// // // // // // //   headerCenter: {
// // // // // // //     flexDirection: "row",
// // // // // // //     alignItems: "center",
// // // // // // //   },
// // // // // // //   logoImage: {
// // // // // // //     width: 32,
// // // // // // //     height: 32,
// // // // // // //     resizeMode: "contain",
// // // // // // //     marginRight: 8,
// // // // // // //   },
// // // // // // //   logoText: {
// // // // // // //     fontSize: 16,
// // // // // // //     fontWeight: "700",
// // // // // // //     color: "#0F172A",
// // // // // // //     letterSpacing: -0.3,
// // // // // // //   },
// // // // // // //   notificationContainer: {
// // // // // // //     position: "relative",
// // // // // // //   },
// // // // // // //   badge: {
// // // // // // //     position: "absolute",
// // // // // // //     top: 2,
// // // // // // //     right: 2,
// // // // // // //     minWidth: 18,
// // // // // // //     height: 18,
// // // // // // //     borderRadius: 9,
// // // // // // //     backgroundColor: "#EF4444",
// // // // // // //     justifyContent: "center",
// // // // // // //     alignItems: "center",
// // // // // // //     paddingHorizontal: 4,
// // // // // // //     borderWidth: 2,
// // // // // // //     borderColor: "#FFFFFF",
// // // // // // //   },
// // // // // // //   badgeText: {
// // // // // // //     color: "#FFFFFF",
// // // // // // //     fontSize: 9,
// // // // // // //     fontWeight: "700",
// // // // // // //   },

// // // // // // //   // SECTION HEADER
// // // // // // //   sectionHeader: {
// // // // // // //     flexDirection: "row",
// // // // // // //     alignItems: "center",
// // // // // // //     justifyContent: "space-between",
// // // // // // //     marginBottom: 16,
// // // // // // //   },
// // // // // // //   welcomeTitle: {
// // // // // // //     fontSize: 20,
// // // // // // //     fontWeight: "800",
// // // // // // //     color: "#0F172A",
// // // // // // //     letterSpacing: -0.4,
// // // // // // //   },
// // // // // // //   welcomeSubtitle: {
// // // // // // //     fontSize: 13,
// // // // // // //     color: "#64748B",
// // // // // // //     marginTop: 2,
// // // // // // //   },
// // // // // // //   countBadge: {
// // // // // // //     backgroundColor: "#EFF6FF",
// // // // // // //     paddingHorizontal: 10,
// // // // // // //     paddingVertical: 6,
// // // // // // //     borderRadius: 20,
// // // // // // //     borderWidth: 1,
// // // // // // //     borderColor: "#DBEAFE",
// // // // // // //   },
// // // // // // //   countBadgeText: {
// // // // // // //     fontSize: 12,
// // // // // // //     fontWeight: "600",
// // // // // // //     color: PRIMARY_COLOR,
// // // // // // //   },

// // // // // // //   // TOGGLE
// // // // // // //   toggleContainer: {
// // // // // // //     flexDirection: "row",
// // // // // // //     backgroundColor: "#E2E8F0",
// // // // // // //     borderRadius: 14,
// // // // // // //     padding: 4,
// // // // // // //     marginBottom: 16,
// // // // // // //   },
// // // // // // //   toggleBtn: {
// // // // // // //     flex: 1,
// // // // // // //     flexDirection: "row",
// // // // // // //     paddingVertical: 10,
// // // // // // //     borderRadius: 10,
// // // // // // //     alignItems: "center",
// // // // // // //     justifyContent: "center",
// // // // // // //   },
// // // // // // //   toggleActive: {
// // // // // // //     backgroundColor: "#FFFFFF",
// // // // // // //     ...Platform.select({
// // // // // // //       ios: {
// // // // // // //         shadowColor: "#0F172A",
// // // // // // //         shadowOffset: { width: 0, height: 2 },
// // // // // // //         shadowOpacity: 0.08,
// // // // // // //         shadowRadius: 4,
// // // // // // //       },
// // // // // // //       android: {
// // // // // // //         elevation: 2,
// // // // // // //       },
// // // // // // //     }),
// // // // // // //   },
// // // // // // //   toggleIcon: {
// // // // // // //     marginRight: 6,
// // // // // // //   },
// // // // // // //   toggleText: {
// // // // // // //     fontSize: 13,
// // // // // // //     fontWeight: "600",
// // // // // // //     color: "#64748B",
// // // // // // //   },
// // // // // // //   toggleTextActive: {
// // // // // // //     color: "#0F172A",
// // // // // // //     fontWeight: "700",
// // // // // // //   },

// // // // // // //   // DATE SECTION CARD
// // // // // // //   dateSectionCard: {
// // // // // // //     backgroundColor: "#FFFFFF",
// // // // // // //     borderRadius: 16,
// // // // // // //     padding: 14,
// // // // // // //     marginBottom: 16,
// // // // // // //     borderWidth: 1,
// // // // // // //     borderColor: "#F1F5F9",
// // // // // // //     ...Platform.select({
// // // // // // //       ios: {
// // // // // // //         shadowColor: "#0F172A",
// // // // // // //         shadowOffset: { width: 0, height: 2 },
// // // // // // //         shadowOpacity: 0.04,
// // // // // // //         shadowRadius: 6,
// // // // // // //       },
// // // // // // //       android: {
// // // // // // //         elevation: 1,
// // // // // // //       },
// // // // // // //     }),
// // // // // // //   },
// // // // // // //   cardLabel: {
// // // // // // //     fontSize: 11,
// // // // // // //     fontWeight: "700",
// // // // // // //     color: "#94A3B8",
// // // // // // //     letterSpacing: 0.8,
// // // // // // //   },
// // // // // // //   dateRow: {
// // // // // // //     flexDirection: "row",
// // // // // // //     marginTop: 10,
// // // // // // //     gap: 10,
// // // // // // //   },
// // // // // // //   dateBox: {
// // // // // // //     flex: 1,
// // // // // // //     flexDirection: "row",
// // // // // // //     alignItems: "center",
// // // // // // //     backgroundColor: "#F8FAFC",
// // // // // // //     paddingVertical: 10,
// // // // // // //     paddingHorizontal: 12,
// // // // // // //     borderRadius: 12,
// // // // // // //     borderWidth: 1,
// // // // // // //     borderColor: "#E2E8F0",
// // // // // // //   },
// // // // // // //   dateTextContainer: {
// // // // // // //     marginLeft: 8,
// // // // // // //   },
// // // // // // //   dateLabel: {
// // // // // // //     fontSize: 10,
// // // // // // //     color: "#94A3B8",
// // // // // // //     fontWeight: "600",
// // // // // // //     textTransform: "uppercase",
// // // // // // //   },
// // // // // // //   dateValueText: {
// // // // // // //     fontSize: 12,
// // // // // // //     fontWeight: "600",
// // // // // // //     color: "#1E293B",
// // // // // // //     marginTop: 1,
// // // // // // //   },

// // // // // // //   // GRID CARD
// // // // // // //   gridCard: {
// // // // // // //     backgroundColor: "#FFFFFF",
// // // // // // //     borderRadius: 16,
// // // // // // //     padding: 12,
// // // // // // //     borderWidth: 1,
// // // // // // //     borderColor: "#F1F5F9",
// // // // // // //     ...Platform.select({
// // // // // // //       ios: {
// // // // // // //         shadowColor: "#0F172A",
// // // // // // //         shadowOffset: { width: 0, height: 2 },
// // // // // // //         shadowOpacity: 0.04,
// // // // // // //         shadowRadius: 6,
// // // // // // //       },
// // // // // // //       android: {
// // // // // // //         elevation: 1,
// // // // // // //       },
// // // // // // //     }),
// // // // // // //   },
// // // // // // //   gridHeaderRow: {
// // // // // // //     flexDirection: "row",
// // // // // // //     justifyContent: "space-between",
// // // // // // //     alignItems: "center",
// // // // // // //     marginBottom: 12,
// // // // // // //     paddingHorizontal: 2,
// // // // // // //   },
// // // // // // //   gridSubtext: {
// // // // // // //     fontSize: 11,
// // // // // // //     color: "#94A3B8",
// // // // // // //   },
// // // // // // //   tableHeaderRow: {
// // // // // // //     flexDirection: "row",
// // // // // // //     alignItems: "center",
// // // // // // //     paddingBottom: 8,
// // // // // // //     borderBottomWidth: 1,
// // // // // // //     borderBottomColor: "#F1F5F9",
// // // // // // //     marginBottom: 4,
// // // // // // //   },
// // // // // // //   timeHeaderCol: {
// // // // // // //     width: 62,
// // // // // // //     justifyContent: "center",
// // // // // // //   },
// // // // // // //   dayHeaderCol: {
// // // // // // //     flex: 1,
// // // // // // //     alignItems: "center",
// // // // // // //   },
// // // // // // //   dayHeaderText: {
// // // // // // //     fontSize: 11,
// // // // // // //     fontWeight: "700",
// // // // // // //     color: "#475569",
// // // // // // //   },
// // // // // // //   tableRow: {
// // // // // // //     flexDirection: "row",
// // // // // // //     alignItems: "center",
// // // // // // //     paddingVertical: 3,
// // // // // // //   },
// // // // // // //   timeText: {
// // // // // // //     fontSize: 10,
// // // // // // //     fontWeight: "600",
// // // // // // //     color: "#64748B",
// // // // // // //   },
// // // // // // //   cell: {
// // // // // // //     flex: 1,
// // // // // // //     height: 30,
// // // // // // //     borderRadius: 8,
// // // // // // //     marginHorizontal: 2,
// // // // // // //     backgroundColor: "#F1F5F9",
// // // // // // //     justifyContent: "center",
// // // // // // //     alignItems: "center",
// // // // // // //   },
// // // // // // //   activeCell: {
// // // // // // //     backgroundColor: PRIMARY_COLOR,
// // // // // // //     ...Platform.select({
// // // // // // //       ios: {
// // // // // // //         shadowColor: PRIMARY_COLOR,
// // // // // // //         shadowOffset: { width: 0, height: 2 },
// // // // // // //         shadowOpacity: 0.3,
// // // // // // //         shadowRadius: 3,
// // // // // // //       },
// // // // // // //       android: {
// // // // // // //         elevation: 2,
// // // // // // //       },
// // // // // // //     }),
// // // // // // //   },
// // // // // // //   cellDot: {
// // // // // // //     width: 4,
// // // // // // //     height: 4,
// // // // // // //     borderRadius: 2,
// // // // // // //     backgroundColor: "#CBD5E1",
// // // // // // //   },

// // // // // // //   // BUTTONS
// // // // // // //   buttonRow: {
// // // // // // //     flexDirection: "row",
// // // // // // //     marginTop: 20,
// // // // // // //     gap: 12,
// // // // // // //   },
// // // // // // //   primaryBtn: {
// // // // // // //     flex: 2,
// // // // // // //     flexDirection: "row",
// // // // // // //     backgroundColor: PRIMARY_COLOR,
// // // // // // //     paddingVertical: 14,
// // // // // // //     borderRadius: 12,
// // // // // // //     alignItems: "center",
// // // // // // //     justifyContent: "center",
// // // // // // //     ...Platform.select({
// // // // // // //       ios: {
// // // // // // //         shadowColor: PRIMARY_COLOR,
// // // // // // //         shadowOffset: { width: 0, height: 4 },
// // // // // // //         shadowOpacity: 0.25,
// // // // // // //         shadowRadius: 8,
// // // // // // //       },
// // // // // // //       android: {
// // // // // // //         elevation: 3,
// // // // // // //       },
// // // // // // //     }),
// // // // // // //   },
// // // // // // //   secondaryBtn: {
// // // // // // //     flex: 1,
// // // // // // //     borderWidth: 1,
// // // // // // //     borderColor: "#CBD5E1",
// // // // // // //     backgroundColor: "#FFFFFF",
// // // // // // //     paddingVertical: 14,
// // // // // // //     borderRadius: 12,
// // // // // // //     alignItems: "center",
// // // // // // //     justifyContent: "center",
// // // // // // //   },
// // // // // // //   primaryText: {
// // // // // // //     color: "#FFFFFF",
// // // // // // //     fontWeight: "700",
// // // // // // //     fontSize: 14,
// // // // // // //   },
// // // // // // //   secondaryText: {
// // // // // // //     color: "#475569",
// // // // // // //     fontWeight: "600",
// // // // // // //     fontSize: 14,
// // // // // // //   },

// // // // // // //   // BOTTOM NAVIGATION
// // // // // // //   bottomNav: {
// // // // // // //     flexDirection: "row",
// // // // // // //     justifyContent: "space-around",
// // // // // // //     alignItems: "center",
// // // // // // //     paddingVertical: 8,
// // // // // // //     backgroundColor: "#FFFFFF",
// // // // // // //     borderTopWidth: 1,
// // // // // // //     borderTopColor: "#F1F5F9",
// // // // // // //     position: "absolute",
// // // // // // //     bottom: 0,
// // // // // // //     width: "100%",
// // // // // // //     ...Platform.select({
// // // // // // //       ios: {
// // // // // // //         shadowColor: "#0F172A",
// // // // // // //         shadowOffset: { width: 0, height: -4 },
// // // // // // //         shadowOpacity: 0.04,
// // // // // // //         shadowRadius: 8,
// // // // // // //       },
// // // // // // //       android: {
// // // // // // //         elevation: 8,
// // // // // // //       },
// // // // // // //     }),
// // // // // // //   },
// // // // // // //   navItem: {
// // // // // // //     alignItems: "center",
// // // // // // //     justifyContent: "center",
// // // // // // //     flex: 1,
// // // // // // //   },
// // // // // // //   activeTabIndicator: {
// // // // // // //     backgroundColor: "#EFF6FF",
// // // // // // //     paddingHorizontal: 12,
// // // // // // //     paddingVertical: 2,
// // // // // // //     borderRadius: 12,
// // // // // // //   },
// // // // // // //   activeTab: {
// // // // // // //     fontSize: 11,
// // // // // // //     color: PRIMARY_COLOR,
// // // // // // //     fontWeight: "700",
// // // // // // //     marginTop: 3,
// // // // // // //   },
// // // // // // //   inactiveTab: {
// // // // // // //     fontSize: 11,
// // // // // // //     color: "#94A3B8",
// // // // // // //     fontWeight: "500",
// // // // // // //     marginTop: 3,
// // // // // // //   },
// // // // // // // });

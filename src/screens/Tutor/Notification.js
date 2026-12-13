
import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  SafeAreaView,
  StatusBar,
  Platform,
  RefreshControl,
} from "react-native";

import AsyncStorage from "@react-native-async-storage/async-storage";
import Icon from "react-native-vector-icons/MaterialIcons";

import colors from "../utils/colors";
import {BASE_URL, apiFetch} from "../../config/api";

const PRIMARY_COLOR = colors.primary || "#1E8E7E";

const Notification = ({ navigation }) => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [processingId, setProcessingId] = useState(null);

  useEffect(() => {
    fetchNotifications();
  }, []);

  // =====================================================
  // FORMAT DATE WITHOUT TIMEZONE SHIFT
  // =====================================================
  const formatDate = (date) => {
    if (!date) return "Not available";

    try {
      // Handles YYYY-MM-DD and ISO date strings
      const datePart = String(date).split("T")[0];
      const parts = datePart.split("-");

      if (parts.length === 3) {
        const [year, month, day] = parts;

        const dateObject = new Date(
          Number(year),
          Number(month) - 1,
          Number(day)
        );

        if (!isNaN(dateObject.getTime())) {
          return dateObject.toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          });
        }
      }

      return datePart;
    } catch (error) {
      return String(date);
    }
  };

  // =====================================================
  // FETCH NOTIFICATIONS
  // =====================================================
  const fetchNotifications = async (showLoader = true) => {
    try {
      if (showLoader) {
        setLoading(true);
      }

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert("Session Expired", "Please login again.");
        setNotifications([]);
        return;
      }

      const response = await apiFetch(
        `${BASE_URL}/Tutor/notifications`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        }
      );

      const text = await response.text();

      console.log("Notifications API Response:", text);

      let data = {};

      try {
        data = text ? JSON.parse(text) : {};
      } catch (error) {
        console.log("Notification JSON parsing error:", error);
      }

      if (response.ok && data.success) {
        // Backend returns:
        // {
        //   success: true,
        //   notifications: [...]
        // }

        const notificationList = Array.isArray(data.notifications)
          ? data.notifications
          : [];

        setNotifications(notificationList);
      } else {
        setNotifications([]);

        Alert.alert(
          "Error",
          data.message || "Failed to load notifications."
        );
      }
    } catch (error) {
      console.log("Fetch notifications error:", error);

      Alert.alert(
        "Error",
        error.message || "Unable to connect to server."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // =====================================================
  // PULL TO REFRESH
  // =====================================================
  const onRefresh = () => {
    setRefreshing(true);
    fetchNotifications(false);
  };

  // =====================================================
  // ACCEPT RE-SCHEDULE / PRE-SCHEDULE REQUEST
  // =====================================================
  const acceptRequest = async (requestId) => {
    try {
      setProcessingId(requestId);

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert("Session Expired", "Please login again.");
        return;
      }

      const response = await apiFetch(
        `${BASE_URL}/Tutor/accept-re-and-pre-schedule-request/${requestId}`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        }
      );

      const text = await response.text();

      let data = {};

      try {
        data = text ? JSON.parse(text) : {};
      } catch (error) {
        console.log("Accept response parsing error:", error);
      }

      if (response.ok && data.success) {
        Alert.alert(
          "Success",
          data.message || "Request accepted successfully."
        );

        await fetchNotifications(false);
      } else {
        Alert.alert(
          "Error",
          data.message || "Failed to accept request."
        );
      }
    } catch (error) {
      console.log("Accept request error:", error);

      Alert.alert("Error", error.message);
    } finally {
      setProcessingId(null);
    }
  };

  // =====================================================
  // REJECT RE-SCHEDULE / PRE-SCHEDULE REQUEST
  // =====================================================
  const rejectRequest = async (requestId) => {
    try {
      setProcessingId(requestId);

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert("Session Expired", "Please login again.");
        return;
      }

      const response = await apiFetch(
        `${BASE_URL}/Tutor/reject-re-and-pre-schedule-request/${requestId}`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        }
      );

      const text = await response.text();

      let data = {};

      try {
        data = text ? JSON.parse(text) : {};
      } catch (error) {
        console.log("Reject response parsing error:", error);
      }

      if (response.ok && data.success) {
        Alert.alert(
          "Success",
          data.message || "Request rejected successfully."
        );

        await fetchNotifications(false);
      } else {
        Alert.alert(
          "Error",
          data.message || "Failed to reject request."
        );
      }
    } catch (error) {
      console.log("Reject request error:", error);

      Alert.alert("Error", error.message);
    } finally {
      setProcessingId(null);
    }
  };

  // =====================================================
  // RENDER NOTIFICATION CARD
  // =====================================================
  const renderItem = ({ item }) => {
    const isProcessing = processingId === item.requestId;

    const requestType =
      item.requestType === "Preschedule"
        ? "Pre-Schedule"
        : item.requestType === "Reschedule"
        ? "Re-Schedule"
        : item.requestType || "Schedule Request";

    return (
      <View style={styles.card}>
        {/* REQUEST TYPE */}
        <View style={styles.cardTopRow}>
          <View style={styles.typeContainer}>
            <Icon
              name="event-repeat"
              size={16}
              color={PRIMARY_COLOR}
            />

            <Text style={styles.typeText}>
              {requestType}
            </Text>
          </View>
        </View>

        {/* COURSE AND STUDENT INFORMATION */}
        <View style={styles.mainInfoContainer}>
          <Text style={styles.courseTitle} numberOfLines={2}>
            {item.courseTitle || "Course"}
          </Text>

          <View style={styles.studentRow}>
            <Icon
              name="person-outline"
              size={16}
              color="#64748B"
            />

            <Text style={styles.studentName}>
              {item.studentName || "Unknown Student"}
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        {/* ORIGINAL CLASS DATE */}
        <View style={styles.dateItem}>
          <Icon
            name="event-available"
            size={18}
            color="#64748B"
          />

          <View style={styles.detailTextWrapper}>
            <Text style={styles.detailLabel}>
              Original Class Date
            </Text>

            <Text style={styles.detailValue}>
              {formatDate(item.originalClassDate)}
            </Text>
          </View>
        </View>

        {/* REQUESTED NEW CLASS DATE */}
        <View style={styles.dateItem}>
          <Icon
            name="calendar-today"
            size={18}
            color={PRIMARY_COLOR}
          />

          <View style={styles.detailTextWrapper}>
            <Text style={styles.detailLabel}>
              Requested Class Date
            </Text>

            <Text style={styles.requestedDateValue}>
              {formatDate(item.classDate)}
            </Text>
          </View>
        </View>

        {/* REQUESTED DAY AND TIME */}
        <View style={styles.dateItem}>
          <Icon
            name="schedule"
            size={18}
            color="#64748B"
          />

          <View style={styles.detailTextWrapper}>
            <Text style={styles.detailLabel}>
              Requested Day & Time
            </Text>

            <Text style={styles.detailValue}>
              {item.day || "Not available"}
              {item.time ? `, ${item.time}` : ""}
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        {/* ACTION BUTTONS */}
        <View style={styles.buttonRow}>
          {/* ACCEPT BUTTON */}
          <TouchableOpacity
            style={[
              styles.btn,
              styles.acceptBtn,
              isProcessing && styles.disabledBtn,
            ]}
            activeOpacity={0.8}
            disabled={processingId !== null}
            onPress={() => acceptRequest(item.requestId)}
          >
            {isProcessing ? (
              <ActivityIndicator
                color="#FFFFFF"
                size="small"
              />
            ) : (
              <>
                <Icon
                  name="check"
                  size={18}
                  color="#FFFFFF"
                />

                <Text style={styles.buttonText}>
                  Accept
                </Text>
              </>
            )}
          </TouchableOpacity>

          {/* REJECT BUTTON */}
          <TouchableOpacity
            style={[
              styles.btn,
              styles.rejectBtn,
              isProcessing && styles.disabledBtn,
            ]}
            activeOpacity={0.8}
            disabled={processingId !== null}
            onPress={() => rejectRequest(item.requestId)}
          >
            {isProcessing ? (
              <ActivityIndicator
                color="#EF4444"
                size="small"
              />
            ) : (
              <>
                <Icon
                  name="close"
                  size={18}
                  color="#EF4444"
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

  // =====================================================
  // MAIN UI
  // =====================================================
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        backgroundColor="#FFFFFF"
        barStyle="dark-content"
      />

      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          activeOpacity={0.7}
          onPress={() => navigation.goBack()}
        >
          <Icon
            name="arrow-back-ios"
            size={18}
            color="#0F172A"
          />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>
          Notifications
        </Text>

        <TouchableOpacity
          style={styles.refreshBtn}
          onPress={onRefresh}
          disabled={refreshing || loading}
        >
          <Icon
            name="refresh"
            size={22}
            color={PRIMARY_COLOR}
          />
        </TouchableOpacity>
      </View>

      {/* CONTENT */}
      {loading ? (
        <View style={styles.loaderContainer}>
          <ActivityIndicator
            size="large"
            color={PRIMARY_COLOR}
          />

          <Text style={styles.loadingText}>
            Fetching pending requests...
          </Text>
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item, index) =>
            item.requestId
              ? item.requestId.toString()
              : index.toString()
          }
          renderItem={renderItem}
          contentContainerStyle={[
            styles.listContainer,
            notifications.length === 0 && styles.emptyListContainer,
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[PRIMARY_COLOR]}
              tintColor={PRIMARY_COLOR}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconBg}>
                <Icon
                  name="notifications-none"
                  size={48}
                  color="#94A3B8"
                />
              </View>

              <Text style={styles.emptyTitle}>
                All Caught Up!
              </Text>

              <Text style={styles.emptySubtext}>
                You have no pending re-schedule or pre-schedule
                requests at the moment.
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
};

export default Notification;

// =====================================================
// STYLES
// =====================================================
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },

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
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
      },

      android: {
        elevation: 2,
      },
    }),
  },

  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
  },

  refreshBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
  },

  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0F172A",
    letterSpacing: -0.3,
  },

  listContainer: {
    padding: 16,
    paddingBottom: 32,
  },

  emptyListContainer: {
    flexGrow: 1,
  },

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",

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

  cardTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },

  typeContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#E8F5F2",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 6,
  },

  typeText: {
    color: PRIMARY_COLOR,
    fontWeight: "700",
    fontSize: 12,
  },

  mainInfoContainer: {
    marginBottom: 12,
  },

  courseTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 6,
  },

  studentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },

  studentName: {
    fontSize: 14,
    color: "#475569",
    fontWeight: "500",
  },

  divider: {
    height: 1,
    backgroundColor: "#F1F5F9",
    marginVertical: 10,
  },

  dateItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#F8FAFC",
    padding: 12,
    borderRadius: 10,
    marginBottom: 9,
  },

  detailTextWrapper: {
    flex: 1,
  },

  detailLabel: {
    fontSize: 11,
    color: "#94A3B8",
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.3,
    marginBottom: 3,
  },

  detailValue: {
    fontSize: 14,
    color: "#1E293B",
    fontWeight: "600",
  },

  requestedDateValue: {
    fontSize: 14,
    color: PRIMARY_COLOR,
    fontWeight: "700",
  },

  buttonRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 5,
  },

  btn: {
    flex: 1,
    flexDirection: "row",
    height: 44,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },

  acceptBtn: {
    backgroundColor: "#10B981",
  },

  rejectBtn: {
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
  },

  disabledBtn: {
    opacity: 0.6,
  },

  buttonText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 14,
  },

  rejectButtonText: {
    color: "#EF4444",
    fontWeight: "700",
    fontSize: 14,
  },

  loaderContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },

  loadingText: {
    marginTop: 12,
    color: "#64748B",
    fontSize: 14,
  },

  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 80,
    paddingHorizontal: 20,
  },

  emptyIconBg: {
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
    color: "#334155",
    marginBottom: 6,
  },

  emptySubtext: {
    fontSize: 14,
    color: "#94A3B8",
    textAlign: "center",
    lineHeight: 20,
  },
});

















































// import React, { useEffect, useState, useCallback } from "react";
// import {
//   View,
//   Text,
//   StyleSheet,
//   FlatList,
//   TouchableOpacity,
//   ActivityIndicator,
//   Alert,
//   SafeAreaView,
//   StatusBar,
//   Platform,
//   RefreshControl,
// } from "react-native";

// import AsyncStorage from "@react-native-async-storage/async-storage";
// import Icon from "react-native-vector-icons/MaterialIcons";

// import colors from "../utils/colors";
// import { BASE_URL } from "../../config/api";

// const PRIMARY_COLOR = colors.primary || "#1E8E7E";

// const Notification = ({ navigation }) => {
//   const [notifications, setNotifications] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [refreshing, setRefreshing] = useState(false);
//   const [processingId, setProcessingId] = useState(null);

//   useEffect(() => {
//     fetchNotifications();
//   }, []);

//   // =====================================================
//   // FORMAT DATE WITHOUT TIMEZONE SHIFT
//   // =====================================================
//   const formatDate = (date) => {
//     if (!date) return "Not available";

//     try {
//       // Handles YYYY-MM-DD and ISO date strings
//       const datePart = String(date).split("T")[0];
//       const parts = datePart.split("-");

//       if (parts.length === 3) {
//         const [year, month, day] = parts;

//         const dateObject = new Date(
//           Number(year),
//           Number(month) - 1,
//           Number(day)
//         );

//         if (!isNaN(dateObject.getTime())) {
//           return dateObject.toLocaleDateString("en-GB", {
//             day: "2-digit",
//             month: "short",
//             year: "numeric",
//           });
//         }
//       }

//       return datePart;
//     } catch (error) {
//       return String(date);
//     }
//   };

//   // =====================================================
//   // FETCH NOTIFICATIONS
//   // =====================================================
//   const fetchNotifications = async (showLoader = true) => {
//     try {
//       if (showLoader) {
//         setLoading(true);
//       }

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         Alert.alert("Session Expired", "Please login again.");
//         setNotifications([]);
//         return;
//       }

//       const response = await fetch(
//         `${BASE_URL}/Tutor/notifications`,
//         {
//           method: "GET",
//           headers: {
//             Authorization: `Bearer ${token}`,
//             Accept: "application/json",
//           },
//         }
//       );

//       const text = await response.text();

//       console.log("Notifications API Response:", text);

//       let data = {};

//       try {
//         data = text ? JSON.parse(text) : {};
//       } catch (error) {
//         console.log("Notification JSON parsing error:", error);
//       }

//       if (response.ok && data.success) {
//         // Backend returns:
//         // {
//         //   success: true,
//         //   notifications: [...]
//         // }

//         const notificationList = Array.isArray(data.notifications)
//           ? data.notifications
//           : [];

//         setNotifications(notificationList);
//       } else {
//         setNotifications([]);

//         Alert.alert(
//           "Error",
//           data.message || "Failed to load notifications."
//         );
//       }
//     } catch (error) {
//       console.log("Fetch notifications error:", error);

//       Alert.alert(
//         "Error",
//         error.message || "Unable to connect to server."
//       );
//     } finally {
//       setLoading(false);
//       setRefreshing(false);
//     }
//   };

//   // =====================================================
//   // PULL TO REFRESH
//   // =====================================================
//   const onRefresh = () => {
//     setRefreshing(true);
//     fetchNotifications(false);
//   };

//   // =====================================================
//   // ACCEPT RE-SCHEDULE / PRE-SCHEDULE REQUEST
//   // =====================================================
//   const acceptRequest = async (requestId) => {
//     try {
//       setProcessingId(requestId);

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         Alert.alert("Session Expired", "Please login again.");
//         return;
//       }

//       const response = await fetch(
//         `${BASE_URL}/Tutor/accept-re-and-pre-schedule-request/${requestId}`,
//         {
//           method: "PUT",
//           headers: {
//             Authorization: `Bearer ${token}`,
//             Accept: "application/json",
//           },
//         }
//       );

//       const text = await response.text();

//       let data = {};

//       try {
//         data = text ? JSON.parse(text) : {};
//       } catch (error) {
//         console.log("Accept response parsing error:", error);
//       }

//       if (response.ok && data.success) {
//         Alert.alert(
//           "Success",
//           data.message || "Request accepted successfully."
//         );

//         await fetchNotifications(false);
//       } else {
//         Alert.alert(
//           "Error",
//           data.message || "Failed to accept request."
//         );
//       }
//     } catch (error) {
//       console.log("Accept request error:", error);

//       Alert.alert("Error", error.message);
//     } finally {
//       setProcessingId(null);
//     }
//   };

//   // =====================================================
//   // REJECT RE-SCHEDULE / PRE-SCHEDULE REQUEST
//   // =====================================================
//   const rejectRequest = async (requestId) => {
//     try {
//       setProcessingId(requestId);

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         Alert.alert("Session Expired", "Please login again.");
//         return;
//       }

//       const response = await fetch(
//         `${BASE_URL}/Tutor/reject-re-and-pre-schedule-request/${requestId}`,
//         {
//           method: "PUT",
//           headers: {
//             Authorization: `Bearer ${token}`,
//             Accept: "application/json",
//           },
//         }
//       );

//       const text = await response.text();

//       let data = {};

//       try {
//         data = text ? JSON.parse(text) : {};
//       } catch (error) {
//         console.log("Reject response parsing error:", error);
//       }

//       if (response.ok && data.success) {
//         Alert.alert(
//           "Success",
//           data.message || "Request rejected successfully."
//         );

//         await fetchNotifications(false);
//       } else {
//         Alert.alert(
//           "Error",
//           data.message || "Failed to reject request."
//         );
//       }
//     } catch (error) {
//       console.log("Reject request error:", error);

//       Alert.alert("Error", error.message);
//     } finally {
//       setProcessingId(null);
//     }
//   };

//   // =====================================================
//   // RENDER NOTIFICATION CARD
//   // =====================================================
//   const renderItem = ({ item }) => {
//     const isProcessing = processingId === item.requestId;

//     const requestType =
//       item.requestType === "Preschedule"
//         ? "Pre-Schedule"
//         : item.requestType === "Reschedule"
//         ? "Re-Schedule"
//         : item.requestType || "Schedule Request";

//     return (
//       <View style={styles.card}>
//         {/* REQUEST TYPE */}
//         <View style={styles.cardTopRow}>
//           <View style={styles.typeContainer}>
//             <Icon
//               name="event-repeat"
//               size={16}
//               color={PRIMARY_COLOR}
//             />

//             <Text style={styles.typeText}>
//               {requestType}
//             </Text>
//           </View>
//         </View>

//         {/* COURSE AND STUDENT INFORMATION */}
//         <View style={styles.mainInfoContainer}>
//           <Text style={styles.courseTitle} numberOfLines={2}>
//             {item.courseTitle || "Course"}
//           </Text>

//           <View style={styles.studentRow}>
//             <Icon
//               name="person-outline"
//               size={16}
//               color="#64748B"
//             />

//             <Text style={styles.studentName}>
//               {item.studentName || "Unknown Student"}
//             </Text>
//           </View>
//         </View>

//         <View style={styles.divider} />

//         {/* ORIGINAL CLASS DATE */}
//         <View style={styles.dateItem}>
//           <Icon
//             name="event-available"
//             size={18}
//             color="#64748B"
//           />

//           <View style={styles.detailTextWrapper}>
//             <Text style={styles.detailLabel}>
//               Original Class Date
//             </Text>

//             <Text style={styles.detailValue}>
//               {formatDate(item.originalClassDate)}
//             </Text>
//           </View>
//         </View>

//         {/* REQUESTED NEW CLASS DATE */}
//         <View style={styles.dateItem}>
//           <Icon
//             name="calendar-today"
//             size={18}
//             color={PRIMARY_COLOR}
//           />

//           <View style={styles.detailTextWrapper}>
//             <Text style={styles.detailLabel}>
//               Requested Class Date
//             </Text>

//             <Text style={styles.requestedDateValue}>
//               {formatDate(item.classDate)}
//             </Text>
//           </View>
//         </View>

//         {/* REQUESTED DAY AND TIME */}
//         <View style={styles.dateItem}>
//           <Icon
//             name="schedule"
//             size={18}
//             color="#64748B"
//           />

//           <View style={styles.detailTextWrapper}>
//             <Text style={styles.detailLabel}>
//               Requested Day & Time
//             </Text>

//             <Text style={styles.detailValue}>
//               {item.day || "Not available"}
//               {item.time ? `, ${item.time}` : ""}
//             </Text>
//           </View>
//         </View>

//         <View style={styles.divider} />

//         {/* ACTION BUTTONS */}
//         <View style={styles.buttonRow}>
//           {/* ACCEPT BUTTON */}
//           <TouchableOpacity
//             style={[
//               styles.btn,
//               styles.acceptBtn,
//               isProcessing && styles.disabledBtn,
//             ]}
//             activeOpacity={0.8}
//             disabled={processingId !== null}
//             onPress={() => acceptRequest(item.requestId)}
//           >
//             {isProcessing ? (
//               <ActivityIndicator
//                 color="#FFFFFF"
//                 size="small"
//               />
//             ) : (
//               <>
//                 <Icon
//                   name="check"
//                   size={18}
//                   color="#FFFFFF"
//                 />

//                 <Text style={styles.buttonText}>
//                   Accept
//                 </Text>
//               </>
//             )}
//           </TouchableOpacity>

//           {/* REJECT BUTTON */}
//           <TouchableOpacity
//             style={[
//               styles.btn,
//               styles.rejectBtn,
//               isProcessing && styles.disabledBtn,
//             ]}
//             activeOpacity={0.8}
//             disabled={processingId !== null}
//             onPress={() => rejectRequest(item.requestId)}
//           >
//             {isProcessing ? (
//               <ActivityIndicator
//                 color="#EF4444"
//                 size="small"
//               />
//             ) : (
//               <>
//                 <Icon
//                   name="close"
//                   size={18}
//                   color="#EF4444"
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

//   // =====================================================
//   // MAIN UI
//   // =====================================================
//   return (
//     <SafeAreaView style={styles.container}>
//       <StatusBar
//         backgroundColor="#FFFFFF"
//         barStyle="dark-content"
//       />

//       {/* HEADER */}
//       <View style={styles.header}>
//         <TouchableOpacity
//           style={styles.backBtn}
//           activeOpacity={0.7}
//           onPress={() => navigation.goBack()}
//         >
//           <Icon
//             name="arrow-back-ios"
//             size={18}
//             color="#0F172A"
//           />
//         </TouchableOpacity>

//         <Text style={styles.headerTitle}>
//           Notifications
//         </Text>

//         <TouchableOpacity
//           style={styles.refreshBtn}
//           onPress={onRefresh}
//           disabled={refreshing || loading}
//         >
//           <Icon
//             name="refresh"
//             size={22}
//             color={PRIMARY_COLOR}
//           />
//         </TouchableOpacity>
//       </View>

//       {/* CONTENT */}
//       {loading ? (
//         <View style={styles.loaderContainer}>
//           <ActivityIndicator
//             size="large"
//             color={PRIMARY_COLOR}
//           />

//           <Text style={styles.loadingText}>
//             Fetching pending requests...
//           </Text>
//         </View>
//       ) : (
//         <FlatList
//           data={notifications}
//           keyExtractor={(item, index) =>
//             item.requestId
//               ? item.requestId.toString()
//               : index.toString()
//           }
//           renderItem={renderItem}
//           contentContainerStyle={[
//             styles.listContainer,
//             notifications.length === 0 && styles.emptyListContainer,
//           ]}
//           showsVerticalScrollIndicator={false}
//           refreshControl={
//             <RefreshControl
//               refreshing={refreshing}
//               onRefresh={onRefresh}
//               colors={[PRIMARY_COLOR]}
//               tintColor={PRIMARY_COLOR}
//             />
//           }
//           ListEmptyComponent={
//             <View style={styles.emptyContainer}>
//               <View style={styles.emptyIconBg}>
//                 <Icon
//                   name="notifications-none"
//                   size={48}
//                   color="#94A3B8"
//                 />
//               </View>

//               <Text style={styles.emptyTitle}>
//                 All Caught Up!
//               </Text>

//               <Text style={styles.emptySubtext}>
//                 You have no pending re-schedule or pre-schedule
//                 requests at the moment.
//               </Text>
//             </View>
//           }
//         />
//       )}
//     </SafeAreaView>
//   );
// };

// export default Notification;

// // =====================================================
// // STYLES
// // =====================================================
// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     backgroundColor: "#F8FAFC",
//   },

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
//         shadowOffset: { width: 0, height: 2 },
//         shadowOpacity: 0.04,
//         shadowRadius: 8,
//       },

//       android: {
//         elevation: 2,
//       },
//     }),
//   },

//   backBtn: {
//     width: 40,
//     height: 40,
//     borderRadius: 10,
//     backgroundColor: "#F1F5F9",
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   refreshBtn: {
//     width: 40,
//     height: 40,
//     borderRadius: 10,
//     backgroundColor: "#F1F5F9",
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   headerTitle: {
//     fontSize: 18,
//     fontWeight: "700",
//     color: "#0F172A",
//     letterSpacing: -0.3,
//   },

//   listContainer: {
//     padding: 16,
//     paddingBottom: 32,
//   },

//   emptyListContainer: {
//     flexGrow: 1,
//   },

//   card: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 16,
//     padding: 16,
//     marginBottom: 14,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",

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

//   cardTopRow: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//     marginBottom: 10,
//   },

//   typeContainer: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#E8F5F2",
//     paddingHorizontal: 10,
//     paddingVertical: 6,
//     borderRadius: 20,
//     gap: 6,
//   },

//   typeText: {
//     color: PRIMARY_COLOR,
//     fontWeight: "700",
//     fontSize: 12,
//   },

//   mainInfoContainer: {
//     marginBottom: 12,
//   },

//   courseTitle: {
//     fontSize: 17,
//     fontWeight: "700",
//     color: "#0F172A",
//     marginBottom: 6,
//   },

//   studentRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     gap: 6,
//   },

//   studentName: {
//     fontSize: 14,
//     color: "#475569",
//     fontWeight: "500",
//   },

//   divider: {
//     height: 1,
//     backgroundColor: "#F1F5F9",
//     marginVertical: 10,
//   },

//   dateItem: {
//     flexDirection: "row",
//     alignItems: "center",
//     gap: 12,
//     backgroundColor: "#F8FAFC",
//     padding: 12,
//     borderRadius: 10,
//     marginBottom: 9,
//   },

//   detailTextWrapper: {
//     flex: 1,
//   },

//   detailLabel: {
//     fontSize: 11,
//     color: "#94A3B8",
//     fontWeight: "600",
//     textTransform: "uppercase",
//     letterSpacing: 0.3,
//     marginBottom: 3,
//   },

//   detailValue: {
//     fontSize: 14,
//     color: "#1E293B",
//     fontWeight: "600",
//   },

//   requestedDateValue: {
//     fontSize: 14,
//     color: PRIMARY_COLOR,
//     fontWeight: "700",
//   },

//   buttonRow: {
//     flexDirection: "row",
//     gap: 10,
//     marginTop: 5,
//   },

//   btn: {
//     flex: 1,
//     flexDirection: "row",
//     height: 44,
//     borderRadius: 10,
//     alignItems: "center",
//     justifyContent: "center",
//     gap: 6,
//   },

//   acceptBtn: {
//     backgroundColor: "#10B981",
//   },

//   rejectBtn: {
//     backgroundColor: "#FEF2F2",
//     borderWidth: 1,
//     borderColor: "#FECACA",
//   },

//   disabledBtn: {
//     opacity: 0.6,
//   },

//   buttonText: {
//     color: "#FFFFFF",
//     fontWeight: "700",
//     fontSize: 14,
//   },

//   rejectButtonText: {
//     color: "#EF4444",
//     fontWeight: "700",
//     fontSize: 14,
//   },

//   loaderContainer: {
//     flex: 1,
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   loadingText: {
//     marginTop: 12,
//     color: "#64748B",
//     fontSize: 14,
//   },

//   emptyContainer: {
//     flex: 1,
//     alignItems: "center",
//     justifyContent: "center",
//     paddingVertical: 80,
//     paddingHorizontal: 20,
//   },

//   emptyIconBg: {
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
//     color: "#334155",
//     marginBottom: 6,
//   },

//   emptySubtext: {
//     fontSize: 14,
//     color: "#94A3B8",
//     textAlign: "center",
//     lineHeight: 20,
//   },
// });

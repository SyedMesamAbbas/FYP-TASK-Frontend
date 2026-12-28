import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  StatusBar,
  RefreshControl,
} from "react-native";

import AsyncStorage from "@react-native-async-storage/async-storage";
import Icon from "react-native-vector-icons/MaterialIcons";

import {BASE_URL, apiFetch} from "../../config/api";
import colors from "../utils/colors";

const Notification = ({ navigation }) => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [totalRequests, setTotalRequests] = useState(0);
  const [processingId, setProcessingId] = useState(null);

  useEffect(() => {
    fetchRequests();
  }, []);

  // =====================================================
  // FETCH REQUESTS
  // =====================================================

  const fetchRequests = async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert("Error", "Authentication token not found. Please login again.");
        return;
      }

      const response = await apiFetch(
        `${BASE_URL}/Student/pre-reschedule-requests`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        }
      );

      const text = await response.text();

      console.log("REQUESTS RESPONSE:", text);

      let data = {};

      try {
        data = text ? JSON.parse(text) : {};
      } catch (parseError) {
        console.log("JSON PARSE ERROR:", parseError);
      }

      if (response.ok) {
        // Backend response:
        // {
        //   totalRequests: 2,
        //   requests: [...]
        // }

        const requestList = Array.isArray(data.requests)
          ? data.requests
          : [];

        setRequests(requestList);

        setTotalRequests(
          typeof data.totalRequests === "number"
            ? data.totalRequests
            : requestList.length
        );
      } else {
        setRequests([]);
        setTotalRequests(0);

        Alert.alert(
          "Error",
          data.message || text || "Failed to fetch requests"
        );
      }
    } catch (error) {
      console.log("FETCH ERROR:", error);

      Alert.alert("Error", error.message || "Something went wrong");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // =====================================================
  // REFRESH LIST
  // =====================================================

  const onRefresh = () => {
    fetchRequests(true);
  };

  // =====================================================
  // ACCEPT REQUEST CONFIRMATION
  // =====================================================

  const confirmAccept = (requestId, type) => {
    Alert.alert(
      "Confirm Accept",
      `Are you sure you want to accept this ${type.toLowerCase()} request?`,
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Accept",
          onPress: () => acceptRequest(requestId, type),
        },
      ]
    );
  };

  // =====================================================
  // ACCEPT REQUEST
  // =====================================================

  const acceptRequest = async (requestId, type) => {
    try {
      setProcessingId(requestId);

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert("Error", "Authentication token not found.");
        return;
      }

      const endpoint =
        type === "Reschedule"
          ? `accept-reschedule/${requestId}`
          : `accept-preschedule/${requestId}`;

      const response = await apiFetch(
        `${BASE_URL}/Student/${endpoint}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        }
      );

      const text = await response.text();

      console.log("ACCEPT RESPONSE:", text);

      let data = {};

      try {
        data = text ? JSON.parse(text) : {};
      } catch (parseError) {
        console.log("ACCEPT JSON PARSE ERROR:", parseError);
      }

      if (response.ok) {
        Alert.alert(
          "Success",
          data.message ||
            (type === "Reschedule"
              ? "Class Re-Scheduled Successfully"
              : "Class Pre-Scheduled Successfully")
        );

        await fetchRequests();
      } else {
        Alert.alert(
          "Error",
          data.message || text || "Failed to accept request"
        );
      }
    } catch (error) {
      console.log("ACCEPT ERROR:", error);

      Alert.alert("Error", error.message || "Something went wrong");
    } finally {
      setProcessingId(null);
    }
  };

  // =====================================================
  // REJECT REQUEST CONFIRMATION
  // =====================================================

  const confirmReject = (requestId) => {
    Alert.alert(
      "Confirm Reject",
      "Are you sure you want to reject this request?",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Reject",
          style: "destructive",
          onPress: () => rejectRequest(requestId),
        },
      ]
    );
  };

  // =====================================================
  // REJECT REQUEST
  // =====================================================

  const rejectRequest = async (requestId) => {
    try {
      setProcessingId(requestId);

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert("Error", "Authentication token not found.");
        return;
      }

      const response = await apiFetch(
        `${BASE_URL}/Student/reject-request/${requestId}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        }
      );

      const text = await response.text();

      console.log("REJECT RESPONSE:", text);

      let data = {};

      try {
        data = text ? JSON.parse(text) : {};
      } catch (parseError) {
        console.log("REJECT JSON PARSE ERROR:", parseError);
      }

      if (response.ok) {
        Alert.alert(
          "Success",
          data.message || "Request rejected successfully"
        );

        await fetchRequests();
      } else {
        Alert.alert(
          "Error",
          data.message || text || "Failed to reject request"
        );
      }
    } catch (error) {
      console.log("REJECT ERROR:", error);

      Alert.alert("Error", error.message || "Something went wrong");
    } finally {
      setProcessingId(null);
    }
  };

  // =====================================================
  // FORMAT DATE
  // =====================================================

  const formatDate = (date) => {
    if (!date) {
      return "Not available";
    }

    // DateOnly from backend normally comes as YYYY-MM-DD.
    // Avoid timezone conversion so the displayed date stays correct.

    const dateString = String(date).split("T")[0];
    const parts = dateString.split("-");

    if (parts.length === 3) {
      return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }

    return dateString;
  };

  // =====================================================
  // REQUEST ITEM
  // =====================================================

  const renderItem = ({ item }) => {
    const isReschedule = item.request_type === "Reschedule";

    const isProcessing = processingId === item.request_id;

    return (
      <View style={styles.card}>
        {/* CARD TOP BAR */}

        <View style={styles.cardHeader}>
          {/* TYPE BADGE */}

          <View
            style={[
              styles.typeBadge,
              isReschedule
                ? styles.typeBadgeReschedule
                : styles.typeBadgePreschedule,
            ]}
          >
            <Icon
              name={isReschedule ? "update" : "event-available"}
              size={13}
              color={isReschedule ? "#B45309" : "#4338CA"}
              style={styles.badgeIcon}
            />

            <Text
              style={[
                styles.typeText,
                isReschedule
                  ? styles.typeTextReschedule
                  : styles.typeTextPreschedule,
              ]}
            >
              {item.request_type || "Schedule Request"}
            </Text>
          </View>

          {/* STATUS */}

          <View style={styles.statusBadge}>
            <View style={styles.statusDot} />

            <Text style={styles.statusText}>
              {item.status === "AwaitingGroup" ? "Waiting for other members" : item.status || "Pending"}
            </Text>
          </View>
        </View>

        {/* TIME & DAY */}

        <View style={styles.timeContainer}>
          <Text style={styles.timeText}>
            {item.day || "Day not available"}, {item.time || "Time not available"}
          </Text>
        </View>

        {/* METADATA */}

        <View style={styles.infoContainer}>
          {/* ORIGINAL CLASS DATE */}

          <View style={styles.infoRow}>
            <Icon
              name="event-note"
              size={16}
              color="#64748B"
              style={styles.infoIcon}
            />

            <Text style={styles.infoLabel}>Original:</Text>

            <Text style={styles.infoValue}>
              {formatDate(item.original_class_date)}
            </Text>
          </View>

          {/* NEW CLASS DATE */}

          <View style={styles.infoRow}>
            <Icon
              name="event"
              size={16}
              color="#64748B"
              style={styles.infoIcon}
            />

            <Text style={styles.infoLabel}>New Date:</Text>

            <Text style={styles.newDateValue}>
              {formatDate(item.class_date)}
            </Text>
          </View>

          {/* TUTOR */}

          <View style={styles.infoRow}>
            <Icon
              name="person-outline"
              size={16}
              color="#64748B"
              style={styles.infoIcon}
            />

            <Text style={styles.infoLabel}>Tutor:</Text>

            <Text style={styles.infoValue}>
              {item.tutor_name || "Not available"}
            </Text>
          </View>

          {/* COURSE */}

          <View style={styles.infoRow}>
            <Icon
              name="auto-stories"
              size={16}
              color="#64748B"
              style={styles.infoIcon}
            />

            <Text style={styles.infoLabel}>Course:</Text>

            <Text style={styles.infoValue}>
              {item.course_name || "Not available"}
            </Text>
          </View>
        </View>

        {/* ACTION BUTTONS */}

        {item.status === "AwaitingGroup" ? null : (
        <View style={styles.buttonRow}>
            {/* ACCEPT */}
  
            <TouchableOpacity
              style={[
                styles.acceptBtn,
                isProcessing && styles.disabledBtn,
              ]}
              activeOpacity={0.8}
              disabled={isProcessing || processingId !== null}
              onPress={() =>
                confirmAccept(item.request_id, item.request_type)
              }
            >
              {isProcessing ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Icon name="check" size={16} color="#FFFFFF" />
  
                  <Text style={styles.acceptText}>Accept</Text>
                </>
              )}
            </TouchableOpacity>
  
            {/* REJECT */}
  
            <TouchableOpacity
              style={[
                styles.rejectBtn,
                isProcessing && styles.disabledBtn,
              ]}
              activeOpacity={0.8}
              disabled={isProcessing || processingId !== null}
              onPress={() => confirmReject(item.request_id)}
            >
              {isProcessing ? (
                <ActivityIndicator size="small" color="#EF4444" />
              ) : (
                <>
                  <Icon name="close" size={16} color="#EF4444" />
  
                  <Text style={styles.rejectText}>Reject</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  // =====================================================
  // MAIN UI
  // =====================================================

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor="#FFFFFF" barStyle="dark-content" />

      {/* HEADER */}

      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          activeOpacity={0.7}
          onPress={() => navigation.goBack()}
          hitSlop={{
            top: 10,
            bottom: 10,
            left: 10,
            right: 10,
          }}
        >
          <Icon name="arrow-back-ios" size={18} color="#0F172A" />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Image
            source={require("../../../assets/images/logo.png")}
            style={styles.logoImage}
          />

          <Text style={styles.logoText}>House of Tutor</Text>
        </View>

        <View style={{ width: 40 }} />
      </View>

      {/* TITLE & SUBTITLE */}

      <View style={styles.titleSection}>
        <Text style={styles.pageTitle}>Schedule Requests</Text>

        <Text style={styles.pageSubtitle}>
          Review and manage class pre-schedule and reschedule requests
        </Text>

        <Text style={styles.totalRequestsText}>
          {totalRequests} Pending Request{totalRequests === 1 ? "" : "s"}
        </Text>
      </View>

      {/* LOADING */}

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator
            size="large"
            color={colors.primary || "#4F46E5"}
          />

          <Text style={styles.loadingText}>
            Loading requests...
          </Text>
        </View>
      ) : (
        <FlatList
          data={requests}
          keyExtractor={(item, index) =>
            item.request_id
              ? item.request_id.toString()
              : index.toString()
          }
          renderItem={renderItem}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.primary || "#4F46E5"]}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconCircle}>
                <Icon
                  name="notifications-none"
                  size={40}
                  color="#94A3B8"
                />
              </View>

              <Text style={styles.emptyTitle}>
                No Pending Requests
              </Text>

              <Text style={styles.emptyText}>
                You don't have any reschedule or pre-schedule requests
                at the moment.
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

  // HEADER

  header: {
    height: 64,
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },

  backButton: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: "#F1F5F9",
    justifyContent: "center",
    alignItems: "center",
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

  logoText: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.primary || "#4F46E5",
    letterSpacing: -0.3,
  },

  titleSection: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 10,
  },

  pageTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.5,
  },

  pageSubtitle: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 4,
  },

  totalRequestsText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primary || "#4F46E5",
    marginTop: 10,
  },

  // LIST / LOADING / EMPTY

  listContainer: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 40,
    flexGrow: 1,
  },

  loadingContainer: {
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

  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 60,
    paddingHorizontal: 30,
  },

  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#E2E8F0",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },

  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1E293B",
  },

  emptyText: {
    textAlign: "center",
    marginTop: 8,
    color: "#64748B",
    fontSize: 14,
    lineHeight: 20,
  },

  // CARD

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",

    ...Platform.select({
      ios: {
        shadowColor: "#0F172A",
        shadowOffset: {
          width: 0,
          height: 4,
        },
        shadowOpacity: 0.05,
        shadowRadius: 12,
      },

      android: {
        elevation: 3,
      },
    }),
  },

  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },

  typeBadge: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },

  badgeIcon: {
    marginRight: 4,
  },

  typeBadgeReschedule: {
    backgroundColor: "#FEF3C7",
  },

  typeBadgePreschedule: {
    backgroundColor: "#EEF2FF",
  },

  typeText: {
    fontSize: 12,
    fontWeight: "700",
  },

  typeTextReschedule: {
    color: "#B45309",
  },

  typeTextPreschedule: {
    color: "#4338CA",
  },

  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFBEB",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },

  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#D97706",
    marginRight: 6,
  },

  statusText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#D97706",
  },

  timeContainer: {
    marginBottom: 14,
  },

  timeText: {
    fontSize: 17,
    fontWeight: "800",
    color: "#0F172A",
  },

  // METADATA

  infoContainer: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    padding: 12,
    gap: 10,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#F1F5F9",
  },

  infoRow: {
    flexDirection: "row",
    alignItems: "center",
  },

  infoIcon: {
    marginRight: 8,
  },

  infoLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#64748B",
    width: 75,
  },

  infoValue: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1E293B",
    flex: 1,
  },

  newDateValue: {
    fontSize: 13,
    fontWeight: "800",
    color: colors.primary || "#4F46E5",
    flex: 1,
  },

  // BUTTONS

  buttonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  acceptBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary || "#4F46E5",
    height: 42,
    borderRadius: 10,
  },

  rejectBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FCA5A5",
    height: 42,
    borderRadius: 10,
  },

  disabledBtn: {
    opacity: 0.6,
  },

  acceptText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
    marginLeft: 6,
  },

  rejectText: {
    color: "#EF4444",
    fontSize: 13,
    fontWeight: "700",
    marginLeft: 6,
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
//   Alert,
//   Image,
//   Platform,
//   StatusBar,
//   RefreshControl,
// } from "react-native";

// import AsyncStorage from "@react-native-async-storage/async-storage";
// import Icon from "react-native-vector-icons/MaterialIcons";

// import { BASE_URL } from "../../config/api";
// import colors from "../utils/colors";

// const Notification = ({ navigation }) => {
//   const [requests, setRequests] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [refreshing, setRefreshing] = useState(false);
//   const [totalRequests, setTotalRequests] = useState(0);
//   const [processingId, setProcessingId] = useState(null);

//   useEffect(() => {
//     fetchRequests();
//   }, []);

//   // =====================================================
//   // FETCH REQUESTS
//   // =====================================================

//   const fetchRequests = async (isRefresh = false) => {
//     try {
//       if (isRefresh) {
//         setRefreshing(true);
//       } else {
//         setLoading(true);
//       }

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         Alert.alert("Error", "Authentication token not found. Please login again.");
//         return;
//       }

//       const response = await fetch(
//         `${BASE_URL}/Student/pre-reschedule-requests`,
//         {
//           method: "GET",
//           headers: {
//             Authorization: `Bearer ${token}`,
//             Accept: "application/json",
//           },
//         }
//       );

//       const text = await response.text();

//       console.log("REQUESTS RESPONSE:", text);

//       let data = {};

//       try {
//         data = text ? JSON.parse(text) : {};
//       } catch (parseError) {
//         console.log("JSON PARSE ERROR:", parseError);
//       }

//       if (response.ok) {
//         // Backend response:
//         // {
//         //   totalRequests: 2,
//         //   requests: [...]
//         // }

//         const requestList = Array.isArray(data.requests)
//           ? data.requests
//           : [];

//         setRequests(requestList);

//         setTotalRequests(
//           typeof data.totalRequests === "number"
//             ? data.totalRequests
//             : requestList.length
//         );
//       } else {
//         setRequests([]);
//         setTotalRequests(0);

//         Alert.alert(
//           "Error",
//           data.message || text || "Failed to fetch requests"
//         );
//       }
//     } catch (error) {
//       console.log("FETCH ERROR:", error);

//       Alert.alert("Error", error.message || "Something went wrong");
//     } finally {
//       setLoading(false);
//       setRefreshing(false);
//     }
//   };

//   // =====================================================
//   // REFRESH LIST
//   // =====================================================

//   const onRefresh = () => {
//     fetchRequests(true);
//   };

//   // =====================================================
//   // ACCEPT REQUEST CONFIRMATION
//   // =====================================================

//   const confirmAccept = (requestId, type) => {
//     Alert.alert(
//       "Confirm Accept",
//       `Are you sure you want to accept this ${type.toLowerCase()} request?`,
//       [
//         {
//           text: "Cancel",
//           style: "cancel",
//         },
//         {
//           text: "Accept",
//           onPress: () => acceptRequest(requestId, type),
//         },
//       ]
//     );
//   };

//   // =====================================================
//   // ACCEPT REQUEST
//   // =====================================================

//   const acceptRequest = async (requestId, type) => {
//     try {
//       setProcessingId(requestId);

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         Alert.alert("Error", "Authentication token not found.");
//         return;
//       }

//       const endpoint =
//         type === "Reschedule"
//           ? `accept-reschedule/${requestId}`
//           : `accept-preschedule/${requestId}`;

//       const response = await fetch(
//         `${BASE_URL}/Student/${endpoint}`,
//         {
//           method: "POST",
//           headers: {
//             Authorization: `Bearer ${token}`,
//             Accept: "application/json",
//           },
//         }
//       );

//       const text = await response.text();

//       console.log("ACCEPT RESPONSE:", text);

//       let data = {};

//       try {
//         data = text ? JSON.parse(text) : {};
//       } catch (parseError) {
//         console.log("ACCEPT JSON PARSE ERROR:", parseError);
//       }

//       if (response.ok) {
//         Alert.alert(
//           "Success",
//           data.message ||
//             (type === "Reschedule"
//               ? "Class Re-Scheduled Successfully"
//               : "Class Pre-Scheduled Successfully")
//         );

//         await fetchRequests();
//       } else {
//         Alert.alert(
//           "Error",
//           data.message || text || "Failed to accept request"
//         );
//       }
//     } catch (error) {
//       console.log("ACCEPT ERROR:", error);

//       Alert.alert("Error", error.message || "Something went wrong");
//     } finally {
//       setProcessingId(null);
//     }
//   };

//   // =====================================================
//   // REJECT REQUEST CONFIRMATION
//   // =====================================================

//   const confirmReject = (requestId) => {
//     Alert.alert(
//       "Confirm Reject",
//       "Are you sure you want to reject this request?",
//       [
//         {
//           text: "Cancel",
//           style: "cancel",
//         },
//         {
//           text: "Reject",
//           style: "destructive",
//           onPress: () => rejectRequest(requestId),
//         },
//       ]
//     );
//   };

//   // =====================================================
//   // REJECT REQUEST
//   // =====================================================

//   const rejectRequest = async (requestId) => {
//     try {
//       setProcessingId(requestId);

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         Alert.alert("Error", "Authentication token not found.");
//         return;
//       }

//       const response = await fetch(
//         `${BASE_URL}/Student/reject-request/${requestId}`,
//         {
//           method: "POST",
//           headers: {
//             Authorization: `Bearer ${token}`,
//             Accept: "application/json",
//           },
//         }
//       );

//       const text = await response.text();

//       console.log("REJECT RESPONSE:", text);

//       let data = {};

//       try {
//         data = text ? JSON.parse(text) : {};
//       } catch (parseError) {
//         console.log("REJECT JSON PARSE ERROR:", parseError);
//       }

//       if (response.ok) {
//         Alert.alert(
//           "Success",
//           data.message || "Request rejected successfully"
//         );

//         await fetchRequests();
//       } else {
//         Alert.alert(
//           "Error",
//           data.message || text || "Failed to reject request"
//         );
//       }
//     } catch (error) {
//       console.log("REJECT ERROR:", error);

//       Alert.alert("Error", error.message || "Something went wrong");
//     } finally {
//       setProcessingId(null);
//     }
//   };

//   // =====================================================
//   // FORMAT DATE
//   // =====================================================

//   const formatDate = (date) => {
//     if (!date) {
//       return "Not available";
//     }

//     // DateOnly from backend normally comes as YYYY-MM-DD.
//     // Avoid timezone conversion so the displayed date stays correct.

//     const dateString = String(date).split("T")[0];
//     const parts = dateString.split("-");

//     if (parts.length === 3) {
//       return `${parts[2]}-${parts[1]}-${parts[0]}`;
//     }

//     return dateString;
//   };

//   // =====================================================
//   // REQUEST ITEM
//   // =====================================================

//   const renderItem = ({ item }) => {
//     const isReschedule = item.request_type === "Reschedule";

//     const isProcessing = processingId === item.request_id;

//     return (
//       <View style={styles.card}>
//         {/* CARD TOP BAR */}

//         <View style={styles.cardHeader}>
//           {/* TYPE BADGE */}

//           <View
//             style={[
//               styles.typeBadge,
//               isReschedule
//                 ? styles.typeBadgeReschedule
//                 : styles.typeBadgePreschedule,
//             ]}
//           >
//             <Icon
//               name={isReschedule ? "update" : "event-available"}
//               size={13}
//               color={isReschedule ? "#B45309" : "#4338CA"}
//               style={styles.badgeIcon}
//             />

//             <Text
//               style={[
//                 styles.typeText,
//                 isReschedule
//                   ? styles.typeTextReschedule
//                   : styles.typeTextPreschedule,
//               ]}
//             >
//               {item.request_type || "Schedule Request"}
//             </Text>
//           </View>

//           {/* STATUS */}

//           <View style={styles.statusBadge}>
//             <View style={styles.statusDot} />

//             <Text style={styles.statusText}>
//               {item.status || "Pending"}
//             </Text>
//           </View>
//         </View>

//         {/* TIME & DAY */}

//         <View style={styles.timeContainer}>
//           <Text style={styles.timeText}>
//             {item.day || "Day not available"}, {item.time || "Time not available"}
//           </Text>
//         </View>

//         {/* METADATA */}

//         <View style={styles.infoContainer}>
//           {/* ORIGINAL CLASS DATE */}

//           <View style={styles.infoRow}>
//             <Icon
//               name="event-note"
//               size={16}
//               color="#64748B"
//               style={styles.infoIcon}
//             />

//             <Text style={styles.infoLabel}>Original:</Text>

//             <Text style={styles.infoValue}>
//               {formatDate(item.original_class_date)}
//             </Text>
//           </View>

//           {/* NEW CLASS DATE */}

//           <View style={styles.infoRow}>
//             <Icon
//               name="event"
//               size={16}
//               color="#64748B"
//               style={styles.infoIcon}
//             />

//             <Text style={styles.infoLabel}>New Date:</Text>

//             <Text style={styles.newDateValue}>
//               {formatDate(item.class_date)}
//             </Text>
//           </View>

//           {/* TUTOR */}

//           <View style={styles.infoRow}>
//             <Icon
//               name="person-outline"
//               size={16}
//               color="#64748B"
//               style={styles.infoIcon}
//             />

//             <Text style={styles.infoLabel}>Tutor:</Text>

//             <Text style={styles.infoValue}>
//               {item.tutor_name || "Not available"}
//             </Text>
//           </View>

//           {/* COURSE */}

//           <View style={styles.infoRow}>
//             <Icon
//               name="auto-stories"
//               size={16}
//               color="#64748B"
//               style={styles.infoIcon}
//             />

//             <Text style={styles.infoLabel}>Course:</Text>

//             <Text style={styles.infoValue}>
//               {item.course_name || "Not available"}
//             </Text>
//           </View>
//         </View>

//         {/* ACTION BUTTONS */}

//         <View style={styles.buttonRow}>
//           {/* ACCEPT */}

//           <TouchableOpacity
//             style={[
//               styles.acceptBtn,
//               isProcessing && styles.disabledBtn,
//             ]}
//             activeOpacity={0.8}
//             disabled={isProcessing || processingId !== null}
//             onPress={() =>
//               confirmAccept(item.request_id, item.request_type)
//             }
//           >
//             {isProcessing ? (
//               <ActivityIndicator size="small" color="#FFFFFF" />
//             ) : (
//               <>
//                 <Icon name="check" size={16} color="#FFFFFF" />

//                 <Text style={styles.acceptText}>Accept</Text>
//               </>
//             )}
//           </TouchableOpacity>

//           {/* REJECT */}

//           <TouchableOpacity
//             style={[
//               styles.rejectBtn,
//               isProcessing && styles.disabledBtn,
//             ]}
//             activeOpacity={0.8}
//             disabled={isProcessing || processingId !== null}
//             onPress={() => confirmReject(item.request_id)}
//           >
//             {isProcessing ? (
//               <ActivityIndicator size="small" color="#EF4444" />
//             ) : (
//               <>
//                 <Icon name="close" size={16} color="#EF4444" />

//                 <Text style={styles.rejectText}>Reject</Text>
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
//       <StatusBar backgroundColor="#FFFFFF" barStyle="dark-content" />

//       {/* HEADER */}

//       <View style={styles.header}>
//         <TouchableOpacity
//           style={styles.backButton}
//           activeOpacity={0.7}
//           onPress={() => navigation.goBack()}
//           hitSlop={{
//             top: 10,
//             bottom: 10,
//             left: 10,
//             right: 10,
//           }}
//         >
//           <Icon name="arrow-back-ios" size={18} color="#0F172A" />
//         </TouchableOpacity>

//         <View style={styles.headerCenter}>
//           <Image
//             source={require("../../../assets/images/logo.png")}
//             style={styles.logoImage}
//           />

//           <Text style={styles.logoText}>House of Tutor</Text>
//         </View>

//         <View style={{ width: 40 }} />
//       </View>

//       {/* TITLE & SUBTITLE */}

//       <View style={styles.titleSection}>
//         <Text style={styles.pageTitle}>Schedule Requests</Text>

//         <Text style={styles.pageSubtitle}>
//           Review and manage class pre-schedule and reschedule requests
//         </Text>

//         <Text style={styles.totalRequestsText}>
//           {totalRequests} Pending Request{totalRequests === 1 ? "" : "s"}
//         </Text>
//       </View>

//       {/* LOADING */}

//       {loading ? (
//         <View style={styles.loadingContainer}>
//           <ActivityIndicator
//             size="large"
//             color={colors.primary || "#4F46E5"}
//           />

//           <Text style={styles.loadingText}>
//             Loading requests...
//           </Text>
//         </View>
//       ) : (
//         <FlatList
//           data={requests}
//           keyExtractor={(item, index) =>
//             item.request_id
//               ? item.request_id.toString()
//               : index.toString()
//           }
//           renderItem={renderItem}
//           contentContainerStyle={styles.listContainer}
//           showsVerticalScrollIndicator={false}
//           refreshControl={
//             <RefreshControl
//               refreshing={refreshing}
//               onRefresh={onRefresh}
//               colors={[colors.primary || "#4F46E5"]}
//             />
//           }
//           ListEmptyComponent={
//             <View style={styles.emptyContainer}>
//               <View style={styles.emptyIconCircle}>
//                 <Icon
//                   name="notifications-none"
//                   size={40}
//                   color="#94A3B8"
//                 />
//               </View>

//               <Text style={styles.emptyTitle}>
//                 No Pending Requests
//               </Text>

//               <Text style={styles.emptyText}>
//                 You don't have any reschedule or pre-schedule requests
//                 at the moment.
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

//   // HEADER

//   header: {
//     height: 64,
//     backgroundColor: "#FFFFFF",
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     paddingHorizontal: 20,
//     borderBottomWidth: 1,
//     borderBottomColor: "#F1F5F9",
//   },

//   backButton: {
//     width: 40,
//     height: 40,
//     borderRadius: 10,
//     backgroundColor: "#F1F5F9",
//     justifyContent: "center",
//     alignItems: "center",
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

//   logoText: {
//     fontSize: 15,
//     fontWeight: "700",
//     color: colors.primary || "#4F46E5",
//     letterSpacing: -0.3,
//   },

//   titleSection: {
//     paddingHorizontal: 20,
//     paddingTop: 20,
//     paddingBottom: 10,
//   },

//   pageTitle: {
//     fontSize: 24,
//     fontWeight: "800",
//     color: "#0F172A",
//     letterSpacing: -0.5,
//   },

//   pageSubtitle: {
//     fontSize: 13,
//     color: "#64748B",
//     marginTop: 4,
//   },

//   totalRequestsText: {
//     fontSize: 12,
//     fontWeight: "700",
//     color: colors.primary || "#4F46E5",
//     marginTop: 10,
//   },

//   // LIST / LOADING / EMPTY

//   listContainer: {
//     paddingHorizontal: 20,
//     paddingTop: 8,
//     paddingBottom: 40,
//     flexGrow: 1,
//   },

//   loadingContainer: {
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

//   emptyContainer: {
//     alignItems: "center",
//     justifyContent: "center",
//     paddingTop: 60,
//     paddingHorizontal: 30,
//   },

//   emptyIconCircle: {
//     width: 72,
//     height: 72,
//     borderRadius: 36,
//     backgroundColor: "#E2E8F0",
//     justifyContent: "center",
//     alignItems: "center",
//     marginBottom: 16,
//   },

//   emptyTitle: {
//     fontSize: 18,
//     fontWeight: "700",
//     color: "#1E293B",
//   },

//   emptyText: {
//     textAlign: "center",
//     marginTop: 8,
//     color: "#64748B",
//     fontSize: 14,
//     lineHeight: 20,
//   },

//   // CARD

//   card: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 16,
//     padding: 18,
//     marginBottom: 16,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",

//     ...Platform.select({
//       ios: {
//         shadowColor: "#0F172A",
//         shadowOffset: {
//           width: 0,
//           height: 4,
//         },
//         shadowOpacity: 0.05,
//         shadowRadius: 12,
//       },

//       android: {
//         elevation: 3,
//       },
//     }),
//   },

//   cardHeader: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     marginBottom: 12,
//   },

//   typeBadge: {
//     flexDirection: "row",
//     alignItems: "center",
//     borderRadius: 20,
//     paddingHorizontal: 10,
//     paddingVertical: 5,
//   },

//   badgeIcon: {
//     marginRight: 4,
//   },

//   typeBadgeReschedule: {
//     backgroundColor: "#FEF3C7",
//   },

//   typeBadgePreschedule: {
//     backgroundColor: "#EEF2FF",
//   },

//   typeText: {
//     fontSize: 12,
//     fontWeight: "700",
//   },

//   typeTextReschedule: {
//     color: "#B45309",
//   },

//   typeTextPreschedule: {
//     color: "#4338CA",
//   },

//   statusBadge: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#FFFBEB",
//     paddingHorizontal: 8,
//     paddingVertical: 4,
//     borderRadius: 12,
//   },

//   statusDot: {
//     width: 6,
//     height: 6,
//     borderRadius: 3,
//     backgroundColor: "#D97706",
//     marginRight: 6,
//   },

//   statusText: {
//     fontSize: 11,
//     fontWeight: "700",
//     color: "#D97706",
//   },

//   timeContainer: {
//     marginBottom: 14,
//   },

//   timeText: {
//     fontSize: 17,
//     fontWeight: "800",
//     color: "#0F172A",
//   },

//   // METADATA

//   infoContainer: {
//     backgroundColor: "#F8FAFC",
//     borderRadius: 12,
//     padding: 12,
//     gap: 10,
//     marginBottom: 16,
//     borderWidth: 1,
//     borderColor: "#F1F5F9",
//   },

//   infoRow: {
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   infoIcon: {
//     marginRight: 8,
//   },

//   infoLabel: {
//     fontSize: 13,
//     fontWeight: "600",
//     color: "#64748B",
//     width: 75,
//   },

//   infoValue: {
//     fontSize: 13,
//     fontWeight: "600",
//     color: "#1E293B",
//     flex: 1,
//   },

//   newDateValue: {
//     fontSize: 13,
//     fontWeight: "800",
//     color: colors.primary || "#4F46E5",
//     flex: 1,
//   },

//   // BUTTONS

//   buttonRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     gap: 12,
//   },

//   acceptBtn: {
//     flex: 1,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     backgroundColor: colors.primary || "#4F46E5",
//     height: 42,
//     borderRadius: 10,
//   },

//   rejectBtn: {
//     flex: 1,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     backgroundColor: "#FEF2F2",
//     borderWidth: 1,
//     borderColor: "#FCA5A5",
//     height: 42,
//     borderRadius: 10,
//   },

//   disabledBtn: {
//     opacity: 0.6,
//   },

//   acceptText: {
//     color: "#FFFFFF",
//     fontSize: 13,
//     fontWeight: "700",
//     marginLeft: 6,
//   },

//   rejectText: {
//     color: "#EF4444",
//     fontSize: 13,
//     fontWeight: "700",
//     marginLeft: 6,
//   },
// });

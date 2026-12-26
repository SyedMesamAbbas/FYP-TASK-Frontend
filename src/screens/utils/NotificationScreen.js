import React, { useCallback, useState } from "react";
import { ActivityIndicator, Alert, FlatList, RefreshControl, SafeAreaView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import { useFocusEffect } from "@react-navigation/native";
import colors from "./colors";
import { useNotifications } from "../../context/NotificationContext";
import { getMyNotifications, markAllNotificationsRead, markNotificationRead } from "../../services/notificationApi";

// Which make-up list role the notification opens as (tutor sees all students).
const roleFor = navigation => {
  const names = navigation.getState?.()?.routeNames || [];
  if (names.includes("TutorGroups")) return "tutor";
  if (names.includes("StudentGroup")) return "student";
  return "parent";
};

const typeInfo = {
  TutorRecommendation: ["Recommendation", "thumb-up"],
  NewTutorRequest: ["Tutor request", "school"],
  RequestAccepted: ["Request", "check-circle-outline"],
  RequestRejected: ["Request", "highlight-off"],
  UpcomingClassReminder: ["Class reminder", "event"],
  ClassRescheduled: ["Schedule update", "update"],
  PaymentRecorded: ["Payment", "payments"],
  PaymentConfirmed: ["Payment", "verified"],
  MakeupScheduled: ["Make-up class", "event-repeat"],
  MakeupCancelled: ["Make-up class", "event-busy"],
  AssessmentCreated: ["Assessment", "quiz"],
  AssignmentPublished: ["Assignment", "assignment"],
  AssignmentDeadline: ["Assignment deadline", "alarm"],
  AssignmentSubmitted: ["Submission", "upload-file"],
  AssignmentReviewed: ["Submission", "rate-review"],
  ResultPublished: ["Result", "grade"],
  AssessmentFailed: ["Result", "error-outline"],
  MarksCorrected: ["Result", "edit"],
  PerformanceBelowThreshold: ["Performance", "trending-down"],
  MonthlyReportAvailable: ["Monthly report", "insights"],
  // Attendance verification (tutor submits, student accepts / rejects)
  AttendanceSubmitted: ["Attendance", "fact-check"],
  AttendanceAccepted: ["Attendance", "task-alt"],
  AttendanceRejected: ["Attendance", "report-problem"],
};

// Assessment notifications open the matching screen with the parameters it expects.
const academicTarget = (route, id) => {
  switch (route) {
    case "StudentAssessment": return ["StudentAssessmentDetail", { assessmentId: id }];
    case "TutorAssessment": return ["TutorAssessmentDetail", { assessmentId: id }];
    case "ParentAcademic": return ["AcademicDashboard", { path: `academics/parent/children/${id}`, title: "Child Progress" }];
    default: return null;
  }
};

export default function NotificationScreen({ navigation }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const { refreshUnreadCount } = useNotifications();

  const load = useCallback(async (pull = false) => {
    pull ? setRefreshing(true) : setLoading(true);
    try {
      const data = await getMyNotifications();
      setItems(Array.isArray(data?.notifications) ? data.notifications : []);
      await refreshUnreadCount();
    } catch (error) {
      Alert.alert("Could not load notifications", error.message || "Please try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [refreshUnreadCount]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const markAll = async () => {
    try {
      await markAllNotificationsRead();
      setItems((current) => current.map((item) => ({ ...item, isRead: true, readAt: new Date().toISOString() })));
      await refreshUnreadCount();
    } catch (error) {
      Alert.alert("Unable to update", error.message || "Please try again.");
    }
  };

  const routeFor = (item) => {
    if (item.notificationType === "TutorReplacement") {
      const names = navigation.getState?.()?.routeNames || [];
      if (names.includes("TutorReplacementAssignments")) return "TutorReplacementAssignments";
      if (names.includes("AdminTutorReplacement")) return "AdminTutorReplacement";
      if (names.includes("ParentChildReplacement")) return "ParentChildReplacement";
      return "StudentTutorReplacement";
    }
    // Earnings are a tab of the tutor payment screen.
    if (item.actionRoute === "TutorEarnings") return "PaymentScreen";
    if (item.actionRoute) return item.actionRoute;
    switch (item.notificationType) {
      case "NewTutorRequest": return "TutorStudentRequest";
      case "RequestAccepted":
      case "RequestRejected": return "StudentAllClasses";
      case "UpcomingClassReminder":
      case "ClassRescheduled": return "StudentAllClasses";
      case "PaymentRecorded":
      case "PaymentConfirmed": return "StudentFee";
      // Attendance: students verify, tutors review what was accepted/rejected.
      case "AttendanceSubmitted": return "StudentAttendanceVerify";
      case "AttendanceAccepted":
      case "AttendanceRejected": return "TutorAttendanceHistory";
      default: return null;
    }
  };

  const openItem = async (item) => {
    setBusyId(item.notificationId);
    try {
      if (!item.isRead) {
        await markNotificationRead(item.notificationId);
        setItems((current) => current.map((n) => n.notificationId === item.notificationId ? { ...n, isRead: true, readAt: new Date().toISOString() } : n));
        await refreshUnreadCount();
      }
      const target = routeFor(item);
      const routeNames = navigation.getState?.()?.routeNames || [];
      const academic = item.actionId ? academicTarget(target, item.actionId) : null;
      if (academic && routeNames.includes(academic[0])) {
        navigation.navigate(academic[0], academic[1]);
      } else if (target && routeNames.includes(target)) {
        const params = item.actionRoute === "TutorEarnings"
          ? { tab: "earnings" }
          : target === "ParentChildReplacement" && item.actionId
          ? { studentId: item.actionId }
          : target === "ParentChildFee" && item.actionId
          ? { studentId: item.actionId }
          : target === "MakeupDetail" && item.actionId
            ? { makeupClassId: item.actionId, role: roleFor(navigation) }
            : target === "StudentAttendanceVerify" && item.actionId
              ? { attendanceId: item.actionId }
              : target === "TutorAttendanceHistory" && item.actionId
                ? { attendanceId: item.actionId }
                : item.actionId ? { requestId: item.actionId } : undefined;
        navigation.navigate(target, params);
      } else if (target && target === "StudentFee" && routeNames.includes("ParentChildFee")) navigation.navigate("Dashboard");
    } catch (error) {
      Alert.alert("Unable to open notification", error.message || "Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const renderItem = ({ item }) => {
    const [category, icon] = typeInfo[item.notificationType] || ["Notification", "notifications"];
    const date = item.createdAt ? new Date(item.createdAt).toLocaleString() : "";
    return (
      <TouchableOpacity onPress={() => openItem(item)} activeOpacity={0.8} style={[styles.card, !item.isRead && styles.unreadCard]}>
        <View style={[styles.iconWrap, !item.isRead && styles.iconWrapUnread]}><Icon name={icon} size={21} color={colors.primary || "#1E8E7E"} /></View>
        <View style={styles.copy}>
          <View style={styles.titleRow}>
            <Text style={styles.title} numberOfLines={2}>{item.title}</Text>
            {!item.isRead && <View style={styles.unreadDot} />}
          </View>
          <Text style={styles.message}>{item.message}</Text>
          <View style={styles.metaRow}>
            <Text style={styles.category}>{category}</Text>
            <Text style={styles.date}>{date}</Text>
          </View>
        </View>
        {busyId === item.notificationId ? <ActivityIndicator size="small" color={colors.primary || "#1E8E7E"} /> : <Icon name="chevron-right" size={20} color="#94A3B8" />}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle="dark-content" backgroundColor="#F7F9FC" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back}><Icon name="arrow-back" size={22} color="#1F2937" /></TouchableOpacity>
        <View style={styles.headerCopy}><Text style={styles.heading}>Notifications</Text><Text style={styles.subheading}>Updates for your House of Tutor account</Text></View>
        <TouchableOpacity onPress={markAll} disabled={!items.some((item) => !item.isRead)}><Text style={[styles.markAll, !items.some((item) => !item.isRead) && styles.disabled]}>Mark all read</Text></TouchableOpacity>
      </View>
      {loading ? <View style={styles.center}><ActivityIndicator size="large" color={colors.primary || "#1E8E7E"} /><Text style={styles.stateText}>Loading notifications…</Text></View> : (
        <FlatList data={items} keyExtractor={(item) => String(item.notificationId)} renderItem={renderItem}
          contentContainerStyle={items.length ? styles.list : styles.emptyList}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={colors.primary || "#1E8E7E"} />}
          ListEmptyComponent={<View style={styles.empty}><View style={styles.emptyIcon}><Icon name="notifications-none" size={34} color="#64748B" /></View><Text style={styles.emptyTitle}>You’re all caught up</Text><Text style={styles.stateText}>New requests, class updates and payments will appear here.</Text></View>}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F7F9FC" }, header: { minHeight: 76, paddingHorizontal: 16, paddingVertical: 12, flexDirection: "row", alignItems: "center", backgroundColor: "#FFFFFF", borderBottomWidth: 1, borderBottomColor: "#E8EDF3" },
  back: { width: 38, height: 40, justifyContent: "center" }, headerCopy: { flex: 1 }, heading: { fontSize: 20, fontWeight: "800", color: "#172033" }, subheading: { marginTop: 2, fontSize: 11, color: "#64748B" }, markAll: { color: colors.primary || "#1E8E7E", fontWeight: "700", fontSize: 12 }, disabled: { color: "#A8B1BF" },
  list: { padding: 14, paddingBottom: 30 }, card: { backgroundColor: "#FFFFFF", padding: 14, marginBottom: 10, borderRadius: 15, flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: "#E9EEF4", shadowColor: "#0F172A", shadowOpacity: 0.035, shadowRadius: 6, elevation: 1 }, unreadCard: { borderColor: "#BFE7DE", backgroundColor: "#FCFFFE" },
  iconWrap: { width: 42, height: 42, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "#F0F4F7", marginRight: 12 }, iconWrapUnread: { backgroundColor: "#E2F5F0" }, copy: { flex: 1, paddingRight: 9 }, titleRow: { flexDirection: "row", alignItems: "center" }, title: { flex: 1, color: "#1F2937", fontWeight: "750", fontSize: 14 }, unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary || "#1E8E7E", marginLeft: 7 }, message: { color: "#526071", fontSize: 12, lineHeight: 18, marginTop: 4 }, metaRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 9 }, category: { color: colors.primary || "#1E8E7E", fontWeight: "700", fontSize: 10 }, date: { color: "#8792A1", fontSize: 10, flexShrink: 1, textAlign: "right", marginLeft: 8 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" }, stateText: { color: "#64748B", fontSize: 13, textAlign: "center", lineHeight: 20 }, emptyList: { flexGrow: 1, justifyContent: "center", padding: 26 }, empty: { alignItems: "center" }, emptyIcon: { width: 72, height: 72, borderRadius: 24, backgroundColor: "#E9EEF4", alignItems: "center", justifyContent: "center", marginBottom: 16 }, emptyTitle: { color: "#243044", fontSize: 17, fontWeight: "800", marginBottom: 6 },
});

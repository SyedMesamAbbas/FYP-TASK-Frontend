import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import { useFocusEffect } from "@react-navigation/native";
import colors from "./colors";
import { useNotifications } from "../../context/NotificationContext";
import {
  getMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../../services/notificationApi";

const PRIMARY = colors?.primary || "#168779";

const PALETTE = {
  teal: PRIMARY,
  tealDark: "#0F665B",
  tealSoft: "#E3F4F1",
  tealBorder: "#B4DFD7",
  bg: "#F3F7F6",
  surface: "#FFFFFF",
  surfaceAlt: "#F8FBFA",
  border: "#E2ECE9",
  text: "#17312E",
  textSecondary: "#546864",
  textMuted: "#7B8D89",
};

// Which make-up list role the notification opens as (tutor sees all students).
const roleFor = (navigation) => {
  const names = navigation.getState?.()?.routeNames || [];
  if (names.includes("TutorGroups")) return "tutor";
  if (names.includes("StudentGroup")) return "student";
  return "parent";
};

const typeInfo = {
  PasswordReset: ["Account", "lock-reset"],
  SupportReply: ["Support", "support-agent"],
  ParentMessage: ["Message", "forum"],
  StudyMaterial: ["Study material", "folder-open"],
  FeedbackReply: ["Feedback", "rate-review"],
  Announcement: ["Announcement", "campaign"],
  TutorLeave: ["Schedule", "beach-access"],
  TutorMonitoring: ["Account", "admin-panel-settings"],
  LessonPlan: ["Lesson plan", "menu-book"],
  ClassFeedback: ["Class feedback", "fact-check"],
  StudyReminder: ["Study plan", "event-available"],
  StudyRecommendation: ["Study advice", "school"],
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
  TutorWarning: ["Tutor record", "report-problem"],
  ClassArrival: ["Class", "where-to-vote"],
  FeeChoice: ["Fee", "request-quote"],
};

// Assessment notifications open the matching screen with the parameters it expects.
const academicTarget = (route, id) => {
  switch (route) {
    case "SupportTicketDetail":
      return ["SupportTicketDetail", { ticketId: id }];
    case "ParentChatThread":
      return ["ParentChatThread", { otherUserId: id }];
    case "FeedbackDetail":
      return ["FeedbackDetail", { id }];
    case "StudentMaterials":
      return ["StudentMaterials", undefined];
    case "StudentAssessment":
      return ["StudentAssessmentDetail", { assessmentId: id }];
    case "TutorAssessment":
      return ["TutorAssessmentDetail", { assessmentId: id }];
    case "TopicStudy":
      return ["TopicStudy", undefined];
    case "TutorTopicRequests":
      return ["TutorStudentRequest", undefined];
    case "TutorRestrictions":
      return ["TutorHome", undefined];
    case "StudentRestrictions":
      return ["StudentHome", undefined];
    case "AdminRestrictions":
      return ["AdminTutorMonitoring", { tab: "Restrictions" }];
    case "TopicFeedback":
      return ["MyFeedback", { tab: "Topics" }];
    case "ClassFeedbackDetail":
      return ["ClassFeedbackDetail", { feedbackId: id }];
    case "ParentClassFeedback":
      return ["ClassFeedbackHistory", { role: "parent", studentId: id }];
    case "LessonDetail":
      return ["LessonDetail", { lessonId: id }];
    case "LearningGoal":
      return ["GoalDetail", { goalId: id }];
    case "StudentFinalQuiz":
      return ["StudentFinalQuiz", { quizId: id }];
    case "StudentFinalQuizPerformance":
      return ["FinalQuizPerformance", { quizId: id }];
    case "TutorFinalQuizPerformance":
      return ["FinalQuizPerformance", { attemptId: id }];
    case "ParentAcademic":
      return [
        "AcademicDashboard",
        { path: `academics/parent/children/${id}`, title: "Child Progress" },
      ];
    default:
      return null;
  }
};

export default function NotificationScreen({ navigation }) {
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState("All"); // "All" | "Unread"
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const { refreshUnreadCount } = useNotifications();

  const load = useCallback(
    async (pull = false) => {
      pull ? setRefreshing(true) : setLoading(true);
      try {
        const data = await getMyNotifications();
        setItems(Array.isArray(data?.notifications) ? data.notifications : []);
        await refreshUnreadCount();
      } catch (error) {
        Alert.alert(
          "Could not load notifications",
          error?.message || "Please try again."
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [refreshUnreadCount]
  );

  useFocusEffect(
    useCallback(() => {
      load(false);
    }, [load])
  );

  const unreadCount = useMemo(
    () => items.filter((item) => !item.isRead).length,
    [items]
  );

  const visibleItems = useMemo(
    () => (filter === "Unread" ? items.filter((item) => !item.isRead) : items),
    [items, filter]
  );

  const markAll = async () => {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      const nowIso = new Date().toISOString();
      setItems((current) =>
        current.map((item) => ({ ...item, isRead: true, readAt: nowIso }))
      );
      await refreshUnreadCount();
    } catch (error) {
      Alert.alert(
        "Unable to update",
        error?.message || "Please try again."
      );
    } finally {
      setMarkingAll(false);
    }
  };

  const routeFor = (item) => {
    if (item.notificationType === "TutorReplacement") {
      const names = navigation.getState?.()?.routeNames || [];
      if (names.includes("TutorReplacementAssignments"))
        return "TutorReplacementAssignments";
      if (names.includes("AdminTutorReplacement"))
        return "AdminTutorReplacement";
      if (names.includes("ParentChildReplacement"))
        return "ParentChildReplacement";
      return "StudentTutorReplacement";
    }
    // Earnings are a tab of the tutor payment screen.
    if (item.actionRoute === "TutorEarnings") return "PaymentScreen";
    if (item.actionRoute) return item.actionRoute;
    switch (item.notificationType) {
      case "NewTutorRequest":
        return "TutorStudentRequest";
      case "RequestAccepted":
      case "RequestRejected":
        return "StudentAllClasses";
      case "UpcomingClassReminder":
      case "ClassRescheduled":
        return "StudentAllClasses";
      case "PaymentRecorded":
      case "PaymentConfirmed":
        return "StudentFee";
      // Attendance: students verify, tutors review what was accepted/rejected.
      case "AttendanceSubmitted":
        return "StudentAttendanceVerify";
      case "AttendanceAccepted":
      case "AttendanceRejected":
        return "TutorAttendanceHistory";
      default:
        return null;
    }
  };

  const openItem = async (item) => {
    if (busyId) return;
    setBusyId(item.notificationId);
    try {
      if (!item.isRead) {
        await markNotificationRead(item.notificationId);
        const nowIso = new Date().toISOString();
        setItems((current) =>
          current.map((n) =>
            n.notificationId === item.notificationId
              ? { ...n, isRead: true, readAt: nowIso }
              : n
          )
        );
        await refreshUnreadCount();
      }
      const target = routeFor(item);
      const routeNames = navigation.getState?.()?.routeNames || [];
      const academic = item.actionId
        ? academicTarget(target, item.actionId)
        : null;
      if (academic && routeNames.includes(academic[0])) {
        navigation.navigate(academic[0], academic[1]);
      } else if (target && routeNames.includes(target)) {
        const params =
          item.actionRoute === "TutorEarnings"
            ? { tab: "earnings" }
            : target === "AdminTutorMonitoring" && item.title === "Disputed class report"
            ? { tab: "Reports" }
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
            : item.actionId
            ? { requestId: item.actionId }
            : undefined;
        navigation.navigate(target, params);
      } else if (target === "StudentFee" && routeNames.includes("ParentChildFee")) {
        navigation.navigate("Dashboard");
      }
    } catch (error) {
      Alert.alert(
        "Unable to open notification",
        error?.message || "Please try again."
      );
    } finally {
      setBusyId(null);
    }
  };

  const renderItem = ({ item }) => {
    const [category, icon] = typeInfo[item.notificationType] || [
      "Notification",
      "notifications",
    ];
    const date = item.createdAt ? new Date(item.createdAt).toLocaleString() : "";
    const isUnread = !item.isRead;
    const isBusy = busyId === item.notificationId;

    return (
      <TouchableOpacity
        onPress={() => openItem(item)}
        activeOpacity={0.82}
        accessibilityRole="button"
        style={[
          styles.card,
          isTablet && styles.responsiveContainer,
          isUnread && styles.unreadCard,
        ]}
      >
        <View style={[styles.iconWrap, isUnread && styles.iconWrapUnread]}>
          <Icon
            name={icon}
            size={21}
            color={isUnread ? PALETTE.tealDark : PALETTE.textSecondary}
          />
        </View>

        <View style={styles.copy}>
          <View style={styles.titleRow}>
            <Text
              style={[styles.title, isUnread && styles.titleUnread]}
              numberOfLines={2}
            >
              {item.title}
            </Text>
            {isUnread && <View style={styles.unreadDot} />}
          </View>

          <Text style={styles.message} numberOfLines={3}>
            {item.message}
          </Text>

          <View style={styles.metaRow}>
            <View style={[styles.categoryChip, isUnread && styles.categoryChipUnread]}>
              <Text
                style={[
                  styles.category,
                  isUnread && styles.categoryUnread,
                ]}
              >
                {category}
              </Text>
            </View>
            <Text style={styles.date} numberOfLines={1}>
              {date}
            </Text>
          </View>
        </View>

        <View style={styles.trailing}>
          {isBusy ? (
            <ActivityIndicator size="small" color={PALETTE.teal} />
          ) : (
            <Icon name="chevron-right" size={20} color={PALETTE.textMuted} />
          )}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle="dark-content" backgroundColor={PALETTE.surface} />

      {/* Header */}
      <View style={styles.header}>
        <View style={[styles.headerInner, isTablet && styles.responsiveContainer]}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.iconBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Icon name="arrow-back" size={21} color={PALETTE.text} />
          </TouchableOpacity>

          <View style={styles.headerCopy}>
            <View style={styles.headingRow}>
              <Text style={styles.heading} numberOfLines={1}>
                Notifications
              </Text>
              {unreadCount > 0 && (
                <View style={styles.countBadge}>
                  <Text style={styles.countBadgeText}>{unreadCount}</Text>
                </View>
              )}
            </View>
            <Text style={styles.subheading} numberOfLines={1}>
              Updates for your House of Tutor account
            </Text>
          </View>

          <TouchableOpacity
            onPress={markAll}
            disabled={unreadCount === 0 || markingAll}
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
            accessibilityRole="button"
            accessibilityState={{ disabled: unreadCount === 0 || markingAll }}
            style={styles.markAllBtn}
          >
            <Text
              style={[
                styles.markAll,
                (unreadCount === 0 || markingAll) && styles.disabled,
              ]}
            >
              {markingAll ? "Saving…" : "Mark all read"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Filter Bar */}
      {!loading && items.length > 0 && (
        <View style={styles.filterBar}>
          <View style={[styles.filterInner, isTablet && styles.responsiveContainer]}>
            {[
              { key: "All", label: `All (${items.length})` },
              { key: "Unread", label: `Unread (${unreadCount})` },
            ].map((tab) => {
              const active = filter === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  onPress={() => setFilter(tab.key)}
                  activeOpacity={0.8}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={[styles.filterPill, active && styles.filterPillActive]}
                >
                  <Text
                    style={[
                      styles.filterText,
                      active && styles.filterTextActive,
                    ]}
                  >
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={PALETTE.teal} />
          <Text style={styles.stateText}>Loading notifications…</Text>
        </View>
      ) : (
        <FlatList
          data={visibleItems}
          keyExtractor={(item) => String(item.notificationId)}
          renderItem={renderItem}
          contentContainerStyle={[
            visibleItems.length ? styles.list : styles.emptyList,
            isTablet && styles.listTablet,
          ]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => load(true)}
              tintColor={PALETTE.teal}
              colors={[PALETTE.teal]}
            />
          }
          ListEmptyComponent={
            <View style={[styles.emptyCard, isTablet && styles.emptyCardTablet]}>
              <View style={styles.emptyIcon}>
                <Icon
                  name={filter === "Unread" ? "done-all" : "notifications-none"}
                  size={32}
                  color={PALETTE.teal}
                />
              </View>
              <Text style={styles.emptyTitle}>
                {filter === "Unread"
                  ? "No unread notifications"
                  : "You’re all caught up"}
              </Text>
              <Text style={styles.stateText}>
                {filter === "Unread"
                  ? "Switch to All to review your earlier updates."
                  : "New requests, class updates, and payments will appear here."}
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: PALETTE.bg,
  },
  responsiveContainer: {
    width: "100%",
    maxWidth: 740,
    alignSelf: "center",
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: PALETTE.surface,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.border,
  },
  headerInner: {
    flexDirection: "row",
    alignItems: "center",
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: PALETTE.surfaceAlt,
    borderWidth: 1,
    borderColor: PALETTE.border,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCopy: {
    flex: 1,
    marginHorizontal: 12,
  },
  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  heading: {
    fontSize: 19,
    fontWeight: "800",
    color: PALETTE.text,
    letterSpacing: -0.2,
  },
  countBadge: {
    minWidth: 22,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: PALETTE.teal,
    alignItems: "center",
  },
  countBadgeText: {
    color: PALETTE.surface,
    fontSize: 11,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  subheading: {
    marginTop: 2,
    fontSize: 12,
    color: PALETTE.textMuted,
  },
  markAllBtn: {
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  markAll: {
    color: PALETTE.teal,
    fontWeight: "700",
    fontSize: 12.5,
  },
  disabled: {
    color: PALETTE.textMuted,
    opacity: 0.65,
  },
  filterBar: {
    backgroundColor: PALETTE.surface,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.border,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  filterInner: {
    flexDirection: "row",
    gap: 8,
  },
  filterPill: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: PALETTE.surfaceAlt,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  filterPillActive: {
    backgroundColor: PALETTE.tealSoft,
    borderColor: PALETTE.tealBorder,
  },
  filterText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: PALETTE.textSecondary,
    fontVariant: ["tabular-nums"],
  },
  filterTextActive: {
    color: PALETTE.tealDark,
    fontWeight: "700",
  },
  list: {
    padding: 16,
    paddingBottom: 32,
  },
  listTablet: {
    alignItems: "center",
  },
  card: {
    backgroundColor: PALETTE.surface,
    padding: 14,
    marginBottom: 10,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: PALETTE.border,
    borderLeftWidth: 4,
    borderLeftColor: PALETTE.border,
    shadowColor: "#0F2925",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  unreadCard: {
    borderLeftColor: PALETTE.teal,
    borderColor: PALETTE.tealBorder,
    backgroundColor: "#FCFFFE",
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: PALETTE.surfaceAlt,
    borderWidth: 1,
    borderColor: PALETTE.border,
    marginRight: 12,
  },
  iconWrapUnread: {
    backgroundColor: PALETTE.tealSoft,
    borderColor: PALETTE.tealBorder,
  },
  copy: {
    flex: 1,
    paddingRight: 8,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
  },
  title: {
    flex: 1,
    color: PALETTE.text,
    fontWeight: "700",
    fontSize: 14.5,
    lineHeight: 20,
  },
  titleUnread: {
    fontWeight: "800",
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: PALETTE.teal,
    marginTop: 6,
  },
  message: {
    color: PALETTE.textSecondary,
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 4,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
    gap: 8,
  },
  categoryChip: {
    backgroundColor: PALETTE.surfaceAlt,
    borderWidth: 1,
    borderColor: PALETTE.border,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  categoryChipUnread: {
    backgroundColor: PALETTE.tealSoft,
    borderColor: PALETTE.tealBorder,
  },
  category: {
    color: PALETTE.textSecondary,
    fontWeight: "700",
    fontSize: 10.5,
  },
  categoryUnread: {
    color: PALETTE.tealDark,
  },
  date: {
    color: PALETTE.textMuted,
    fontSize: 10.5,
    flexShrink: 1,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  },
  trailing: {
    width: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  stateText: {
    color: PALETTE.textMuted,
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
    marginTop: 8,
    maxWidth: 320,
  },
  emptyList: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 20,
  },
  emptyCard: {
    backgroundColor: PALETTE.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: PALETTE.border,
    padding: 28,
    alignItems: "center",
  },
  emptyCardTablet: {
    maxWidth: 460,
    alignSelf: "center",
    width: "100%",
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 22,
    backgroundColor: PALETTE.tealSoft,
    borderWidth: 1,
    borderColor: PALETTE.tealBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  emptyTitle: {
    color: PALETTE.text,
    fontSize: 16.5,
    fontWeight: "800",
  },
});
















































// import React, { useCallback, useState } from "react";
// import { ActivityIndicator, Alert, FlatList, RefreshControl, SafeAreaView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from "react-native";
// import Icon from "react-native-vector-icons/MaterialIcons";
// import { useFocusEffect } from "@react-navigation/native";
// import colors from "./colors";
// import { useNotifications } from "../../context/NotificationContext";
// import { getMyNotifications, markAllNotificationsRead, markNotificationRead } from "../../services/notificationApi";

// // Which make-up list role the notification opens as (tutor sees all students).
// const roleFor = navigation => {
//   const names = navigation.getState?.()?.routeNames || [];
//   if (names.includes("TutorGroups")) return "tutor";
//   if (names.includes("StudentGroup")) return "student";
//   return "parent";
// };

// const typeInfo = {
//   TutorRecommendation: ["Recommendation", "thumb-up"],
//   NewTutorRequest: ["Tutor request", "school"],
//   RequestAccepted: ["Request", "check-circle-outline"],
//   RequestRejected: ["Request", "highlight-off"],
//   UpcomingClassReminder: ["Class reminder", "event"],
//   ClassRescheduled: ["Schedule update", "update"],
//   PaymentRecorded: ["Payment", "payments"],
//   PaymentConfirmed: ["Payment", "verified"],
//   MakeupScheduled: ["Make-up class", "event-repeat"],
//   MakeupCancelled: ["Make-up class", "event-busy"],
//   AssessmentCreated: ["Assessment", "quiz"],
//   AssignmentPublished: ["Assignment", "assignment"],
//   AssignmentDeadline: ["Assignment deadline", "alarm"],
//   AssignmentSubmitted: ["Submission", "upload-file"],
//   AssignmentReviewed: ["Submission", "rate-review"],
//   ResultPublished: ["Result", "grade"],
//   AssessmentFailed: ["Result", "error-outline"],
//   MarksCorrected: ["Result", "edit"],
//   PerformanceBelowThreshold: ["Performance", "trending-down"],
//   MonthlyReportAvailable: ["Monthly report", "insights"],
//   // Attendance verification (tutor submits, student accepts / rejects)
//   AttendanceSubmitted: ["Attendance", "fact-check"],
//   AttendanceAccepted: ["Attendance", "task-alt"],
//   AttendanceRejected: ["Attendance", "report-problem"],
// };

// // Assessment notifications open the matching screen with the parameters it expects.
// const academicTarget = (route, id) => {
//   switch (route) {
//     case "StudentAssessment": return ["StudentAssessmentDetail", { assessmentId: id }];
//     case "TutorAssessment": return ["TutorAssessmentDetail", { assessmentId: id }];
//     case "ParentAcademic": return ["AcademicDashboard", { path: `academics/parent/children/${id}`, title: "Child Progress" }];
//     default: return null;
//   }
// };

// export default function NotificationScreen({ navigation }) {
//   const [items, setItems] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [refreshing, setRefreshing] = useState(false);
//   const [busyId, setBusyId] = useState(null);
//   const { refreshUnreadCount } = useNotifications();

//   const load = useCallback(async (pull = false) => {
//     pull ? setRefreshing(true) : setLoading(true);
//     try {
//       const data = await getMyNotifications();
//       setItems(Array.isArray(data?.notifications) ? data.notifications : []);
//       await refreshUnreadCount();
//     } catch (error) {
//       Alert.alert("Could not load notifications", error.message || "Please try again.");
//     } finally {
//       setLoading(false);
//       setRefreshing(false);
//     }
//   }, [refreshUnreadCount]);

//   useFocusEffect(useCallback(() => { load(); }, [load]));

//   const markAll = async () => {
//     try {
//       await markAllNotificationsRead();
//       setItems((current) => current.map((item) => ({ ...item, isRead: true, readAt: new Date().toISOString() })));
//       await refreshUnreadCount();
//     } catch (error) {
//       Alert.alert("Unable to update", error.message || "Please try again.");
//     }
//   };

//   const routeFor = (item) => {
//     if (item.notificationType === "TutorReplacement") {
//       const names = navigation.getState?.()?.routeNames || [];
//       if (names.includes("TutorReplacementAssignments")) return "TutorReplacementAssignments";
//       if (names.includes("AdminTutorReplacement")) return "AdminTutorReplacement";
//       if (names.includes("ParentChildReplacement")) return "ParentChildReplacement";
//       return "StudentTutorReplacement";
//     }
//     // Earnings are a tab of the tutor payment screen.
//     if (item.actionRoute === "TutorEarnings") return "PaymentScreen";
//     if (item.actionRoute) return item.actionRoute;
//     switch (item.notificationType) {
//       case "NewTutorRequest": return "TutorStudentRequest";
//       case "RequestAccepted":
//       case "RequestRejected": return "StudentAllClasses";
//       case "UpcomingClassReminder":
//       case "ClassRescheduled": return "StudentAllClasses";
//       case "PaymentRecorded":
//       case "PaymentConfirmed": return "StudentFee";
//       // Attendance: students verify, tutors review what was accepted/rejected.
//       case "AttendanceSubmitted": return "StudentAttendanceVerify";
//       case "AttendanceAccepted":
//       case "AttendanceRejected": return "TutorAttendanceHistory";
//       default: return null;
//     }
//   };

//   const openItem = async (item) => {
//     setBusyId(item.notificationId);
//     try {
//       if (!item.isRead) {
//         await markNotificationRead(item.notificationId);
//         setItems((current) => current.map((n) => n.notificationId === item.notificationId ? { ...n, isRead: true, readAt: new Date().toISOString() } : n));
//         await refreshUnreadCount();
//       }
//       const target = routeFor(item);
//       const routeNames = navigation.getState?.()?.routeNames || [];
//       const academic = item.actionId ? academicTarget(target, item.actionId) : null;
//       if (academic && routeNames.includes(academic[0])) {
//         navigation.navigate(academic[0], academic[1]);
//       } else if (target && routeNames.includes(target)) {
//         const params = item.actionRoute === "TutorEarnings"
//           ? { tab: "earnings" }
//           : target === "ParentChildReplacement" && item.actionId
//           ? { studentId: item.actionId }
//           : target === "ParentChildFee" && item.actionId
//           ? { studentId: item.actionId }
//           : target === "MakeupDetail" && item.actionId
//             ? { makeupClassId: item.actionId, role: roleFor(navigation) }
//             : target === "StudentAttendanceVerify" && item.actionId
//               ? { attendanceId: item.actionId }
//               : target === "TutorAttendanceHistory" && item.actionId
//                 ? { attendanceId: item.actionId }
//                 : item.actionId ? { requestId: item.actionId } : undefined;
//         navigation.navigate(target, params);
//       } else if (target && target === "StudentFee" && routeNames.includes("ParentChildFee")) navigation.navigate("Dashboard");
//     } catch (error) {
//       Alert.alert("Unable to open notification", error.message || "Please try again.");
//     } finally {
//       setBusyId(null);
//     }
//   };

//   const renderItem = ({ item }) => {
//     const [category, icon] = typeInfo[item.notificationType] || ["Notification", "notifications"];
//     const date = item.createdAt ? new Date(item.createdAt).toLocaleString() : "";
//     return (
//       <TouchableOpacity onPress={() => openItem(item)} activeOpacity={0.8} style={[styles.card, !item.isRead && styles.unreadCard]}>
//         <View style={[styles.iconWrap, !item.isRead && styles.iconWrapUnread]}><Icon name={icon} size={21} color={colors.primary || "#1E8E7E"} /></View>
//         <View style={styles.copy}>
//           <View style={styles.titleRow}>
//             <Text style={styles.title} numberOfLines={2}>{item.title}</Text>
//             {!item.isRead && <View style={styles.unreadDot} />}
//           </View>
//           <Text style={styles.message}>{item.message}</Text>
//           <View style={styles.metaRow}>
//             <Text style={styles.category}>{category}</Text>
//             <Text style={styles.date}>{date}</Text>
//           </View>
//         </View>
//         {busyId === item.notificationId ? <ActivityIndicator size="small" color={colors.primary || "#1E8E7E"} /> : <Icon name="chevron-right" size={20} color="#94A3B8" />}
//       </TouchableOpacity>
//     );
//   };

//   return (
//     <SafeAreaView style={styles.screen}>
//       <StatusBar barStyle="dark-content" backgroundColor="#F7F9FC" />
//       <View style={styles.header}>
//         <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back}><Icon name="arrow-back" size={22} color="#1F2937" /></TouchableOpacity>
//         <View style={styles.headerCopy}><Text style={styles.heading}>Notifications</Text><Text style={styles.subheading}>Updates for your House of Tutor account</Text></View>
//         <TouchableOpacity onPress={markAll} disabled={!items.some((item) => !item.isRead)}><Text style={[styles.markAll, !items.some((item) => !item.isRead) && styles.disabled]}>Mark all read</Text></TouchableOpacity>
//       </View>
//       {loading ? <View style={styles.center}><ActivityIndicator size="large" color={colors.primary || "#1E8E7E"} /><Text style={styles.stateText}>Loading notifications…</Text></View> : (
//         <FlatList data={items} keyExtractor={(item) => String(item.notificationId)} renderItem={renderItem}
//           contentContainerStyle={items.length ? styles.list : styles.emptyList}
//           refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={colors.primary || "#1E8E7E"} />}
//           ListEmptyComponent={<View style={styles.empty}><View style={styles.emptyIcon}><Icon name="notifications-none" size={34} color="#64748B" /></View><Text style={styles.emptyTitle}>You’re all caught up</Text><Text style={styles.stateText}>New requests, class updates and payments will appear here.</Text></View>}
//         />
//       )}
//     </SafeAreaView>
//   );
// }

// const styles = StyleSheet.create({
//   screen: { flex: 1, backgroundColor: "#F7F9FC" }, header: { minHeight: 76, paddingHorizontal: 16, paddingVertical: 12, flexDirection: "row", alignItems: "center", backgroundColor: "#FFFFFF", borderBottomWidth: 1, borderBottomColor: "#E8EDF3" },
//   back: { width: 38, height: 40, justifyContent: "center" }, headerCopy: { flex: 1 }, heading: { fontSize: 20, fontWeight: "800", color: "#172033" }, subheading: { marginTop: 2, fontSize: 11, color: "#64748B" }, markAll: { color: colors.primary || "#1E8E7E", fontWeight: "700", fontSize: 12 }, disabled: { color: "#A8B1BF" },
//   list: { padding: 14, paddingBottom: 30 }, card: { backgroundColor: "#FFFFFF", padding: 14, marginBottom: 10, borderRadius: 15, flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: "#E9EEF4", shadowColor: "#0F172A", shadowOpacity: 0.035, shadowRadius: 6, elevation: 1 }, unreadCard: { borderColor: "#BFE7DE", backgroundColor: "#FCFFFE" },
//   iconWrap: { width: 42, height: 42, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "#F0F4F7", marginRight: 12 }, iconWrapUnread: { backgroundColor: "#E2F5F0" }, copy: { flex: 1, paddingRight: 9 }, titleRow: { flexDirection: "row", alignItems: "center" }, title: { flex: 1, color: "#1F2937", fontWeight: "750", fontSize: 14 }, unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary || "#1E8E7E", marginLeft: 7 }, message: { color: "#526071", fontSize: 12, lineHeight: 18, marginTop: 4 }, metaRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 9 }, category: { color: colors.primary || "#1E8E7E", fontWeight: "700", fontSize: 10 }, date: { color: "#8792A1", fontSize: 10, flexShrink: 1, textAlign: "right", marginLeft: 8 },
//   center: { flex: 1, alignItems: "center", justifyContent: "center" }, stateText: { color: "#64748B", fontSize: 13, textAlign: "center", lineHeight: 20 }, emptyList: { flexGrow: 1, justifyContent: "center", padding: 26 }, empty: { alignItems: "center" }, emptyIcon: { width: 72, height: 72, borderRadius: 24, backgroundColor: "#E9EEF4", alignItems: "center", justifyContent: "center", marginBottom: 16 }, emptyTitle: { color: "#243044", fontSize: 17, fontWeight: "800", marginBottom: 6 },
// });

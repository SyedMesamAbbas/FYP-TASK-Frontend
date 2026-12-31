import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import { useFocusEffect } from "@react-navigation/native";
import { classReminderApi } from "../../services/classReminderApi";
import colors from "./colors";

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
  urgent: "#B91C1C",
  urgentBg: "#FEE2E2",
  soon: "#B45309",
  soonBg: "#FEF3C7",
};

import { useLimits } from "../../services/limits";

const getRemainingMeta = (item, now) => {
  const start = item?.classStart ? new Date(item.classStart) : null;
  let totalSeconds = null;

  if (start && !Number.isNaN(start.getTime())) {
    totalSeconds = Math.max(0, Math.floor((start.getTime() - now) / 1000));
  } else {
    const mins = Number(item?.minutesUntilClass);
    if (Number.isFinite(mins)) {
      totalSeconds = Math.max(0, Math.floor(mins * 60));
    }
  }

  if (totalSeconds === null) {
    return {
      text: "Starting soon",
      tone: "normal",
      accent: PALETTE.teal,
      badgeBg: PALETTE.tealSoft,
    };
  }

  if (totalSeconds === 0) {
    return {
      text: "Starting now",
      tone: "urgent",
      accent: PALETTE.urgent,
      badgeBg: PALETTE.urgentBg,
    };
  }

  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  let text;
  if (hours > 0) {
    text = `In ${hours} hr ${minutes} min`;
  } else if (minutes > 0) {
    text = `In ${minutes} min ${String(seconds).padStart(2, "0")} sec`;
  } else {
    text = `In ${seconds} sec`;
  }

  if (totalSeconds <= 300) {
    return {
      text,
      tone: "urgent",
      accent: PALETTE.urgent,
      badgeBg: PALETTE.urgentBg,
    };
  }

  if (totalSeconds <= 900) {
    return {
      text,
      tone: "soon",
      accent: PALETTE.soon,
      badgeBg: PALETTE.soonBg,
    };
  }

  return {
    text,
    tone: "normal",
    accent: PALETTE.teal,
    badgeBg: PALETTE.tealSoft,
  };
};

const ClassRemindersScreen = ({ navigation, role }) => {
  const { reminderLeadMinutes } = useLimits();
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const [reminders, setReminders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [acceptingId, setAcceptingId] = useState(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);
      setError("");
      const items = await classReminderApi.pending();
      const list = Array.isArray(items) ? items : [];
      setReminders(list.filter((item) => Number(item?.requestId) > 0));
    } catch (requestError) {
      setError(requestError?.message || "Could not load class reminders.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    load(false);
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      load(true);
    }, [load])
  );

  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now()), 1000);
    const refresh = setInterval(() => load(false), 30_000);
    return () => {
      clearInterval(clock);
      clearInterval(refresh);
    };
  }, [load]);

  const acknowledge = async (item) => {
    if (acceptingId) return;
    setAcceptingId(item.requestId);
    try {
      const result = await classReminderApi.accept(item.requestId);
      setReminders((previous) =>
        previous.filter((row) => row.requestId !== item.requestId)
      );
      Alert.alert(
        "Reminder accepted",
        result?.bothAccepted
          ? "Both you and the other participant have acknowledged this class."
          : "You have acknowledged this class reminder. It will no longer be sent to you."
      );
    } catch (requestError) {
      Alert.alert(
        "Could not acknowledge reminder",
        requestError?.message || "Please try again."
      );
    } finally {
      setAcceptingId(null);
    }
  };

  const counterpartLabel = role === "Tutor" ? "Student" : "Tutor";
  const pendingCount = useMemo(() => reminders.length, [reminders.length]);

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" backgroundColor={PALETTE.surface} />

      {/* Header */}
      <View style={styles.header}>
        <View style={[styles.headerInner, isTablet && styles.responsiveContainer]}>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => navigation.goBack()}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Icon name="arrow-back" size={21} color={PALETTE.text} />
          </TouchableOpacity>

          <View style={styles.headerCopy}>
            <View style={styles.titleRow}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                Class Reminders
              </Text>
              {pendingCount > 0 && (
                <View style={styles.headerBadge}>
                  <Text style={styles.headerBadgeText}>{pendingCount}</Text>
                </View>
              )}
            </View>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              Upcoming accepted classes requiring acknowledgment
            </Text>
          </View>

          <TouchableOpacity
            style={styles.iconBtn}
            onPress={handleRefresh}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="Refresh reminders"
          >
            <Icon name="refresh" size={21} color={PALETTE.teal} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, isTablet && styles.contentTablet]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={PALETTE.teal}
            colors={[PALETTE.teal]}
          />
        }
      >
        {/* Info Banner */}
        <View style={[styles.infoBanner, isTablet && styles.responsiveContainer]}>
          <View style={styles.infoIconCircle}>
            <Icon name="notifications-active" size={18} color={PALETTE.teal} />
          </View>
          <Text style={styles.infoText}>
            Reminders start {reminderLeadMinutes} minutes before an accepted class and repeat every
            2 minutes until acknowledged.
          </Text>
        </View>

        {loading ? (
          <View style={[styles.stateCard, isTablet && styles.responsiveContainer]}>
            <ActivityIndicator size="large" color={PALETTE.teal} />
            <Text style={styles.muted}>Checking for class reminders…</Text>
          </View>
        ) : error ? (
          <View style={[styles.stateCard, isTablet && styles.responsiveContainer]}>
            <View style={styles.errorIconCircle}>
              <Icon name="cloud-off" size={30} color={PALETTE.urgent} />
            </View>
            <Text style={styles.emptyTitle}>Could not load reminders</Text>
            <Text style={styles.muted}>{error}</Text>
            <TouchableOpacity
              style={styles.retryButton}
              activeOpacity={0.82}
              onPress={() => load(true)}
            >
              <Icon name="refresh" size={18} color={PALETTE.surface} />
              <Text style={styles.retryText}>Try Again</Text>
            </TouchableOpacity>
          </View>
        ) : reminders.length > 0 ? (
          reminders.map((item) => {
            const counterpart =
              role === "Tutor"
                ? item.studentName || "Student"
                : item.tutorName || "Tutor";
            const classDate = item.classDate || "Date unavailable";
            const busy = acceptingId === item.requestId;
            const remaining = getRemainingMeta(item, now);

            return (
              <View
                key={item.reminderId || item.requestId}
                style={[
                  styles.reminderCard,
                  isTablet && styles.responsiveContainer,
                  { borderLeftColor: remaining.accent },
                ]}
              >
                <View style={styles.cardTop}>
                  <View
                    style={[
                      styles.alarmCircle,
                      { backgroundColor: remaining.badgeBg },
                    ]}
                  >
                    <Icon name="alarm" size={22} color={remaining.accent} />
                  </View>

                  <View style={styles.cardTopCopy}>
                    <Text style={styles.courseTitle} numberOfLines={2}>
                      {item.courseTitle || "Class"}
                    </Text>
                    <View style={styles.countdownRow}>
                      <View
                        style={[
                          styles.countdownPill,
                          { backgroundColor: remaining.badgeBg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.countdownText,
                            { color: remaining.accent },
                          ]}
                        >
                          {remaining.text}
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.sentBadge}>
                    <Text style={styles.sentText}>
                      Sent {item.sentCount || 1}×
                    </Text>
                  </View>
                </View>

                <View style={styles.detailsBox}>
                  <InfoRow
                    icon="person-outline"
                    label={counterpartLabel}
                    value={counterpart}
                  />
                  <InfoRow
                    icon="event"
                    label="Date"
                    value={classDate}
                    tabular
                  />
                  <InfoRow
                    icon="schedule"
                    label="Time"
                    value={`${item.day ? `${item.day}, ` : ""}${
                      item.time || "Not available"
                    }`}
                    tabular
                  />
                </View>

                {item.lastSentAt ? (
                  <Text style={styles.lastSent}>
                    Last reminder:{" "}
                    {String(item.lastSentAt).replace("T", " ").slice(0, 16)}
                  </Text>
                ) : null}

                <TouchableOpacity
                  style={[
                    styles.ackButton,
                    !!acceptingId && !busy && styles.disabledSoft,
                    busy && styles.disabled,
                  ]}
                  onPress={() => acknowledge(item)}
                  disabled={!!acceptingId}
                  activeOpacity={0.84}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !!acceptingId, busy }}
                >
                  {busy ? (
                    <ActivityIndicator size="small" color={PALETTE.surface} />
                  ) : (
                    <Icon
                      name="check-circle"
                      size={19}
                      color={PALETTE.surface}
                    />
                  )}
                  <Text style={styles.ackText}>
                    {busy ? "Saving…" : "Acknowledge Class Reminder"}
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })
        ) : (
          <View style={[styles.stateCard, isTablet && styles.responsiveContainer]}>
            <View style={styles.emptyIconCircle}>
              <Icon name="alarm-off" size={32} color={PALETTE.teal} />
            </View>
            <Text style={styles.emptyTitle}>No class reminders right now</Text>
            <Text style={styles.emptyText}>
              When an accepted class is within {reminderLeadMinutes} minutes, its reminder will
              appear here. Pull down to refresh.
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const InfoRow = ({ icon, label, value, tabular }) => (
  <View style={styles.infoRow}>
    <Icon name={icon} size={17} color={PALETTE.textMuted} />
    <Text style={styles.infoLabel}>{label}</Text>
    <Text
      style={[styles.infoValue, tabular && styles.tabular]}
      numberOfLines={2}
    >
      {value}
    </Text>
  </View>
);

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: PALETTE.bg,
  },
  responsiveContainer: {
    width: "100%",
    maxWidth: 740,
    alignSelf: "center",
  },
  header: {
    backgroundColor: PALETTE.surface,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.border,
    paddingHorizontal: 16,
    paddingVertical: 12,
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
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerTitle: {
    color: PALETTE.text,
    fontSize: 19,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  headerBadge: {
    minWidth: 22,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: PALETTE.teal,
    alignItems: "center",
  },
  headerBadgeText: {
    color: PALETTE.surface,
    fontSize: 11,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  headerSubtitle: {
    color: PALETTE.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  content: {
    padding: 16,
    paddingBottom: 36,
    flexGrow: 1,
  },
  contentTablet: {
    alignItems: "center",
  },
  infoBanner: {
    backgroundColor: PALETTE.tealSoft,
    borderColor: PALETTE.tealBorder,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    marginBottom: 14,
  },
  infoIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: PALETTE.surface,
    borderWidth: 1,
    borderColor: PALETTE.tealBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  infoText: {
    flex: 1,
    color: PALETTE.tealDark,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: "500",
  },
  stateCard: {
    backgroundColor: PALETTE.surface,
    borderRadius: 16,
    padding: 28,
    alignItems: "center",
    marginTop: 8,
    borderWidth: 1,
    borderColor: PALETTE.border,
  },
  muted: {
    color: PALETTE.textMuted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 8,
    maxWidth: 320,
  },
  reminderCard: {
    backgroundColor: PALETTE.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: PALETTE.border,
    borderLeftWidth: 4,
    padding: 16,
    marginBottom: 12,
    shadowColor: "#0F2925",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  alarmCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  cardTopCopy: {
    flex: 1,
  },
  courseTitle: {
    color: PALETTE.text,
    fontSize: 16,
    fontWeight: "800",
    lineHeight: 22,
  },
  countdownRow: {
    flexDirection: "row",
    marginTop: 6,
  },
  countdownPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  countdownText: {
    fontSize: 11.5,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  sentBadge: {
    borderRadius: 999,
    backgroundColor: PALETTE.surfaceAlt,
    borderWidth: 1,
    borderColor: PALETTE.border,
    paddingHorizontal: 9,
    paddingVertical: 4,
    marginLeft: 8,
  },
  sentText: {
    color: PALETTE.textSecondary,
    fontSize: 11,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  detailsBox: {
    borderTopWidth: 1,
    borderTopColor: PALETTE.border,
    paddingTop: 4,
  },
  infoRow: {
    minHeight: 38,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: PALETTE.border,
    gap: 8,
  },
  infoLabel: {
    width: 68,
    color: PALETTE.textMuted,
    fontSize: 12,
    fontWeight: "600",
  },
  infoValue: {
    flex: 1,
    color: PALETTE.text,
    fontSize: 13,
    fontWeight: "700",
    textAlign: "right",
  },
  tabular: {
    fontVariant: ["tabular-nums"],
  },
  lastSent: {
    color: PALETTE.textMuted,
    fontSize: 11,
    marginTop: 8,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  },
  ackButton: {
    minHeight: 46,
    borderRadius: 12,
    backgroundColor: PALETTE.teal,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 14,
  },
  ackText: {
    color: PALETTE.surface,
    fontSize: 13.5,
    fontWeight: "800",
  },
  disabledSoft: {
    opacity: 0.55,
  },
  disabled: {
    opacity: 0.75,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: PALETTE.tealSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  errorIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: PALETTE.urgentBg,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    color: PALETTE.text,
    fontSize: 16.5,
    fontWeight: "800",
    textAlign: "center",
    marginTop: 14,
  },
  emptyText: {
    color: PALETTE.textMuted,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 6,
    maxWidth: 320,
  },
  retryButton: {
    height: 42,
    borderRadius: 10,
    backgroundColor: PALETTE.teal,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 16,
  },
  retryText: {
    color: PALETTE.surface,
    fontSize: 13,
    fontWeight: "800",
  },
});

export default ClassRemindersScreen;
















































// import React, { useCallback, useEffect, useState } from "react";
// import {
//   ActivityIndicator,
//   Alert,
//   RefreshControl,
//   SafeAreaView,
//   ScrollView,
//   StatusBar,
//   StyleSheet,
//   Text,
//   TouchableOpacity,
//   View,
// } from "react-native";
// import Icon from "react-native-vector-icons/MaterialIcons";
// import { useFocusEffect } from "@react-navigation/native";
// import { classReminderApi } from "../../services/classReminderApi";
// import colors from "./colors";

// const PRIMARY = colors?.primary || "#1E8E7E";

// const remainingText = (item, now) => {
//   const start = item?.classStart ? new Date(item.classStart) : null;
//   if (start && !Number.isNaN(start.getTime())) {
//     const seconds = Math.max(0, Math.floor((start.getTime() - now) / 1000));
//     if (!seconds) return "Starting now";
//     const hours = Math.floor(seconds / 3600);
//     const minutes = Math.floor((seconds % 3600) / 60);
//     const remainingSeconds = seconds % 60;
//     if (hours) return `In ${hours} hr ${minutes} min`;
//     if (minutes) return `In ${minutes} min ${String(remainingSeconds).padStart(2, "0")} sec`;
//     return `In ${remainingSeconds} sec`;
//   }
//   const value = Number(item?.minutesUntilClass);
//   return Number.isFinite(value) ? (value <= 0 ? "Starting now" : `About ${value} min`) : "Starting soon";
// };

// const ClassRemindersScreen = ({ navigation, role }) => {
//   const [reminders, setReminders] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [refreshing, setRefreshing] = useState(false);
//   const [acceptingId, setAcceptingId] = useState(null);
//   const [error, setError] = useState("");
//   const [now, setNow] = useState(Date.now());

//   const load = useCallback(async (showLoader = true) => {
//     try {
//       if (showLoader) setLoading(true);
//       setError("");
//       const items = await classReminderApi.pending();
//       setReminders(items.filter(item => Number(item?.requestId) > 0));
//     } catch (requestError) {
//       setError(requestError?.message || "Could not load class reminders.");
//     } finally {
//       setLoading(false);
//       setRefreshing(false);
//     }
//   }, []);

//   useFocusEffect(useCallback(() => { load(); }, [load]));

//   useEffect(() => {
//     const clock = setInterval(() => setNow(Date.now()), 1000);
//     const refresh = setInterval(() => load(false), 30_000);
//     return () => {
//       clearInterval(clock);
//       clearInterval(refresh);
//     };
//   }, [load]);

//   const acknowledge = async item => {
//     if (acceptingId) return;
//     setAcceptingId(item.requestId);
//     try {
//       const result = await classReminderApi.accept(item.requestId);
//       setReminders(previous => previous.filter(row => row.requestId !== item.requestId));
//       Alert.alert(
//         "Reminder accepted",
//         result?.bothAccepted
//           ? "Both you and the other participant have acknowledged this class."
//           : "You have acknowledged this class reminder. It will no longer be sent to you.",
//       );
//     } catch (requestError) {
//       Alert.alert("Could not acknowledge reminder", requestError?.message || "Please try again.");
//     } finally {
//       setAcceptingId(null);
//     }
//   };

//   const counterpartLabel = role === "Tutor" ? "Student" : "Tutor";

//   return (
//     <SafeAreaView style={styles.safe}>
//       <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />
//       <View style={styles.header}>
//         <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()} accessibilityLabel="Go back">
//           <Icon name="arrow-back" size={23} color="#0F172A" />
//         </TouchableOpacity>
//         <View style={styles.headerCopy}>
//           <Text style={styles.headerTitle}>Class Reminders</Text>
//           <Text style={styles.headerSubtitle}>Upcoming accepted classes</Text>
//         </View>
//         <TouchableOpacity style={styles.backButton} onPress={() => { setRefreshing(true); load(false); }} accessibilityLabel="Refresh reminders">
//           <Icon name="refresh" size={22} color="#0F172A" />
//         </TouchableOpacity>
//       </View>

//       <ScrollView
//         contentContainerStyle={styles.content}
//         refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(false); }} tintColor={PRIMARY} />}
//       >
//         <View style={styles.infoBanner}>
//           <Icon name="info-outline" size={20} color={PRIMARY} />
//           <Text style={styles.infoText}>You are reminded 15 minutes before an accepted class. A reminder repeats every 2 minutes until you acknowledge it.</Text>
//         </View>

//         {loading ? (
//           <View style={styles.center}><ActivityIndicator size="large" color={PRIMARY} /><Text style={styles.muted}>Checking for class reminders…</Text></View>
//         ) : error ? (
//           <View style={styles.emptyCard}>
//             <Icon name="cloud-off" size={38} color="#94A3B8" />
//             <Text style={styles.emptyTitle}>Could not load reminders</Text>
//             <Text style={styles.muted}>{error}</Text>
//             <TouchableOpacity style={styles.retryButton} onPress={() => load()}><Icon name="refresh" size={18} color="#FFFFFF" /><Text style={styles.retryText}>Try again</Text></TouchableOpacity>
//           </View>
//         ) : reminders.length ? (
//           reminders.map(item => {
//             const counterpart = role === "Tutor"
//               ? item.studentName || "Student"
//               : item.tutorName || "Tutor";
//             const classDate = item.classDate || "Date unavailable";
//             const busy = acceptingId === item.requestId;
//             return (
//               <View style={styles.reminderCard} key={item.reminderId || item.requestId}>
//                 <View style={styles.cardTop}>
//                   <View style={styles.alarmCircle}><Icon name="alarm" size={22} color={PRIMARY} /></View>
//                   <View style={styles.cardTopCopy}>
//                     <Text style={styles.courseTitle}>{item.courseTitle || "Class"}</Text>
//                     <Text style={styles.countdown}>{remainingText(item, now)}</Text>
//                   </View>
//                   <View style={styles.sentBadge}><Text style={styles.sentText}>Sent {item.sentCount || 1}×</Text></View>
//                 </View>
//                 <InfoRow icon="person-outline" label={counterpartLabel} value={counterpart} />
//                 <InfoRow icon="event" label="Date" value={classDate} />
//                 <InfoRow icon="schedule" label="Time" value={`${item.day ? `${item.day}, ` : ""}${item.time || "Not available"}`} />
//                 {item.lastSentAt ? <Text style={styles.lastSent}>Last reminder: {String(item.lastSentAt).replace("T", " ").slice(0, 16)}</Text> : null}
//                 <TouchableOpacity style={[styles.ackButton, busy && styles.disabled]} onPress={() => acknowledge(item)} disabled={!!acceptingId} activeOpacity={0.82}>
//                   {busy ? <ActivityIndicator color="#FFFFFF" /> : <Icon name="check-circle" size={19} color="#FFFFFF" />}
//                   <Text style={styles.ackText}>{busy ? "Saving…" : "Acknowledge class reminder"}</Text>
//                 </TouchableOpacity>
//               </View>
//             );
//           })
//         ) : (
//           <View style={styles.emptyCard}>
//             <View style={styles.emptyIcon}><Icon name="alarm-off" size={36} color={PRIMARY} /></View>
//             <Text style={styles.emptyTitle}>No class reminders right now</Text>
//             <Text style={styles.emptyText}>When an accepted class is within 15 minutes, its reminder will appear here. Pull down to refresh.</Text>
//           </View>
//         )}
//       </ScrollView>
//     </SafeAreaView>
//   );
// };

// const InfoRow = ({ icon, label, value }) => (
//   <View style={styles.infoRow}>
//     <Icon name={icon} size={17} color="#64748B" />
//     <Text style={styles.infoLabel}>{label}</Text>
//     <Text style={styles.infoValue} numberOfLines={2}>{value}</Text>
//   </View>
// );

// const styles = StyleSheet.create({
//   safe: { flex: 1, backgroundColor: "#F8FAFC" },
//   header: { minHeight: 66, paddingHorizontal: 10, backgroundColor: "#FFFFFF", borderBottomWidth: 1, borderBottomColor: "#E2E8F0", flexDirection: "row", alignItems: "center" },
//   backButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
//   headerCopy: { flex: 1, paddingHorizontal: 5 },
//   headerTitle: { color: "#0F172A", fontSize: 18, fontWeight: "800" },
//   headerSubtitle: { color: "#64748B", fontSize: 11, marginTop: 2 },
//   content: { padding: 16, paddingBottom: 35 },
//   infoBanner: { backgroundColor: "#E6F4F1", borderRadius: 13, padding: 13, flexDirection: "row", gap: 9, alignItems: "center", marginBottom: 15 },
//   infoText: { flex: 1, color: "#16665D", fontSize: 12, lineHeight: 18 },
//   center: { padding: 40, alignItems: "center" },
//   muted: { color: "#64748B", fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: 8 },
//   reminderCard: { backgroundColor: "#FFFFFF", borderRadius: 16, borderWidth: 1, borderColor: "#D7E9E5", padding: 15, marginBottom: 13 },
//   cardTop: { flexDirection: "row", alignItems: "center", marginBottom: 10 },
//   alarmCircle: { width: 43, height: 43, borderRadius: 14, backgroundColor: "#E6F4F1", alignItems: "center", justifyContent: "center", marginRight: 11 },
//   cardTopCopy: { flex: 1 },
//   courseTitle: { color: "#0F172A", fontSize: 15, fontWeight: "800" },
//   countdown: { color: PRIMARY, fontSize: 12, fontWeight: "800", marginTop: 3 },
//   sentBadge: { borderRadius: 20, backgroundColor: "#F1F5F9", paddingHorizontal: 8, paddingVertical: 5 },
//   sentText: { color: "#475569", fontSize: 10, fontWeight: "800" },
//   infoRow: { minHeight: 35, flexDirection: "row", alignItems: "center", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#E2E8F0", gap: 8 },
//   infoLabel: { width: 48, color: "#64748B", fontSize: 11, fontWeight: "700" },
//   infoValue: { flex: 1, color: "#1E293B", fontSize: 12, fontWeight: "700", textAlign: "right" },
//   lastSent: { color: "#94A3B8", fontSize: 10, marginTop: 7, textAlign: "right" },
//   ackButton: { minHeight: 46, borderRadius: 12, backgroundColor: PRIMARY, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 13 },
//   ackText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
//   disabled: { opacity: 0.6 },
//   emptyCard: { backgroundColor: "#FFFFFF", borderRadius: 16, padding: 27, alignItems: "center", marginTop: 10, borderWidth: 1, borderColor: "#E2E8F0" },
//   emptyIcon: { width: 62, height: 62, borderRadius: 31, backgroundColor: "#E6F4F1", alignItems: "center", justifyContent: "center" },
//   emptyTitle: { color: "#0F172A", fontSize: 16, fontWeight: "800", textAlign: "center", marginTop: 13 },
//   emptyText: { color: "#64748B", fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: 7 },
//   retryButton: { height: 42, borderRadius: 10, backgroundColor: PRIMARY, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 7, marginTop: 16 },
//   retryText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
// });

// export default ClassRemindersScreen;

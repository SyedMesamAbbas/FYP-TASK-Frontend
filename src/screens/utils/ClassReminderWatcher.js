import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Modal,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Icon from "react-native-vector-icons/MaterialIcons";
import { classReminderApi } from "../../services/classReminderApi";
import { api } from "../Attendance/api";
import colors from "./colors";

const POLL_MS = 30_000;
const PRIMARY = colors?.primary || "#1E8E7E";

// Class reminders and lesson plan reminders of one class are counted separately.
const shownKey = item => `${item.lesson ? "lesson" : "class"}:${Number(item.requestId)}`;

const rootRouteName = navigationRef => {
  try {
    const state = navigationRef?.getRootState?.();
    return state?.routes?.[state.index]?.name || null;
  } catch {
    return null;
  }
};

const parseStart = value => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const formatRemaining = (item, now) => {
  const start = parseStart(item?.classStart);
  if (start) {
    const seconds = Math.max(0, Math.floor((start.getTime() - now) / 1000));
    if (seconds === 0) return "Starting now";
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const rest = seconds % 60;
    if (hours) return `Starts in ${hours}h ${minutes}m`;
    if (minutes) return `Starts in ${minutes}m ${String(rest).padStart(2, "0")}s`;
    return `Starts in ${rest}s`;
  }
  const minutes = Number(item?.minutesUntilClass);
  return Number.isFinite(minutes) ? (minutes <= 0 ? "Starting now" : `Starts in about ${minutes} min`) : "Starting soon";
};

const ClassReminderWatcher = ({ navigationRef }) => {
  const [current, setCurrent] = useState(null);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const currentRef = useRef(null);
  const shownSentCount = useRef(new Map());
  const activeSession = useRef("");
  const polling = useRef(false);
  const pollRef = useRef(null);

  // A lesson plan reminder ends when the class starts.
  useEffect(() => {
    if (current?.lesson && parseStart(current.classStart) <= now) {
      currentRef.current = null;
      setCurrent(null);
    }
  }, [current, now]);

  useEffect(() => {
    if (!current) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [current]);

  const checkReminders = useCallback(async () => {
    if (polling.current || !navigationRef?.isReady?.()) return;
    if (AppState.currentState !== "active") return;

    const activeRoute = rootRouteName(navigationRef);
    const [[, token], [, role], [, userId]] = await AsyncStorage.multiGet([
      "token",
      "role",
      "userId",
    ]);
    const normalizedRole = role?.trim();
    const matchingRoute = normalizedRole === "Student"
      ? activeRoute === "StudentStack"
      : normalizedRole === "Tutor"
        ? activeRoute === "TutorStack"
        : false;

    if (!token || !matchingRoute) {
      currentRef.current = null;
      setCurrent(null);
      setError("");
      return;
    }

    const sessionKey = `${normalizedRole}:${userId || "unknown"}`;
    if (activeSession.current !== sessionKey) {
      activeSession.current = sessionKey;
      shownSentCount.current.clear();
      currentRef.current = null;
      setCurrent(null);
    }

    // A class reminder may replace an open lesson plan reminder, never the other way round.
    if (currentRef.current && !currentRef.current.lesson) return;
    polling.current = true;
    try {
      const reminders = await classReminderApi.pending();
      if (activeRoute !== rootRouteName(navigationRef) || !navigationRef.isReady()) return;

      const isNew = item => {
        if (!Number(item?.requestId)) return false;
        const sentCount = Number(item?.sentCount) || 0;
        const lastShown = shownSentCount.current.get(shownKey(item));
        return lastShown === undefined || sentCount > lastShown;
      };
      let next = reminders.find(isNew);
      if (!next && !currentRef.current && normalizedRole === "Tutor") {
        const lessons = await api("lesson-plans/tutor/reminders");
        if (activeRoute !== rootRouteName(navigationRef) || !navigationRef.isReady()) return;
        next = lessons.map(item => ({ ...item, lesson: true, recipientRole: "Tutor" })).find(isNew);
      }

      if (next) {
        shownSentCount.current.set(shownKey(next), Number(next.sentCount) || 0);
        currentRef.current = next;
        setError("");
        setNow(Date.now());
        setCurrent(next);
      }
    } catch (requestError) {
      // Polling runs in the background: don't interrupt the user for a
      // temporary connectivity error. The next interval retries quietly.
      console.log("Class reminder poll failed:", requestError?.message || requestError);
    } finally {
      polling.current = false;
    }
  }, [navigationRef]);

  useEffect(() => {
    pollRef.current = checkReminders;
  }, [checkReminders]);

  useEffect(() => {
    checkReminders();
    const timer = setInterval(() => checkReminders(), POLL_MS);
    const appStateSub = AppState.addEventListener("change", state => {
      if (state === "active") checkReminders();
    });
    const navUnsubscribe = navigationRef?.addListener?.("state", () => checkReminders());

    return () => {
      clearInterval(timer);
      appStateSub.remove();
      navUnsubscribe?.();
    };
  }, [checkReminders, navigationRef]);

  const dismiss = () => {
    currentRef.current = null;
    setCurrent(null);
    setError("");
  };

  const acceptReminder = async () => {
    if (!current || accepting) return;
    setAccepting(true);
    setError("");
    try {
      if (current.lesson) {
        await api(`lesson-plans/tutor/reminders/${current.requestId}/accept`, "POST");
        dismiss();
        Alert.alert("Reminder accepted", "You will not be reminded again about the plan of this class.");
        return;
      }
      const result = await classReminderApi.accept(current.requestId);
      const confirmation = result?.alreadyAccepted
        ? "This reminder was already acknowledged."
        : result?.bothAccepted
          ? "Both you and the other participant have acknowledged this class."
          : "You have acknowledged this class reminder.";
      dismiss();
      Alert.alert("Reminder accepted", confirmation);
      setTimeout(() => pollRef.current?.(), 300);
    } catch (requestError) {
      setError(requestError?.message || "Could not accept this reminder. Please try again.");
    } finally {
      setAccepting(false);
    }
  };

  if (!current) return null;

  const counterpart = current.recipientRole === "Tutor"
    ? current.studentName || "your student"
    : current.tutorName || "your tutor";
  const classDate = current.classDate || "Date not available";
  const classTime = current.time || "Time not available";

  return (
    <Modal
      transparent
      visible={!!current}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={dismiss}
    >
      <SafeAreaView style={styles.overlay}>
        <StatusBar barStyle="dark-content" backgroundColor="rgba(15, 23, 42, 0.58)" />
        <View style={styles.dialog}>
          <View style={styles.iconCircle}><Icon name="alarm" size={30} color={PRIMARY} /></View>
          <Text style={styles.eyebrow}>{current.lesson ? "LESSON PLAN REMINDER" : "CLASS REMINDER"}</Text>
          <Text style={styles.title}>{current.lesson ? "This class has no lesson plan" : "Your class is starting soon"}</Text>
          <Text style={styles.countdown}>{formatRemaining(current, now)}</Text>

          <View style={styles.details}>
            <InfoRow icon="menu-book" label="Course" value={current.courseTitle || "Class"} />
            <InfoRow icon="person-outline" label={current.recipientRole === "Tutor" ? "Student" : "Tutor"} value={counterpart} />
            <InfoRow icon="event" label="Date" value={classDate} />
            <InfoRow icon="schedule" label="Time" value={`${current.day ? `${current.day}, ` : ""}${classTime}`} />
          </View>

          <Text style={styles.repeatNote}>
            {current.lesson
              ? "This reminder repeats until you accept it, make the plan, or the class starts."
              : "This reminder may repeat every 2 minutes until you acknowledge it."}
          </Text>
          {!!error && <Text style={styles.errorText}>{error}</Text>}

          <TouchableOpacity style={[styles.acceptButton, accepting && styles.disabled]} onPress={acceptReminder} disabled={accepting} activeOpacity={0.84}>
            {accepting ? <ActivityIndicator color="#FFFFFF" /> : <Icon name="check-circle" size={20} color="#FFFFFF" />}
            <Text style={styles.acceptText}>{accepting ? "Saving acknowledgement…" : "Acknowledge reminder"}</Text>
          </TouchableOpacity>
          {current.lesson ? (
            <TouchableOpacity
              style={styles.laterButton}
              disabled={accepting}
              onPress={() => {
                const { requestId, studyGroupId } = current;
                dismiss();
                navigationRef.navigate("TutorStack", { screen: "LessonPlanForm", params: { requestId, studyGroupId } });
              }}
            >
              <Text style={styles.acceptLink}>Create lesson plan</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity style={styles.laterButton} onPress={dismiss} disabled={accepting}>
            <Text style={styles.laterText}>Remind me later</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const InfoRow = ({ icon, label, value }) => (
  <View style={styles.infoRow}>
    <Icon name={icon} size={18} color="#64748B" />
    <Text style={styles.infoLabel}>{label}</Text>
    <Text style={styles.infoValue} numberOfLines={2}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(15, 23, 42, 0.58)", justifyContent: "center", padding: 20 },
  dialog: { backgroundColor: "#FFFFFF", borderRadius: 24, paddingHorizontal: 20, paddingTop: 22, paddingBottom: 15, alignItems: "center", elevation: 16, shadowColor: "#000000", shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.2, shadowRadius: 20 },
  iconCircle: { width: 58, height: 58, borderRadius: 29, backgroundColor: "#E6F4F1", alignItems: "center", justifyContent: "center", marginBottom: 12 },
  eyebrow: { color: PRIMARY, letterSpacing: 1.4, fontSize: 10, fontWeight: "900" },
  title: { color: "#0F172A", fontSize: 20, lineHeight: 26, fontWeight: "900", textAlign: "center", marginTop: 5 },
  countdown: { color: PRIMARY, fontSize: 16, fontWeight: "800", marginTop: 7 },
  details: { width: "100%", backgroundColor: "#F8FAFC", borderRadius: 15, paddingHorizontal: 12, paddingVertical: 6, marginTop: 17 },
  infoRow: { minHeight: 39, flexDirection: "row", alignItems: "center", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#E2E8F0", gap: 8 },
  infoLabel: { width: 52, color: "#64748B", fontSize: 11, fontWeight: "700" },
  infoValue: { flex: 1, color: "#0F172A", fontSize: 12, fontWeight: "700", textAlign: "right" },
  repeatNote: { color: "#64748B", fontSize: 11, lineHeight: 16, textAlign: "center", marginTop: 13 },
  errorText: { color: "#B91C1C", fontSize: 12, textAlign: "center", marginTop: 10 },
  acceptButton: { minHeight: 49, width: "100%", borderRadius: 13, backgroundColor: PRIMARY, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 15 },
  acceptText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  disabled: { opacity: 0.6 },
  laterButton: { minHeight: 42, alignItems: "center", justifyContent: "center", width: "100%", marginTop: 4 },
  acceptLink: { color: PRIMARY, fontWeight: "800", fontSize: 13 },
  laterText: { color: "#64748B", fontWeight: "700", fontSize: 12 },
});

export default ClassReminderWatcher;

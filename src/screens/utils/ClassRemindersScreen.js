import React, { useCallback, useEffect, useState } from "react";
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
  View,
} from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import { useFocusEffect } from "@react-navigation/native";
import { classReminderApi } from "../../services/classReminderApi";
import colors from "./colors";

const PRIMARY = colors?.primary || "#1E8E7E";

const remainingText = (item, now) => {
  const start = item?.classStart ? new Date(item.classStart) : null;
  if (start && !Number.isNaN(start.getTime())) {
    const seconds = Math.max(0, Math.floor((start.getTime() - now) / 1000));
    if (!seconds) return "Starting now";
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = seconds % 60;
    if (hours) return `In ${hours} hr ${minutes} min`;
    if (minutes) return `In ${minutes} min ${String(remainingSeconds).padStart(2, "0")} sec`;
    return `In ${remainingSeconds} sec`;
  }
  const value = Number(item?.minutesUntilClass);
  return Number.isFinite(value) ? (value <= 0 ? "Starting now" : `About ${value} min`) : "Starting soon";
};

const ClassRemindersScreen = ({ navigation, role }) => {
  const [reminders, setReminders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [acceptingId, setAcceptingId] = useState(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);
      setError("");
      const items = await classReminderApi.pending();
      setReminders(items.filter(item => Number(item?.requestId) > 0));
    } catch (requestError) {
      setError(requestError?.message || "Could not load class reminders.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now()), 1000);
    const refresh = setInterval(() => load(false), 30_000);
    return () => {
      clearInterval(clock);
      clearInterval(refresh);
    };
  }, [load]);

  const acknowledge = async item => {
    if (acceptingId) return;
    setAcceptingId(item.requestId);
    try {
      const result = await classReminderApi.accept(item.requestId);
      setReminders(previous => previous.filter(row => row.requestId !== item.requestId));
      Alert.alert(
        "Reminder accepted",
        result?.bothAccepted
          ? "Both you and the other participant have acknowledged this class."
          : "You have acknowledged this class reminder. It will no longer be sent to you.",
      );
    } catch (requestError) {
      Alert.alert("Could not acknowledge reminder", requestError?.message || "Please try again.");
    } finally {
      setAcceptingId(null);
    }
  };

  const counterpartLabel = role === "Tutor" ? "Student" : "Tutor";

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()} accessibilityLabel="Go back">
          <Icon name="arrow-back" size={23} color="#0F172A" />
        </TouchableOpacity>
        <View style={styles.headerCopy}>
          <Text style={styles.headerTitle}>Class Reminders</Text>
          <Text style={styles.headerSubtitle}>Upcoming accepted classes</Text>
        </View>
        <TouchableOpacity style={styles.backButton} onPress={() => { setRefreshing(true); load(false); }} accessibilityLabel="Refresh reminders">
          <Icon name="refresh" size={22} color="#0F172A" />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(false); }} tintColor={PRIMARY} />}
      >
        <View style={styles.infoBanner}>
          <Icon name="info-outline" size={20} color={PRIMARY} />
          <Text style={styles.infoText}>You are reminded 15 minutes before an accepted class. A reminder repeats every 2 minutes until you acknowledge it.</Text>
        </View>

        {loading ? (
          <View style={styles.center}><ActivityIndicator size="large" color={PRIMARY} /><Text style={styles.muted}>Checking for class reminders…</Text></View>
        ) : error ? (
          <View style={styles.emptyCard}>
            <Icon name="cloud-off" size={38} color="#94A3B8" />
            <Text style={styles.emptyTitle}>Could not load reminders</Text>
            <Text style={styles.muted}>{error}</Text>
            <TouchableOpacity style={styles.retryButton} onPress={() => load()}><Icon name="refresh" size={18} color="#FFFFFF" /><Text style={styles.retryText}>Try again</Text></TouchableOpacity>
          </View>
        ) : reminders.length ? (
          reminders.map(item => {
            const counterpart = role === "Tutor"
              ? item.studentName || "Student"
              : item.tutorName || "Tutor";
            const classDate = item.classDate || "Date unavailable";
            const busy = acceptingId === item.requestId;
            return (
              <View style={styles.reminderCard} key={item.reminderId || item.requestId}>
                <View style={styles.cardTop}>
                  <View style={styles.alarmCircle}><Icon name="alarm" size={22} color={PRIMARY} /></View>
                  <View style={styles.cardTopCopy}>
                    <Text style={styles.courseTitle}>{item.courseTitle || "Class"}</Text>
                    <Text style={styles.countdown}>{remainingText(item, now)}</Text>
                  </View>
                  <View style={styles.sentBadge}><Text style={styles.sentText}>Sent {item.sentCount || 1}×</Text></View>
                </View>
                <InfoRow icon="person-outline" label={counterpartLabel} value={counterpart} />
                <InfoRow icon="event" label="Date" value={classDate} />
                <InfoRow icon="schedule" label="Time" value={`${item.day ? `${item.day}, ` : ""}${item.time || "Not available"}`} />
                {item.lastSentAt ? <Text style={styles.lastSent}>Last reminder: {String(item.lastSentAt).replace("T", " ").slice(0, 16)}</Text> : null}
                <TouchableOpacity style={[styles.ackButton, busy && styles.disabled]} onPress={() => acknowledge(item)} disabled={!!acceptingId} activeOpacity={0.82}>
                  {busy ? <ActivityIndicator color="#FFFFFF" /> : <Icon name="check-circle" size={19} color="#FFFFFF" />}
                  <Text style={styles.ackText}>{busy ? "Saving…" : "Acknowledge class reminder"}</Text>
                </TouchableOpacity>
              </View>
            );
          })
        ) : (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}><Icon name="alarm-off" size={36} color={PRIMARY} /></View>
            <Text style={styles.emptyTitle}>No class reminders right now</Text>
            <Text style={styles.emptyText}>When an accepted class is within 15 minutes, its reminder will appear here. Pull down to refresh.</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const InfoRow = ({ icon, label, value }) => (
  <View style={styles.infoRow}>
    <Icon name={icon} size={17} color="#64748B" />
    <Text style={styles.infoLabel}>{label}</Text>
    <Text style={styles.infoValue} numberOfLines={2}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F8FAFC" },
  header: { minHeight: 66, paddingHorizontal: 10, backgroundColor: "#FFFFFF", borderBottomWidth: 1, borderBottomColor: "#E2E8F0", flexDirection: "row", alignItems: "center" },
  backButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  headerCopy: { flex: 1, paddingHorizontal: 5 },
  headerTitle: { color: "#0F172A", fontSize: 18, fontWeight: "800" },
  headerSubtitle: { color: "#64748B", fontSize: 11, marginTop: 2 },
  content: { padding: 16, paddingBottom: 35 },
  infoBanner: { backgroundColor: "#E6F4F1", borderRadius: 13, padding: 13, flexDirection: "row", gap: 9, alignItems: "center", marginBottom: 15 },
  infoText: { flex: 1, color: "#16665D", fontSize: 12, lineHeight: 18 },
  center: { padding: 40, alignItems: "center" },
  muted: { color: "#64748B", fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: 8 },
  reminderCard: { backgroundColor: "#FFFFFF", borderRadius: 16, borderWidth: 1, borderColor: "#D7E9E5", padding: 15, marginBottom: 13 },
  cardTop: { flexDirection: "row", alignItems: "center", marginBottom: 10 },
  alarmCircle: { width: 43, height: 43, borderRadius: 14, backgroundColor: "#E6F4F1", alignItems: "center", justifyContent: "center", marginRight: 11 },
  cardTopCopy: { flex: 1 },
  courseTitle: { color: "#0F172A", fontSize: 15, fontWeight: "800" },
  countdown: { color: PRIMARY, fontSize: 12, fontWeight: "800", marginTop: 3 },
  sentBadge: { borderRadius: 20, backgroundColor: "#F1F5F9", paddingHorizontal: 8, paddingVertical: 5 },
  sentText: { color: "#475569", fontSize: 10, fontWeight: "800" },
  infoRow: { minHeight: 35, flexDirection: "row", alignItems: "center", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#E2E8F0", gap: 8 },
  infoLabel: { width: 48, color: "#64748B", fontSize: 11, fontWeight: "700" },
  infoValue: { flex: 1, color: "#1E293B", fontSize: 12, fontWeight: "700", textAlign: "right" },
  lastSent: { color: "#94A3B8", fontSize: 10, marginTop: 7, textAlign: "right" },
  ackButton: { minHeight: 46, borderRadius: 12, backgroundColor: PRIMARY, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 13 },
  ackText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  disabled: { opacity: 0.6 },
  emptyCard: { backgroundColor: "#FFFFFF", borderRadius: 16, padding: 27, alignItems: "center", marginTop: 10, borderWidth: 1, borderColor: "#E2E8F0" },
  emptyIcon: { width: 62, height: 62, borderRadius: 31, backgroundColor: "#E6F4F1", alignItems: "center", justifyContent: "center" },
  emptyTitle: { color: "#0F172A", fontSize: 16, fontWeight: "800", textAlign: "center", marginTop: 13 },
  emptyText: { color: "#64748B", fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: 7 },
  retryButton: { height: 42, borderRadius: 10, backgroundColor: PRIMARY, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 7, marginTop: 16 },
  retryText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
});

export default ClassRemindersScreen;

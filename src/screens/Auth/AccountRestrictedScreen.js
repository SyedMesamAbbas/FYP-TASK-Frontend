import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import Ionicons from "react-native-vector-icons/Ionicons";
import { BASE_URL } from "../../config/api";

export default function AccountRestrictedScreen({ navigation }) {
  const [message, setMessage] = useState("");
  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const leaveRestrictedScreen = useCallback(async () => {
    await AsyncStorage.multiRemove([
      "token", "userId", "role", "fullName", "email", "accountStatus",
      "latitude", "longitude",
    ]);
    navigation.replace("AuthStack");
  }, [navigation]);

  const loadRequest = useCallback(async () => {
    try {
      const token = await AsyncStorage.getItem("token");
      if (!token) {
        navigation.replace("AuthStack");
        return;
      }
      const response = await axios.get(`${BASE_URL}/AccountRestore/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = response.data || {};
      setRequest(data.request || null);
      await AsyncStorage.setItem("accountStatus", data.accountStatus || "Blocked");

      if (String(data.accountStatus).toLowerCase() === "active") {
        Alert.alert(
          "Account Restored",
          "Your account is active again. Please sign in to continue.",
          [{ text: "Continue", onPress: leaveRestrictedScreen }],
          { cancelable: false }
        );
      }
    } catch (error) {
      const status = error.response?.status;
      if (status === 401 || status === 403) {
        // The account may just have been restored, or its token may be invalid.
        // Ask the user to sign in again rather than keeping an unusable session.
        Alert.alert("Sign in again", "Your account status changed. Please sign in again.", [
          { text: "OK", onPress: leaveRestrictedScreen },
        ]);
      } else {
        console.log("Restore status error:", error.response?.data || error.message);
      }
    } finally {
      setLoading(false);
    }
  }, [leaveRestrictedScreen, navigation]);

  useEffect(() => {
    loadRequest();
  }, [loadRequest]);

  const submitRequest = async () => {
    try {
      setSubmitting(true);
      const token = await AsyncStorage.getItem("token");
      if (!token) {
        Alert.alert("Sign in required", "Please sign in again.");
        await leaveRestrictedScreen();
        return;
      }
      await axios.post(
        `${BASE_URL}/AccountRestore/me`,
        { requestMessage: message.trim() || null },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setMessage("");
      Alert.alert("Request sent", "Your restoration request was sent to the Admin.");
      await loadRequest();
    } catch (error) {
      Alert.alert(
        "Could not send request",
        error.response?.data?.message || "Please try again later."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const pending = request?.requestStatus?.toLowerCase() === "pending";

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.iconCircle}>
          <Ionicons name="lock-closed" size={34} color="#B45309" />
        </View>
        <Text style={styles.title}>Account restricted</Text>
        <Text style={styles.body}>
          Your account is blocked. You can sign in to this screen, but other app actions are disabled until an Admin restores access.
        </Text>

        <View style={styles.statusCard}>
          <Text style={styles.label}>Account status</Text>
          <Text style={styles.status}>BLOCKED</Text>
          {request ? (
            <>
              <Text style={styles.label}>Restoration request</Text>
              <Text style={styles.requestStatus}>{request.requestStatus}</Text>
              {request.adminRemarks ? (
                <Text style={styles.remarks}>Admin: {request.adminRemarks}</Text>
              ) : null}
            </>
          ) : null}
        </View>

        {pending ? (
          <Text style={styles.pendingNote}>Your request is awaiting Admin review.</Text>
        ) : (
          <>
            <Text style={styles.sectionTitle}>Request restoration</Text>
            <TextInput
              value={message}
              onChangeText={setMessage}
              placeholder="Optional: explain why you are requesting restoration"
              placeholderTextColor="#94A3B8"
              multiline
              maxLength={1000}
              style={styles.input}
            />
            <TouchableOpacity
              style={[styles.button, submitting && styles.buttonDisabled]}
              onPress={submitRequest}
              disabled={submitting || loading}
              activeOpacity={0.85}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.buttonText}>Send restoration request</Text>
              )}
            </TouchableOpacity>
          </>
        )}

        <TouchableOpacity style={styles.refresh} onPress={loadRequest} disabled={loading}>
          <Text style={styles.refreshText}>{loading ? "Checking status…" : "Refresh request status"}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.signOut} onPress={leaveRestrictedScreen}>
          <Text style={styles.signOutText}>Sign out</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F8FAFC" },
  content: { flexGrow: 1, justifyContent: "center", padding: 24 },
  iconCircle: { alignSelf: "center", width: 76, height: 76, borderRadius: 38, backgroundColor: "#FEF3C7", alignItems: "center", justifyContent: "center", marginBottom: 18 },
  title: { fontSize: 25, fontWeight: "800", color: "#0F172A", textAlign: "center" },
  body: { marginTop: 10, color: "#475569", lineHeight: 22, textAlign: "center" },
  statusCard: { marginTop: 24, padding: 18, borderRadius: 16, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E2E8F0" },
  label: { color: "#64748B", fontSize: 13, fontWeight: "600", marginTop: 4 },
  status: { color: "#B91C1C", fontWeight: "800", fontSize: 17, marginTop: 4, marginBottom: 10 },
  requestStatus: { color: "#92400E", fontSize: 16, fontWeight: "700", marginTop: 4 },
  remarks: { color: "#475569", marginTop: 8 },
  sectionTitle: { color: "#0F172A", fontSize: 17, fontWeight: "700", marginTop: 24, marginBottom: 10 },
  input: { minHeight: 100, borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 12, padding: 13, backgroundColor: "#FFFFFF", color: "#0F172A", textAlignVertical: "top" },
  button: { marginTop: 14, height: 52, backgroundColor: "#4F46E5", borderRadius: 12, justifyContent: "center", alignItems: "center" },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: "#FFFFFF", fontWeight: "700", fontSize: 15 },
  pendingNote: { marginTop: 22, backgroundColor: "#FEF3C7", color: "#92400E", padding: 14, borderRadius: 12, textAlign: "center", fontWeight: "600" },
  refresh: { alignItems: "center", paddingVertical: 18 },
  refreshText: { color: "#4F46E5", fontWeight: "700" },
  signOut: { alignItems: "center", padding: 12 },
  signOutText: { color: "#64748B", fontWeight: "600" },
});

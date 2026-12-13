import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import Icon from "react-native-vector-icons/MaterialIcons";
import { BASE_URL } from "../../config/api";

export default function AdminRestoreRequestsScreen() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const getHeaders = async () => {
    const token = await AsyncStorage.getItem("token");
    if (!token) throw new Error("Admin session expired. Please sign in again.");
    return { Authorization: `Bearer ${token}` };
  };

  const loadRequests = useCallback(async () => {
    try {
      const response = await axios.get(`${BASE_URL}/AccountRestore/admin/pending`, {
        headers: await getHeaders(),
      });
      setRequests(Array.isArray(response.data) ? response.data : []);
    } catch (error) {
      Alert.alert(
        "Could not load requests",
        error.response?.data?.message || error.message || "Please try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { loadRequests(); }, [loadRequests]);

  const decide = async (item, approve) => {
    const actionText = approve ? "approve" : "reject";
    Alert.alert(
      `${approve ? "Approve" : "Reject"} restoration`,
      `Are you sure you want to ${actionText} ${item.fullName || "this user's"} request?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: approve ? "Approve" : "Reject",
          style: approve ? "default" : "destructive",
          onPress: async () => {
            try {
              setBusyId(item.restoreRequestId);
              const headers = await getHeaders();
              await axios.put(
                `${BASE_URL}/AccountRestore/admin/${item.restoreRequestId}/decision`,
                { approve, adminRemarks: null },
                { headers }
              );
              Alert.alert("Updated", approve
                ? "Account restored and activated."
                : "Request rejected; account remains blocked.");
              await loadRequests();
            } catch (error) {
              Alert.alert(
                "Could not update request",
                error.response?.data?.message || error.message || "Please try again."
              );
            } finally {
              setBusyId(null);
            }
          },
        },
      ]
    );
  };

  const renderItem = ({ item }) => (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <View style={styles.avatar}><Icon name="person" size={22} color="#4F46E5" /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{item.fullName || "Unknown user"}</Text>
          <Text style={styles.meta}>{item.role || "Account"} · User #{item.userId}</Text>
        </View>
      </View>
      <Text style={styles.email}>{item.email || "No email"}</Text>
      <Text style={styles.requestMessage}>{item.requestMessage || "No message provided."}</Text>
      <Text style={styles.date}>Submitted: {item.requestedAt ? new Date(item.requestedAt).toLocaleString() : "—"}</Text>
      <View style={styles.actions}>
        <TouchableOpacity
          style={[styles.action, styles.approve, busyId === item.restoreRequestId && styles.disabled]}
          disabled={busyId === item.restoreRequestId}
          onPress={() => decide(item, true)}
        >
          {busyId === item.restoreRequestId ? <ActivityIndicator color="#fff" /> : <Text style={styles.actionText}>Approve</Text>}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.action, styles.reject, busyId === item.restoreRequestId && styles.disabled]}
          disabled={busyId === item.restoreRequestId}
          onPress={() => decide(item, false)}
        >
          <Text style={styles.actionText}>Reject</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  if (loading) {
    return <SafeAreaView style={styles.center}><ActivityIndicator size="large" color="#4F46E5" /><Text style={styles.empty}>Loading restoration requests…</Text></SafeAreaView>;
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.heading}>Restore requests</Text>
        <TouchableOpacity onPress={loadRequests} style={styles.refreshButton}><Icon name="refresh" size={22} color="#4F46E5" /></TouchableOpacity>
      </View>
      <FlatList
        data={requests}
        keyExtractor={(item) => String(item.restoreRequestId)}
        renderItem={renderItem}
        contentContainerStyle={requests.length ? styles.list : styles.emptyList}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadRequests(); }} />}
        ListEmptyComponent={<Text style={styles.empty}>No pending restoration requests.</Text>}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#F8FAFC" },
  header: { paddingHorizontal: 20, paddingVertical: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  heading: { fontSize: 23, fontWeight: "800", color: "#0F172A" },
  refreshButton: { padding: 8 },
  list: { padding: 16, paddingBottom: 28 },
  emptyList: { flexGrow: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  empty: { marginTop: 12, color: "#64748B", fontSize: 15, textAlign: "center" },
  card: { backgroundColor: "#FFFFFF", borderRadius: 15, borderWidth: 1, borderColor: "#E2E8F0", padding: 16, marginBottom: 13 },
  titleRow: { flexDirection: "row", alignItems: "center" },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center", marginRight: 12 },
  name: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  meta: { marginTop: 3, color: "#64748B", fontSize: 12 },
  email: { marginTop: 12, color: "#334155" },
  requestMessage: { marginTop: 10, color: "#475569", lineHeight: 20 },
  date: { marginTop: 10, color: "#94A3B8", fontSize: 12 },
  actions: { flexDirection: "row", gap: 10, marginTop: 16 },
  action: { flex: 1, height: 44, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  approve: { backgroundColor: "#16A34A" },
  reject: { backgroundColor: "#DC2626" },
  disabled: { opacity: 0.6 },
  actionText: { color: "#FFFFFF", fontWeight: "700" },
});

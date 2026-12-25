import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  RefreshControl,
} from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import { useFocusEffect } from "@react-navigation/native";
import colors from "../utils/colors";
import ReplacementRequestCard from "../../components/ReplacementRequestCard";
import { tutorReplacementApi, formatMoney } from "../../services/tutorReplacementApi";

/**
 * ADMIN: All tutor replacement requests with status filter.
 * RN port of Flutter AdminTutorReplacementScreen (list part).
 *
 *   GET /TutorReplacement/admin/requests?status=
 *   -> AdminReplacementDetail for review actions
 *
 * Navigation: AdminStack screen name "AdminTutorReplacement".
 */

// "Approved" is transient on the backend (it immediately becomes
// "Tutor Assignment Pending"), so it is not offered as a filter.
const STATUS_FILTERS = [
  null,
  "Pending",
  "Under Review",
  "Tutor Assignment Pending",
  "Completed",
  "Rejected",
  "Cancelled",
];

const AdminTutorReplacement = ({ navigation }) => {
  const [statusFilter, setStatusFilter] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [requests, setRequests] = useState([]);

  const fetchRequests = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMessage("");
      const data = await tutorReplacementApi.adminRequests(statusFilter);
      setRequests(Array.isArray(data?.requests) ? data.requests : []);
    } catch (e) {
      setErrorMessage(e?.message || "Failed to load requests.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  // Refresh after returning from the detail/review screen.
  useFocusEffect(
    useCallback(() => {
      fetchRequests();
    }, [fetchRequests])
  );

  const openDetail = (item) => {
    navigation.navigate("AdminReplacementDetail", {
      replacementRequestId: item.replacement_request_id,
    });
  };

  const renderFooter = (item) => (
    <>
      {item.financial_status === "Pending Approval" && (
        <Text style={styles.financialWarning}>
          Fee adjustment awaiting review (Rs.{" "}
          {formatMoney(item.fee_difference)})
        </Text>
      )}
      <View style={styles.reviewRow}>
        <TouchableOpacity
          style={styles.reviewBtn}
          onPress={() => openDetail(item)}
          activeOpacity={0.85}
        >
          <Icon name="manage-search" size={18} color={colors.primary} />
          <Text style={styles.reviewBtnText}>Review</Text>
        </TouchableOpacity>
      </View>
    </>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.headerBtn}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Icon name="arrow-back" size={22} color={colors.primary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Tutor Replacement Requests</Text>
        <View style={styles.headerBtn} />
      </View>

      {/* Status filter chips */}
      <View style={styles.filterBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {STATUS_FILTERS.map((status) => {
            const active = statusFilter === status;
            return (
              <TouchableOpacity
                key={status ?? "All"}
                style={[styles.filterChip, active && styles.filterChipActive]}
                onPress={() => setStatusFilter(status)}
                activeOpacity={0.85}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    active && styles.filterChipTextActive,
                  ]}
                >
                  {status ?? "All"}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : errorMessage ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{errorMessage}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={fetchRequests}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={requests}
          keyExtractor={(item) =>
            String(item.replacement_request_id ?? Math.random())
          }
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={false}
              onRefresh={fetchRequests}
              colors={[colors.primary]}
            />
          }
          renderItem={({ item }) => (
            <ReplacementRequestCard
              request={item}
              showStudentName
              onPress={() => openDetail(item)}
              footer={renderFooter(item)}
            />
          )}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              No replacement requests found.
            </Text>
          }
        />
      )}
    </SafeAreaView>
  );
};

export default AdminTutorReplacement;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.white,
    paddingHorizontal: 10,
    paddingVertical: 12,
  },
  headerBtn: { width: 38, alignItems: "center" },
  headerTitle: { fontSize: 16, fontWeight: "700", color: "#176B60", flex: 1, textAlign: "center" },
  filterBar: {
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  filterChip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    paddingHorizontal: 13,
    paddingVertical: 7,
    marginRight: 7,
    backgroundColor: colors.white,
  },
  filterChipActive: {
    backgroundColor: colors.selectedBackground,
    borderColor: colors.primary,
  },
  filterChipText: { fontSize: 12, color: colors.text },
  filterChipTextActive: { color: "#176B60", fontWeight: "700" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  errorText: { color: colors.text, textAlign: "center", marginBottom: 12 },
  retryBtn: {
    backgroundColor: colors.primary,
    borderRadius: 8,
    paddingHorizontal: 22,
    paddingVertical: 10,
  },
  retryText: { color: "#FFFFFF", fontWeight: "700" },
  list: { padding: 14 },
  emptyText: { color: colors.muted, textAlign: "center", marginTop: 32 },
  financialWarning: {
    fontSize: 12,
    color: "#C2410C",
    fontWeight: "600",
    marginTop: 6,
  },
  reviewRow: { flexDirection: "row", justifyContent: "flex-end", marginTop: 6 },
  reviewBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  reviewBtnText: { color: colors.primary, fontWeight: "700", marginLeft: 5 },
});

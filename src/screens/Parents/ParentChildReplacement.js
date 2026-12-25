import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import colors from "../utils/colors";
import ReplacementRequestCard from "../../components/ReplacementRequestCard";
import { tutorReplacementApi } from "../../services/tutorReplacementApi";

/**
 * PARENT: Linked child's tutor replacement requests (read-only).
 * RN port of Flutter ParentChildReplacementScreen.
 *
 *   GET /TutorReplacement/parent/child/{studentId}
 *   (backend verifies the parent-child link — only linked children visible)
 *
 * Params (this project's convention, from ParentChildDetail):
 *   { studentId, childName }
 * Also accepts Flutter-style { child: {...} } for safety.
 *
 * Navigation: ParentStack screen name "ParentChildReplacement".
 */
const ParentChildReplacement = ({ navigation, route }) => {
  const params = route?.params || {};
  const child = params.child || {};
  const studentId =
    params.studentId ?? child.studentId ?? child.student_id ?? child.id;
  const childName =
    params.childName ||
    params.child_name ||
    child.fullName ||
    child.FullName ||
    child.name ||
    "Child";

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [requests, setRequests] = useState([]);

  const fetchRequests = useCallback(async () => {
    if (studentId === null || studentId === undefined) {
      setLoading(false);
      setErrorMessage("Student information not found.");
      return;
    }
    try {
      setLoading(true);
      setErrorMessage("");
      const data = await tutorReplacementApi.parentChildRequests(studentId);
      setRequests(Array.isArray(data?.requests) ? data.requests : []);
    } catch (e) {
      setErrorMessage(e?.message || "Failed to load requests.");
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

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
        <Text style={styles.headerTitle}>Tutor Replacement</Text>
        <View style={styles.headerBtn} />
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
          ListHeaderComponent={
            <Text style={styles.heading}>
              {childName}&apos;s tutor replacement requests
            </Text>
          }
          renderItem={({ item }) => (
            <ReplacementRequestCard request={item} />
          )}
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                No tutor replacement requests for this child.
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
};

export default ParentChildReplacement;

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
  headerTitle: { fontSize: 17, fontWeight: "700", color: "#176B60" },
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
  heading: {
    fontSize: 15,
    fontWeight: "700",
    color: "#176B60",
    marginBottom: 10,
  },
  emptyCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 18,
  },
  emptyText: { color: colors.muted, textAlign: "center" },
});

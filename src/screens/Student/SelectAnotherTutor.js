import React, { useCallback, useEffect, useState } from "react";
import TutorLeaveInfo from "../../components/TutorLeaveInfo";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import colors from "../utils/colors";
import { showToast } from "../utils/toast";
import RecommendedTutorCard from "../../components/RecommendedTutorCard";
import { tutorReplacementApi } from "../../services/tutorReplacementApi";

/**
 * STUDENT: Select another tutor after the assigned tutor rejected.
 * RN port of Flutter SelectAnotherTutorScreen.
 *
 *   GET /TutorReplacement/recommendations?courseId=&currentTutorId=
 *   PUT /TutorReplacement/select-tutor/{id} { tutorId }
 *
 * Params: { replacementRequestId, courseId, currentTutorId }
 * Navigation: StudentStack screen name "SelectAnotherTutor".
 */
const SelectAnotherTutor = ({ navigation, route }) => {
  const params = route?.params || {};
  const replacementRequestId =
    params.replacementRequestId ?? params.replacement_request_id ?? params.id;
  const courseId = params.courseId ?? params.course_id;
  const currentTutorId = params.currentTutorId ?? params.current_tutor_id;

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [recommendations, setRecommendations] = useState([]);
  const [selectedTutorId, setSelectedTutorId] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchRecommendations = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMessage("");
      const data = await tutorReplacementApi.recommendations(
        courseId,
        currentTutorId
      );
      setRecommendations(
        Array.isArray(data?.recommendations) ? data.recommendations : []
      );
    } catch (e) {
      setErrorMessage(e?.message || "Could not load tutors.");
    } finally {
      setLoading(false);
    }
  }, [courseId, currentTutorId]);

  useEffect(() => {
    fetchRecommendations();
  }, [fetchRecommendations]);

  const confirmSelection = async () => {
    if (!selectedTutorId) {
      Alert.alert("Validation", "Please select a replacement tutor first.");
      return;
    }
    try {
      setIsSubmitting(true);
      const data = await tutorReplacementApi.selectTutor(
        replacementRequestId,
        selectedTutorId
      );
      showToast(
        data?.message ||
          "The new tutor has been sent your assignment request."
      );
      navigation.goBack();
    } catch (e) {
      Alert.alert("Error", e?.message || "Unable to select the tutor.");
    } finally {
      setIsSubmitting(false);
    }
  };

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
        <Text style={styles.headerTitle}>Select Another Tutor</Text>
        <View style={styles.headerBtn} />
      </View>

      <Text style={styles.intro}>
        The previously assigned tutor did not accept the assignment. Choose
        another suitable tutor — your assignment request will be sent to them.
      </Text>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : errorMessage ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{errorMessage}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={fetchRecommendations}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={recommendations}
          keyExtractor={(item) =>
            String(item.tutor_id ?? item.tutorId ?? Math.random())
          }
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => {
            const tid = item.tutor_id ?? item.tutorId;
            return (
              <View>
                <RecommendedTutorCard
                  tutor={item}
                  selected={selectedTutorId === tid}
                  onSelect={() => setSelectedTutorId(tid)}
                />
                <TutorLeaveInfo tutorId={tid} />
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.card}>
              <Text style={styles.mutedText}>
                No suitable replacement tutor is currently available. Please try
                again later or contact Admin.
              </Text>
            </View>
          }
        />
      )}

      {!loading && !errorMessage && recommendations.length > 0 && (
        <TouchableOpacity
          style={[styles.confirmBtn, isSubmitting && styles.confirmBtnDisabled]}
          onPress={confirmSelection}
          disabled={isSubmitting}
          activeOpacity={0.9}
        >
          {isSubmitting ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Text style={styles.confirmBtnText}>Confirm Selection</Text>
          )}
        </TouchableOpacity>
      )}
    </SafeAreaView>
  );
};

export default SelectAnotherTutor;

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
  intro: {
    fontSize: 12.5,
    color: colors.muted,
    lineHeight: 19,
    paddingHorizontal: 14,
    paddingTop: 12,
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  errorText: { color: colors.text, textAlign: "center", marginBottom: 12 },
  retryBtn: {
    backgroundColor: colors.primary,
    borderRadius: 8,
    paddingHorizontal: 22,
    paddingVertical: 10,
  },
  retryText: { color: "#FFFFFF", fontWeight: "700" },
  list: { padding: 14, paddingBottom: 90 },
  card: {
    backgroundColor: colors.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 14,
  },
  mutedText: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  confirmBtn: {
    position: "absolute",
    left: 14,
    right: 14,
    bottom: 16,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: "center",
  },
  confirmBtnDisabled: { opacity: 0.6 },
  confirmBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 15 },
});

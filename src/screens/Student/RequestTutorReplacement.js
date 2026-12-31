import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import colors from "../utils/colors";
import { showToast } from "../utils/toast";
import RecommendedTutorCard from "../../components/RecommendedTutorCard";
import {
  tutorReplacementApi,
  REPLACEMENT_REASONS,
} from "../../services/tutorReplacementApi";

/**
 * STUDENT: Request a new tutor replacement.
 * RN port of Flutter RequestTutorReplacementScreen.
 *
 *   GET  /Student/my-tutors                 (active assignments only)
 *   GET  /TutorReplacement/recommendations?courseId=&currentTutorId=
 *   POST /TutorReplacement/request
 *        { courseId, currentTutorId, reason, description, preferredTutorId }
 *
 * Optional route params (e.g. from MyTutor "Request Replacement" button):
 *   { preselectedTutorId, preselectedCourseId,
 *     preselectedTutorName, preselectedCourseName }
 *
 * Navigation: StudentStack screen name "RequestTutorReplacement".
 */
const RequestTutorReplacement = ({ navigation, route }) => {
  const params = route?.params || {};

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [assignments, setAssignments] = useState([]);
  const [selectedAssignment, setSelectedAssignment] = useState(null);

  const [selectedReason, setSelectedReason] = useState(null);
  const [description, setDescription] = useState("");

  const [recommendations, setRecommendations] = useState([]);
  const [isLoadingRecommendations, setIsLoadingRecommendations] =
    useState(false);
  const [showRecommendations, setShowRecommendations] = useState(false);
  const [preferredTutorId, setPreferredTutorId] = useState(null);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const assignmentKey = (a) => `${a?.tutorId ?? a?.tutor_id}-${a?.courseId ?? a?.course_id}`;

  const fetchAssignments = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMessage("");
      const data = await tutorReplacementApi.myTutors();
      const list = Array.isArray(data) ? data : data?.tutors || [];

      // Only ACTIVE assignments (not completed, not already replaced) can be replaced.
      const active = list.filter(
        (t) =>
          t &&
          t.isCompleted !== true &&
          t.is_completed !== true &&
          t.isReplaced !== true
      );
      setAssignments(active);

      // Restore preselection (from MyTutor) or previous selection if possible.
      const preTutor =
        params.preselectedTutorId ?? params.preselected_tutor_id;
      const preCourse =
        params.preselectedCourseId ?? params.preselected_course_id;

      if (preTutor != null && preCourse != null) {
        const match = active.find(
          (t) =>
            Number(t.tutorId ?? t.tutor_id) === Number(preTutor) &&
            Number(t.courseId ?? t.course_id) === Number(preCourse)
        );
        if (match) {
          // Opened for one tutor in My Tutor: show only that tutor and course.
          setAssignments([match]);
          setSelectedAssignment(match);
        }
      }
    } catch (e) {
      setErrorMessage(e?.message || "Unable to load your active tutors.");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchAssignments();
  }, [fetchAssignments]);

  const pickAssignment = (item) => {
    setSelectedAssignment(item);
    // Recommendations belong to the previous assignment — reset them.
    setRecommendations([]);
    setShowRecommendations(false);
    setPreferredTutorId(null);
  };

  const loadRecommendations = async () => {
    if (!selectedAssignment) {
      Alert.alert("Select Tutor", "Select your current tutor and course first.");
      return;
    }
    try {
      setIsLoadingRecommendations(true);
      setShowRecommendations(true);
      setRecommendations([]);
      setPreferredTutorId(null);

      const courseId = selectedAssignment.courseId ?? selectedAssignment.course_id;
      const tutorId = selectedAssignment.tutorId ?? selectedAssignment.tutor_id;

      const data = await tutorReplacementApi.recommendations(courseId, tutorId);
      setRecommendations(
        Array.isArray(data?.recommendations) ? data.recommendations : []
      );
    } catch (e) {
      Alert.alert("Error", e?.message || "Could not load recommendations.");
    } finally {
      setIsLoadingRecommendations(false);
    }
  };

  const submitRequest = async () => {
    if (!selectedAssignment) {
      Alert.alert("Validation", "Select your current tutor and course.");
      return;
    }
    if (!selectedReason) {
      Alert.alert("Validation", "Please select a replacement reason.");
      return;
    }
    try {
      setIsSubmitting(true);
      const data = await tutorReplacementApi.createRequest({
        courseId: Number(
          selectedAssignment.courseId ?? selectedAssignment.course_id
        ),
        currentTutorId: Number(
          selectedAssignment.tutorId ?? selectedAssignment.tutor_id
        ),
        reason: selectedReason,
        description: description.trim() ? description.trim() : null,
        preferredTutorId: preferredTutorId,
      });
      showToast(data?.message || "Request submitted. It is now Pending Admin review.");
      navigation.goBack();
    } catch (e) {
      Alert.alert("Error", e?.message || "Could not submit the request.");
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
        <Text style={styles.headerTitle}>Request Replacement</Text>
        <View style={styles.headerBtn} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {loading ? (
            <View style={styles.centerBlock}>
              <ActivityIndicator size="large" color={colors.primary} />
            </View>
          ) : errorMessage ? (
            <View style={styles.centerBlock}>
              <Text style={styles.errorText}>{errorMessage}</Text>
              <TouchableOpacity style={styles.retryBtn} onPress={fetchAssignments}>
                <Text style={styles.retryText}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {/* 1) Current tutor + course */}
              <Text style={styles.sectionTitle}>1. CURRENT TUTOR & COURSE</Text>
              {assignments.length === 0 ? (
                <View style={styles.card}>
                  <Text style={styles.mutedText}>
                    You have no active tutor assignment. Replacement can only be
                    requested for an in-progress course.
                  </Text>
                </View>
              ) : (
                assignments.map((item) => {
                  const isSelected =
                    selectedAssignment &&
                    assignmentKey(selectedAssignment) === assignmentKey(item);
                  return (
                    <TouchableOpacity
                      key={assignmentKey(item)}
                      style={[styles.card, isSelected && styles.cardSelected]}
                      onPress={() => pickAssignment(item)}
                      activeOpacity={0.85}
                    >
                      <View style={styles.assignmentRow}>
                        <View style={styles.avatar}>
                          <Text style={styles.avatarText}>
                            {(item.tutorName || item.tutor_name || "T")
                              .charAt(0)
                              .toUpperCase()}
                          </Text>
                        </View>
                        <View style={{ flex: 1, marginHorizontal: 10 }}>
                          <Text style={styles.assignmentName}>
                            {item.tutorName || item.tutor_name || "Tutor"}
                          </Text>
                          <Text style={styles.assignmentCourse}>
                            {item.courseName || item.course_name || "Course"}
                          </Text>
                        </View>
                        <Icon
                          name={
                            isSelected
                              ? "radio-button-checked"
                              : "radio-button-unchecked"
                          }
                          size={22}
                          color={isSelected ? colors.primary : colors.iconMuted}
                        />
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}

              {/* 2) Reason */}
              <Text style={styles.sectionTitle}>2. REASON FOR REPLACEMENT</Text>
              <View style={styles.card}>
                <View style={styles.chipsWrap}>
                  {REPLACEMENT_REASONS.map((reason) => {
                    const active = selectedReason === reason;
                    return (
                      <TouchableOpacity
                        key={reason}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => setSelectedReason(reason)}
                        activeOpacity={0.85}
                      >
                        <Text
                          style={[styles.chipText, active && styles.chipTextActive]}
                        >
                          {reason}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* 3) Description */}
              <Text style={styles.sectionTitle}>3. NOTE FOR ADMIN (OPTIONAL)</Text>
              <View style={styles.card}>
                <TextInput
                  value={description}
                  onChangeText={setDescription}
                  placeholder="Describe the issue in a few lines (optional)"
                  placeholderTextColor={colors.placeholder}
                  multiline
                  maxLength={1000}
                  style={styles.descriptionInput}
                />
                <Text style={styles.counter}>{description.length}/1000</Text>
              </View>

              {/* 4) Recommendations */}
              <Text style={styles.sectionTitle}>4. RECOMMENDED TUTORS (OPTIONAL)</Text>
              <TouchableOpacity
                style={styles.outlineBtn}
                onPress={loadRecommendations}
                disabled={isLoadingRecommendations}
                activeOpacity={0.85}
              >
                {isLoadingRecommendations ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <>
                    <Icon name="recommend" size={18} color={colors.primary} />
                    <Text style={styles.outlineBtnText}>
                      View Recommended Tutors
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              {showRecommendations && !isLoadingRecommendations && (
                <View style={{ marginTop: 10 }}>
                  {recommendations.length === 0 ? (
                    <View style={styles.card}>
                      <Text style={styles.mutedText}>
                        No suitable replacement tutor is currently available for
                        this course and your timings. You can still submit the
                        request — Admin will assign a tutor.
                      </Text>
                    </View>
                  ) : (
                    <>
                      <Text style={styles.mutedText}>
                        Tap a tutor to set them as your preferred replacement.
                        Leave all unselected for an automatic recommendation by
                        Admin. Urgent tutors (outside the normal radius) are
                        charged a higher fee — shown on the card.
                      </Text>
                      {recommendations.map((tutor) => {
                        const tid = tutor.tutor_id ?? tutor.tutorId;
                        return (
                          <RecommendedTutorCard
                            key={String(tid)}
                            tutor={tutor}
                            selected={preferredTutorId === tid}
                            onSelect={() => setPreferredTutorId(tid)}
                          />
                        );
                      })}
                      {preferredTutorId !== null && (
                        <TouchableOpacity
                          style={styles.clearBtn}
                          onPress={() => setPreferredTutorId(null)}
                        >
                          <Text style={styles.clearBtnText}>
                            Clear preferred tutor (automatic recommendation)
                          </Text>
                        </TouchableOpacity>
                      )}
                    </>
                  )}
                </View>
              )}

              <TouchableOpacity
                style={[styles.submitBtn, isSubmitting && styles.submitBtnDisabled]}
                onPress={submitRequest}
                disabled={isSubmitting}
                activeOpacity={0.9}
              >
                {isSubmitting ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.submitBtnText}>Submit Request</Text>
                )}
              </TouchableOpacity>
              <Text style={styles.footNote}>
                Your request will be Pending. Admin reviews it, then the new
                tutor must accept before your remaining classes are transferred.
                Already-completed classes stay with your current tutor.
              </Text>
              <View style={{ height: 24 }} />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default RequestTutorReplacement;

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
  content: { padding: 14 },
  centerBlock: { alignItems: "center", paddingVertical: 40 },
  errorText: { color: colors.text, textAlign: "center", marginBottom: 12 },
  retryBtn: {
    backgroundColor: colors.primary,
    borderRadius: 8,
    paddingHorizontal: 22,
    paddingVertical: 10,
  },
  retryText: { color: "#FFFFFF", fontWeight: "700" },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1.1,
    color: "#176B60",
    marginTop: 14,
    marginBottom: 8,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 14,
    marginBottom: 10,
  },
  cardSelected: { borderColor: colors.primary, borderWidth: 1.6 },
  assignmentRow: { flexDirection: "row", alignItems: "center" },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.lightGreen,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: colors.primary, fontWeight: "700", fontSize: 16 },
  assignmentName: { fontSize: 14.5, fontWeight: "700", color: colors.text },
  assignmentCourse: { fontSize: 12.5, color: colors.muted, marginTop: 2 },
  chipsWrap: { flexDirection: "row", flexWrap: "wrap" },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
    marginBottom: 8,
    backgroundColor: colors.white,
  },
  chipActive: { backgroundColor: colors.selectedBackground, borderColor: colors.primary },
  chipText: { fontSize: 12.5, color: colors.text },
  chipTextActive: { color: "#176B60", fontWeight: "700" },
  descriptionInput: {
    minHeight: 84,
    textAlignVertical: "top",
    fontSize: 14,
    color: colors.text,
  },
  counter: { fontSize: 11, color: colors.placeholder, textAlign: "right", marginTop: 4 },
  outlineBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 12,
    backgroundColor: colors.white,
  },
  outlineBtnText: { color: colors.primary, fontWeight: "700", marginLeft: 7 },
  mutedText: { color: colors.muted, fontSize: 12.5, lineHeight: 19, marginBottom: 8 },
  clearBtn: { alignItems: "center", paddingVertical: 10 },
  clearBtnText: { color: colors.primary, fontWeight: "600", fontSize: 13 },
  submitBtn: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 16,
  },
  submitBtnDisabled: { opacity: 0.6 },
  submitBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 15 },
  footNote: { fontSize: 11.5, color: colors.muted, lineHeight: 17, marginTop: 10 },
});

import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import Icon from "react-native-vector-icons/MaterialIcons";
import { Picker } from "@react-native-picker/picker";
import { getMyProgress } from "../services/performanceApi";

// ===========================================================================
// StudentProgressSection - React Native port of the group member's
// StudentProgressSection.dart (the "Course progress" card on the student
// dashboard in their StudentHome.dart).
//
// Shows per-course totals, a completion bar, tutor rating and the latest
// tutor comments. Reloads whenever the dashboard regains focus (the Flutter
// app refreshes it via GlobalKey after a schedule save).
//
// Usage (inside StudentHome.js <ScrollView>):
//   import StudentProgressSection from "../../components/StudentProgressSection";
//   <StudentProgressSection />
//
// Backend: GET /api/student/progress (StudentProgressController) ✓ exists.
// ===========================================================================

const TEAL = "#0F766E";
const CARD_BORDER = "#E7EDF2";

const clamp01 = (value) => Math.max(0, Math.min(1, Number(value) || 0));

export default function StudentProgressSection({ style }) {
  const [courses, setCourses] = useState(null); // null = still loading
  const [error, setError] = useState(null);
  const [selectedId, setSelectedId] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const data = await getMyProgress();
      setCourses(data);
      setError(null);
      // Keep the current selection if it still exists, otherwise fall back
      // to the first course (same rule as the Dart implementation).
      setSelectedId((previous) => {
        const stillExists = data.some(
          (course) => Number(course.courseId) === Number(previous)
        );
        if (stillExists) return previous;
        return data.length > 0 ? data[0].courseId : null;
      });
    } catch (e) {
      setCourses(null);
      setError(e.message || "Unable to load progress. Please try again.");
    }
  }, []);

  // Auto-refresh whenever the dashboard comes back into focus.
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  // ---------------------------------------------------------------------
  // ERROR / LOADING / EMPTY
  // ---------------------------------------------------------------------
  if (error) {
    return (
      <View style={[styles.card, styles.errorCard, style]}>
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity
          onPress={refresh}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityRole="button"
          accessibilityLabel="Retry"
        >
          <Icon name="refresh" size={22} color={TEAL} />
        </TouchableOpacity>
      </View>
    );
  }

  if (courses === null) {
    return (
      <View style={[styles.card, styles.loadingCard, style]}>
        <ActivityIndicator size="small" color={TEAL} />
      </View>
    );
  }

  if (courses.length === 0) {
    return (
      <View style={[styles.card, style]}>
        <Text style={styles.title}>Course progress</Text>
        <Text style={styles.emptyText}>
          No booked classes yet. Progress appears after a booking is accepted.
        </Text>
      </View>
    );
  }

  const course =
    courses.find((item) => Number(item.courseId) === Number(selectedId)) ||
    courses[0];

  const percent = Number(course.completionPercentage) || 0;
  const comments = Array.isArray(course.tutorComments) ? course.tutorComments : [];
  const rating =
    course.averageTutorRating === null || course.averageTutorRating === undefined
      ? null
      : Number(course.averageTutorRating);
  const ratingCount = Number(course.tutorRatingCount) || 0;

  return (
    <View style={[styles.card, style]}>
      <Text style={styles.title}>Course progress</Text>

      {/* COURSE SELECTOR */}
      <View style={styles.pickerBox}>
        <Picker
          selectedValue={Number(course.courseId)}
          onValueChange={(value) => setSelectedId(value)}
          style={styles.picker}
          dropdownIconColor={TEAL}
        >
          {courses.map((item) => (
            <Picker.Item
              key={String(item.courseId)}
              label={String(item.courseTitle || "Untitled course")}
              value={Number(item.courseId)}
            />
          ))}
        </Picker>
      </View>

      {/* COUNTS */}
      <View style={styles.countsRow}>
        <Text style={styles.countText}>Total: {course.totalClasses ?? 0}</Text>
        <Text style={styles.countText}>Completed: {course.completedClasses ?? 0}</Text>
        <Text style={styles.countText}>Remaining: {course.remainingClasses ?? 0}</Text>
      </View>

      {/* PROGRESS BAR */}
      <View style={styles.barTrack}>
        <View
          style={[styles.barFill, { width: `${(clamp01(percent / 100) * 100).toFixed(2)}%` }]}
        />
      </View>
      <Text style={styles.percentText}>{percent.toFixed(1)}% complete</Text>

      {/* STUDENT PERFORMANCE */}
      <Text style={styles.subheader}>Student performance</Text>
      {rating !== null ? (
        <Text style={styles.ratingText}>
          Tutor rating: {rating} / 5 ({ratingCount} rating{ratingCount === 1 ? "" : "s"})
        </Text>
      ) : null}
      {rating === null && comments.length === 0 ? (
        <Text style={styles.mutedText}>No tutor performance feedback available yet.</Text>
      ) : null}
      {comments.map((comment, index) => (
        <Text key={`${index}-${String(comment).slice(0, 24)}`} style={styles.commentText}>
          Tutor: {comment}
        </Text>
      ))}

      <Text style={styles.disclaimer}>
        Based on accepted and completed bookings; cancelled and replaced classes are
        excluded.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    padding: 16,
    marginBottom: 16,
  },
  loadingCard: {
    paddingVertical: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  errorCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  errorText: {
    flex: 1,
    marginRight: 10,
    color: "#B91C1C",
    fontSize: 13.5,
    lineHeight: 19,
  },
  title: {
    fontSize: 19,
    fontWeight: "bold",
    color: "#1F2937",
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 13.5,
    color: "#607D8B",
    lineHeight: 20,
  },
  pickerBox: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    overflow: "hidden",
    marginBottom: 10,
  },
  picker: { color: "#1F2937" },
  countsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginBottom: 12,
  },
  countText: {
    fontSize: 13.5,
    color: "#374151",
    marginRight: 24,
    marginBottom: 8,
    fontWeight: "600",
  },
  barTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: "#E5E7EB",
    overflow: "hidden",
  },
  barFill: {
    height: 8,
    borderRadius: 4,
    backgroundColor: TEAL,
  },
  percentText: {
    marginTop: 6,
    fontSize: 13,
    color: TEAL,
    fontWeight: "700",
  },
  subheader: {
    marginTop: 12,
    fontSize: 14,
    fontWeight: "bold",
    color: "#1F2937",
  },
  ratingText: {
    marginTop: 4,
    fontSize: 13.5,
    color: "#374151",
  },
  mutedText: {
    marginTop: 4,
    fontSize: 13.5,
    color: "#607D8B",
  },
  commentText: {
    marginTop: 4,
    fontSize: 13.5,
    color: "#374151",
    lineHeight: 19,
  },
  disclaimer: {
    marginTop: 6,
    fontSize: 12,
    color: "rgba(0,0,0,0.54)",
    lineHeight: 17,
  },
});

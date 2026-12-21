import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import Icon from "react-native-vector-icons/MaterialIcons";
import { Picker } from "@react-native-picker/picker";
import {
  getMyPerformance,
  getPerformanceStudents,
  getStudentPerformance,
} from "../../services/performanceApi";

// ===========================================================================
// StudentPerformanceScreen - React Native port of the group member's
// StudentPerformanceScreen.dart.
//
//   * Student mode (default): "My Performance" via GET /api/performance/mine
//   * Tutor mode: "Student Performance" - pick a student from
//     GET /api/performance/students, report from
//     GET /api/performance/students/{id}
//
// Register in BOTH stacks (role-param pattern used by ComplaintUserScreen):
//   // StudentStack.js
//   import StudentPerformanceScreen from "../screens/utils/StudentPerformanceScreen";
//   <Stack.Screen name="StudentPerformance" component={StudentPerformanceScreen} />
//
//   // TutorStack.js
//   import StudentPerformanceScreen from "../screens/utils/StudentPerformanceScreen";
//   <Stack.Screen name="TutorStudentPerformance">
//     {props => <StudentPerformanceScreen {...props} tutorMode />}
//   </Stack.Screen>
//
// NOTE: the /api/performance/* endpoints are not implemented in
// FYP-TASK-Backend yet (missing from the group member's backend too, where
// this screen was never navigated to). Until a PerformanceController is
// added, this screen shows its error state with a retry button.
// ===========================================================================

const TEAL = "#168E80";

const pad2 = (n) => String(n).padStart(2, "0");

const formatDate = (value) => {
  if (value === null || value === undefined || value === "") return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return (
    `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()} ` +
    `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
  );
};

const clamp01 = (value) => Math.max(0, Math.min(1, Number(value) || 0));

const asArray = (value) => (Array.isArray(value) ? value : []);

// ---------------------------------------------------------------------------
// Metric card: title + progress bar + value (the Flutter _metric helper)
// ---------------------------------------------------------------------------
function MetricCard({ title, value, progress }) {
  return (
    <View style={styles.metricCard}>
      <Text style={styles.metricTitle}>{title}</Text>
      <View style={styles.barTrack}>
        <View
          style={[
            styles.barFill,
            { width: `${(clamp01(progress) * 100).toFixed(2)}%` },
          ]}
        />
      </View>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  );
}

export default function StudentPerformanceScreen({ tutorMode = false }) {
  const navigation = useNavigation();

  const [students, setStudents] = useState([]);
  const [selected, setSelected] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const selectedRef = useRef(null);
  const mountedRef = useRef(true);

  const loadReport = useCallback(async (studentId) => {
    const data = await getStudentPerformance(studentId);
    if (!mountedRef.current) return;
    setReport(data);
    setError(null);
  }, []);

  // One-shot initial load (the Flutter initState _load).
  const load = useCallback(async () => {
    try {
      if (tutorMode) {
        const rows = await getPerformanceStudents();
        if (!mountedRef.current) return;
        setStudents(rows);

        let target = selectedRef.current;
        if (target == null && rows.length > 0) {
          target = Number(rows[0].studentId);
          selectedRef.current = target;
          if (mountedRef.current) setSelected(target);
        }
        if (target != null) await loadReport(target);
      } else {
        const data = await getMyPerformance();
        if (!mountedRef.current) return;
        setReport(data);
        setError(null);
      }
    } catch (e) {
      if (!mountedRef.current) return;
      setError(
        e.message ||
          (tutorMode
            ? "Unable to load your students."
            : "Unable to load performance report.")
      );
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [tutorMode, loadReport]);

  useEffect(() => {
    mountedRef.current = true;
    load();
    return () => {
      mountedRef.current = false;
    };
  }, [load]);

  // Dropdown change (tutor mode): fetch the selected student's report.
  const onPickStudent = async (value) => {
    selectedRef.current = value;
    setSelected(value);
    setReport(null);
    try {
      await loadReport(value);
    } catch (e) {
      if (mountedRef.current) {
        setError(e.message || "Unable to load selected student report.");
      }
    }
  };

  // ---------------------------------------------------------------------
  // BODY
  // ---------------------------------------------------------------------
  const body = () => {
    if (loading) {
      return (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={TEAL} />
        </View>
      );
    }

    if (error && report === null) {
      return (
        <View style={styles.center}>
          <Icon name="error-outline" size={44} color="#FCA5A5" />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            activeOpacity={0.85}
            onPress={() => {
              setLoading(true);
              setError(null);
              load();
            }}
            accessibilityRole="button"
          >
            <Icon name="refresh" size={18} color="#FFFFFF" />
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      );
    }

    const marks = asArray(report?.marks);
    const attendance = asArray(report?.attendance);
    const notes = asArray(report?.notes);

    return (
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* STUDENT PICKER (tutor mode) */}
        {tutorMode ? (
          <View style={styles.pickerBox}>
            <Picker
              selectedValue={selected}
              onValueChange={onPickStudent}
              style={styles.picker}
              dropdownIconColor={TEAL}
            >
              <Picker.Item label="Choose student" value={null} />
              {students.map((student) => (
                <Picker.Item
                  key={String(student.studentId)}
                  label={String(student.name || "Student")}
                  value={Number(student.studentId)}
                />
              ))}
            </Picker>
          </View>
        ) : null}

        {report === null ? (
          <Text style={styles.noDataText}>No linked students found.</Text>
        ) : (
          <>
            {/* METRICS */}
            <MetricCard
              title="Attendance"
              value={`${report.attendancePercentage ?? 0}%`}
              progress={clamp01((Number(report.attendancePercentage) || 0) / 100)}
            />
            <MetricCard
              title="Average marks"
              value={`${report.averageMarks ?? 0}%`}
              progress={clamp01((Number(report.averageMarks) || 0) / 100)}
            />
            <MetricCard
              title="Learning progress"
              value={`${report.completedClasses ?? 0} / ${report.totalClasses ?? 0} classes`}
              progress={
                Number(report.totalClasses) === 0
                  ? 0
                  : (Number(report.completedClasses) || 0) /
                    Number(report.totalClasses)
              }
            />

            {/* ASSESSMENT MARKS */}
            <Text style={styles.listHeader}>Assessment marks</Text>
            <Text style={styles.listSubheader}>Obtained / total</Text>
            {marks.map((mark, index) => (
              <View key={`mark-${index}`} style={styles.listItem}>
                <Text style={styles.listItemTitle}>
                  {mark?.title} · {mark?.assessmentType}
                </Text>
                <Text style={styles.listItemSubtitle}>
                  {mark?.marksObtained} / {mark?.totalMarks} ·{" "}
                  {formatDate(mark?.assessmentDate)}
                </Text>
              </View>
            ))}

            {/* ATTENDANCE HISTORY */}
            <Text style={styles.listHeader}>Attendance history</Text>
            {attendance.map((entry, index) => {
              const present = entry?.attendanceStatus === "Present";
              return (
                <View key={`att-${index}`} style={styles.listItemRow}>
                  <Icon
                    name={present ? "check-circle" : "cancel"}
                    size={20}
                    color={present ? "#22C55E" : "#EF4444"}
                    style={{ marginRight: 10, marginTop: 2 }}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.listItemTitle}>{entry?.attendanceStatus}</Text>
                    <Text style={styles.listItemSubtitle}>
                      {formatDate(entry?.markedAt)}
                    </Text>
                  </View>
                </View>
              );
            })}

            {/* TUTOR PROGRESS NOTES */}
            <Text style={styles.listHeader}>Tutor progress notes</Text>
            {notes.map((note, index) => (
              <View key={`note-${index}`} style={styles.listItemRow}>
                <Icon
                  name="notes"
                  size={20}
                  color="#64748B"
                  style={{ marginRight: 10, marginTop: 2 }}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.listItemTitle}>{note?.note}</Text>
                  <Text style={styles.listItemSubtitle}>
                    {formatDate(note?.createdAt)}
                  </Text>
                </View>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    );
  };

  return (
    <View style={styles.screen}>
      {/* APP BAR */}
      <View style={styles.appBar}>
        <TouchableOpacity
          style={styles.appBarIcon}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Icon name="arrow-back" size={24} color="#1F2937" />
        </TouchableOpacity>
        <Text style={styles.appBarTitle}>
          {tutorMode ? "Student Performance" : "My Performance"}
        </Text>
        <View style={styles.appBarIcon} />
      </View>

      {body()}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F5F8F8" },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 30,
  },
  appBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 6,
    paddingVertical: 8,
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  appBarIcon: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  appBarTitle: {
    flex: 1,
    textAlign: "center",
    color: "#1F2937",
    fontSize: 17,
    fontWeight: "800",
  },
  scrollContent: { padding: 16, paddingBottom: 32 },

  errorText: {
    marginTop: 12,
    fontSize: 13.5,
    color: "#607D8B",
    textAlign: "center",
    lineHeight: 20,
  },
  retryButton: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 16,
    backgroundColor: TEAL,
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 11,
  },
  retryText: { color: "#FFFFFF", fontWeight: "700", marginLeft: 8, fontSize: 14 },

  pickerBox: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E7EDF2",
    overflow: "hidden",
    marginBottom: 14,
  },
  picker: { color: "#1F2937" },

  noDataText: {
    fontSize: 14,
    color: "#607D8B",
    textAlign: "center",
    marginTop: 20,
  },

  metricCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E7EDF2",
    padding: 14,
    marginBottom: 12,
  },
  metricTitle: { fontSize: 14, fontWeight: "bold", color: "#1F2937" },
  barTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: "#E5E7EB",
    overflow: "hidden",
    marginTop: 10,
    marginBottom: 8,
  },
  barFill: { height: 8, borderRadius: 4, backgroundColor: TEAL },
  metricValue: { fontSize: 13.5, color: "#374151" },

  listHeader: {
    fontSize: 15,
    fontWeight: "800",
    color: "#1F2937",
    marginTop: 14,
    marginBottom: 2,
  },
  listSubheader: { fontSize: 12.5, color: "#607D8B", marginBottom: 4 },
  listItem: {
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E7EDF2",
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginTop: 6,
  },
  listItemRow: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E7EDF2",
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginTop: 6,
  },
  listItemTitle: { fontSize: 14, color: "#1F2937", fontWeight: "600" },
  listItemSubtitle: {
    fontSize: 12.5,
    color: "#607D8B",
    marginTop: 3,
    lineHeight: 17,
  },
});

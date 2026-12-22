import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import Icon from "react-native-vector-icons/MaterialIcons";
import { Picker } from "@react-native-picker/picker";
import {
  getMyPerformance,
  getPerformanceStudents,
  getStudentPerformance,
} from "../../services/performanceApi";

const TEAL = "#168E80";
const BORDER = "#E7EDF2";
const MUTED = "#607D8B";

const pad2 = (value) => String(value).padStart(2, "0");

const formatDate = (value) => {
  if (value === null || value === undefined || value === "") return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()} ${pad2(
    date.getHours()
  )}:${pad2(date.getMinutes())}`;
};

const clamp01 = (value) => Math.max(0, Math.min(1, Number(value) || 0));
const asArray = (value) => (Array.isArray(value) ? value : []);
const numberValue = (value) => Number(value) || 0;
const percent = (value) => `${numberValue(value).toFixed(1)}%`;

function MetricCard({ title, value, progress, helper }) {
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
      {helper ? <Text style={styles.metricHelper}>{helper}</Text> : null}
    </View>
  );
}

function EmptyText({ children }) {
  return <Text style={styles.emptyText}>{children}</Text>;
}

export default function StudentPerformanceScreen({ tutorMode = false }) {
  const navigation = useNavigation();
  const [students, setStudents] = useState([]);
  const [selected, setSelected] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const selectedRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        if (tutorMode) {
          const rows = await getPerformanceStudents();
          if (!mountedRef.current) return;
          setStudents(rows);

          let target = selectedRef.current;
          if (target == null && rows.length > 0) {
            target = Number(rows[0].studentId);
            selectedRef.current = target;
            setSelected(target);
          }

          if (target == null) {
            setReport(null);
          } else {
            const data = await getStudentPerformance(target);
            if (mountedRef.current) setReport(data);
          }
        } else {
          const data = await getMyPerformance();
          if (mountedRef.current) setReport(data);
        }
      } catch (e) {
        if (mountedRef.current) {
          setError(
            e.message ||
              (tutorMode
                ? "Unable to load student performance."
                : "Unable to load your performance report.")
          );
        }
      } finally {
        if (mountedRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [tutorMode]
  );

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onPickStudent = async (value) => {
    selectedRef.current = value;
    setSelected(value);
    setReport(null);
    setError(null);
    if (value == null) return;

    try {
      const data = await getStudentPerformance(value);
      if (mountedRef.current) setReport(data);
    } catch (e) {
      if (mountedRef.current) {
        setError(e.message || "Unable to load the selected student report.");
      }
    }
  };

  const renderReport = () => {
    const courses = asArray(report?.courses);
    const marks = asArray(report?.marks);
    const attendance = asArray(report?.attendance);
    const notes = asArray(report?.notes);
    const attendanceRecords = numberValue(report?.attendanceRecords);
    const totalClasses = numberValue(report?.totalClasses);
    const completedClasses = numberValue(report?.completedClasses);
    const averageMarks = report?.averageMarks;

    return (
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => load(true)}
            colors={[TEAL]}
            tintColor={TEAL}
          />
        }
      >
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

        {tutorMode && report?.studentName ? (
          <Text style={styles.reportName}>{report.studentName}</Text>
        ) : null}

        {error ? <Text style={styles.errorBanner}>{error}</Text> : null}

        <MetricCard
          title="Attendance"
          value={attendanceRecords > 0 ? percent(report?.attendancePercentage) : "No records"}
          progress={numberValue(report?.attendancePercentage) / 100}
          helper={
            attendanceRecords > 0
              ? `${attendanceRecords} attendance record${attendanceRecords === 1 ? "" : "s"}`
              : "Attendance appears after a class is marked."
          }
        />
        <MetricCard
          title="Average marks"
          value={
            averageMarks === null || averageMarks === undefined
              ? report?.gradedCourses > 0
                ? `${numberValue(report?.gradedCourses)} course grade${
                    numberValue(report?.gradedCourses) === 1 ? "" : "s"
                  }`
                : "No grades"
              : percent(averageMarks)
          }
          progress={numberValue(averageMarks) / 100}
          helper="Numeric grades are averaged; letter grades are shown below."
        />
        <MetricCard
          title="Class progress"
          value={`${completedClasses} / ${totalClasses} booked classes`}
          progress={totalClasses === 0 ? 0 : completedClasses / totalClasses}
          helper="Accepted and completed bookings; cancelled classes are excluded."
        />

        <Text style={styles.listHeader}>Course performance</Text>
        {courses.length === 0 ? (
          <EmptyText>No course performance records yet.</EmptyText>
        ) : (
          courses.map((course) => {
            const courseTotal = numberValue(course?.totalClasses);
            const courseCompleted = numberValue(course?.completedClasses);
            const courseAttendanceRecords = numberValue(course?.attendanceRecords);
            return (
              <View key={`course-${course?.courseId}`} style={styles.courseCard}>
                <View style={styles.courseTitleRow}>
                  <Text style={styles.courseTitle}>{course?.courseTitle || "Untitled course"}</Text>
                  {course?.grade ? (
                    <View style={styles.gradeBadge}>
                      <Text style={styles.gradeBadgeText}>Grade {course.grade}</Text>
                    </View>
                  ) : null}
                </View>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${clamp01(
                          courseTotal === 0
                            ? 0
                            : courseCompleted / courseTotal
                        ) * 100}%`,
                      },
                    ]}
                  />
                </View>
                <Text style={styles.courseDetail}>
                  {courseCompleted} of {courseTotal} booked classes completed (
                  {percent(course?.completionPercentage)})
                </Text>
                <Text style={styles.courseDetail}>
                  {courseAttendanceRecords > 0
                    ? `Attendance: ${percent(course?.attendancePercentage)} (${courseAttendanceRecords} records)`
                    : "No attendance records for this course"}
                </Text>
              </View>
            );
          })
        )}

        <Text style={styles.listHeader}>Course grades</Text>
        {marks.length === 0 ? (
          <EmptyText>No course grades have been added yet.</EmptyText>
        ) : (
          marks.map((mark, index) => (
            <View key={`mark-${mark?.courseId || index}`} style={styles.listItem}>
              <Text style={styles.listItemTitle}>{mark?.title || "Course grade"}</Text>
              <Text style={styles.listItemSubtitle}>
                {mark?.grade ? `Grade: ${mark.grade}` : "Grade not available"}
                {mark?.marksObtained !== null && mark?.marksObtained !== undefined
                  ? ` · ${numberValue(mark.marksObtained)}/100`
                  : ""}
              </Text>
            </View>
          ))
        )}

        <Text style={styles.listHeader}>Attendance history</Text>
        {attendance.length === 0 ? (
          <EmptyText>No attendance history yet.</EmptyText>
        ) : (
          attendance.map((entry, index) => {
            const present = entry?.attendanceStatus === "Present" || entry?.attendanceStatus === "Late";
            return (
              <View key={`att-${index}`} style={styles.listItemRow}>
                <Icon
                  name={present ? "check-circle" : "cancel"}
                  size={20}
                  color={present ? "#22C55E" : "#EF4444"}
                  style={styles.listIcon}
                />
                <View style={styles.listBody}>
                  <Text style={styles.listItemTitle}>
                    {entry?.attendanceStatus || "Unknown"} · {entry?.courseTitle || "Course"}
                  </Text>
                  <Text style={styles.listItemSubtitle}>
                    {entry?.classType ? `${entry.classType} · ` : ""}
                    {formatDate(entry?.classDate || entry?.markedAt)}
                  </Text>
                  {entry?.remarks ? (
                    <Text style={styles.listItemSubtitle}>{entry.remarks}</Text>
                  ) : null}
                </View>
              </View>
            );
          })
        )}

        <Text style={styles.listHeader}>Tutor feedback</Text>
        {notes.length === 0 ? (
          <EmptyText>No tutor feedback yet.</EmptyText>
        ) : (
          notes.map((note, index) => (
            <View key={`note-${index}`} style={styles.listItemRow}>
              <Icon name="notes" size={20} color="#64748B" style={styles.listIcon} />
              <View style={styles.listBody}>
                <Text style={styles.listItemTitle}>{note?.note || "Tutor feedback"}</Text>
                <Text style={styles.listItemSubtitle}>
                  {[note?.courseTitle, note?.tutorName].filter(Boolean).join(" · ")}
                  {note?.rating ? ` · Rating: ${note.rating}/5` : ""}
                </Text>
                <Text style={styles.listItemSubtitle}>{formatDate(note?.createdAt)}</Text>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    );
  };

  const body = () => {
    if (loading && report === null) {
      return (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={TEAL} />
          <Text style={styles.loadingText}>Loading performance...</Text>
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
            onPress={() => load()}
            accessibilityRole="button"
          >
            <Icon name="refresh" size={18} color="#FFFFFF" />
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (tutorMode && students.length === 0 && report === null) {
      return (
        <View style={styles.center}>
          <Icon name="people-outline" size={44} color="#94A3B8" />
          <Text style={styles.errorText}>No linked students found.</Text>
        </View>
      );
    }

    if (report === null) {
      return (
        <View style={styles.center}>
          <Text style={styles.errorText}>No performance report available.</Text>
        </View>
      );
    }

    return renderReport();
  };

  return (
    <SafeAreaView style={styles.screen}>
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
    </SafeAreaView>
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
  loadingText: { marginTop: 12, color: MUTED, fontSize: 14 },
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
  reportName: {
    fontSize: 20,
    fontWeight: "800",
    color: "#1F2937",
    marginBottom: 14,
  },
  errorBanner: {
    backgroundColor: "#FEF2F2",
    color: "#B91C1C",
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    lineHeight: 19,
  },
  errorText: {
    marginTop: 12,
    fontSize: 13.5,
    color: MUTED,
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
    borderColor: BORDER,
    overflow: "hidden",
    marginBottom: 14,
  },
  picker: { color: "#1F2937" },
  metricCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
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
  metricValue: { fontSize: 14, color: "#374151", fontWeight: "600" },
  metricHelper: { fontSize: 12, color: MUTED, marginTop: 4, lineHeight: 17 },
  listHeader: {
    fontSize: 16,
    fontWeight: "800",
    color: "#1F2937",
    marginTop: 18,
    marginBottom: 8,
  },
  emptyText: {
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 14,
    color: MUTED,
    fontSize: 13.5,
    lineHeight: 20,
  },
  courseCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BORDER,
    padding: 14,
    marginBottom: 10,
  },
  courseTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  courseTitle: { flex: 1, fontSize: 14.5, fontWeight: "700", color: "#1F2937" },
  gradeBadge: {
    backgroundColor: "#E6F4F1",
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 4,
    marginLeft: 8,
  },
  gradeBadgeText: { color: TEAL, fontSize: 12, fontWeight: "700" },
  courseDetail: { fontSize: 12.5, color: MUTED, marginTop: 5, lineHeight: 18 },
  listItem: {
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BORDER,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 7,
  },
  listItemRow: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BORDER,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 7,
  },
  listIcon: { marginRight: 10, marginTop: 2 },
  listBody: { flex: 1 },
  listItemTitle: { fontSize: 14, color: "#1F2937", fontWeight: "600" },
  listItemSubtitle: {
    fontSize: 12.5,
    color: MUTED,
    marginTop: 3,
    lineHeight: 17,
  },
});

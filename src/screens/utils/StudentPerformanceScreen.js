import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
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
import PerformanceInsights from "../../components/PerformanceInsights";
import ClassFeedbackCard from "../../components/ClassFeedbackCard";

const PALETTE = {
  teal: "#168E80",
  tealDark: "#0F665B",
  tealSoft: "#E3F4F1",
  tealBorder: "#B4DFD7",
  bg: "#F3F7F6",
  surface: "#FFFFFF",
  surfaceAlt: "#F8FBFA",
  border: "#E2ECE9",
  text: "#17312E",
  textSecondary: "#546864",
  textMuted: "#7B8D89",
  success: "#15803D",
  successBg: "#DCFCE7",
  danger: "#B91C1C",
  dangerBg: "#FEE2E2",
  warning: "#B45309",
  warningBg: "#FEF3C7",
};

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

function MetricCard({ title, value, progress, helper, isWide }) {
  const pct = clamp01(progress) * 100;
  const barColor =
    pct >= 75 ? PALETTE.teal : pct >= 50 ? PALETTE.warning : PALETTE.danger;

  return (
    <View style={[styles.metricCard, isWide && styles.metricCardWide]}>
      <View style={styles.metricTop}>
        <Text style={styles.metricTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[styles.metricPct, { color: barColor }]}>
          {pct.toFixed(0)}%
        </Text>
      </View>

      <View style={styles.barTrack}>
        <View
          style={[
            styles.barFill,
            { width: `${pct.toFixed(2)}%`, backgroundColor: barColor },
          ]}
        />
      </View>

      <Text style={styles.metricValue} numberOfLines={2}>
        {value}
      </Text>
      {helper ? <Text style={styles.metricHelper}>{helper}</Text> : null}
    </View>
  );
}

function SectionHeading({ title, count, icon }) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionLeft}>
        <Icon name={icon} size={18} color={PALETTE.teal} />
        <Text style={styles.listHeader}>{title}</Text>
      </View>
      {typeof count === "number" ? (
        <View style={styles.sectionBadge}>
          <Text style={styles.sectionBadgeText}>{count}</Text>
        </View>
      ) : null}
    </View>
  );
}

function EmptyCard({ icon, text }) {
  return (
    <View style={styles.emptyCard}>
      <Icon name={icon} size={22} color={PALETTE.textMuted} />
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

export default function StudentPerformanceScreen({ tutorMode = false, route }) {
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const isWideMetrics = width >= 900;

  const navigation = useNavigation();
  const [students, setStudents] = useState([]);
  const [selected, setSelected] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [refreshCount, setRefreshCount] = useState(0);

  // An early warning opens this screen on its student.
  const openedFor = route?.params?.studentId ?? null;
  const selectedRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (openedFor == null) return;
    selectedRef.current = Number(openedFor);
    setSelected(Number(openedFor));
    setReport(null);
  }, [openedFor]);

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        if (tutorMode) {
          const rows = await getPerformanceStudents();
          if (!mountedRef.current) return;
          const list = asArray(rows);
          setStudents(list);

          let target = selectedRef.current;
          if (target == null && list.length > 0) {
            target = Number(list[0].studentId);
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
            e?.message ||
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
      load(false);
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
        setError(e?.message || "Unable to load the selected student report.");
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
    const attendancePct = numberValue(report?.attendancePercentage);
    const completionRatio = totalClasses === 0 ? 0 : completedClasses / totalClasses;

    return (
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          isTablet && styles.scrollContentTablet,
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshCount((count) => count + 1);
              load(true);
            }}
            colors={[PALETTE.teal]}
            tintColor={PALETTE.teal}
          />
        }
      >
        {tutorMode ? (
          <View style={[styles.selectorCard, isTablet && styles.responsiveContainer]}>
            <Text style={styles.selectorLabel}>Student</Text>
            <View style={styles.pickerBox}>
              <Picker
                selectedValue={selected}
                onValueChange={onPickStudent}
                style={styles.picker}
                dropdownIconColor={PALETTE.teal}
              >
                <Picker.Item label="Choose student…" value={null} />
                {students.map((student) => (
                  <Picker.Item
                    key={String(student.studentId)}
                    label={String(student.name || "Student")}
                    value={Number(student.studentId)}
                  />
                ))}
              </Picker>
            </View>
          </View>
        ) : null}

        {tutorMode && report?.studentName ? (
          <View style={[styles.studentBanner, isTablet && styles.responsiveContainer]}>
            <View style={styles.avatarCircle}>
              <Icon name="school" size={20} color={PALETTE.tealDark} />
            </View>
            <View style={styles.studentBannerCopy}>
              <Text style={styles.reportName} numberOfLines={1}>
                {report.studentName}
              </Text>
              <Text style={styles.studentBannerSub}>
                Academic & attendance overview
              </Text>
            </View>
          </View>
        ) : null}

        {error ? (
          <View style={[styles.errorBanner, isTablet && styles.responsiveContainer]}>
            <Icon name="error-outline" size={18} color={PALETTE.danger} />
            <Text style={styles.errorBannerText}>{error}</Text>
          </View>
        ) : null}

        {!tutorMode || (report && selected != null) ? (
          <View style={isTablet && styles.responsiveContainer}>
            <PerformanceInsights
              viewer={tutorMode ? "tutor" : "student"}
              studentId={selected}
              refreshKey={refreshCount}
              onOpenPlan={
                tutorMode
                  ? (student) =>
                      navigation.navigate("TutorStudyPlanDetail", {
                        studentId: student.studentId,
                        name: student.studentName,
                      })
                  : undefined
              }
            />
          </View>
        ) : null}

        {/* KPI Metrics */}
        <View
          style={[
            styles.metricsGrid,
            isWideMetrics && styles.metricsGridWide,
            isTablet && styles.responsiveContainer,
          ]}
        >
          <MetricCard
            title="Attendance"
            value={
              attendanceRecords > 0 ? percent(attendancePct) : "No records"
            }
            progress={attendanceRecords > 0 ? attendancePct / 100 : 0}
            helper={
              attendanceRecords > 0
                ? `${attendanceRecords} attendance record${
                    attendanceRecords === 1 ? "" : "s"
                  }`
                : "Appears after a class is marked."
            }
            isWide={isWideMetrics}
          />
          <MetricCard
            title="Average Marks"
            value={
              averageMarks === null || averageMarks === undefined
                ? report?.gradedCourses > 0
                  ? `${numberValue(report?.gradedCourses)} course grade${
                      numberValue(report?.gradedCourses) === 1 ? "" : "s"
                    }`
                  : "No grades"
                : percent(averageMarks)
            }
            progress={
              averageMarks === null || averageMarks === undefined
                ? 0
                : numberValue(averageMarks) / 100
            }
            helper="Numeric grades averaged; letter grades listed below."
            isWide={isWideMetrics}
          />
          <MetricCard
            title="Class Progress"
            value={`${completedClasses} / ${totalClasses} classes`}
            progress={completionRatio}
            helper="Accepted & completed bookings; cancelled excluded."
            isWide={isWideMetrics}
          />
        </View>

        {/* Class Feedback */}
        {!tutorMode || (report && selected != null) ? (
          <View style={[styles.sectionWrap, isTablet && styles.responsiveContainer]}>
            <ClassFeedbackCard
              viewer={tutorMode ? "tutor" : "student"}
              studentId={tutorMode ? selected : undefined}
              refreshKey={refreshCount}
            />
          </View>
        ) : null}

        {/* Course Performance */}
        <View style={[styles.sectionWrap, isTablet && styles.responsiveContainer]}>
          <SectionHeading
            title="Course Performance"
            count={courses.length}
            icon="menu-book"
          />
          {courses.length === 0 ? (
            <EmptyCard
              icon="menu-book"
              text="No course performance records yet."
            />
          ) : (
            courses.map((course) => {
              const courseTotal = numberValue(course?.totalClasses);
              const courseCompleted = numberValue(course?.completedClasses);
              const courseAttendanceRecords = numberValue(course?.attendanceRecords);
              const ratio = courseTotal === 0 ? 0 : courseCompleted / courseTotal;

              return (
                <View
                  key={`course-${course?.courseId}`}
                  style={styles.courseCard}
                >
                  <View style={styles.courseTitleRow}>
                    <Text style={styles.courseTitle} numberOfLines={2}>
                      {course?.courseTitle || "Untitled course"}
                    </Text>
                    {course?.grade ? (
                      <View style={styles.gradeBadge}>
                        <Text style={styles.gradeBadgeText}>
                          Grade {course.grade}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${(clamp01(ratio) * 100).toFixed(2)}%`,
                          backgroundColor: PALETTE.teal,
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
                      ? `Attendance: ${percent(
                          course?.attendancePercentage
                        )} (${courseAttendanceRecords} records)`
                      : "No attendance records for this course"}
                  </Text>
                </View>
              );
            })
          )}
        </View>

        {/* Course Grades */}
        <View style={[styles.sectionWrap, isTablet && styles.responsiveContainer]}>
          <SectionHeading
            title="Course Grades"
            count={marks.length}
            icon="grade"
          />
          {marks.length === 0 ? (
            <EmptyCard icon="grade" text="No course grades added yet." />
          ) : (
            marks.map((mark, index) => (
              <View
                key={`mark-${mark?.courseId || index}`}
                style={styles.listItem}
              >
                <View style={styles.markRow}>
                  <Text style={styles.listItemTitle} numberOfLines={1}>
                    {mark?.title || "Course grade"}
                  </Text>
                  {mark?.grade ? (
                    <View style={styles.gradeBadge}>
                      <Text style={styles.gradeBadgeText}>{mark.grade}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.listItemSubtitle}>
                  {mark?.marksObtained !== null &&
                  mark?.marksObtained !== undefined
                    ? `Score: ${numberValue(mark.marksObtained)} / 100`
                    : "Numeric score not recorded"}
                </Text>
              </View>
            ))
          )}
        </View>

        {/* Attendance History */}
        <View style={[styles.sectionWrap, isTablet && styles.responsiveContainer]}>
          <SectionHeading
            title="Attendance History"
            count={attendance.length}
            icon="fact-check"
          />
          {attendance.length === 0 ? (
            <EmptyCard
              icon="event-available"
              text="No attendance history yet."
            />
          ) : (
            attendance.map((entry, index) => {
              const present =
                entry?.attendanceStatus === "Present" ||
                entry?.attendanceStatus === "Late";
              return (
                <View
                  key={`att-${index}`}
                  style={[
                    styles.listItemRow,
                    {
                      borderLeftColor: present
                        ? PALETTE.success
                        : PALETTE.danger,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.statusIconBox,
                      {
                        backgroundColor: present
                          ? PALETTE.successBg
                          : PALETTE.dangerBg,
                      },
                    ]}
                  >
                    <Icon
                      name={present ? "check-circle" : "cancel"}
                      size={18}
                      color={present ? PALETTE.success : PALETTE.danger}
                    />
                  </View>
                  <View style={styles.listBody}>
                    <Text style={styles.listItemTitle}>
                      {entry?.attendanceStatus || "Unknown"} ·{" "}
                      {entry?.courseTitle || "Course"}
                    </Text>
                    <Text style={styles.listItemSubtitle}>
                      {entry?.classType ? `${entry.classType} · ` : ""}
                      {formatDate(entry?.classDate || entry?.markedAt)}
                    </Text>
                    {entry?.remarks ? (
                      <Text style={styles.remarksText}>{entry.remarks}</Text>
                    ) : null}
                  </View>
                </View>
              );
            })
          )}
        </View>

        {/* Tutor Feedback */}
        <View style={[styles.sectionWrap, isTablet && styles.responsiveContainer]}>
          <SectionHeading
            title="Tutor Feedback"
            count={notes.length}
            icon="notes"
          />
          {notes.length === 0 ? (
            <EmptyCard icon="notes" text="No tutor feedback yet." />
          ) : (
            notes.map((note, index) => (
              <View key={`note-${index}`} style={styles.listItemRow}>
                <View style={styles.noteIconBox}>
                  <Icon name="format-quote" size={18} color={PALETTE.tealDark} />
                </View>
                <View style={styles.listBody}>
                  <Text style={styles.listItemTitle}>
                    {note?.note || "Tutor feedback"}
                  </Text>
                  <Text style={styles.listItemSubtitle}>
                    {[note?.courseTitle, note?.tutorName]
                      .filter(Boolean)
                      .join(" · ")}
                    {note?.rating ? ` · Rating: ${note.rating}/5` : ""}
                  </Text>
                  {note?.createdAt ? (
                    <Text style={styles.dateCaption}>
                      {formatDate(note.createdAt)}
                    </Text>
                  ) : null}
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    );
  };

  const body = () => {
    if (loading && report === null) {
      return (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={PALETTE.teal} />
          <Text style={styles.loadingText}>Loading performance…</Text>
        </View>
      );
    }

    if (error && report === null) {
      return (
        <View style={styles.center}>
          <View style={styles.stateCard}>
            <View style={styles.errorCircle}>
              <Icon name="error-outline" size={30} color={PALETTE.danger} />
            </View>
            <Text style={styles.stateTitle}>Unable to load report</Text>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity
              style={styles.retryButton}
              activeOpacity={0.85}
              onPress={() => load(false)}
              accessibilityRole="button"
            >
              <Icon name="refresh" size={18} color={PALETTE.surface} />
              <Text style={styles.retryText}>Try Again</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    if (tutorMode && students.length === 0 && report === null) {
      return (
        <View style={styles.center}>
          <View style={styles.stateCard}>
            <View style={styles.emptyCircle}>
              <Icon name="people-outline" size={30} color={PALETTE.teal} />
            </View>
            <Text style={styles.stateTitle}>No linked students</Text>
            <Text style={styles.errorText}>No linked students found.</Text>
          </View>
        </View>
      );
    }

    if (report === null) {
      return (
        <View style={styles.center}>
          <View style={styles.stateCard}>
            <Text style={styles.errorText}>
              No performance report available.
            </Text>
          </View>
        </View>
      );
    }

    return renderReport();
  };

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle="dark-content" backgroundColor={PALETTE.surface} />

      <View style={styles.appBar}>
        <View style={[styles.appBarInner, isTablet && styles.responsiveContainer]}>
          <TouchableOpacity
            style={styles.appBarIcon}
            onPress={() => navigation.goBack()}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Icon name="arrow-back" size={21} color={PALETTE.text} />
          </TouchableOpacity>

          <View style={styles.appBarCenter}>
            <Text style={styles.appBarTitle} numberOfLines={1}>
              {tutorMode ? "Student Performance" : "My Performance"}
            </Text>
            <Text style={styles.appBarSub} numberOfLines={1}>
              Attendance, grades & progress
            </Text>
          </View>

          <TouchableOpacity
            style={styles.appBarIcon}
            onPress={() => load(true)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel="Refresh performance"
          >
            <Icon name="refresh" size={21} color={PALETTE.teal} />
          </TouchableOpacity>
        </View>
      </View>

      {body()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: PALETTE.bg,
  },
  responsiveContainer: {
    width: "100%",
    maxWidth: 780,
    alignSelf: "center",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  loadingText: {
    marginTop: 12,
    color: PALETTE.textMuted,
    fontSize: 13.5,
    fontWeight: "600",
  },
  appBar: {
    backgroundColor: PALETTE.surface,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.border,
  },
  appBarInner: {
    flexDirection: "row",
    alignItems: "center",
  },
  appBarIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: PALETTE.surfaceAlt,
    borderWidth: 1,
    borderColor: PALETTE.border,
    alignItems: "center",
    justifyContent: "center",
  },
  appBarCenter: {
    flex: 1,
    marginHorizontal: 12,
  },
  appBarTitle: {
    color: PALETTE.text,
    fontSize: 18.5,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  appBarSub: {
    color: PALETTE.textMuted,
    fontSize: 11.5,
    marginTop: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 36,
  },
  scrollContentTablet: {
    alignItems: "center",
  },
  selectorCard: {
    backgroundColor: PALETTE.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: PALETTE.border,
    padding: 12,
    marginBottom: 12,
  },
  selectorLabel: {
    fontSize: 11.5,
    fontWeight: "700",
    color: PALETTE.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  pickerBox: {
    backgroundColor: PALETTE.surfaceAlt,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: PALETTE.border,
    overflow: "hidden",
  },
  picker: {
    color: PALETTE.text,
  },
  studentBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: PALETTE.tealSoft,
    borderWidth: 1,
    borderColor: PALETTE.tealBorder,
    borderRadius: 14,
    padding: 13,
    marginBottom: 12,
  },
  avatarCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: PALETTE.surface,
    borderWidth: 1,
    borderColor: PALETTE.tealBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  studentBannerCopy: {
    flex: 1,
  },
  reportName: {
    fontSize: 17,
    fontWeight: "800",
    color: PALETTE.tealDark,
  },
  studentBannerSub: {
    fontSize: 12,
    color: PALETTE.textSecondary,
    marginTop: 1,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: PALETTE.dangerBg,
    borderWidth: 1,
    borderColor: "#FCA5A5",
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  errorBannerText: {
    flex: 1,
    color: PALETTE.danger,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "600",
  },
  stateCard: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: PALETTE.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: PALETTE.border,
    padding: 26,
    alignItems: "center",
  },
  errorCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: PALETTE.dangerBg,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: PALETTE.tealSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  stateTitle: {
    marginTop: 12,
    fontSize: 16.5,
    fontWeight: "800",
    color: PALETTE.text,
  },
  errorText: {
    marginTop: 6,
    fontSize: 13,
    color: PALETTE.textMuted,
    textAlign: "center",
    lineHeight: 19,
  },
  retryButton: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 16,
    backgroundColor: PALETTE.teal,
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 11,
  },
  retryText: {
    color: PALETTE.surface,
    fontWeight: "700",
    marginLeft: 8,
    fontSize: 14,
  },
  metricsGrid: {
    gap: 10,
    marginBottom: 6,
  },
  metricsGridWide: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  metricCard: {
    backgroundColor: PALETTE.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: PALETTE.border,
    padding: 15,
    shadowColor: "#0F2925",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  metricCardWide: {
    flex: 1,
  },
  metricTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  metricTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: PALETTE.textSecondary,
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  metricPct: {
    fontSize: 12.5,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  barTrack: {
    height: 7,
    borderRadius: 999,
    backgroundColor: PALETTE.border,
    overflow: "hidden",
    marginTop: 10,
    marginBottom: 10,
  },
  barFill: {
    height: 7,
    borderRadius: 999,
  },
  metricValue: {
    fontSize: 15.5,
    color: PALETTE.text,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  metricHelper: {
    fontSize: 12,
    color: PALETTE.textMuted,
    marginTop: 4,
    lineHeight: 17,
  },
  sectionWrap: {
    marginTop: 14,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  sectionLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  listHeader: {
    fontSize: 16,
    fontWeight: "800",
    color: PALETTE.text,
  },
  sectionBadge: {
    minWidth: 22,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: PALETTE.surface,
    borderWidth: 1,
    borderColor: PALETTE.border,
    alignItems: "center",
  },
  sectionBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: PALETTE.textSecondary,
    fontVariant: ["tabular-nums"],
  },
  emptyCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: PALETTE.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PALETTE.border,
    padding: 14,
  },
  emptyText: {
    flex: 1,
    color: PALETTE.textMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  courseCard: {
    backgroundColor: PALETTE.surface,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: PALETTE.border,
    borderLeftWidth: 4,
    borderLeftColor: PALETTE.teal,
    padding: 15,
    marginBottom: 10,
    shadowColor: "#0F2925",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 6,
    elevation: 1,
  },
  courseTitleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 2,
    gap: 8,
  },
  courseTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: "800",
    color: PALETTE.text,
    lineHeight: 21,
  },
  gradeBadge: {
    backgroundColor: PALETTE.tealSoft,
    borderWidth: 1,
    borderColor: PALETTE.tealBorder,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  gradeBadgeText: {
    color: PALETTE.tealDark,
    fontSize: 11.5,
    fontWeight: "700",
  },
  courseDetail: {
    fontSize: 12.5,
    color: PALETTE.textSecondary,
    marginTop: 4,
    lineHeight: 18,
    fontVariant: ["tabular-nums"],
  },
  listItem: {
    backgroundColor: PALETTE.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PALETTE.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 8,
  },
  markRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  listItemRow: {
    flexDirection: "row",
    backgroundColor: PALETTE.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: PALETTE.border,
    borderLeftWidth: 3.5,
    borderLeftColor: PALETTE.tealBorder,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 8,
  },
  statusIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 11,
  },
  noteIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: PALETTE.tealSoft,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 11,
  },
  listBody: {
    flex: 1,
  },
  listItemTitle: {
    fontSize: 14,
    color: PALETTE.text,
    fontWeight: "700",
    lineHeight: 19,
  },
  listItemSubtitle: {
    fontSize: 12,
    color: PALETTE.textMuted,
    marginTop: 3,
    lineHeight: 17,
    fontVariant: ["tabular-nums"],
  },
  remarksText: {
    fontSize: 12.5,
    color: PALETTE.textSecondary,
    marginTop: 5,
    lineHeight: 18,
  },
  dateCaption: {
    fontSize: 11,
    color: PALETTE.textMuted,
    marginTop: 4,
    fontVariant: ["tabular-nums"],
  },
});
















































// import React, { useCallback, useEffect, useRef, useState } from "react";
// import {
//   ActivityIndicator,
//   RefreshControl,
//   SafeAreaView,
//   ScrollView,
//   StyleSheet,
//   Text,
//   TouchableOpacity,
//   View,
// } from "react-native";
// import { useFocusEffect, useNavigation } from "@react-navigation/native";
// import Icon from "react-native-vector-icons/MaterialIcons";
// import { Picker } from "@react-native-picker/picker";
// import {
//   getMyPerformance,
//   getPerformanceStudents,
//   getStudentPerformance,
// } from "../../services/performanceApi";

// const TEAL = "#168E80";
// const BORDER = "#E7EDF2";
// const MUTED = "#607D8B";

// const pad2 = (value) => String(value).padStart(2, "0");

// const formatDate = (value) => {
//   if (value === null || value === undefined || value === "") return "";
//   const date = new Date(value);
//   if (Number.isNaN(date.getTime())) return String(value);
//   return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()} ${pad2(
//     date.getHours()
//   )}:${pad2(date.getMinutes())}`;
// };

// const clamp01 = (value) => Math.max(0, Math.min(1, Number(value) || 0));
// const asArray = (value) => (Array.isArray(value) ? value : []);
// const numberValue = (value) => Number(value) || 0;
// const percent = (value) => `${numberValue(value).toFixed(1)}%`;

// function MetricCard({ title, value, progress, helper }) {
//   return (
//     <View style={styles.metricCard}>
//       <Text style={styles.metricTitle}>{title}</Text>
//       <View style={styles.barTrack}>
//         <View
//           style={[
//             styles.barFill,
//             { width: `${(clamp01(progress) * 100).toFixed(2)}%` },
//           ]}
//         />
//       </View>
//       <Text style={styles.metricValue}>{value}</Text>
//       {helper ? <Text style={styles.metricHelper}>{helper}</Text> : null}
//     </View>
//   );
// }

// function EmptyText({ children }) {
//   return <Text style={styles.emptyText}>{children}</Text>;
// }

// export default function StudentPerformanceScreen({ tutorMode = false }) {
//   const navigation = useNavigation();
//   const [students, setStudents] = useState([]);
//   const [selected, setSelected] = useState(null);
//   const [report, setReport] = useState(null);
//   const [loading, setLoading] = useState(true);
//   const [refreshing, setRefreshing] = useState(false);
//   const [error, setError] = useState(null);

//   const selectedRef = useRef(null);
//   const mountedRef = useRef(true);

//   useEffect(() => {
//     mountedRef.current = true;
//     return () => {
//       mountedRef.current = false;
//     };
//   }, []);

//   const load = useCallback(
//     async (isRefresh = false) => {
//       if (isRefresh) setRefreshing(true);
//       else setLoading(true);
//       setError(null);

//       try {
//         if (tutorMode) {
//           const rows = await getPerformanceStudents();
//           if (!mountedRef.current) return;
//           setStudents(rows);

//           let target = selectedRef.current;
//           if (target == null && rows.length > 0) {
//             target = Number(rows[0].studentId);
//             selectedRef.current = target;
//             setSelected(target);
//           }

//           if (target == null) {
//             setReport(null);
//           } else {
//             const data = await getStudentPerformance(target);
//             if (mountedRef.current) setReport(data);
//           }
//         } else {
//           const data = await getMyPerformance();
//           if (mountedRef.current) setReport(data);
//         }
//       } catch (e) {
//         if (mountedRef.current) {
//           setError(
//             e.message ||
//               (tutorMode
//                 ? "Unable to load student performance."
//                 : "Unable to load your performance report.")
//           );
//         }
//       } finally {
//         if (mountedRef.current) {
//           setLoading(false);
//           setRefreshing(false);
//         }
//       }
//     },
//     [tutorMode]
//   );

//   useFocusEffect(
//     useCallback(() => {
//       load();
//     }, [load])
//   );

//   const onPickStudent = async (value) => {
//     selectedRef.current = value;
//     setSelected(value);
//     setReport(null);
//     setError(null);
//     if (value == null) return;

//     try {
//       const data = await getStudentPerformance(value);
//       if (mountedRef.current) setReport(data);
//     } catch (e) {
//       if (mountedRef.current) {
//         setError(e.message || "Unable to load the selected student report.");
//       }
//     }
//   };

//   const renderReport = () => {
//     const courses = asArray(report?.courses);
//     const marks = asArray(report?.marks);
//     const attendance = asArray(report?.attendance);
//     const notes = asArray(report?.notes);
//     const attendanceRecords = numberValue(report?.attendanceRecords);
//     const totalClasses = numberValue(report?.totalClasses);
//     const completedClasses = numberValue(report?.completedClasses);
//     const averageMarks = report?.averageMarks;

//     return (
//       <ScrollView
//         contentContainerStyle={styles.scrollContent}
//         showsVerticalScrollIndicator={false}
//         refreshControl={
//           <RefreshControl
//             refreshing={refreshing}
//             onRefresh={() => load(true)}
//             colors={[TEAL]}
//             tintColor={TEAL}
//           />
//         }
//       >
//         {tutorMode ? (
//           <View style={styles.pickerBox}>
//             <Picker
//               selectedValue={selected}
//               onValueChange={onPickStudent}
//               style={styles.picker}
//               dropdownIconColor={TEAL}
//             >
//               <Picker.Item label="Choose student" value={null} />
//               {students.map((student) => (
//                 <Picker.Item
//                   key={String(student.studentId)}
//                   label={String(student.name || "Student")}
//                   value={Number(student.studentId)}
//                 />
//               ))}
//             </Picker>
//           </View>
//         ) : null}

//         {tutorMode && report?.studentName ? (
//           <Text style={styles.reportName}>{report.studentName}</Text>
//         ) : null}

//         {error ? <Text style={styles.errorBanner}>{error}</Text> : null}

//         <MetricCard
//           title="Attendance"
//           value={attendanceRecords > 0 ? percent(report?.attendancePercentage) : "No records"}
//           progress={numberValue(report?.attendancePercentage) / 100}
//           helper={
//             attendanceRecords > 0
//               ? `${attendanceRecords} attendance record${attendanceRecords === 1 ? "" : "s"}`
//               : "Attendance appears after a class is marked."
//           }
//         />
//         <MetricCard
//           title="Average marks"
//           value={
//             averageMarks === null || averageMarks === undefined
//               ? report?.gradedCourses > 0
//                 ? `${numberValue(report?.gradedCourses)} course grade${
//                     numberValue(report?.gradedCourses) === 1 ? "" : "s"
//                   }`
//                 : "No grades"
//               : percent(averageMarks)
//           }
//           progress={numberValue(averageMarks) / 100}
//           helper="Numeric grades are averaged; letter grades are shown below."
//         />
//         <MetricCard
//           title="Class progress"
//           value={`${completedClasses} / ${totalClasses} booked classes`}
//           progress={totalClasses === 0 ? 0 : completedClasses / totalClasses}
//           helper="Accepted and completed bookings; cancelled classes are excluded."
//         />

//         <Text style={styles.listHeader}>Course performance</Text>
//         {courses.length === 0 ? (
//           <EmptyText>No course performance records yet.</EmptyText>
//         ) : (
//           courses.map((course) => {
//             const courseTotal = numberValue(course?.totalClasses);
//             const courseCompleted = numberValue(course?.completedClasses);
//             const courseAttendanceRecords = numberValue(course?.attendanceRecords);
//             return (
//               <View key={`course-${course?.courseId}`} style={styles.courseCard}>
//                 <View style={styles.courseTitleRow}>
//                   <Text style={styles.courseTitle}>{course?.courseTitle || "Untitled course"}</Text>
//                   {course?.grade ? (
//                     <View style={styles.gradeBadge}>
//                       <Text style={styles.gradeBadgeText}>Grade {course.grade}</Text>
//                     </View>
//                   ) : null}
//                 </View>
//                 <View style={styles.barTrack}>
//                   <View
//                     style={[
//                       styles.barFill,
//                       {
//                         width: `${clamp01(
//                           courseTotal === 0
//                             ? 0
//                             : courseCompleted / courseTotal
//                         ) * 100}%`,
//                       },
//                     ]}
//                   />
//                 </View>
//                 <Text style={styles.courseDetail}>
//                   {courseCompleted} of {courseTotal} booked classes completed (
//                   {percent(course?.completionPercentage)})
//                 </Text>
//                 <Text style={styles.courseDetail}>
//                   {courseAttendanceRecords > 0
//                     ? `Attendance: ${percent(course?.attendancePercentage)} (${courseAttendanceRecords} records)`
//                     : "No attendance records for this course"}
//                 </Text>
//               </View>
//             );
//           })
//         )}

//         <Text style={styles.listHeader}>Course grades</Text>
//         {marks.length === 0 ? (
//           <EmptyText>No course grades have been added yet.</EmptyText>
//         ) : (
//           marks.map((mark, index) => (
//             <View key={`mark-${mark?.courseId || index}`} style={styles.listItem}>
//               <Text style={styles.listItemTitle}>{mark?.title || "Course grade"}</Text>
//               <Text style={styles.listItemSubtitle}>
//                 {mark?.grade ? `Grade: ${mark.grade}` : "Grade not available"}
//                 {mark?.marksObtained !== null && mark?.marksObtained !== undefined
//                   ? ` · ${numberValue(mark.marksObtained)}/100`
//                   : ""}
//               </Text>
//             </View>
//           ))
//         )}

//         <Text style={styles.listHeader}>Attendance history</Text>
//         {attendance.length === 0 ? (
//           <EmptyText>No attendance history yet.</EmptyText>
//         ) : (
//           attendance.map((entry, index) => {
//             const present = entry?.attendanceStatus === "Present" || entry?.attendanceStatus === "Late";
//             return (
//               <View key={`att-${index}`} style={styles.listItemRow}>
//                 <Icon
//                   name={present ? "check-circle" : "cancel"}
//                   size={20}
//                   color={present ? "#22C55E" : "#EF4444"}
//                   style={styles.listIcon}
//                 />
//                 <View style={styles.listBody}>
//                   <Text style={styles.listItemTitle}>
//                     {entry?.attendanceStatus || "Unknown"} · {entry?.courseTitle || "Course"}
//                   </Text>
//                   <Text style={styles.listItemSubtitle}>
//                     {entry?.classType ? `${entry.classType} · ` : ""}
//                     {formatDate(entry?.classDate || entry?.markedAt)}
//                   </Text>
//                   {entry?.remarks ? (
//                     <Text style={styles.listItemSubtitle}>{entry.remarks}</Text>
//                   ) : null}
//                 </View>
//               </View>
//             );
//           })
//         )}

//         <Text style={styles.listHeader}>Tutor feedback</Text>
//         {notes.length === 0 ? (
//           <EmptyText>No tutor feedback yet.</EmptyText>
//         ) : (
//           notes.map((note, index) => (
//             <View key={`note-${index}`} style={styles.listItemRow}>
//               <Icon name="notes" size={20} color="#64748B" style={styles.listIcon} />
//               <View style={styles.listBody}>
//                 <Text style={styles.listItemTitle}>{note?.note || "Tutor feedback"}</Text>
//                 <Text style={styles.listItemSubtitle}>
//                   {[note?.courseTitle, note?.tutorName].filter(Boolean).join(" · ")}
//                   {note?.rating ? ` · Rating: ${note.rating}/5` : ""}
//                 </Text>
//                 <Text style={styles.listItemSubtitle}>{formatDate(note?.createdAt)}</Text>
//               </View>
//             </View>
//           ))
//         )}
//       </ScrollView>
//     );
//   };

//   const body = () => {
//     if (loading && report === null) {
//       return (
//         <View style={styles.center}>
//           <ActivityIndicator size="large" color={TEAL} />
//           <Text style={styles.loadingText}>Loading performance...</Text>
//         </View>
//       );
//     }

//     if (error && report === null) {
//       return (
//         <View style={styles.center}>
//           <Icon name="error-outline" size={44} color="#FCA5A5" />
//           <Text style={styles.errorText}>{error}</Text>
//           <TouchableOpacity
//             style={styles.retryButton}
//             activeOpacity={0.85}
//             onPress={() => load()}
//             accessibilityRole="button"
//           >
//             <Icon name="refresh" size={18} color="#FFFFFF" />
//             <Text style={styles.retryText}>Try again</Text>
//           </TouchableOpacity>
//         </View>
//       );
//     }

//     if (tutorMode && students.length === 0 && report === null) {
//       return (
//         <View style={styles.center}>
//           <Icon name="people-outline" size={44} color="#94A3B8" />
//           <Text style={styles.errorText}>No linked students found.</Text>
//         </View>
//       );
//     }

//     if (report === null) {
//       return (
//         <View style={styles.center}>
//           <Text style={styles.errorText}>No performance report available.</Text>
//         </View>
//       );
//     }

//     return renderReport();
//   };

//   return (
//     <SafeAreaView style={styles.screen}>
//       <View style={styles.appBar}>
//         <TouchableOpacity
//           style={styles.appBarIcon}
//           onPress={() => navigation.goBack()}
//           hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
//           accessibilityRole="button"
//           accessibilityLabel="Back"
//         >
//           <Icon name="arrow-back" size={24} color="#1F2937" />
//         </TouchableOpacity>
//         <Text style={styles.appBarTitle}>
//           {tutorMode ? "Student Performance" : "My Performance"}
//         </Text>
//         <View style={styles.appBarIcon} />
//       </View>
//       {body()}
//     </SafeAreaView>
//   );
// }

// const styles = StyleSheet.create({
//   screen: { flex: 1, backgroundColor: "#F5F8F8" },
//   center: {
//     flex: 1,
//     alignItems: "center",
//     justifyContent: "center",
//     paddingHorizontal: 30,
//   },
//   loadingText: { marginTop: 12, color: MUTED, fontSize: 14 },
//   appBar: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#FFFFFF",
//     paddingHorizontal: 6,
//     paddingVertical: 8,
//     elevation: 2,
//     shadowColor: "#000",
//     shadowOpacity: 0.06,
//     shadowRadius: 4,
//     shadowOffset: { width: 0, height: 2 },
//   },
//   appBarIcon: {
//     width: 42,
//     height: 42,
//     alignItems: "center",
//     justifyContent: "center",
//   },
//   appBarTitle: {
//     flex: 1,
//     textAlign: "center",
//     color: "#1F2937",
//     fontSize: 17,
//     fontWeight: "800",
//   },
//   scrollContent: { padding: 16, paddingBottom: 32 },
//   reportName: {
//     fontSize: 20,
//     fontWeight: "800",
//     color: "#1F2937",
//     marginBottom: 14,
//   },
//   errorBanner: {
//     backgroundColor: "#FEF2F2",
//     color: "#B91C1C",
//     borderRadius: 10,
//     padding: 12,
//     marginBottom: 12,
//     lineHeight: 19,
//   },
//   errorText: {
//     marginTop: 12,
//     fontSize: 13.5,
//     color: MUTED,
//     textAlign: "center",
//     lineHeight: 20,
//   },
//   retryButton: {
//     flexDirection: "row",
//     alignItems: "center",
//     marginTop: 16,
//     backgroundColor: TEAL,
//     borderRadius: 10,
//     paddingHorizontal: 20,
//     paddingVertical: 11,
//   },
//   retryText: { color: "#FFFFFF", fontWeight: "700", marginLeft: 8, fontSize: 14 },
//   pickerBox: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 12,
//     borderWidth: 1,
//     borderColor: BORDER,
//     overflow: "hidden",
//     marginBottom: 14,
//   },
//   picker: { color: "#1F2937" },
//   metricCard: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 12,
//     borderWidth: 1,
//     borderColor: BORDER,
//     padding: 14,
//     marginBottom: 12,
//   },
//   metricTitle: { fontSize: 14, fontWeight: "bold", color: "#1F2937" },
//   barTrack: {
//     height: 8,
//     borderRadius: 4,
//     backgroundColor: "#E5E7EB",
//     overflow: "hidden",
//     marginTop: 10,
//     marginBottom: 8,
//   },
//   barFill: { height: 8, borderRadius: 4, backgroundColor: TEAL },
//   metricValue: { fontSize: 14, color: "#374151", fontWeight: "600" },
//   metricHelper: { fontSize: 12, color: MUTED, marginTop: 4, lineHeight: 17 },
//   listHeader: {
//     fontSize: 16,
//     fontWeight: "800",
//     color: "#1F2937",
//     marginTop: 18,
//     marginBottom: 8,
//   },
//   emptyText: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 10,
//     borderWidth: 1,
//     borderColor: BORDER,
//     padding: 14,
//     color: MUTED,
//     fontSize: 13.5,
//     lineHeight: 20,
//   },
//   courseCard: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 12,
//     borderWidth: 1,
//     borderColor: BORDER,
//     padding: 14,
//     marginBottom: 10,
//   },
//   courseTitleRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     marginBottom: 4,
//   },
//   courseTitle: { flex: 1, fontSize: 14.5, fontWeight: "700", color: "#1F2937" },
//   gradeBadge: {
//     backgroundColor: "#E6F4F1",
//     borderRadius: 12,
//     paddingHorizontal: 9,
//     paddingVertical: 4,
//     marginLeft: 8,
//   },
//   gradeBadgeText: { color: TEAL, fontSize: 12, fontWeight: "700" },
//   courseDetail: { fontSize: 12.5, color: MUTED, marginTop: 5, lineHeight: 18 },
//   listItem: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 10,
//     borderWidth: 1,
//     borderColor: BORDER,
//     paddingHorizontal: 14,
//     paddingVertical: 11,
//     marginBottom: 7,
//   },
//   listItemRow: {
//     flexDirection: "row",
//     backgroundColor: "#FFFFFF",
//     borderRadius: 10,
//     borderWidth: 1,
//     borderColor: BORDER,
//     paddingHorizontal: 14,
//     paddingVertical: 11,
//     marginBottom: 7,
//   },
//   listIcon: { marginRight: 10, marginTop: 2 },
//   listBody: { flex: 1 },
//   listItemTitle: { fontSize: 14, color: "#1F2937", fontWeight: "600" },
//   listItemSubtitle: {
//     fontSize: 12.5,
//     color: MUTED,
//     marginTop: 3,
//     lineHeight: 17,
//   },
// });

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import { BASE_URL } from "../../config/api";
import colors from "../utils/colors";
import { niceDate } from "../Attendance/api";
import { Button, Card, Dropdown, Input, Screen, Sub, Tabs, Title, styles as ui } from "../Attendance/ui";

const BY_CNIC = "CNIC";
const BY_CERTIFICATE = "Certificate number";
const TIMEOUT_MS = 20000;

const LOOKS = {
  COURSE_COMPLETED: { icon: "verified", color: colors.success },
  CURRENTLY_STUDYING: { icon: "school", color: colors.primary },
  COURSE_NOT_COMPLETED: { icon: "info", color: "#B7791F" },
  NO_MATCHING_RECORD: { icon: "search-off", color: "#B7791F" },
  VERIFICATION_FAILED: { icon: "cancel", color: colors.danger },
  CERTIFICATE_NOT_VALID: { icon: "cancel", color: colors.danger },
};

// Public request: no login token is read or sent.
const publicApi = async (path, body) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let response;
  let data = null;
  try {
    response = await fetch(`${BASE_URL}/Verification/${path}`, {
      method: body ? "POST" : "GET",
      headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    data = await response.json();
  } catch (e) {
    if (!response) throw new Error("Unable to connect to server. Check your connection and try again.");
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok || !data) throw new Error(data?.message || "Something went wrong. Please try again.");
  return data;
};

const Line = ({ label, value }) =>
  value ? (
    <View style={styles.line}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  ) : null;

export const VerificationCard = ({ result }) => {
  const look = LOOKS[result.result] || LOOKS.VERIFICATION_FAILED;
  const quiz = result.finalAssessment;
  const completed = result.result === "COURSE_COMPLETED";
  return (
    <Card style={{ borderColor: look.color }}>
      <View style={ui.row} accessibilityLiveRegion="polite">
        <Icon name={look.icon} size={28} color={look.color} />
        <Text style={[styles.heading, { color: look.color }]}>{result.title}</Text>
      </View>
      <Text style={styles.message}>{result.message}</Text>
      <Line label="Student" value={result.studentName} />
      <Line label="Course" value={result.courseName} />
      <Line label="Status" value={result.courseStatus} />
      <Line label="Start date" value={niceDate(result.startDate)} />
      <Line label="Completion date" value={niceDate(result.completionDate)} />
      <Line label="Tutor" value={result.tutorName} />
      <Line label="Certificate" value={result.certificateNumber ? `${result.certificateNumber} (valid)` : null} />
      {completed ? (
        <Line
          label="Final assessment"
          value={quiz
            ? `${quiz.result}: ${quiz.obtainedMarks} / ${quiz.totalMarks} (${quiz.percentage}%)`
            : "No passed final assessment on record"}
        />
      ) : null}
    </Card>
  );
};

const VerifyStudent = ({ navigation }) => {
  const [courses, setCourses] = useState(null);
  const [coursesError, setCoursesError] = useState(null);
  const [by, setBy] = useState(BY_CNIC);
  const [cnic, setCnic] = useState("");
  const [number, setNumber] = useState("");
  const [name, setName] = useState("");
  const [course, setCourse] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const latest = useRef(0);

  const loadCourses = useCallback(async () => {
    setCoursesError(null);
    try {
      const list = await publicApi("courses");
      setCourses(list.map(c => ({ value: c.courseId, label: c.courseTitle })));
    } catch (e) {
      setCoursesError(e.message);
    }
  }, []);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  // A result belongs only to the details it was asked for.
  const change = setter => value => {
    latest.current += 1;
    setter(value);
    setBusy(false);
    setError(null);
    setResult(null);
  };

  const verify = async () => {
    const byCnic = by === BY_CNIC;
    const problem =
      byCnic && cnic.replace(/[\s-]/g, "").length !== 13 ? "Enter the student's 13-digit CNIC."
        : !byCnic && !number.trim() ? "Enter the certificate number."
          : !name.trim() ? "Enter the student's full name."
            : !course.length ? "Select a course." : null;
    setResult(null);
    setError(problem);
    if (problem) return;

    latest.current += 1;
    const id = latest.current;
    setBusy(true);
    try {
      const data = await publicApi("student", {
        ...(byCnic ? { cnic } : { certificateNumber: number }),
        studentName: name,
        courseId: course[0],
      });
      if (id === latest.current) setResult(data);
    } catch (e) {
      if (id === latest.current) setError(e.message);
    } finally {
      if (id === latest.current) setBusy(false);
    }
  };

  return (
    <Screen navigation={navigation} title="Verify Student">
      <Card>
        <Title>Student course verification</Title>
        <Sub>Check whether a student studied or completed a course at House of Tutor. No account is needed.</Sub>
      </Card>

      <Tabs options={[BY_CNIC, BY_CERTIFICATE]} value={by} onChange={change(setBy)} />

      <Card>
        {by === BY_CNIC ? (
          <Input label="Student CNIC" placeholder="13 digits" value={cnic} onChangeText={change(setCnic)}
            keyboardType="number-pad" maxLength={15} autoComplete="off" />
        ) : (
          <Input label="Certificate number" placeholder="As printed on the certificate" value={number}
            onChangeText={change(setNumber)} autoCapitalize="characters" autoCorrect={false} maxLength={40} />
        )}
        <Input label="Student full name" placeholder="As registered at House of Tutor" value={name}
          onChangeText={change(setName)} autoCapitalize="words" autoCorrect={false} maxLength={150} />
        {courses ? (
          <Dropdown label="Course" placeholder="Select a course" options={courses} selected={course}
            onChange={change(setCourse)} />
        ) : coursesError ? (
          <View>
            <Text style={ui.error}>{coursesError}</Text>
            <Button title="Load courses again" outline onPress={loadCourses} />
          </View>
        ) : <ActivityIndicator color={colors.primary} />}
        {error ? <Text style={ui.error}>{error}</Text> : null}
        <Button title="Verify Student" onPress={verify} busy={busy} disabled={!courses} />
      </Card>

      {result ? <VerificationCard result={result} /> : null}
    </Screen>
  );
};

export default VerifyStudent;

const styles = StyleSheet.create({
  heading: { flex: 1, fontSize: 16, fontWeight: "700" },
  message: { fontSize: 13, color: colors.text, marginTop: 8, marginBottom: 6 },
  line: { flexDirection: "row", paddingVertical: 7, borderTopWidth: 1, borderTopColor: colors.cardBorder },
  label: { width: 120, fontSize: 13, color: colors.muted },
  value: { flex: 1, fontSize: 13, fontWeight: "600", color: colors.text },
});

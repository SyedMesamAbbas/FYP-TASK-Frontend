import React, { useState } from "react";
import { Alert, View } from "react-native";
import { api, useLoad, niceDateTime } from "../Attendance/api";
import {
  Screen, Card, Title, Sub, Section, Empty, Badge, VerifyBadge, Button, Input, Tabs, Dropdown,
  DateField, StatusPicker, styles,
} from "../Attendance/ui";
import { download } from "../Assessment/academicApi";

const VIEWS = ["Records", "To settle", "Summary"];
const PERIODS = ["Day", "Week", "Month"];
const STATUS_OPTIONS = [
  { value: "", label: "All" },
  { value: "present", label: "Both present" },
  { value: "studentAbsent", label: "Student absent" },
  { value: "tutorAbsent", label: "Tutor absent" },
  { value: "pending", label: "Waiting for student" },
  { value: "rejected", label: "Rejected" },
  { value: "accepted", label: "Accepted" },
];

const query = filters => Object.entries(filters)
  .filter(([, value]) => value !== null && value !== undefined && value !== "")
  .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
  .join("&");

const counts = t =>
  `${t.total} record(s) · ${t.present} both present · ${t.studentAbsent} student absent · ${t.tutorAbsent} tutor absent`;

// One attendance record; Admin can settle or correct it.
const Record = ({ record, onSaved }) => {
  const [open, setOpen] = useState(false);
  const [tutorStatus, setTutorStatus] = useState(record.tutorStatus);
  const [studentStatus, setStudentStatus] = useState(record.studentStatus);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async (path, body) => {
    if (note.trim().length < 5) return Alert.alert("Note needed", "Write at least 5 characters saying why.");
    setBusy(true);
    try {
      await api(`AdminAttendance/${path}/${record.kind}/${record.attendanceId}`, "PUT", { ...body, note: note.trim() });
      setOpen(false);
      await onSaved();
    } catch (e) {
      Alert.alert("Not saved", e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <View style={styles.row}>
        <View style={styles.flex}><Title>{record.courseTitle}</Title></View>
        <VerifyBadge status={record.verificationStatus} />
      </View>
      <Sub>Tutor: {record.tutorName} · Student: {record.studentName}</Sub>
      <Sub>{niceDateTime(record.classDate, record.startTime, record.endTime)} · {record.kind}</Sub>
      <View style={styles.wrap}>
        <Badge status={record.tutorStatus} label={`Tutor: ${record.tutorStatus}`} />
        <Badge status={record.studentStatus} label={`Student: ${record.studentStatus}`} />
      </View>
      {record.rejectionReason ? <Sub>Student's reason: {record.rejectionReason}</Sub> : null}
      {record.adminNote ? <Sub>Admin note: {record.adminNote}</Sub> : null}
      <Button title={open ? "Close" : "Settle or correct"} outline onPress={() => setOpen(!open)} />
      {open ? (
        <>
          <Input label="Note (why)" value={note} onChangeText={setNote} maxLength={500} />
          {record.verificationStatus !== "Accepted" ? (
            <View style={styles.row}>
              <View style={styles.flex}>
                <Button title="Keep record" disabled={busy} onPress={() => send("decide", { accept: true })} />
              </View>
              <View style={styles.flex}>
                <Button title="Uphold rejection" outline danger disabled={busy}
                  onPress={() => send("decide", { accept: false })} />
              </View>
            </View>
          ) : null}
          <Section>Or correct it</Section>
          <Sub>Tutor</Sub>
          <StatusPicker value={tutorStatus} onChange={setTutorStatus} statuses={["Present", "Absent"]} />
          <Sub>Student</Sub>
          <StatusPicker value={studentStatus} onChange={setStudentStatus} />
          {record.kind !== "individual" ? <Sub>The tutor's attendance applies to the whole class.</Sub> : null}
          <Button title="Save correction" busy={busy}
            onPress={() => send("correct", { tutorStatus, studentStatus })} />
        </>
      ) : null}
    </Card>
  );
};

const People = ({ title, people }) => (
  <>
    <Section>{title}</Section>
    {people.length === 0 ? <Empty>No attendance.</Empty> : people.map(p => (
      <Card key={p.id}>
        <Title>{p.name}</Title>
        <Sub>{p.classes} class(es) · {p.absent} absent · {p.attendancePercentage}% attendance</Sub>
        <Sub>{p.makeupsOwed} make-up(s) owed</Sub>
      </Card>
    ))}
  </>
);

export default function AdminAttendance({ navigation }) {
  const [view, setView] = useState("Records");
  const [period, setPeriod] = useState("Day");
  const [filters, setFilters] = useState({ from: null, to: null, tutorId: null, studentId: null, courseId: null, status: "" });
  const [showFilters, setShowFilters] = useState(false);
  const set = (key, value) => setFilters(f => ({ ...f, [key]: value }));

  // "To settle" lists every rejected record that Admin has not decided, whatever the other filters.
  const q = view === "To settle" ? "status=rejected" : query(filters);
  const options = useLoad(() => api("AdminAttendance/options"), []);
  const state = useLoad(
    () => (view === "Summary"
      ? api(`AdminAttendance/summary?${q}`)
      : api(`AdminAttendance/records?groupBy=${period.toLowerCase()}&${q}`)
    ).then(data => ({ view, data })),
    [view, period, q],
  );

  const picker = (key, label, list) => (
    <Dropdown label={label} placeholder="All" selected={[filters[key]]}
      options={[{ value: null, label: "All" }, ...(list || []).map(x => ({ value: x.id, label: x.name }))]}
      onChange={([value]) => set(key, value)} />
  );

  return (
    <Screen navigation={navigation} title="Attendance" state={state}>
      {loaded => (
        <>
          <Tabs options={VIEWS} value={view} onChange={setView} />
          {view !== "To settle" ? (
            <>
              <Button title={showFilters ? "Hide filters" : "Filters and dates"} outline
                onPress={() => setShowFilters(!showFilters)} />
              {showFilters ? (
                <Card>
                  <View style={styles.row}>
                    <DateField label="From" value={filters.from} onChange={value => set("from", value)} />
                    <DateField label="To" value={filters.to} onChange={value => set("to", value)} />
                  </View>
                  {picker("tutorId", "Tutor", options.data?.tutors)}
                  {picker("studentId", "Student", options.data?.students)}
                  {picker("courseId", "Course", options.data?.courses)}
                  <Dropdown label="Status" placeholder="All" selected={[filters.status]} options={STATUS_OPTIONS}
                    onChange={([value]) => set("status", value)} />
                  <Button title="Clear filters" outline onPress={() =>
                    setFilters({ from: null, to: null, tutorId: null, studentId: null, courseId: null, status: "" })} />
                </Card>
              ) : null}
              <View style={styles.row}>
                {["pdf", "xlsx"].map(format => (
                  <View key={format} style={styles.flex}>
                    <Button title={`Export ${format === "pdf" ? "PDF" : "Excel"}`} outline
                      onPress={() => download(`AdminAttendance/report?format=${format}${q ? `&${q}` : ""}`, `attendance.${format}`)} />
                  </View>
                ))}
              </View>
            </>
          ) : null}

          {/* The data of the previous tab has another shape while the new one loads. */}
          {loaded.view !== view ? null : view === "Summary" ? (
            <>
              <People title="Tutors" people={loaded.data.tutors} />
              <People title="Students" people={loaded.data.students} />
            </>
          ) : (
            <>
              {view === "Records" ? <Tabs options={PERIODS} value={period} onChange={setPeriod} /> : null}
              {view === "Records" ? <Card><Sub>{counts(loaded.data.totals)}</Sub></Card> : null}
              {loaded.data.groups.every(g => g.records.every(r => view === "To settle" && !r.needsDecision))
                ? <Empty>{view === "To settle" ? "Nothing to settle." : "No records."}</Empty> : null}
              {loaded.data.groups.map(group => {
                const records = view === "To settle" ? group.records.filter(r => r.needsDecision) : group.records;
                return records.length === 0 ? null : (
                  <View key={group.start}>
                    <Section>{group.label}</Section>
                    {view === "Records" ? <Sub>{counts(group.totals)}</Sub> : null}
                    {records.map(r => (
                      <Record key={`${r.kind}-${r.attendanceId}`} record={r} onSaved={state.reload} />
                    ))}
                  </View>
                );
              })}
            </>
          )}
        </>
      )}
    </Screen>
  );
}

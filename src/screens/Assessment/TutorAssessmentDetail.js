// Tutor: publish, enter marks, review submissions, correct results and create retakes.
import React, { useState } from "react";
import { Alert, View } from "react-native";
import { Screen, Card, Title, Sub, Section, Empty, Button, Input, CheckRow, Dropdown, DateField } from "../Attendance/ui";
import { useLoad, toDate } from "../Attendance/api";
import { StatusBadge, FormModal } from "./AssessmentUi";
import { api, ASSESSMENT_TYPES, confirm, day, dayTime, download, isAllowedFile, num, percent, runAction } from "./academicApi";

const toEntry = s => ({
  marks: s.marks == null ? "" : String(s.marks),
  feedback: s.feedback || "",
  absent: !!s.isAbsent,
  changed: false,
});

export default function TutorAssessmentDetail({ navigation, route }) {
  const { assessmentId } = route.params;
  const base = `assessments/${assessmentId}`;
  const [entries, setEntries] = useState({});
  const [busy, setBusy] = useState(false);
  // modal: { kind: "review" | "correct" | "retake" | "resubmit" | "history", ... }
  const [modal, setModal] = useState(null);

  const state = useLoad(async () => {
    const data = await api(base);
    // Unsaved typing survives a refresh; everything else follows the server.
    setEntries(old => Object.fromEntries(data.students.map(s => [
      s.studentId,
      old[s.studentId]?.changed && !s.published ? old[s.studentId] : toEntry(s),
    ])));
    return data;
  }, [assessmentId]);

  const run = async action => {
    if (busy) return false;
    setBusy(true);
    const ok = await runAction(action);
    setBusy(false);
    if (ok) await state.reload();
    return ok;
  };

  const edit = (id, patch) => setEntries(e => ({ ...e, [id]: { ...e[id], ...patch, changed: true } }));
  const patchModal = patch => setModal(m => ({ ...m, ...patch }));
  const unsaved = Object.values(entries).some(e => e.changed);

  const saveMarks = a => {
    const list = [];
    for (const s of a.students) {
      const e = entries[s.studentId];
      if (!e?.changed || s.published) continue;
      const marks = e.marks.trim() === "" ? null : Number(e.marks);
      if (!e.absent && marks !== null && !(marks >= 0 && marks <= a.totalMarks)) {
        return Alert.alert("Invalid marks", `${s.name}: marks must be between 0 and ${num(a.totalMarks)}.`);
      }
      list.push({ studentId: s.studentId, marks: e.absent ? null : marks, isAbsent: e.absent, feedback: e.feedback.trim() });
    }
    if (!list.length) return Alert.alert("Marks", "No changes to save.");
    run(async () => {
      const result = await api(`${base}/marks`, "PUT", { entries: list });
      setEntries(old => Object.fromEntries(Object.entries(old).map(([id, e]) => [id, { ...e, changed: false }])));
      return result;
    });
  };

  const publishResults = () => {
    if (unsaved) return Alert.alert("Unsaved marks", "Save your changes before publishing.");
    confirm("Publish results", "Students and parents will see all saved results. Have you checked them?",
      () => run(() => api(`${base}/publish-results`, "POST", {})));
  };

  const openMarks = (kind, s) => setModal({
    kind, student: s, marks: s.marks == null ? "" : String(s.marks),
    feedback: s.feedback || "", absent: !!s.isAbsent, reason: "",
  });

  const openRetake = a => setModal({
    kind: "retake",
    ids: a.students.filter(s => s.enrolled && ["Failed", "Absent"].includes(s.result)).map(s => s.studentId),
    date: "", deadlineDate: "", deadlineTime: "23:59:00",
  });

  const openResubmit = s => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setModal({ kind: "resubmit", student: s, date: toDate(tomorrow), time: "23:59:00" });
  };

  const openHistory = async s => {
    try {
      const rows = await api(`${base}/students/${s.studentId}/history`);
      setModal({ kind: "history", student: s, rows });
    } catch (e) {
      Alert.alert("Error", e.message);
    }
  };

  const submitModal = async a => {
    const m = modal;
    let action;
    if (m.kind === "review" || m.kind === "correct") {
      const marks = m.absent || m.marks.trim() === "" ? null : Number(m.marks);
      if (Number.isNaN(marks)) return Alert.alert("Invalid marks", "Enter a number.");
      const url = `${base}/students/${m.student.studentId}/${m.kind}`;
      action = () => api(url, "POST", m.kind === "review"
        ? { marks, feedback: m.feedback.trim() }
        : { marks, isAbsent: m.absent, feedback: m.feedback.trim(), reason: m.reason.trim() });
    } else if (m.kind === "retake") {
      action = () => api(`${base}/retake`, "POST", {
        studentIds: m.ids,
        assessmentDate: m.date || null,
        submissionDeadline: a.assessmentType === "Assignment" && m.deadlineDate
          ? `${m.deadlineDate}T${m.deadlineTime}` : null,
      });
    } else {
      action = () => api(`${base}/students/${m.student.studentId}/allow-resubmission`, "POST",
        { until: `${m.date}T${m.time}` });
    }
    if (await run(action)) {
      // The reviewed row now has server values.
      if (m.kind === "review") {
        setEntries(e => ({ ...e, [m.student.studentId]: toEntry({ marks: m.marks === "" ? null : Number(m.marks), feedback: m.feedback }) }));
      }
      setModal(null);
    }
  };

  const view = f => {
    if (!isAllowedFile(f.originalName)) {
      return Alert.alert("Preview not available",
        "This file format can't be previewed. Only PDF, JPG, JPEG and PNG can be viewed. You can still download it.");
    }
    navigation.navigate("FilePreview", { fileId: f.fileId, name: f.originalName });
  };

  const renderStudent = (a, s) => {
    const e = entries[s.studentId] || toEntry(s);
    const open = a.status !== "Draft" && !s.published && s.enrolled;
    return (
      <Card key={s.studentId}>
        <Title>{s.name}</Title>
        {!s.enrolled ? <Sub>No longer enrolled.</Sub> : null}
        {a.retakeOfAssessmentId != null ? <Sub>Original marks: {num(s.originalMarks)}</Sub> : null}
        {s.submissionStatus ? <StatusBadge label={s.submissionStatus} /> : null}
        {s.files.map(f => (
          <View key={f.fileId}>
            <Button title={`View ${f.originalName}${f.isCurrent ? "" : " (replaced)"}`} onPress={() => view(f)} />
            <Button outline title={`Download ${f.originalName}${f.isCurrent ? "" : " (replaced)"}`}
              onPress={() => download(`academics/files/${f.fileId}`, f.originalName)} />
          </View>
        ))}
        {open ? (
          <View>
            {!e.absent ? (
              <Input label={`Marks out of ${num(a.totalMarks)}`} value={e.marks} keyboardType="decimal-pad"
                onChangeText={v => edit(s.studentId, { marks: v })} />
            ) : null}
            <CheckRow label="Absent" checked={e.absent}
              onPress={() => edit(s.studentId, { absent: !e.absent, marks: "" })} />
            <Input label="Feedback (optional)" value={e.feedback} maxLength={2000}
              onChangeText={v => edit(s.studentId, { feedback: v })} />
            {s.result ? <Sub>Saved draft: {s.result} {s.percentage == null ? "" : percent(s.percentage)}</Sub> : null}
            {s.submittedAt ? <Button title="Review submission" outline onPress={() => openMarks("review", s)} /> : null}
          </View>
        ) : null}
        {s.published ? (
          <View>
            <Sub>{s.isAbsent ? "Published: Absent"
              : `Published: ${num(s.marks)}/${num(a.totalMarks)} · ${percent(s.percentage)} · ${s.result}`}</Sub>
            <Button title="Correct result" outline onPress={() => openMarks("correct", s)} />
            {s.corrections > 0 ? (
              <Button title={`Correction history (${s.corrections})`} outline onPress={() => openHistory(s)} />
            ) : null}
          </View>
        ) : null}
        {a.assessmentType === "Assignment" && a.status !== "Draft" && !s.published ? (
          <Button title="Allow resubmission until…" outline onPress={() => openResubmit(s)} />
        ) : null}
        {s.resubmissionUntil ? <Sub>Resubmission allowed until {dayTime(s.resubmissionUntil)}</Sub> : null}
      </Card>
    );
  };

  const renderModal = a => {
    if (!modal) return null;
    const { kind, student } = modal;
    const titles = {
      review: `Review · ${student?.name}`, correct: `Correct · ${student?.name}`,
      resubmit: `Resubmission · ${student?.name}`, history: `Corrections · ${student?.name}`, retake: "Create retake",
    };
    return (
      <FormModal visible title={titles[kind]} busy={busy} onClose={() => setModal(null)}
        onSave={kind === "history" ? undefined : () => submitModal(a)}
        saveTitle={kind === "retake" ? "Create draft" : "Save"}>
        {kind === "review" || kind === "correct" ? (
          <>
            {!modal.absent ? (
              <Input label="Marks" value={modal.marks} keyboardType="decimal-pad" onChangeText={v => patchModal({ marks: v })} />
            ) : null}
            {kind === "correct" ? (
              <CheckRow label="Absent" checked={modal.absent}
                onPress={() => patchModal({ absent: !modal.absent, marks: "" })} />
            ) : null}
            <Input label="Feedback" value={modal.feedback} multiline maxLength={2000} onChangeText={v => patchModal({ feedback: v })} />
            {kind === "correct" ? (
              <Input label="Reason for correction (required)" value={modal.reason} maxLength={500}
                onChangeText={v => patchModal({ reason: v })} />
            ) : null}
          </>
        ) : null}
        {kind === "retake" ? (
          <>
            <Sub>The original result is kept. Failed and absent students are preselected.</Sub>
            <Dropdown label="Students" placeholder="Choose students" multi selected={modal.ids}
              onChange={ids => patchModal({ ids })}
              options={a.students.filter(s => s.enrolled).map(s => ({ value: s.studentId, label: s.name }))} />
            <View><DateField label="Retake date" value={modal.date} onChange={date => patchModal({ date })} /></View>
            {a.assessmentType === "Assignment" ? (
              <>
                <View><DateField label="Deadline (date)" value={modal.deadlineDate} onChange={v => patchModal({ deadlineDate: v })} /></View>
                <View><DateField label="Deadline (time)" mode="time" value={modal.deadlineTime} onChange={v => patchModal({ deadlineTime: v })} /></View>
              </>
            ) : null}
          </>
        ) : null}
        {kind === "resubmit" ? (
          <>
            <View><DateField label="Date" value={modal.date} onChange={date => patchModal({ date })} /></View>
            <View><DateField label="Time" mode="time" value={modal.time} onChange={time => patchModal({ time })} /></View>
          </>
        ) : null}
        {kind === "history" ? modal.rows.map((h, i) => (
          <Card key={i}>
            <Title>{h.oldIsAbsent ? "Absent" : num(h.oldMarks)} → {h.newIsAbsent ? "Absent" : num(h.newMarks)}</Title>
            <Sub>{h.reason}</Sub>
            <Sub>{h.correctedBy}, {dayTime(h.correctedAt)} (UTC)</Sub>
          </Card>
        )) : null}
      </FormModal>
    );
  };

  return (
    <Screen navigation={navigation} title="Assessment" state={state}>
      {a => (
        <>
          <Card>
            <Title>{a.title}{a.retakeOfAssessmentId != null ? " (retake)" : ""}</Title>
            <Sub>{a.courseTitle} · {ASSESSMENT_TYPES[a.assessmentType]}</Sub>
            <Sub>Date {day(a.assessmentDate)} · total {num(a.totalMarks)} · passing {num(a.passingMarks)}</Sub>
            {a.assessmentType === "Assignment" ? <Sub>Deadline {dayTime(a.submissionDeadline)}</Sub> : null}
            {a.topicNames.length ? <Sub>Topics: {a.topicNames.join(", ")}</Sub> : null}
            <StatusBadge label={a.status} />
            {a.status === "Draft" ? (
              <>
                <Button title="Edit" outline onPress={() => navigation.navigate("TutorAssessmentForm", { existing: a })} />
                <Button title="Publish to students" busy={busy}
                  onPress={() => confirm("Publish", "Details cannot be edited after publishing.",
                    () => run(() => api(`${base}/publish`, "POST")))} />
              </>
            ) : (
              <Button title="Create retake / reassessment" outline onPress={() => openRetake(a)} />
            )}
            {a.status === "Published" ? (
              <Button title="Close assessment" outline danger
                onPress={() => confirm("Close", "No more submissions will be accepted. Marks can still be entered.",
                  () => run(() => api(`${base}/close`, "POST")))} />
            ) : null}
          </Card>
          <Section>Students</Section>
          {a.students.length === 0 ? <Empty>No enrolled students.</Empty> : null}
          {a.students.map(s => renderStudent(a, s))}
          {a.status !== "Draft" && a.students.length ? (
            <>
              <Button title="Save marks as draft" busy={busy} onPress={() => saveMarks(a)} />
              <Button title="Publish results" disabled={busy} onPress={publishResults} />
            </>
          ) : null}
          {renderModal(a)}
        </>
      )}
    </Screen>
  );
}

// Tutor: holidays, partial-day leave, weekly days off and the classes they affect.
import React, { useState } from "react";
import { Alert, View } from "react-native";
import {
  Screen, Card, Title, Sub, Section, Empty, Button, Input, CheckRow, Dropdown, DateField, Tabs,
} from "../Attendance/ui";
import { api, useLoad, toDate, niceDate, niceTime } from "../Attendance/api";
import ScheduleOptions from "../../components/ScheduleOptions";
import { appNow } from "../../services/appClock";

const REASONS = ["Personal Work", "Family Event", "Vacation", "Emergency", "Other"];
const WEEK_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const TABS = ["Current", "Upcoming", "Past", "Weekly off"];
const options = list => list.map(value => ({ value, label: value }));
const EMPTY = {
  leaveId: null, weekly: false, startDate: "", endDate: "", weekDay: "",
  partial: false, startTime: "", endTime: "", reason: "", note: "",
};

const hours = l => (l.startTime ? `${niceTime(l.startTime)} – ${niceTime(l.endTime)}` : "Whole day");
const when = l => {
  if (l.weekDay) return `Every ${l.weekDay}`;
  return l.startDate === l.endDate ? niceDate(l.startDate) : `${niceDate(l.startDate)} to ${niceDate(l.endDate)}`;
};

const toBody = f => ({
  startDate: f.weekly ? null : f.startDate || null,
  endDate: f.weekly ? null : f.endDate || null,
  weekDay: f.weekly ? f.weekDay : null,
  startTime: f.partial ? f.startTime.slice(0, 5) : null,
  endTime: f.partial ? f.endTime.slice(0, 5) : null,
  reason: f.reason,
  note: f.note,
});

// One class that falls on a leave, with the choice to keep it or ask to move it.
const Affected = ({ item, onSent }) => {
  const [kept, setKept] = useState(false);
  const [sent, setSent] = useState(item.moveRequested);
  const [choice, setChoice] = useState(null); // { type, slots }
  const [busy, setBusy] = useState(false);

  const run = async action => {
    setBusy(true);
    try {
      await action();
    } catch (e) {
      Alert.alert("Error", e.message);
    }
    setBusy(false);
  };

  const find = type => run(async () => {
    const data = await api(`Tutor/available-slots/${item.requestId}/${type}`);
    setChoice({ type, slots: data.availableSlots || [] });
  });

  const done = () => {
    setSent(true);
    setChoice(null);
    onSent?.();
  };

  const send = slot => run(async () => {
    const result = await api(`Tutor/create-${choice.type.toLowerCase()}`, "POST", {
      parentRequestId: item.requestId, newClassDate: slot.classDate, day: slot.day, time: slot.time,
    });
    Alert.alert("Request sent", result.message);
    done();
  });

  return (
    <Card>
      <Title>{item.course} · {item.kind}</Title>
      <Sub>{niceDate(item.date)}, {item.time}</Sub>
      <Sub>{item.students.join(", ")}</Sub>
      {sent ? <Sub>Move requested. The class stays booked until it is accepted.</Sub>
        : kept ? <Sub>Kept as scheduled.</Sub>
          : !item.canMove ? <Sub>This class stays as scheduled. Cancel it from its own screen if needed.</Sub>
            : choice ? (
              <>
                <Sub>{choice.slots.length ? `${choice.type} to:` : `No free slot was found. Enter a date and time to ${choice.type.toLowerCase()}.`}</Sub>
                <ScheduleOptions side="Tutor" requestId={item.requestId} type={choice.type}
                  startManual={!choice.slots.length} onSent={done}>
                  <View>
                    {choice.slots.length ? choice.slots.map((slot, i) => (
                      <Button key={i} outline disabled={busy}
                        title={`${niceDate(slot.classDate)}, ${slot.time}`} onPress={() => send(slot)} />
                    )) : <Sub>No free slot is available.</Sub>}
                  </View>
                </ScheduleOptions>
                <Button title="Back" outline disabled={busy} onPress={() => setChoice(null)} />
              </>
            ) : (
              <>
                <Button title="Keep as scheduled" onPress={() => setKept(true)} />
                <Button title="Reschedule (later date)" outline busy={busy} onPress={() => find("Reschedule")} />
                <Button title="Preschedule (earlier date)" outline disabled={busy} onPress={() => find("Preschedule")} />
              </>
            )}
    </Card>
  );
};

export default function TutorLeave({ navigation }) {
  const [tab, setTab] = useState("Upcoming");
  const [form, setForm] = useState(null);
  // Classes that fall on the leave: before saving (confirm) and after (decide).
  const [review, setReview] = useState(null); // { classes, saved }
  const [busy, setBusy] = useState(false);
  const state = useLoad(() => api("Tutor/leaves"), []);

  const set = key => value => { setForm(f => ({ ...f, [key]: value })); setReview(null); };

  const run = async action => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } catch (e) {
      Alert.alert("Error", e.message);
    }
    setBusy(false);
  };

  const problem = () => {
    if (form.weekly && !form.weekDay) return "Choose the weekday.";
    if (!form.weekly && (!form.startDate || !form.endDate)) return "Choose the start and end date.";
    if (!form.weekly && form.endDate < form.startDate) return "The end date cannot be before the start date.";
    if (form.partial && (!form.startTime || !form.endTime)) return "Choose the start and end time.";
    if (form.partial && form.endTime <= form.startTime) return "The end time must be after the start time.";
    return form.reason ? null : "Choose a reason.";
  };

  const save = confirmed => run(async () => {
    const error = problem();
    if (error) return Alert.alert("Leave", error);
    if (!confirmed) {
      const query = form.leaveId ? `?editing=${form.leaveId}` : "";
      const { affected } = await api(`Tutor/leaves/check${query}`, "POST", toBody(form));
      if (affected.length) return setReview({ classes: affected, saved: false });
    }
    const result = await api(form.leaveId ? `Tutor/leaves/${form.leaveId}` : "Tutor/leaves",
      form.leaveId ? "PUT" : "POST", toBody(form));
    setForm(null);
    setReview(result.affected.length ? { classes: result.affected, saved: true } : null);
    Alert.alert("Leave", result.message);
    await state.reload();
  });

  const remove = leave => Alert.alert("Remove leave", `${when(leave)}: remove this leave?`, [
    { text: "No", style: "cancel" },
    {
      text: "Remove",
      style: "destructive",
      onPress: () => run(async () => {
        await api(`Tutor/leaves/${leave.leaveId}`, "DELETE");
        setReview(null);
        await state.reload();
      }),
    },
  ]);

  const edit = l => {
    setReview(null);
    setForm({
      leaveId: l.leaveId, weekly: !!l.weekDay, startDate: l.weekDay ? "" : l.startDate, endDate: l.endDate || "",
      weekDay: l.weekDay || "", partial: !!l.startTime,
      startTime: l.startTime ? `${l.startTime}:00` : "", endTime: l.endTime ? `${l.endTime}:00` : "",
      reason: l.reason, note: l.note || "",
    });
  };

  const showClasses = leave => run(async () => {
    const { affected } = await api(`Tutor/leaves/${leave.leaveId}/affected`);
    if (!affected.length) return Alert.alert("Leave", "No booked classes fall on this leave.");
    setReview({ classes: affected, saved: true });
  });

  const list = data => ({ Current: data.current, Upcoming: data.upcoming, Past: data.past, "Weekly off": data.weekly }[tab]);

  const renderForm = () => (
    <Card>
      <Title>{form.leaveId ? "Edit leave" : "Add leave"}</Title>
      <CheckRow label="Holiday (dates)" multi={false} checked={!form.weekly} onPress={() => set("weekly")(false)} />
      <CheckRow label="Weekly day off" multi={false} checked={form.weekly} onPress={() => set("weekly")(true)} />
      {form.weekly ? (
        <Dropdown label="Day" placeholder="Choose day" options={options(WEEK_DAYS)}
          selected={[form.weekDay]} onChange={v => set("weekDay")(v[0])} />
      ) : (
        <View>
          <View style={{ flexDirection: "row" }}>
            <DateField label="Start date" value={form.startDate} minimumDate={appNow()}
            onChange={v => { set("startDate")(v); if (!form.endDate || form.endDate < v) set("endDate")(v); }} />
          </View>
          <View style={{ flexDirection: "row" }}>
            <DateField label="End date" value={form.endDate}
            minimumDate={form.startDate ? new Date(`${form.startDate}T00:00:00`) : appNow()} onChange={set("endDate")} />
          </View>
        </View>
      )}
      <CheckRow label="Partial day" note={form.weekly ? null : "The hours apply to every day of the leave."}
        checked={form.partial} onPress={() => set("partial")(!form.partial)} />
      {form.partial ? (
        <View>
          <View style={{ flexDirection: "row" }}>
            <DateField label="From" mode="time" value={form.startTime} onChange={set("startTime")} />
          </View>
          <View style={{ flexDirection: "row" }}>
            <DateField label="To" mode="time" value={form.endTime} onChange={set("endTime")} />
          </View>
        </View>
      ) : null}
      <Dropdown label="Reason" placeholder="Choose reason" options={options(REASONS)}
        selected={[form.reason]} onChange={v => set("reason")(v[0])} />
      <Input label="Note (optional, only you see it)" value={form.note} onChangeText={set("note")} maxLength={300} />
      {review && !review.saved ? (
        <Sub>Warning: {review.classes.length} booked class(es) fall on this leave. They will NOT be cancelled.
          After saving you can keep them or ask to move them.</Sub>
      ) : null}
      <Button busy={busy} title={review && !review.saved ? "Save leave anyway" : "Save leave"}
        onPress={() => save(Boolean(review && !review.saved))} />
      <Button outline disabled={busy} title="Close" onPress={() => { setForm(null); setReview(null); }} />
    </Card>
  );

  return (
    <Screen navigation={navigation} title="Holidays & Leave" state={state}>
      {data => (
        <>
          {form ? renderForm() : (
            <Button title="Add leave" onPress={() => { setReview(null); setForm({ ...EMPTY, startDate: toDate(appNow()), endDate: toDate(appNow()) }); }} />
          )}
          {review ? (
            <>
              <Section>Affected classes</Section>
              {review.saved
                ? review.classes.map((c, i) => <Affected key={`${c.requestId}-${c.date}-${c.time}-${i}`} item={c} />)
                : review.classes.map((c, i) => (
                  <Card key={i}>
                    <Title>{c.course} · {c.kind}</Title>
                    <Sub>{niceDate(c.date)}, {c.time}</Sub>
                    <Sub>{c.students.join(", ")}</Sub>
                  </Card>
                ))}
              {review.saved ? <Button title="Done" outline onPress={() => setReview(null)} /> : null}
            </>
          ) : null}
          <Tabs options={TABS} value={tab} onChange={setTab} />
          {list(data).length === 0 ? <Empty>No leave here.</Empty> : list(data).map(l => (
            <Card key={l.leaveId}>
              <Title>{when(l)}</Title>
              <Sub>{l.type} · {hours(l)}</Sub>
              <Sub>Reason: {l.reason}{l.note ? ` (${l.note})` : ""}</Sub>
              <Sub>Status: {l.status === "Weekly" ? "Repeats every week" : l.status}</Sub>
              {l.status !== "Past" ? <Button title="Affected classes" outline onPress={() => showClasses(l)} /> : null}
              {l.canEdit && l.status !== "Past" ? <Button title="Edit" outline onPress={() => edit(l)} /> : null}
              {l.canDelete && l.status !== "Past" ? <Button title="Delete" outline danger onPress={() => remove(l)} /> : null}
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}

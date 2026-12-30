// The two ways to move a class: pick a free slot, or enter a date and time by hand.
import React, { useState } from "react";
import { Alert, ScrollView, View } from "react-native";
import { Button, Card, DateField, Sub, Tabs, Title } from "../screens/Attendance/ui";
import { api, niceDate, niceTime, toDate } from "../screens/Attendance/api";

const FREE = "Free slot";
const MANUAL = "Date & time";
const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const weekday = date => {
  const [y, m, d] = date.split("-").map(Number);
  return WEEK[new Date(y, m - 1, d).getDay()];
};

// side: "Student" or "Tutor". type: "Reschedule" or "Preschedule".
export const ManualForm = ({ side, requestId, type, onSent }) => {
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [busy, setBusy] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const earliest = new Date();
  if (type === "Reschedule") earliest.setDate(earliest.getDate() + 1);

  const send = async () => {
    if (!date || !time) return Alert.alert("Required", "Choose both the date and the time.");
    if (date < toDate(earliest)) {
      return Alert.alert("Date", type === "Reschedule" ? "Choose a date after today." : "Choose a date that has not passed.");
    }
    setBusy(true);
    setSuggestions([]);
    try {
      const result = await api(`${side}/create-${type.toLowerCase()}`, "POST", {
        parentRequestId: Number(requestId), newClassDate: date, time: time.slice(0, 5), isManual: true,
      });
      Alert.alert("Request sent", result.message);
      onSent?.();
    } catch (e) {
      setSuggestions(e.suggestions || []);
      Alert.alert("Cannot send", e.message);
    }
    setBusy(false);
  };

  return (
    <ScrollView keyboardShouldPersistTaps="handled">
      <View style={{ flexDirection: "row" }}>
        <DateField label="Date" value={date} minimumDate={earliest} onChange={setDate} />
      </View>
      <View style={{ flexDirection: "row" }}>
        <DateField label="Start time" mode="time" value={time} onChange={setTime} />
      </View>
      {date ? (
        <Card>
          <Title>{weekday(date)}, {niceDate(date)}</Title>
          <Sub>{time ? `Starts ${niceTime(time)}. Same length as the original class.` : "Choose a start time."}</Sub>
        </Card>
      ) : null}
      {suggestions.length > 0 ? (
        <Card>
          <Title>Times with a free LT room</Title>
          {suggestions.map(s => (
            <Button key={`${s.date}-${s.startTime}`} outline disabled={busy}
              title={`${weekday(s.date)}, ${niceDate(s.date)}, ${s.time} · ${s.roomName}`}
              onPress={() => { setDate(s.date); setTime(`${s.startTime}:00`); }} />
          ))}
        </Card>
      ) : null}
      <Button title={`Send ${type.toLowerCase()} request`} busy={busy} disabled={!date || !time} onPress={send} />
    </ScrollView>
  );
};

// children is the screen's own list of free slots.
export default function ScheduleOptions({ side, requestId, type, onSent, startManual, children }) {
  const [mode, setMode] = useState(startManual ? MANUAL : FREE);
  return (
    <View style={{ flexShrink: 1 }}>
      <Tabs options={[FREE, MANUAL]} value={mode} onChange={setMode} />
      {mode === FREE ? children : <ManualForm side={side} requestId={requestId} type={type} onSent={onSent} />}
    </View>
  );
}

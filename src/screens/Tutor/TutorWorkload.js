import React, { useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import colors from "../utils/colors";
import { Screen, Card, Title, Sub, Section, Empty, Button, Badge, Tabs, DateField } from "../Attendance/ui";
import { useLoad, toDate, niceDate, niceTime } from "../Attendance/api";
import { getWorkload, hours, percent } from "../../services/workloadApi";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const STATUS = { Completed: "Completed", Upcoming: "Scheduled", "Not recorded": "Pending" };

const parts = value => value.split("-").map(Number);
const dayName = value => {
  const [y, m, d] = parts(value);
  return DAYS[new Date(y, m - 1, d).getDay()];
};
const addDays = (value, count) => {
  const [y, m, d] = parts(value);
  return toDate(new Date(y, m - 1, d + count));
};

const Numbers = ({ items }) => (
  <View style={styles.numbers}>
    {items.map(([label, value]) => (
      <View key={label} style={styles.number}>
        <Text style={styles.value}>{value}</Text>
        <Text style={styles.label}>{label}</Text>
      </View>
    ))}
  </View>
);

const Summary = ({ totals }) => (
  <Card>
    <Numbers items={[["Classes", totals.classes], ["Completed", totals.completed], ["Upcoming", totals.upcoming]]} />
    <Numbers items={[
      ["Teaching", hours(totals.scheduledMinutes)],
      ["Available", hours(totals.availableMinutes)],
      ["Remaining", hours(totals.remainingMinutes)],
      ["Utilisation", percent(totals.utilization)],
    ]} />
    {totals.notRecorded ? <Sub>{totals.notRecorded} ended but not yet marked complete.</Sub> : null}
    {totals.cancelled ? <Sub>{totals.cancelled} cancelled (not counted).</Sub> : null}
    {totals.availableMinutes === 0 ? <Sub>No available hours, so utilisation cannot be calculated.</Sub> : null}
  </Card>
);

const Warnings = ({ items }) => items.length === 0 ? null : (
  <Card style={styles.warningCard}>
    <Title>Warnings ({items.length})</Title>
    {items.map((w, i) => (
      <View key={i} style={styles.warning}>
        <Icon name="warning-amber" size={16} color={colors.danger} />
        <Text style={styles.warningText}>
          {w.date ? `${dayName(w.date)} ${niceDate(w.date)}: ` : ""}{w.message}
        </Text>
      </View>
    ))}
    <Sub>Warnings are for information only. No class has been changed.</Sub>
  </Card>
);

const ClassCard = ({ item, withDate, onPress }) => (
  <Card onPress={onPress}>
    <Title>{item.name || "Class"}</Title>
    <Sub>{item.course} · {item.kind} · {item.mode || "Mode not set"}</Sub>
    <Sub>
      {withDate ? `${dayName(item.date)} ${niceDate(item.date)} · ` : ""}
      {niceTime(item.start)} – {niceTime(item.end)} ({hours(item.minutes)})
    </Sub>
    {item.room ? <Sub>Room: {item.room}</Sub> : null}
    <Badge status={STATUS[item.status]} label={item.status} />
  </Card>
);

export default function TutorWorkload({ navigation }) {
  const [view, setView] = useState("Day");
  const [date, setDate] = useState(null); // null = today in the server's time zone
  const state = useLoad(() => getWorkload(date), [date]);
  const step = view === "Day" ? 1 : 7;

  return (
    <Screen navigation={navigation} title="My Workload" state={state}>
      {data => {
        const selected = date || data.date;
        const changing = state.loading && selected !== data.date;
        const openClasses = item =>
          navigation.navigate(item.date === data.today ? "TutorTodayClasses" : "TutorAllClasses");
        const students = data.activeStudents;
        return (
          <>
            <Tabs options={["Day", "Week", "Students"]} value={view} onChange={setView} />

            {view !== "Students" ? (
              <>
                <View style={styles.dateRow}>
                  <TouchableOpacity
                    style={styles.arrow}
                    onPress={() => setDate(addDays(selected, -step))}
                    accessibilityLabel={`Previous ${view.toLowerCase()}`}>
                    <Icon name="chevron-left" size={26} color={colors.primary} />
                  </TouchableOpacity>
                  <DateField
                    label={view === "Day" ? `${dayName(selected)}${selected === data.today ? " (today)" : ""}`
                      : `${niceDate(data.weekStart)} – ${niceDate(data.weekEnd)}`}
                    value={selected}
                    onChange={setDate}
                  />
                  <TouchableOpacity
                    style={styles.arrow}
                    onPress={() => setDate(addDays(selected, step))}
                    accessibilityLabel={`Next ${view.toLowerCase()}`}>
                    <Icon name="chevron-right" size={26} color={colors.primary} />
                  </TouchableOpacity>
                </View>
                {date ? <Button title="Back to today" outline onPress={() => setDate(null)} /> : null}
                {changing ? <ActivityIndicator color={colors.primary} style={styles.loading} /> : null}
                {!data.hasAvailability ? (
                  <Card>
                    <Sub>You have not set your weekly availability, so capacity cannot be calculated.</Sub>
                    <Button title="Set availability" outline onPress={() => navigation.navigate("TutorHome")} />
                  </Card>
                ) : null}
              </>
            ) : null}

            {view === "Day" && !changing ? (
              <>
                <Summary totals={data.day.totals} />
                <Warnings items={data.day.warnings} />
                <Section>Classes on {niceDate(data.date)}</Section>
                {data.day.sessions.length === 0 ? <Empty>No classes on this day.</Empty>
                  : data.day.sessions.map((item, i) => (
                    <ClassCard key={i} item={item} onPress={() => openClasses(item)} />
                  ))}
                <Section>Upcoming classes</Section>
                {data.upcoming.length === 0 ? <Empty>No upcoming classes.</Empty>
                  : data.upcoming.map((item, i) => (
                    <ClassCard key={i} item={item} withDate onPress={() => openClasses(item)} />
                  ))}
              </>
            ) : null}

            {view === "Week" && !changing ? (
              <>
                <Summary totals={data.week.totals} />
                <Warnings items={data.week.warnings} />
                <Section>Daily breakdown</Section>
                {data.week.days.map(d => {
                  const { scheduledMinutes: busy, availableMinutes: free } = d.totals;
                  const share = free ? Math.min(busy / free, 1) : busy ? 1 : 0;
                  return (
                    <Card key={d.date} onPress={() => { setDate(d.date); setView("Day"); }}>
                      <View style={styles.breakdownHead}>
                        <Title>{dayName(d.date)} {niceDate(d.date)}</Title>
                        {d.warnings ? <Icon name="warning-amber" size={18} color={colors.danger} /> : null}
                      </View>
                      <Sub>
                        {d.totals.classes} class{d.totals.classes === 1 ? "" : "es"} · {hours(busy)} of {hours(free)}
                        {" · "}{percent(d.totals.utilization)}
                      </Sub>
                      <View style={styles.track}>
                        <View style={[styles.fill, { width: `${share * 100}%` }, busy > free && styles.over]} />
                      </View>
                    </Card>
                  );
                })}
              </>
            ) : null}

            {view === "Students" ? (
              <>
                <Card><Numbers items={[["Active students", students.count]]} /></Card>
                {students.count === 0 ? <Empty>No active students.</Empty> : students.students.map(s => (
                  <Card key={s.studentId}>
                    <Title>{s.name}</Title>
                    <Sub>{s.courses.join(", ")}</Sub>
                  </Card>
                ))}
                <Button title="Open My Students" outline onPress={() => navigation.navigate("MyStudent")} />
              </>
            ) : null}

            <Button title="Weekly availability" outline onPress={() => navigation.navigate("TutorHome")} />
            <Button title="Leave and holidays" outline onPress={() => navigation.navigate("TutorLeave")} />
          </>
        );
      }}
    </Screen>
  );
}

const styles = StyleSheet.create({
  dateRow: { flexDirection: "row", alignItems: "flex-end", gap: 6 },
  arrow: { height: 44, width: 36, alignItems: "center", justifyContent: "center", marginBottom: 10 },
  loading: { marginVertical: 20 },
  numbers: { flexDirection: "row", marginVertical: 6 },
  number: { flex: 1, alignItems: "center" },
  value: { fontSize: 17, fontWeight: "800", color: colors.primary },
  label: { fontSize: 11, color: colors.muted },
  warningCard: { borderColor: colors.danger },
  warning: { flexDirection: "row", gap: 6, marginTop: 6 },
  warningText: { flex: 1, fontSize: 13, color: colors.text },
  breakdownHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.lightGray, marginTop: 8, overflow: "hidden" },
  fill: { height: 8, backgroundColor: colors.primary },
  over: { backgroundColor: colors.danger },
});

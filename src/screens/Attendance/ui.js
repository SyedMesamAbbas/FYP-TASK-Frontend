import React, { useState } from "react";
import {
  View, Text, StyleSheet, SafeAreaView, ScrollView, TouchableOpacity,
  ActivityIndicator, RefreshControl, TextInput, StatusBar, Platform,
} from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import DateTimePicker from "@react-native-community/datetimepicker";
import colors from "../utils/colors";
import { niceDate, niceTime, toDate, toTime } from "./api";
import { appNow } from "../../services/appClock";

export const STATUS_COLORS = {
  Present: colors.success, Late: "#B7791F", Absent: colors.danger, Excused: colors.secondary,
  Scheduled: colors.primary, Completed: colors.success, Cancelled: colors.danger,
  Pending: colors.danger, MakeupScheduled: "#B7791F", CompletedInMakeup: colors.success,
  AttendedLater: colors.success,
};

// Verification is a separate axis from attendance (Present/Absent/...).
// Pending = waiting for the student, Accepted = confirmed, Rejected = refused.
export const VERIFICATION_COLORS = {
  Pending: "#B7791F",
  Accepted: colors.success,
  Rejected: colors.danger,
};

export const Screen = ({ navigation, title, state, children }) => (
  <SafeAreaView style={styles.screen}>
    <StatusBar barStyle="dark-content" backgroundColor={colors.white} />
    <View style={styles.header}>
      <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back} accessibilityLabel="Back">
        <Icon name="arrow-back" size={22} color={colors.text} />
      </TouchableOpacity>
      <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
      <View style={styles.back} />
    </View>
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={state ? (
        <RefreshControl refreshing={state.loading && !!state.data} onRefresh={state.reload} />
      ) : undefined}>
      {state?.error ? (
        <Card>
          <Text style={styles.error}>{state.error}</Text>
          <Button title="Try again" outline onPress={state.reload} />
        </Card>
      ) : null}
      {state && !state.data ? (
        state.loading ? <ActivityIndicator size="large" color={colors.primary} /> : null
      ) : typeof children === "function" ? children(state?.data) : children}
    </ScrollView>
  </SafeAreaView>
);

export const Card = ({ children, onPress, style }) =>
  onPress ? (
    <TouchableOpacity style={[styles.card, style]} onPress={onPress} activeOpacity={0.75}>
      {children}
    </TouchableOpacity>
  ) : (
    <View style={[styles.card, style]}>{children}</View>
  );

export const Title = ({ children }) => <Text style={styles.title}>{children}</Text>;
export const Sub = ({ children }) => <Text style={styles.sub}>{children}</Text>;
export const Section = ({ children }) => <Text style={styles.section}>{children}</Text>;
export const Empty = ({ children }) => <Text style={styles.empty}>{children}</Text>;

export const Badge = ({ status, label }) => (
  <View style={[styles.badge, { borderColor: STATUS_COLORS[status] || colors.muted }]}>
    <Text style={[styles.badgeText, { color: STATUS_COLORS[status] || colors.muted }]}>{label || status}</Text>
  </View>
);

// Pending / Accepted / Rejected badge for a submitted attendance record.
export const VerifyBadge = ({ status, label }) => {
  const tint = VERIFICATION_COLORS[status] || colors.muted;
  return (
    <View style={[styles.badge, { borderColor: tint }]}>
      <Text style={[styles.badgeText, { color: tint }]}>{label || status || "Pending"}</Text>
    </View>
  );
};

// The four attendance statuses as a row of tappable chips.
export const StatusPicker = ({ value, onChange, statuses }) => (
  <View style={styles.wrap}>
    {(statuses || ["Present", "Absent", "Late", "Excused"]).map(status => {
      const on = value === status;
      return (
        <TouchableOpacity
          key={status}
          accessibilityLabel={status}
          accessibilityRole="radio"
          accessibilityState={{ selected: on }}
          onPress={() => onChange(status)}
          style={[styles.badge, { borderColor: STATUS_COLORS[status], paddingVertical: 6 },
            on && { backgroundColor: STATUS_COLORS[status] }]}>
          <Text style={[styles.badgeText, { color: on ? colors.white : STATUS_COLORS[status] }]}>
            {status}
          </Text>
        </TouchableOpacity>
      );
    })}
  </View>
);

// The tutor's own attendance, marked together with the students'.
export const TutorPresence = ({ value, onChange }) => (
  <View style={styles.field}>
    <Text style={styles.fieldLabel}>My attendance (tutor)</Text>
    <StatusPicker value={value} onChange={onChange} statuses={["Present", "Absent"]} />
    {value === "Absent" ? <Text style={styles.sub}>Nobody is charged for a class you did not hold.</Text> : null}
  </View>
);

// "Topics covered: A, B" line that tolerates an empty list.
export const TopicLine = ({ topics, empty = "No topics recorded." }) => (
  <Text style={styles.sub}>
    {topics && topics.length > 0
      ? `Topics covered: ${topics.map(t => t.topicName || t.TopicName).join(", ")}`
      : empty}
  </Text>
);

export const Button = ({ title, onPress, outline, danger, disabled, busy }) => {
  const tint = danger ? colors.danger : colors.primary;
  return (
    <TouchableOpacity
      style={[styles.button, { borderColor: tint, backgroundColor: outline ? colors.white : tint },
        (disabled || busy) && styles.disabled]}
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button">
      {busy ? <ActivityIndicator color={outline ? tint : colors.white} />
        : <Text style={[styles.buttonText, { color: outline ? tint : colors.white }]}>{title}</Text>}
    </TouchableOpacity>
  );
};

export const Stats = ({ total, attended, missed, percentage }) => (
  <View style={styles.stats}>
    {[["Classes", total], ["Attended", attended], ["Missed", missed], ["Attendance", `${percentage}%`]].map(
      ([label, value]) => (
        <View key={label} style={styles.stat}>
          <Text style={styles.statValue}>{value}</Text>
          <Text style={styles.statLabel}>{label}</Text>
        </View>
      ))}
  </View>
);

export const Tabs = ({ options, value, onChange }) => (
  <View style={styles.tabs}>
    {options.map(o => (
      <TouchableOpacity key={o} style={[styles.tab, value === o && styles.tabActive]} onPress={() => onChange(o)}>
        <Text style={[styles.tabText, value === o && styles.tabTextActive]}>{o}</Text>
      </TouchableOpacity>
    ))}
  </View>
);

export const CheckRow = ({ label, note, checked, multi = true, onPress, disabled }) => (
  <TouchableOpacity
    style={[styles.checkRow, disabled && styles.disabled]}
    onPress={onPress}
    disabled={disabled}
    accessibilityRole={multi ? "checkbox" : "radio"}
    accessibilityState={{ checked }}>
    <Icon
      name={multi ? (checked ? "check-box" : "check-box-outline-blank")
        : (checked ? "radio-button-checked" : "radio-button-unchecked")}
      size={22}
      color={checked ? colors.primary : colors.muted}
    />
    <View style={styles.flex}>
      <Text style={styles.checkLabel}>{label}</Text>
      {note ? <Text style={styles.sub}>{note}</Text> : null}
    </View>
  </TouchableOpacity>
);

// Dropdown with single or multiple selection. options: [{ value, label, note }]
// searchable adds a box that narrows the options by their label.
export const Dropdown = ({ label, placeholder, options, selected, onChange, multi, searchable }) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const shown = searchable && search.trim()
    ? options.filter(o => String(o.label).toLowerCase().includes(search.trim().toLowerCase()))
    : options;
  const chosen = options.filter(o => selected.includes(o.value));
  const toggle = value => {
    if (!multi) {
      onChange([value]);
      setOpen(false);
      setSearch("");
    } else {
      onChange(selected.includes(value) ? selected.filter(v => v !== value) : [...selected, value]);
    }
  };
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TouchableOpacity style={styles.input} onPress={() => setOpen(!open)} accessibilityRole="button">
        <Text style={[styles.flex, { color: chosen.length ? colors.text : colors.placeholder }]}>
          {chosen.length ? chosen.map(o => o.label).join(", ") : placeholder}
        </Text>
        <Icon name={open ? "expand-less" : "expand-more"} size={22} color={colors.muted} />
      </TouchableOpacity>
      {open ? (
        <View style={styles.options}>
          {searchable ? (
            <TextInput style={[styles.input, styles.textInput]} value={search} onChangeText={setSearch}
              placeholder="Type to search" placeholderTextColor={colors.placeholder}
              accessibilityLabel={`Search ${label}`} />
          ) : null}
          {shown.length === 0 ? <Empty>Nothing to select.</Empty> : shown.map(o => (
            <CheckRow key={o.value} label={o.label} note={o.note} multi={multi}
              checked={selected.includes(o.value)} onPress={() => toggle(o.value)} />
          ))}
          {multi ? <Button title="Done" outline onPress={() => setOpen(false)} /> : null}
        </View>
      ) : null}
    </View>
  );
};

export const Input = ({ label, ...props }) => (
  <View style={styles.field}>
    {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
    <TextInput style={[styles.input, styles.textInput]} placeholderTextColor={colors.placeholder} {...props} />
  </View>
);

// mode "date" gives "yyyy-MM-dd"; mode "time" gives "HH:mm:ss".
export const DateField = ({ label, mode = "date", value, onChange, minimumDate, maximumDate }) => {
  const [open, setOpen] = useState(false);
  const current = () => {
    const d = appNow();
    if (value && mode === "date") {
      const [y, m, day] = value.split("-").map(Number);
      d.setFullYear(y, m - 1, day);
    } else if (value) {
      const [h, m] = value.split(":").map(Number);
      d.setHours(h, m, 0, 0);
    }
    return d;
  };
  return (
    <View style={[styles.field, styles.flex]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TouchableOpacity style={styles.input} onPress={() => setOpen(true)} accessibilityRole="button">
        <Text style={{ color: value ? colors.text : colors.placeholder }}>
          {value ? (mode === "date" ? niceDate(value) : niceTime(value)) : "Select"}
        </Text>
      </TouchableOpacity>
      {open ? (
        <DateTimePicker
          value={current()}
          mode={mode}
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          onValueChange={(event, picked) => {
            if (Platform.OS !== "ios") setOpen(false);
            if (event.type !== "dismissed" && picked) onChange(mode === "date" ? toDate(picked) : toTime(picked));
          }}
          onDismiss={() => setOpen(false)}
        />
      ) : null}
      {open && Platform.OS === "ios" ? <Button title="Done" outline onPress={() => setOpen(false)} /> : null}
    </View>
  );
};

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: "row", alignItems: "center", backgroundColor: colors.white, padding: 8,
    paddingTop: Platform.OS === "android" ? (StatusBar.currentHeight || 0) + 8 : 8,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  back: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  headerTitle: { flex: 1, textAlign: "center", fontSize: 18, fontWeight: "700", color: colors.text },
  content: { padding: 14, paddingBottom: 40 },
  card: {
    backgroundColor: colors.white, borderRadius: 12, padding: 14, marginBottom: 10,
    borderWidth: 1, borderColor: colors.cardBorder,
  },
  title: { fontSize: 16, fontWeight: "700", color: colors.text, marginBottom: 2 },
  sub: { fontSize: 13, color: colors.muted, marginTop: 2 },
  section: { fontSize: 14, fontWeight: "700", color: colors.text, marginTop: 10, marginBottom: 8 },
  empty: { color: colors.muted, textAlign: "center", paddingVertical: 16 },
  error: { color: colors.danger, marginBottom: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  flex: { flex: 1 },
  badge: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 9, paddingVertical: 2, alignSelf: "flex-start" },
  badgeText: { fontSize: 12, fontWeight: "600" },
  button: { borderWidth: 1, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 14, alignItems: "center", marginTop: 8 },
  buttonText: { fontWeight: "700", fontSize: 14 },
  disabled: { opacity: 0.5 },
  stats: { flexDirection: "row", marginTop: 10 },
  stat: { flex: 1, alignItems: "center" },
  statValue: { fontSize: 18, fontWeight: "800", color: colors.primary },
  statLabel: { fontSize: 11, color: colors.muted },
  tabs: { flexDirection: "row", backgroundColor: colors.lightGray, borderRadius: 10, padding: 3, marginBottom: 10 },
  tab: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 8 },
  tabActive: { backgroundColor: colors.white },
  tabText: { color: colors.muted, fontWeight: "600", fontSize: 13 },
  tabTextActive: { color: colors.primary },
  checkRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 },
  checkLabel: { fontSize: 14, color: colors.text },
  field: { marginBottom: 10 },
  fieldLabel: { fontSize: 13, fontWeight: "600", color: colors.text, marginBottom: 4 },
  input: {
    flexDirection: "row", alignItems: "center", backgroundColor: colors.white, borderWidth: 1,
    borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, minHeight: 44, paddingVertical: 8,
  },
  textInput: { color: colors.text },
  options: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10, marginTop: 4 },
});

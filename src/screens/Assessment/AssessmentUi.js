// UI pieces used only by the Assessment screens. Everything else comes from Attendance/ui.
import React, { useState } from "react";
import { View, Text, Modal, ScrollView, StyleSheet, Alert } from "react-native";
import colors from "../utils/colors";
import { Badge, Button, Card, Sub } from "../Attendance/ui";
import { download, isAllowedFile, num, percent } from "./academicApi";

const BADGE_COLOR = {
  Passed: "Present", Published: "Present", Strong: "Present", Improving: "Present", Reviewed: "Present",
  Failed: "Absent", Weak: "Absent", Declining: "Absent", Pending: "Absent", Absent: "Absent",
  Good: "Late", Draft: "Late", "Late Submitted": "Late", "Needs revision": "Late",
  Submitted: "Scheduled", Consistent: "Scheduled",
};

export const StatusBadge = ({ label }) => <Badge status={BADGE_COLOR[label] || label} label={label} />;

// View (in-app preview) and Download for one protected file. path is the API path of the file.
export const FileRow = ({ navigation, path, name, label = name }) => {
  const view = () => {
    if (!isAllowedFile(name)) {
      return Alert.alert("Preview not available",
        "This file format can't be previewed. Only PDF, JPG, JPEG and PNG can be viewed. You can still download it.");
    }
    navigation.navigate("FilePreview", { path, name });
  };
  return (
    <View>
      <Button title={`View ${label}`} onPress={view} />
      <Button outline title={`Download ${label}`} onPress={() => download(path, name)} />
    </View>
  );
};

export const Metrics = ({ items }) => (
  <View style={styles.metrics}>
    {items.map(([label, value]) => (
      <View key={label} style={styles.metric}>
        <Text style={styles.metricValue}>{value}</Text>
        <Sub>{label}</Sub>
      </View>
    ))}
  </View>
);

// values: [[label, percentage], ...]
export const PercentBars = ({ values, weakBelow }) => (
  <Card>
    {values.map(([label, value], i) => (
      <View key={`${label}-${i}`} style={styles.barRow}>
        <View style={styles.barHead}>
          <Text style={styles.barLabel}>{label}</Text>
          <Text style={styles.bold}>{percent(value)}</Text>
        </View>
        <View style={styles.track}>
          <View style={[styles.fill, {
            width: `${Math.max(0, Math.min(100, value || 0))}%`,
            backgroundColor: weakBelow != null && value < weakBelow ? colors.danger : colors.primary,
          }]} />
        </View>
      </View>
    ))}
  </Card>
);

// A 0-100% line chart drawn with plain Views (no chart library needed). Oldest is on the left.
export const PercentLine = ({ points, label }) => {
  const [width, setWidth] = useState(0);
  const height = 140;
  const x = i => 10 + (points.length === 1 ? (width - 20) / 2 : ((width - 20) * i) / (points.length - 1));
  const y = v => height - (height * Math.max(0, Math.min(100, v))) / 100;
  return (
    <Card>
      <Sub>{label}</Sub>
      <View style={styles.chart} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
        {[0, 50, 100].map(mark => <View key={mark} style={[styles.grid, { top: y(mark) }]} />)}
        {width > 0 && points.map(([name, value], i) => {
          const next = points[i + 1];
          let line = null;
          if (next) {
            const dx = x(i + 1) - x(i);
            const dy = y(next[1]) - y(value);
            const length = Math.sqrt(dx * dx + dy * dy);
            line = (
              <View style={[styles.line, {
                width: length,
                left: (x(i) + x(i + 1) - length) / 2,
                top: (y(value) + y(next[1])) / 2 - 1,
                transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
              }]} />
            );
          }
          return (
            <React.Fragment key={`${name}-${i}`}>
              {line}
              <View style={[styles.dot, { left: x(i) - 4, top: y(value) - 4 }]} />
              {points.length <= 8 ? (
                <Text style={[styles.dotText, { left: x(i) - 12, top: y(value) - 20 }]}>{num(value)}</Text>
              ) : null}
            </React.Fragment>
          );
        })}
      </View>
      {points.length > 0 ? (
        <View style={styles.barHead}>
          <Sub>{points[0][0]}</Sub>
          {points.length > 1 ? <Sub>{points[points.length - 1][0]}</Sub> : null}
        </View>
      ) : <Sub>No data yet.</Sub>}
    </Card>
  );
};

export const FormModal = ({ visible, title, onClose, onSave, saveTitle = "Save", busy, children }) => (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <View style={styles.backdrop}>
      <View style={styles.sheet}>
        <Text style={styles.sheetTitle}>{title}</Text>
        <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView>
        {onSave ? <Button title={saveTitle} busy={busy} onPress={onSave} /> : null}
        <Button title={onSave ? "Cancel" : "Close"} outline onPress={onClose} />
      </View>
    </View>
  </Modal>
);

const styles = StyleSheet.create({
  metrics: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  metric: {
    width: "48.5%", backgroundColor: colors.white, borderRadius: 12, padding: 12, marginBottom: 8,
    borderWidth: 1, borderColor: colors.cardBorder,
  },
  metricValue: { fontSize: 18, fontWeight: "800", color: colors.primary },
  barRow: { marginVertical: 6 },
  barHead: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  barLabel: { flex: 1, color: colors.text },
  bold: { fontWeight: "700", color: colors.text },
  track: { height: 9, borderRadius: 5, backgroundColor: colors.progressBackground, marginTop: 4, overflow: "hidden" },
  fill: { height: 9, borderRadius: 5 },
  chart: { height: 140, marginTop: 24, marginBottom: 10 },
  grid: { position: "absolute", left: 0, right: 0, height: 1, backgroundColor: colors.border },
  line: { position: "absolute", height: 2.5, backgroundColor: colors.primary },
  dot: { position: "absolute", width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  dotText: { position: "absolute", width: 30, textAlign: "center", fontSize: 10, color: colors.muted },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", padding: 18 },
  sheet: { backgroundColor: colors.background, borderRadius: 16, padding: 16, maxHeight: "90%" },
  sheetTitle: { fontSize: 17, fontWeight: "800", color: colors.text, marginBottom: 10 },
});

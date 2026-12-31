import React, {useEffect, useState, useContext} from 'react';
import {TopicContext} from './TopicStudyBooking';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Icon from "react-native-vector-icons/MaterialIcons";
import colors from "../screens/utils/colors";
import {BASE_URL, apiFetch} from "../config/api";

export const LEVELS = ["Beginner", "Medium", "Advanced"];

const PRIMARY = colors?.primary || "#1E8E7E";

const canTeach = (level, grade) =>
  level !== "Advanced" || ["A", "B"].includes(String(grade || "").trim().toUpperCase());

const rangeOf = (ranges, level) => ranges.find(r => r.level === level);

// values: {Beginner: "800", Medium: "1000"} - a key is present when the level is ticked.
// Returns {levels: [{level, hourlyRate}]} or {error}.
export const readLevels = (values, ranges, grade) => {
  const chosen = LEVELS.filter(level => values[level] !== undefined);

  if (chosen.length === 0) {
    return {error: "Choose at least one level."};
  }

  const levels = [];

  for (const level of chosen) {
    if (!canTeach(level, grade)) {
      return {error: "You need grade A or B to teach the Advanced level."};
    }

    const range = rangeOf(ranges, level);
    const rate = Number(values[level]);

    if (range?.min_hourly_rate == null || range?.max_hourly_rate == null) {
      return {error: `The admin has not set a rate range for the ${level} level.`};
    }

    if (!(rate >= range.min_hourly_rate && rate <= range.max_hourly_rate)) {
      return {
        error: `${level} rate must be between Rs. ${range.min_hourly_rate} and Rs. ${range.max_hourly_rate}.`,
      };
    }

    levels.push({level, hourlyRate: rate});
  }

  return {levels};
};

// Tick each level you teach and give it a rate.
export const LevelRateFields = ({ranges, values, onChange, grade, disabled}) => {
  const toggle = level => {
    const next = {...values};

    if (next[level] === undefined) {
      next[level] = "";
    } else {
      delete next[level];
    }

    onChange(next);
  };

  return (
    <View>
      {LEVELS.map(level => {
        const range = rangeOf(ranges, level);
        const ticked = values[level] !== undefined;
        const allowed = canTeach(level, grade);
        // A ticked level can always be unticked (the grade may be typed later).
        const locked = disabled || (!allowed && !ticked);

        return (
          <View key={level} style={styles.levelBox}>
            <TouchableOpacity
              style={styles.levelRow}
              onPress={() => toggle(level)}
              disabled={locked}>
              <Icon
                name={ticked ? "check-box" : "check-box-outline-blank"}
                size={22}
                color={locked ? "#CBD5E1" : ticked ? PRIMARY : "#94A3B8"}
              />
              <Text style={styles.levelName}>{level}</Text>
              <Text style={styles.rangeText}>
                {!allowed
                  ? "Needs grade A or B"
                  : range?.min_hourly_rate == null
                  ? "No range set"
                  : `Rs. ${range.min_hourly_rate} - ${range.max_hourly_rate}`}
              </Text>
            </TouchableOpacity>

            {ticked && (
              <TextInput
                style={styles.input}
                placeholder={`${level} hourly rate (PKR)`}
                placeholderTextColor="#94A3B8"
                keyboardType="decimal-pad"
                value={values[level]}
                editable={!disabled}
                onChangeText={text => onChange({...values, [level]: text})}
              />
            )}
          </View>
        );
      })}
    </View>
  );
};

// Changes the levels of a subject the tutor already added. `course` = null hides it.
export const EditLevelsModal = ({course, levels, onClose, onSaved}) => {
  const [ranges, setRanges] = useState([]);
  const [values, setValues] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const courseId = course?.course_id;

  const request = async (path, options = {}) => {
    const token = await AsyncStorage.getItem("token");
    const res = await apiFetch(`${BASE_URL}/Tutor/${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
    });
    const data = await res.json().catch(() => ({}));
    return {ok: res.ok, data};
  };

  useEffect(() => {
    if (!courseId) {
      return;
    }

    // Subjects added before levels count as Beginner at their current rate.
    const current = levels?.length
      ? levels
      : [{level: "Beginner", hourly_rate: course.hourly_rate}];

    setValues(
      Object.fromEntries(current.map(l => [l.level, String(l.hourly_rate ?? "")])),
    );
    setRanges([]);
    setLoading(true);

    request(`course-rate-range/${courseId}`)
      .then(({ok, data}) => {
        if (ok) {
          setRanges(data.levels ?? []);
        } else {
          Alert.alert("Error", data.message || "Unable to load the rate ranges.");
        }
      })
      .catch(() => Alert.alert("Error", "Unable to connect to the server."))
      .finally(() => setLoading(false));
    // Reload only when another subject is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);

  const save = async () => {
    const result = readLevels(values, ranges, course.grade);

    if (result.error) {
      Alert.alert("Check Levels", result.error);
      return;
    }

    try {
      setSaving(true);

      const {ok, data} = await request(`course-levels/${courseId}`, {
        method: "PUT",
        body: JSON.stringify({levels: result.levels}),
      });

      if (!ok) {
        Alert.alert("Error", data.message || "Unable to save levels.");
        return;
      }

      onSaved();
      Alert.alert("Saved", "New rates apply to new bookings only.");
    } catch (error) {
      Alert.alert("Error", "Unable to connect to the server.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={!!course} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>{course?.course_name}</Text>

          <ScrollView keyboardShouldPersistTaps="handled">
            {loading ? (
              <ActivityIndicator color={PRIMARY} />
            ) : (
              <LevelRateFields
                ranges={ranges}
                values={values}
                onChange={setValues}
                grade={course?.grade}
                disabled={saving}
              />
            )}
          </ScrollView>

          <View style={styles.buttons}>
            <TouchableOpacity style={styles.cancel} onPress={onClose} disabled={saving}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.save} onPress={save} disabled={saving || loading}>
              <Text style={styles.saveText}>{saving ? "Saving..." : "Save"}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

// Beginner / Medium / Advanced selector for the student search screens.
export const LevelSelector = ({value, onChange}) => {
  // A topic request already chose the level.
  const topic = useContext(TopicContext);
  if (topic) {
    return <Text style={styles.chipText}>Topic: {topic.topicName} · {topic.level} level</Text>;
  }
  return (
  <View style={styles.selector}>
    {LEVELS.map(level => (
      <TouchableOpacity
        key={level}
        style={[styles.chip, value === level && styles.chipActive]}
        onPress={() => onChange(level)}>
        <Text style={[styles.chipText, value === level && styles.chipTextActive]}>
          {level}
        </Text>
      </TouchableOpacity>
    ))}
  </View>
  );
};

const styles = StyleSheet.create({
  levelBox: {marginBottom: 8},
  levelRow: {flexDirection: "row", alignItems: "center", paddingVertical: 4},
  levelName: {marginLeft: 8, fontSize: 14, fontWeight: "600", color: "#1E293B"},
  rangeText: {flex: 1, textAlign: "right", fontSize: 12, color: "#64748B"},
  input: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: "#1E293B",
  },
  overlay: {flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 20},
  card: {backgroundColor: "#FFFFFF", borderRadius: 14, padding: 18, maxHeight: "85%"},
  title: {fontSize: 17, fontWeight: "700", color: "#1E293B", marginBottom: 12},
  buttons: {flexDirection: "row", justifyContent: "flex-end", marginTop: 12},
  cancel: {paddingHorizontal: 16, paddingVertical: 10},
  cancelText: {color: "#64748B", fontWeight: "600"},
  save: {backgroundColor: PRIMARY, borderRadius: 8, paddingHorizontal: 20, paddingVertical: 10},
  saveText: {color: "#FFFFFF", fontWeight: "700"},
  selector: {flexDirection: "row", paddingHorizontal: 12, paddingVertical: 8},
  chip: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 8,
    marginHorizontal: 4,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: PRIMARY,
    backgroundColor: "#FFFFFF",
  },
  chipActive: {backgroundColor: PRIMARY},
  chipText: {color: PRIMARY, fontWeight: "600", fontSize: 13},
  chipTextActive: {color: "#FFFFFF"},
});

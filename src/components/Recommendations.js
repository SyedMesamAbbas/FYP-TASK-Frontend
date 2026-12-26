import React, {useEffect, useState} from "react";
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

const PRIMARY = colors?.primary || "#1E8E7E";

// Calls the API as the logged-in student and throws the server's message.
export const studentRequest = async (path, body) => {
  const token = await AsyncStorage.getItem("token");
  const res = await apiFetch(`${BASE_URL}/${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data?.message || `Request failed (${res.status}).`);
  }

  return data;
};

// "Ali recommended you this tutor for Programming Fundamentals"
export const RecommendedByLine = ({list, courseName}) =>
  (list || []).map((entry, index) => (
    <View key={index} style={styles.line}>
      <Icon name="thumb-up" size={14} color={PRIMARY} />
      <Text style={styles.lineText}>
        {entry.name} recommended you this tutor for {courseName || "this course"}
        {entry.message ? `: "${entry.message}"` : ""}
      </Text>
    </View>
  ));

const Sheet = ({visible, title, onClose, onConfirm, confirmLabel, busy, children}) => (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <View style={styles.overlay}>
      <View style={styles.sheet}>
        <Text style={styles.title}>{title}</Text>
        {children}
        <View style={styles.buttons}>
          <TouchableOpacity style={styles.cancel} onPress={onClose} disabled={busy}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.confirm} onPress={onConfirm} disabled={busy}>
            <Text style={styles.confirmText}>{busy ? "Sending..." : confirmLabel}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  </Modal>
);

const PickRow = ({checked, disabled, label, note, onPress}) => (
  <TouchableOpacity style={styles.pickRow} onPress={onPress} disabled={disabled}>
    <Icon
      name={checked ? "check-box" : "check-box-outline-blank"}
      size={22}
      color={disabled ? "#CBD5E1" : checked ? PRIMARY : "#94A3B8"}
    />
    <Text style={styles.pickName}>{label}</Text>
    {note ? <Text style={styles.pickNote}>{note}</Text> : null}
  </TouchableOpacity>
);

// Button on the search screens: ask students of this course for a tutor.
export const AskStudentButton = ({courseId, courseName}) => {
  const [open, setOpen] = useState(false);
  const [students, setStudents] = useState(null);
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState(false);

  const show = async () => {
    setOpen(true);
    setPicked([]);
    setStudents(null);

    try {
      const data = await studentRequest(`Recommendation/classmates/${courseId}`);
      setStudents(data.students ?? []);
    } catch (error) {
      setStudents([]);
      Alert.alert("Error", error.message);
    }
  };

  const toggle = id =>
    setPicked(current =>
      current.includes(id) ? current.filter(x => x !== id) : [...current, id],
    );

  const send = async () => {
    if (picked.length === 0) {
      Alert.alert("Choose a student", "Pick at least one student to ask.");
      return;
    }

    try {
      setBusy(true);
      const data = await studentRequest("Recommendation/ask", {
        courseId: Number(courseId),
        studentIds: picked,
      });
      setOpen(false);
      Alert.alert("Sent", data.message);
    } catch (error) {
      Alert.alert("Error", error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <TouchableOpacity style={styles.askButton} onPress={show}>
        <Icon name="group" size={18} color={PRIMARY} />
        <Text style={styles.askText}>Ask a student to recommend a tutor</Text>
      </TouchableOpacity>

      <Sheet
        visible={open}
        title={`Ask about ${courseName || "this course"}`}
        onClose={() => setOpen(false)}
        onConfirm={send}
        confirmLabel="Ask"
        busy={busy}>
        {students === null ? (
          <ActivityIndicator color={PRIMARY} />
        ) : students.length === 0 ? (
          <Text style={styles.empty}>No other student has studied this course yet.</Text>
        ) : (
          <ScrollView style={styles.list}>
            {students.map(s => (
              <PickRow
                key={s.student_id}
                label={s.name}
                note={s.already_asked ? "Asked" : s.is_friend ? "Friend" : ""}
                checked={s.already_asked || picked.includes(s.student_id)}
                disabled={s.already_asked}
                onPress={() => toggle(s.student_id)}
              />
            ))}
          </ScrollView>
        )}
      </Sheet>
    </>
  );
};

// Recommend a tutor to a student without being asked.
// `tutor` = {tutorId, courseId, tutorName, courseName}; null hides it.
export const RecommendModal = ({tutor, onClose}) => {
  const [name, setName] = useState("");
  const [students, setStudents] = useState([]);
  const [picked, setPicked] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setName("");
    setPicked(null);
    setMessage("");
  }, [tutor]);

  useEffect(() => {
    if (!tutor) {
      return undefined;
    }

    let current = true;
    // Wait until typing pauses.
    const timer = setTimeout(() => {
      studentRequest(`Student/search-students?name=${encodeURIComponent(name.trim())}`)
        .then(data => current && setStudents(data.students ?? []))
        .catch(error => current && Alert.alert("Error", error.message));
    }, 300);

    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [tutor, name]);

  const send = async () => {
    if (!picked) {
      Alert.alert("Choose a student", "Pick who should receive the recommendation.");
      return;
    }

    try {
      setBusy(true);
      const data = await studentRequest("Recommendation/send", {
        studentId: picked.studentId,
        courseId: tutor.courseId,
        tutorId: tutor.tutorId,
        message: message.trim(),
      });
      onClose();
      Alert.alert("Sent", data.message);
    } catch (error) {
      Alert.alert("Error", error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible={!!tutor}
      title={`Recommend ${tutor?.tutorName ?? ""} (${tutor?.courseName ?? ""})`}
      onClose={onClose}
      onConfirm={send}
      confirmLabel="Recommend"
      busy={busy}>
      <TextInput
        style={styles.input}
        placeholder="Search student by name"
        placeholderTextColor="#94A3B8"
        value={picked ? picked.fullName : name}
        onChangeText={text => {
          setPicked(null);
          setName(text);
        }}
      />

      {!picked && (
        <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
          {students.map(s => (
            <PickRow key={s.studentId} label={s.fullName} onPress={() => setPicked(s)} />
          ))}
        </ScrollView>
      )}

      <TextInput
        style={styles.input}
        placeholder="Message (optional)"
        placeholderTextColor="#94A3B8"
        value={message}
        maxLength={255}
        multiline
        onChangeText={setMessage}
      />
    </Sheet>
  );
};

const styles = StyleSheet.create({
  line: {flexDirection: "row", alignItems: "flex-start", marginTop: 6},
  lineText: {flex: 1, marginLeft: 6, fontSize: 12.5, fontWeight: "700", color: PRIMARY},
  askButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: 16,
    marginBottom: 6,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: PRIMARY,
    backgroundColor: "#FFFFFF",
  },
  askText: {marginLeft: 6, color: PRIMARY, fontWeight: "700", fontSize: 13},
  overlay: {flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 20},
  sheet: {backgroundColor: "#FFFFFF", borderRadius: 14, padding: 18, maxHeight: "85%"},
  title: {fontSize: 16, fontWeight: "700", color: "#1E293B", marginBottom: 12},
  list: {maxHeight: 260},
  empty: {color: "#64748B", paddingVertical: 12},
  pickRow: {flexDirection: "row", alignItems: "center", paddingVertical: 8},
  pickName: {flex: 1, marginLeft: 8, color: "#1E293B", fontSize: 14},
  pickNote: {color: "#64748B", fontSize: 12},
  input: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
    color: "#1E293B",
  },
  buttons: {flexDirection: "row", justifyContent: "flex-end", marginTop: 12},
  cancel: {paddingHorizontal: 16, paddingVertical: 10},
  cancelText: {color: "#64748B", fontWeight: "600"},
  confirm: {backgroundColor: PRIMARY, borderRadius: 8, paddingHorizontal: 20, paddingVertical: 10},
  confirmText: {color: "#FFFFFF", fontWeight: "700"},
});

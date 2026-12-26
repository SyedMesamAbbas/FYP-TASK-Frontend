import React, {useCallback, useState} from "react";
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {useFocusEffect} from "@react-navigation/native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Icon from "react-native-vector-icons/MaterialIcons";
import colors from "../utils/colors";
import {studentRequest} from "../../components/Recommendations";

const PRIMARY = colors?.primary || "#1E8E7E";

const formatDate = value => (value ? new Date(value).toLocaleDateString() : "");

// One student's question: pick one of my tutors for the course, or decline.
const AskedCard = ({item, onDone}) => {
  const [tutorId, setTutorId] = useState(item.tutors[0]?.tutor_id ?? null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const act = async (path, body) => {
    try {
      setBusy(true);
      const data = await studentRequest(path, body);
      Alert.alert("Done", data.message);
      onDone();
    } catch (error) {
      Alert.alert("Error", error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.heading}>
        {item.student_name} asks for a {item.course_name} tutor
      </Text>
      <Text style={styles.date}>{formatDate(item.date)}</Text>

      {item.tutors.length === 0 ? (
        <Text style={styles.note}>You have no available tutor for this course.</Text>
      ) : (
        <>
          {item.tutors.map(t => (
            <TouchableOpacity
              key={t.tutor_id}
              style={styles.radioRow}
              onPress={() => setTutorId(t.tutor_id)}>
              <Icon
                name={tutorId === t.tutor_id ? "radio-button-checked" : "radio-button-unchecked"}
                size={20}
                color={PRIMARY}
              />
              <Text style={styles.radioText}>{t.tutor_name}</Text>
            </TouchableOpacity>
          ))}
          <TextInput
            style={styles.input}
            placeholder="Message (optional)"
            placeholderTextColor="#94A3B8"
            value={message}
            maxLength={255}
            multiline
            onChangeText={setMessage}
          />
        </>
      )}

      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.secondary}
          disabled={busy}
          onPress={() => act(`Recommendation/decline/${item.id}`, {})}>
          <Text style={styles.secondaryText}>Decline</Text>
        </TouchableOpacity>
        {item.tutors.length > 0 && (
          <TouchableOpacity
            style={styles.primary}
            disabled={busy}
            onPress={() =>
              act(`Recommendation/answer/${item.id}`, {tutorId, message: message.trim()})
            }>
            <Text style={styles.primaryText}>Recommend</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const StudentRecommendations = ({navigation}) => {
  const [tab, setTab] = useState("forMe");
  const [forMe, setForMe] = useState([]);
  const [asked, setAsked] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [mine, others] = await Promise.all([
        studentRequest("Recommendation/for-me"),
        studentRequest("Recommendation/requests-to-me"),
      ]);
      setForMe(mine.items ?? []);
      setAsked(others.items ?? []);
    } catch (error) {
      Alert.alert("Error", error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Opens the same tutor search as My Courses, with this tutor marked.
  const findTutor = async item => {
    try {
      const courses = await studentRequest("Student/my-courses");
      const course = (Array.isArray(courses) ? courses : []).find(
        c => c.course_id === item.course_id,
      );

      if (!course) {
        Alert.alert(
          "Course not open for search",
          `Add ${item.course_name} to your courses first. You cannot search while you already have a tutor for it.`,
        );
        return;
      }

      const params = {
        courseId: course.course_id,
        courseName: course.course_name,
        planType: course.selected_plan_type,
        planWeeks: course.selected_duration_weeks,
        planClassesPerWeek: course.selected_classes_per_week,
        recommendedTutorId: item.tutor_id,
        recommendedTutorName: item.tutor_name,
      };

      if (item.teaching_mode !== "Visiting") {
        navigation.navigate("StudentFindTutorNonVisting", params);
        return;
      }

      const userLat = parseFloat(await AsyncStorage.getItem("latitude"));
      const userLng = parseFloat(await AsyncStorage.getItem("longitude"));

      if (!Number.isFinite(userLat) || !Number.isFinite(userLng)) {
        Alert.alert("Location not found", "Please enable location access.");
        return;
      }

      navigation.navigate("StudentFindTutor", {...params, userLat, userLng});
    } catch (error) {
      Alert.alert("Error", error.message);
    }
  };

  const renderForMe = item => (
    <View key={item.id} style={styles.card}>
      {item.status === "Recommended" ? (
        <>
          <Text style={styles.heading}>
            {item.student_name} recommended you {item.tutor_name} for {item.course_name}
          </Text>
          {item.message ? <Text style={styles.note}>"{item.message}"</Text> : null}
          <Text style={styles.date}>{formatDate(item.date)}</Text>
          <View style={styles.actions}>
            <TouchableOpacity style={styles.primary} onPress={() => findTutor(item)}>
              <Text style={styles.primaryText}>Find this tutor</Text>
            </TouchableOpacity>
          </View>
        </>
      ) : (
        <>
          <Text style={styles.heading}>
            You asked {item.student_name} about {item.course_name}
          </Text>
          <Text style={styles.note}>
            {item.status === "Declined" ? "No recommendation." : "Waiting for an answer."}
          </Text>
          <Text style={styles.date}>{formatDate(item.date)}</Text>
        </>
      )}
    </View>
  );

  const list = tab === "forMe" ? forMe : asked;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back}>
          <Icon name="arrow-back" size={22} color={PRIMARY} />
        </TouchableOpacity>
        <Text style={styles.title}>Recommendations</Text>
      </View>

      <View style={styles.tabs}>
        {[
          ["forMe", "For me"],
          ["asked", `Requests to me (${asked.length})`],
        ].map(([key, label]) => (
          <TouchableOpacity
            key={key}
            style={[styles.tab, tab === key && styles.tabActive]}
            onPress={() => setTab(key)}>
            <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator color={PRIMARY} size="large" />
      ) : (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {list.length === 0 ? (
            <Text style={styles.empty}>
              {tab === "forMe"
                ? "No recommendations yet. Ask a student from the Find Tutor screen."
                : "Nobody is waiting for your recommendation."}
            </Text>
          ) : tab === "forMe" ? (
            forMe.map(renderForMe)
          ) : (
            asked.map(item => <AskedCard key={item.id} item={item} onDone={load} />)
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

export default StudentRecommendations;

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: "#F8FAFC"},
  header: {flexDirection: "row", alignItems: "center", padding: 14, backgroundColor: "#FFFFFF"},
  back: {paddingRight: 10},
  title: {fontSize: 17, fontWeight: "800", color: "#0F172A"},
  tabs: {flexDirection: "row", padding: 10},
  tab: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 9,
    marginHorizontal: 4,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: PRIMARY,
  },
  tabActive: {backgroundColor: PRIMARY},
  tabText: {color: PRIMARY, fontWeight: "700", fontSize: 13},
  tabTextActive: {color: "#FFFFFF"},
  content: {padding: 14},
  empty: {textAlign: "center", color: "#64748B", marginTop: 30},
  card: {backgroundColor: "#FFFFFF", borderRadius: 14, padding: 14, marginBottom: 12},
  heading: {fontSize: 14.5, fontWeight: "700", color: "#0F172A"},
  note: {marginTop: 6, color: "#475569"},
  date: {marginTop: 4, fontSize: 12, color: "#94A3B8"},
  radioRow: {flexDirection: "row", alignItems: "center", paddingVertical: 6},
  radioText: {marginLeft: 8, color: "#1E293B"},
  input: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 6,
    color: "#1E293B",
  },
  actions: {flexDirection: "row", justifyContent: "flex-end", marginTop: 10},
  primary: {backgroundColor: PRIMARY, borderRadius: 8, paddingHorizontal: 18, paddingVertical: 9},
  primaryText: {color: "#FFFFFF", fontWeight: "700"},
  secondary: {paddingHorizontal: 16, paddingVertical: 9},
  secondaryText: {color: "#64748B", fontWeight: "700"},
});

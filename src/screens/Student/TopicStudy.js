// Help with one topic of an enrolled course: the form, then the requests already sent.
import React, { useState } from "react";
import { Alert, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { api, niceDate, useLoad } from "../Attendance/api";
import { Badge, Button, Card, Dropdown, Empty, Input, Screen, Section, Sub, Tabs, Title } from "../Attendance/ui";
import { rupees } from "../../components/TopicStudyBooking";

const LEVELS = ["Beginner", "Medium", "Advanced"];
const SESSIONS = Array.from({ length: 8 }, (_, i) => ({ value: i + 1, label: `${i + 1} session(s), ${i + 1} hour(s)` }));

export default function TopicStudy({ navigation }) {
  const state = useLoad(async () => ({
    courses: await api("Student/topic-study/courses"),
    requests: await api("Student/topic-study"),
  }), []);
  const [courseId, setCourseId] = useState(null);
  const [topicId, setTopicId] = useState(null);
  const [level, setLevel] = useState("Beginner");
  const [sessions, setSessions] = useState(1);
  const [problem, setProblem] = useState("");
  const [ownName, setOwnName] = useState("");
  const [busy, setBusy] = useState(false);

  const courses = state.data?.courses || [];
  const course = courses.find(c => c.courseId === courseId);
  // Topic 0 is the student's own: they type its name.
  const own = topicId === 0 ? ownName.trim() : "";
  const topic = topicId === 0
    ? own && { topicId: 0, topicName: own }
    : course?.topics.find(t => t.topicId === topicId);

  // The ordinary tutor search, told which topic it is for.
  const search = async screen => {
    const params = {
      courseId: course.courseId,
      courseName: course.courseName,
      topic: {
        courseId: course.courseId,
        topicId: topic.topicId,
        topicName: topic.topicName,
        level,
        sessions,
        problem: problem.trim(),
      },
    };
    if (screen === "StudentFindTutor") {
      const lat = await AsyncStorage.getItem("latitude");
      const lng = await AsyncStorage.getItem("longitude");
      if (!lat || !lng) {
        Alert.alert("Location not found", "Please enable location access.");
        return;
      }
      params.userLat = parseFloat(lat);
      params.userLng = parseFloat(lng);
    }
    navigation.navigate(screen, params);
  };

  const answer = async (id, path, body) => {
    setBusy(true);
    try {
      const result = await api(`Student/topic-study/${id}/${path}`, "PUT", body);
      Alert.alert("Topic request", result.message);
    } catch (e) {
      Alert.alert("Not done", e.message);
    } finally {
      setBusy(false);
      state.reload();
    }
  };

  return (
    <Screen navigation={navigation} title="Topic Help" state={state}>
      <Section>Ask a tutor to teach one topic</Section>
      {courses.length === 0 ? <Empty>Enrol in a course first.</Empty> : (
        <Card>
          <Dropdown
            label="Course"
            placeholder="Choose an enrolled course"
            selected={courseId ? [courseId] : []}
            options={courses.map(c => ({ value: c.courseId, label: c.courseName }))}
            onChange={ids => { setCourseId(ids[0]); setTopicId(null); }}
          />
          {course ? (
            <Dropdown
              label="Topic"
              placeholder="Choose the topic"
              selected={topicId === null ? [] : [topicId]}
              options={[
                { value: 0, label: "My own topic (special)" },
                ...course.topics.map(t => ({ value: t.topicId, label: t.isSpecial ? `${t.topicName} (my topic)` : t.topicName })),
              ]}
              onChange={ids => setTopicId(ids[0])}
              searchable
            />
          ) : null}
          {course && topicId === 0 ? (
            <Input label="Name of your topic" value={ownName} onChangeText={setOwnName} maxLength={200} />
          ) : null}
          <Input label="Your learning problem (optional)" value={problem} onChangeText={setProblem} multiline maxLength={1000} />
          <Sub>Level</Sub>
          <Tabs options={LEVELS} value={level} onChange={setLevel} />
          <Dropdown
            label="Duration (each class is 1 hour)"
            selected={[sessions]}
            options={SESSIONS}
            onChange={ids => setSessions(ids[0])}
          />
          <Sub>Choose the tutor next, then a date and free hour for each session.</Sub>
          <Button title="Find Visiting Tutor" disabled={!topic} onPress={() => search("StudentFindTutor")} />
          <Button title="Find Non-Visiting Tutor" outline disabled={!topic} onPress={() => search("StudentFindTutorNonVisting")} />
        </Card>
      )}

      <Section>My topic requests</Section>
      {(state.data?.requests || []).length === 0 ? <Empty>No topic requests yet.</Empty> : null}
      {(state.data?.requests || []).map(r => (
        <Card key={r.topicRequestId}>
          <Title>{r.topicName}</Title>
          {r.isSpecial ? <Sub>Special topic</Sub> : null}
          <Badge status={r.status} />
          <Sub>{r.courseName} · {r.tutorName} · {r.teachingMode} · {r.level}</Sub>
          {r.status === "Suggested" ? <Sub>Your tutor suggests these times instead:</Sub> : null}
          {r.sessions.map((s, i) => (
            <View key={i}>
              <Sub>
                {niceDate(s.date)}, {s.time}{s.room ? ` · ${s.room}` : ""}
                {s.status === "Complete" ? " · held" : ""}
              </Sub>
              {s.problem ? <Sub>Not available now: {s.problem}</Sub> : null}
            </View>
          ))}
          <Sub>Estimated fee {rupees(r.estimatedFee)} ({r.sessionCount} × {rupees(r.hourlyFee)})</Sub>
          {r.reason ? <Sub>{r.status === "Suggested" ? "Tutor's note" : "Reason"}: {r.reason}</Sub> : null}
          {r.status === "Suggested" ? (
            <View>
              <Button title="Accept these times" busy={busy} onPress={() => answer(r.topicRequestId, "suggestion", { accept: true })} />
              <Button title="Decline" outline danger busy={busy} onPress={() => answer(r.topicRequestId, "suggestion", { accept: false })} />
            </View>
          ) : null}
          {r.status === "Pending" ? (
            <Button title="Cancel request" outline danger busy={busy} onPress={() => answer(r.topicRequestId, "cancel")} />
          ) : null}
        </Card>
      ))}
    </Screen>
  );
}

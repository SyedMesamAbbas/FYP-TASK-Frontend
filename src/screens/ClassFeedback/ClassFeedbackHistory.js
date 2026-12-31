// Feedback history with the changes per subject, for the tutor, the student or a parent.
import React from "react";
import { Card, Empty, Screen, Section, Sub, Title } from "../Attendance/ui";
import { api, useLoad } from "../Attendance/api";
import { FeedbackCard } from "./feedbackParts";
import PeriodGroups from "../utils/PeriodGroups";

// Understanding levels on a 5 point scale, for the weekly and monthly averages.
const SCORES = { Excellent: 5, Good: 4, Average: 3, "Needs Improvement": 2, Poor: 1 };

export const historyPath = (role, studentId) =>
  role === "tutor" ? `class-feedback/tutor/students/${studentId}`
    : role === "parent" ? `class-feedback/children/${studentId}`
      : "class-feedback/mine";

const Trend = ({ label, data }) =>
  data.levels.length ? (
    <Sub>
      {label}: {data.levels.join(" → ")}{data.change ? ` (${data.change} since last time)` : ""}
    </Sub>
  ) : null;

export default function ClassFeedbackHistory({ navigation, route }) {
  const role = route.params?.role || "student";
  const studentId = route.params?.studentId;
  const state = useLoad(() => api(historyPath(role, studentId)), [role, studentId]);

  return (
    <Screen navigation={navigation} title="Feedback History" state={state}>
      {({ items, subjects }) =>
        !items.length ? <Empty>No class feedback yet.</Empty> : (
          <>
            <Section>Progress by subject</Section>
            {subjects.map(s => (
              <Card key={s.courseId}>
                <Title>{s.courseTitle}</Title>
                <Sub>{s.count} feedback record{s.count === 1 ? "" : "s"}, oldest to newest (last 5)</Sub>
                <Trend label="Understanding" data={s.understanding} />
                <Trend label="Homework" data={s.homework} />
                <Trend label="Participation" data={s.participation} />
                {s.recurringWeakAreas.length ? (
                  <Sub>
                    Repeated weak areas: {s.recurringWeakAreas.map(w => `${w.topicName} (${w.times} times)`).join(", ")}
                  </Sub>
                ) : null}
              </Card>
            ))}
            <Section>All feedback</Section>
            <PeriodGroups items={items} averageLabel="average understanding"
              dateOf={item => item.classDate} ratingOf={item => SCORES[item.understanding]}
              render={item => (
                <FeedbackCard key={item.feedbackId} item={item}
                  onPress={() => navigation.navigate("ClassFeedbackDetail", { feedbackId: item.feedbackId })} />
              )} />
          </>
        )}
    </Screen>
  );
}

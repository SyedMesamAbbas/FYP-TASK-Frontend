// The latest class feedback, shown on the performance screen.
import React from "react";
import { ActivityIndicator, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { Button, Card, Empty, Section, Sub } from "../screens/Attendance/ui";
import { api, useLoad } from "../screens/Attendance/api";
import { historyPath } from "../screens/ClassFeedback/ClassFeedbackHistory";
import { FeedbackCard } from "../screens/ClassFeedback/feedbackParts";
import colors from "../screens/utils/colors";

export default function ClassFeedbackCard({ viewer, studentId, refreshKey }) {
  const navigation = useNavigation();
  const path = historyPath(viewer, studentId);
  const state = useLoad(() => api(path).then(data => ({ ...data, path })), [path, refreshKey]);
  // Never show the previous student's record while the next one loads.
  const data = state.data?.path === path ? state.data : null;

  return (
    <View>
      <Section>Class Feedback</Section>
      {state.error ? (
        <Card><Sub>{state.error}</Sub><Button title="Try again" outline onPress={state.reload} /></Card>
      ) : !data ? (
        <ActivityIndicator color={colors.primary} />
      ) : !data.items.length ? (
        <Card><Empty>No class feedback yet.</Empty></Card>
      ) : (
        <>
          <FeedbackCard item={data.items[0]}
            onPress={() => navigation.navigate("ClassFeedbackDetail", { feedbackId: data.items[0].feedbackId })} />
          <Button title={`View all (${data.items.length}) and progress`} outline
            onPress={() => navigation.navigate("ClassFeedbackHistory", { role: viewer, studentId })} />
        </>
      )}
    </View>
  );
}

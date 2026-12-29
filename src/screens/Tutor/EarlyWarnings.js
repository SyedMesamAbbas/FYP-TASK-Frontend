// Tutor: students who may need academic support, highest risk first. One card per subject.
import React, { useState } from "react";
import { ActivityIndicator, FlatList, SafeAreaView, StatusBar, Text, TouchableOpacity, View } from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import colors from "../utils/colors";
import { Button, Card, Empty, Section, Sub, Tabs, Title, styles } from "../Attendance/ui";
import { useLoad } from "../Attendance/api";
import { getEarlyWarnings } from "../../services/performanceApi";
import { percent, Points, RiskLabel, TrendLabel } from "../../components/PerformanceInsights";

const FILTERS = {
  Attention: r => r.risk === "High Risk" || r.risk === "Moderate Risk",
  High: r => r.risk === "High Risk",
  Moderate: r => r.risk === "Moderate Risk",
  All: () => true,
};

const WarningCard = ({ item, navigation }) => (
  <Card>
    <Title>{item.studentName}</Title>
    <Sub>{item.courseTitle}</Sub>
    <View style={styles.wrap}>
      <RiskLabel risk={item.risk} />
      <TrendLabel trend={item.trend} />
    </View>
    <Sub>
      {item.results
        ? `Last ${Math.min(3, item.results)} result${item.results === 1 ? "" : "s"}: ${percent(item.lastResultsAverage)} on average`
        : "Not enough assessment history available"}
    </Sub>
    <Sub>
      {item.attendancePercentage == null ? "Attendance data is not available"
        : `Attendance: ${percent(item.attendancePercentage)} (${item.attendanceRecords} classes)`}
    </Sub>
    {item.weakTopics.length ? <Sub>Weak topics: {item.weakTopics.map(t => t.topicName).join(", ")}</Sub> : null}
    {item.reasons.length ? <Section>Reasons</Section> : null}
    <Points icon="chevron-right" items={item.reasons} />
    {item.note ? <Sub>{item.note}</Sub> : null}
    {item.actions.length ? <Section>Recommended actions</Section> : null}
    <Points icon="lightbulb-outline" items={item.actions} />
    <Button title="Performance details"
      onPress={() => navigation.navigate("TutorStudentPerformance", { studentId: item.studentId })} />
    <Button title="Recommend topics or give advice" outline
      onPress={() => navigation.navigate("TutorStudyPlanDetail", { studentId: item.studentId, name: item.studentName })} />
  </Card>
);

export default function EarlyWarnings({ navigation }) {
  const [filter, setFilter] = useState("Attention");
  const { data, error, loading, reload } = useLoad(getEarlyWarnings, []);
  const items = data ? data.items.filter(FILTERS[filter]) : [];
  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.white} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back} accessibilityLabel="Back">
          <Icon name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>Early Warnings</Text>
        <View style={styles.back} />
      </View>
      <FlatList
        contentContainerStyle={styles.content}
        data={items}
        keyExtractor={item => `${item.studentId}-${item.courseId}`}
        renderItem={({ item }) => <WarningCard item={item} navigation={navigation} />}
        refreshing={loading && !!data}
        onRefresh={reload}
        ListHeaderComponent={(
          <>
            {error ? (
              <Card>
                <Text style={styles.error}>{error}</Text>
                <Button title="Retry" outline onPress={reload} />
              </Card>
            ) : null}
            {data ? (
              <>
                <Card>
                  <Title>{data.highRisk + data.moderateRisk} of {data.totalStudents} students need attention</Title>
                  <Sub>High risk: {data.highRisk} · Moderate risk: {data.moderateRisk}</Sub>
                  <Sub>Worked out by fixed rules from your own assessments and classes. Use it to offer support, not as a penalty.</Sub>
                </Card>
                <Tabs options={Object.keys(FILTERS)} value={filter} onChange={setFilter} />
              </>
            ) : null}
            {!data && loading ? <ActivityIndicator size="large" color={colors.primary} /> : null}
          </>
        )}
        ListEmptyComponent={data ? (
          <Empty>
            {!data.items.length ? "No enrolled students."
              : "No students at this level. Students with fewer than 3 results in a subject are listed under All."}
          </Empty>
        ) : null}
      />
    </SafeAreaView>
  );
}

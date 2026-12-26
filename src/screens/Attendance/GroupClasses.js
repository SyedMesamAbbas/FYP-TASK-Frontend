import React, { useState } from "react";
import { Alert, View } from "react-native";
import { api, useLoad, niceDate, niceTime, toDate } from "./api";
import { Screen, Card, Title, Sub, Empty, Badge, Button, Tabs, styles } from "./ui";

// A study group's scheduled classes, visible to every member.
export const GroupClasses = ({ navigation, route }) => {
  const { studyGroupId, groupName } = route.params;
  const [tab, setTab] = useState("Upcoming");
  const state = useLoad(() => api(`Attendance/student/groups/${studyGroupId}/classes`), [studyGroupId]);
  const [leaving, setLeaving] = useState(false);

  const leave = async () => {
    setLeaving(true);
    try {
      const result = await api(`Student/leave-study-group?studyGroupId=${studyGroupId}`, "POST");
      Alert.alert("Group left", result.message, [{ text: "OK", onPress: () => navigation.goBack() }]);
    } catch (e) {
      Alert.alert("Could not leave the group", e.message);
    } finally {
      setLeaving(false);
    }
  };

  const confirmLeave = () => Alert.alert("Leave this group?",
    "The group classes you attended will be charged now, and your coming classes of this group will be cancelled.", [
      { text: "Cancel", style: "cancel" },
      { text: "Leave group", style: "destructive", onPress: leave },
    ]);

  return (
    <Screen navigation={navigation} title={groupName || "Group Classes"} state={state}>
      {classes => {
        const today = toDate(new Date());
        const shown = tab === "Upcoming"
          ? classes.filter(c => c.classDate >= today && !c.attendanceStatus)
          : classes.filter(c => c.classDate < today || c.attendanceStatus).reverse();
        return (
          <>
            <Tabs options={["Upcoming", "Past"]} value={tab} onChange={setTab} />
            {shown.length === 0 ? <Empty>No {tab.toLowerCase()} classes.</Empty> : shown.map(c => (
              <Card key={c.requestId}>
                <View style={styles.row}>
                  <View style={styles.flex}><Title>{niceDate(c.classDate)}</Title></View>
                  {c.attendanceStatus ? <Badge status={c.attendanceStatus} /> : null}
                </View>
                <Sub>{niceTime(c.startTime)} – {niceTime(c.endTime)}</Sub>
              </Card>
            ))}
            <Button title="Leave group" outline danger busy={leaving} onPress={confirmLeave} />
          </>
        );
      }}
    </Screen>
  );
};

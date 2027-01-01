import React, { useState } from "react";
import { Alert, View } from "react-native";
import { api, useLoad, niceDate, niceTime, toDate } from "./api";
import RescheduleDialog from "../../components/RescheduleDialog";
import { appNow } from "../../services/appClock";
import { Screen, Card, Title, Sub, Empty, Badge, Button, Tabs, styles } from "./ui";

// Reschedule and preschedule for one coming group class, for members and the tutor.
export const MoveGroupClass = ({ side, item, onSent }) => {
  const [type, setType] = useState(null);
  return (
    <View style={styles.row}>
      <View style={styles.flex}><Button title="Reschedule" outline onPress={() => setType("Reschedule")} /></View>
      <View style={styles.flex}>
        <Button title="Preschedule" outline disabled={item.classDate <= toDate(appNow())}
          onPress={() => setType("Preschedule")} />
      </View>
      {type ? (
        <RescheduleDialog side={side} type={type} requestId={item.requestId}
          onClose={() => setType(null)} onSent={() => { setType(null); onSent?.(); }} />
      ) : null}
    </View>
  );
};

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
        const today = toDate(appNow());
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
                {c.roomName ? <Sub>LT Room: {c.roomName}</Sub> : null}
                {tab === "Upcoming" && c.status === "Accepted"
                  ? <MoveGroupClass side="Student" item={c} onSent={state.reload} /> : null}
              </Card>
            ))}
            <Button title="Leave group" outline danger busy={leaving} onPress={confirmLeave} />
          </>
        );
      }}
    </Screen>
  );
};

import React, { useState } from "react";
import { View } from "react-native";
import { api, useLoad, niceDate, niceTime, toDate } from "./api";
import { Screen, Card, Title, Sub, Empty, Badge, Tabs, styles } from "./ui";

// A study group's scheduled classes, visible to every member.
export const GroupClasses = ({ navigation, route }) => {
  const { studyGroupId, groupName } = route.params;
  const [tab, setTab] = useState("Upcoming");
  const state = useLoad(() => api(`Attendance/student/groups/${studyGroupId}/classes`), [studyGroupId]);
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
          </>
        );
      }}
    </Screen>
  );
};

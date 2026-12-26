import React from "react";
import { api, useLoad, niceDate } from "../Attendance/api";
import { Screen, Card, Title, Sub, Empty, Section } from "../Attendance/ui";

// Read-only list for students, tutors and parents. The API returns only their messages.
const AnnouncementsScreen = ({ navigation, route }) => {
  const isParent = route?.params?.role === "parent";
  const state = useLoad(() => api("Announcement"), []);
  return (
    <Screen navigation={navigation} title="Announcements" state={state}>
      {items => items.length === 0 ? <Empty>No announcements yet.</Empty> : items.map(a => (
        <Card key={a.announcementId}>
          <Title>{a.title}</Title>
          <Sub>{niceDate(a.createdDate)}{isParent && a.audience === "Student" ? " · For students" : ""}</Sub>
          <Section>{a.message}</Section>
        </Card>
      ))}
    </Screen>
  );
};

export default AnnouncementsScreen;

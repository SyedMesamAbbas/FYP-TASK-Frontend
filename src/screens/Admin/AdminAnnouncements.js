import React, { useState } from "react";
import { Alert, View } from "react-native";
import { api, useLoad, niceDate } from "../Attendance/api";
import {
  Screen, Card, Title, Sub, Section, Empty, Input, Button, Dropdown, styles,
} from "../Attendance/ui";

const AUDIENCES = [
  { value: "All", label: "Everyone" },
  { value: "Student", label: "Students" },
  { value: "Tutor", label: "Tutors" },
  { value: "Parent", label: "Parents" },
];
const audienceLabel = value => AUDIENCES.find(a => a.value === value)?.label || value;
const BLANK = { id: null, title: "", message: "", audience: "All" };

const AdminAnnouncements = ({ navigation }) => {
  const state = useLoad(() => api("Announcement"), []);
  const [form, setForm] = useState(BLANK);
  const [saving, setSaving] = useState(false);
  const change = values => setForm(current => ({ ...current, ...values }));

  const save = async () => {
    if (!form.title.trim() || !form.message.trim()) {
      return Alert.alert("Required", "Enter a title and a message.");
    }
    setSaving(true);
    try {
      const body = { title: form.title, message: form.message, audience: form.audience };
      await (form.id
        ? api(`Announcement/${form.id}`, "PUT", body)
        : api("Announcement", "POST", body));
      setForm(BLANK);
      state.reload();
    } catch (e) {
      Alert.alert("Not saved", e.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = item => Alert.alert("Delete announcement?", item.title, [
    { text: "Cancel", style: "cancel" },
    {
      text: "Delete",
      style: "destructive",
      onPress: async () => {
        try {
          await api(`Announcement/${item.announcementId}`, "DELETE");
          setForm(current => (current.id === item.announcementId ? BLANK : current));
          state.reload();
        } catch (e) {
          Alert.alert("Not deleted", e.message);
        }
      },
    },
  ]);

  return (
    <Screen navigation={navigation} title="Announcements" state={state}>
      {items => (
        <>
          <Card>
            <Title>{form.id ? "Edit announcement" : "New announcement"}</Title>
            <Input label="Title" value={form.title} maxLength={100} onChangeText={title => change({ title })} />
            <Input label="Message" value={form.message} maxLength={1000} multiline
              onChangeText={message => change({ message })} />
            <Dropdown label="Who should see it" options={AUDIENCES} selected={[form.audience]}
              onChange={([audience]) => change({ audience })} />
            <Button title={form.id ? "Save changes" : "Post"} onPress={save} busy={saving} />
            {form.id ? <Button title="Cancel" outline onPress={() => setForm(BLANK)} /> : null}
          </Card>
          <Section>Posted</Section>
          {items.length === 0 ? <Empty>No announcements yet.</Empty> : items.map(a => (
            <Card key={a.announcementId}>
              <Title>{a.title}</Title>
              <Sub>{niceDate(a.createdDate)} · {audienceLabel(a.audience)}</Sub>
              <Section>{a.message}</Section>
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Button title="Edit" outline onPress={() => setForm({
                    id: a.announcementId, title: a.title, message: a.message, audience: a.audience,
                  })} />
                </View>
                <View style={styles.flex}>
                  <Button title="Delete" outline danger onPress={() => remove(a)} />
                </View>
              </View>
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
};

export default AdminAnnouncements;

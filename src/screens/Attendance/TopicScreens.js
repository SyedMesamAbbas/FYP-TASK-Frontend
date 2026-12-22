import React, { useState } from "react";
import { View, Alert } from "react-native";
import { api, useLoad } from "./api";
import { Screen, Card, Title, Sub, Section, Empty, Badge, Button, Input, styles } from "./ui";

// Rows of topic inputs used inside the "Add Subject" form.
export const TopicListInput = ({ topics, onChange, disabled }) => (
  <View>
    <Section>Topics (Optional)</Section>
    {topics.map((name, index) => (
      <View key={index} style={styles.row}>
        <View style={styles.flex}>
          <Input
            placeholder={`Topic ${index + 1}`}
            value={name}
            editable={!disabled}
            maxLength={200}
            onChangeText={text => onChange(topics.map((t, i) => (i === index ? text : t)))}
          />
        </View>
        <Button title="✕" outline danger disabled={disabled}
          onPress={() => onChange(topics.filter((_, i) => i !== index))} />
      </View>
    ))}
    <Button title="+ Add Topic" outline disabled={disabled} onPress={() => onChange([...topics, ""])} />
  </View>
);

// Admin: add, edit and delete the topics of one subject.
export const AdminTopics = ({ navigation, route }) => {
  const { courseId } = route.params;
  const state = useLoad(() => api(`Topic/course/${courseId}`), [courseId]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [editing, setEditing] = useState(null); // topic being edited
  const [busy, setBusy] = useState(false);

  const run = async action => {
    setBusy(true);
    try {
      await action();
      await state.reload();
    } catch (e) {
      Alert.alert("Error", e.message);
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setEditing(null);
    setName("");
    setDescription("");
  };

  const save = () => run(async () => {
    const body = { topicName: name.trim(), description: description.trim() || null };
    if (editing) {
      await api(`Topic/${editing.topicId}`, "PUT", { ...body, topicOrder: editing.topicOrder, status: editing.status });
    } else {
      await api(`Topic/course/${courseId}`, "POST", { topics: [body] });
    }
    reset();
  });

  const remove = topic =>
    Alert.alert("Delete Topic", topic.inUse
      ? `"${topic.topicName}" has class records, so it will be deactivated and kept in history.`
      : `Delete "${topic.topicName}"?`, [
      { text: "Cancel", style: "cancel" },
      { text: topic.inUse ? "Deactivate" : "Delete", style: "destructive",
        onPress: () => run(() => api(`Topic/${topic.topicId}`, "DELETE")) },
    ]);

  const reactivate = topic => run(() => api(`Topic/${topic.topicId}`, "PUT", { ...topic, status: "Active" }));

  return (
    <Screen navigation={navigation} title="Topics" state={state}>
      {data => (
        <>
          <Card>
            <Title>{data.courseTitle}</Title>
            <Section>{editing ? "Edit Topic" : "New Topic"}</Section>
            <Input placeholder="Topic name" value={name} onChangeText={setName} maxLength={200} />
            <Input placeholder="Description (optional)" value={description} onChangeText={setDescription} maxLength={500} />
            <Button title={editing ? "Save Changes" : "Add Topic"} onPress={save} busy={busy} disabled={!name.trim()} />
            {editing ? <Button title="Cancel Edit" outline onPress={reset} /> : null}
          </Card>
          {data.topics.length === 0 ? <Empty>No topics yet.</Empty> : data.topics.map(topic => (
            <Card key={topic.topicId}>
              <Title>{topic.topicName}</Title>
              {topic.description ? <Sub>{topic.description}</Sub> : null}
              {topic.status !== "Active" ? <Badge status="Cancelled" label="Inactive" /> : null}
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Button title="Edit" outline disabled={busy} onPress={() => {
                    setEditing(topic);
                    setName(topic.topicName);
                    setDescription(topic.description || "");
                  }} />
                </View>
                <View style={styles.flex}>
                  {topic.status === "Active"
                    ? <Button title="Delete" outline danger disabled={busy} onPress={() => remove(topic)} />
                    : <Button title="Reactivate" outline disabled={busy} onPress={() => reactivate(topic)} />}
                </View>
              </View>
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
};

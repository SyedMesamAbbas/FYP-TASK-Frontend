import React, { useState } from "react";
import { Alert, View } from "react-native";
import { api, useLoad } from "../Attendance/api";
import {
  Screen, Card, Title, Sub, Section, Empty, Button, Input, Dropdown, styles,
} from "../Attendance/ui";
import { confirm, pickFiles, runAction } from "../Assessment/academicApi";
import { fileSize, uploadMaterial } from "../../services/newFeaturesApi";
import { localDateTime } from "../utils/complaintFormat";

const UploadForm = ({ options, onDone, onCancel }) => {
  const [courseId, setCourseId] = useState(null);
  const [topicId, setTopicId] = useState(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const topics = options.topics.filter(t => t.courseId === courseId);

  const choose = async () => {
    const [picked] = await pickFiles(false);
    if (picked) setFile(picked);
  };
  const upload = async () => {
    setBusy(true);
    try {
      const result = await uploadMaterial({
        courseId, topicId, title: title.trim(), description: description.trim(), file,
      });
      Alert.alert("Shared", result.message);
      onDone();
    } catch (e) {
      Alert.alert("Not shared", e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <Title>Share a file</Title>
      <Dropdown label="Course" placeholder="Select a course" selected={[courseId]}
        options={options.courses.map(c => ({ value: c.courseId, label: c.courseTitle }))}
        onChange={([value]) => { setCourseId(value); setTopicId(null); }} />
      <Dropdown label="Topic (optional)" selected={[topicId]}
        options={[
          { value: null, label: "Whole course" },
          ...topics.map(t => ({ value: t.topicId, label: t.topicName })),
        ]}
        onChange={([value]) => setTopicId(value)} />
      <Input label="Title" value={title} onChangeText={setTitle} maxLength={150} />
      <Input label="Description (optional)" value={description} onChangeText={setDescription}
        multiline maxLength={500} />
      <Button title={file ? file.name : "Choose a PDF, JPG or PNG (up to 10 MB)"} outline
        disabled={busy} onPress={choose} />
      <Button title="Share with my students" busy={busy}
        disabled={!courseId || !title.trim() || !file} onPress={upload} />
      <Button title="Cancel" outline disabled={busy} onPress={onCancel} />
    </Card>
  );
};

export default function TutorMaterials({ navigation }) {
  const [adding, setAdding] = useState(false);
  const state = useLoad(async () => {
    const [options, materials] = await Promise.all([
      api("StudyMaterial/options"), api("StudyMaterial/tutor"),
    ]);
    return { options, materials };
  }, []);

  const remove = item =>
    confirm("Delete this file?", `Your students can no longer open "${item.title}".`, async () => {
      const path = `StudyMaterial/${item.materialId}`;
      if (await runAction(() => api(path, "DELETE"))) state.reload();
    });

  return (
    <Screen navigation={navigation} title="Study Material" state={state}>
      {({ options, materials }) => (
        <>
          {adding ? (
            <UploadForm options={options} onCancel={() => setAdding(false)}
              onDone={() => { setAdding(false); state.reload(); }} />
          ) : options.courses.length === 0 ? (
            <Empty>You can share files after the Admin verifies one of your courses.</Empty>
          ) : (
            <Button title="Share a file" onPress={() => setAdding(true)} />
          )}
          <Section>Shared files ({materials.length})</Section>
          {materials.length === 0 ? <Empty>Nothing shared yet.</Empty> : materials.map(m => (
            <Card key={m.materialId}>
              <Title>{m.title}</Title>
              <Sub>{m.courseTitle} · {m.topicName || "Whole course"}</Sub>
              {m.description ? <Sub>{m.description}</Sub> : null}
              <Sub>{m.fileName} · {fileSize(m.sizeBytes)} · {localDateTime(m.uploadedAt)}</Sub>
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Button title="View" outline
                    onPress={() => navigation.navigate("FilePreview", {
                      path: `StudyMaterial/${m.materialId}/file`, name: m.fileName,
                    })} />
                </View>
                <View style={styles.flex}>
                  <Button title="Delete" outline danger onPress={() => remove(m)} />
                </View>
              </View>
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}

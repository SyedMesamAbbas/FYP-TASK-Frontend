import React, { useState } from "react";
import { View } from "react-native";
import { api, useLoad } from "../Attendance/api";
import { Screen, Card, Title, Sub, Empty, Button, Dropdown, styles } from "../Attendance/ui";
import { download } from "../Assessment/academicApi";
import { fileSize } from "../../services/newFeaturesApi";
import { localDateTime } from "../utils/complaintFormat";

export default function StudentMaterials({ navigation }) {
  const [courseId, setCourseId] = useState(null);
  const state = useLoad(() => api("StudyMaterial/student"), []);

  return (
    <Screen navigation={navigation} title="Study Material" state={state}>
      {materials => {
        const titles = new Map(materials.map(m => [m.courseId, m.courseTitle]));
        const shown = materials.filter(m => !courseId || m.courseId === courseId);
        if (materials.length === 0) return <Empty>Your tutors have not shared any files yet.</Empty>;
        return (
          <>
            <Dropdown label="Course" selected={[courseId]}
              options={[
                { value: null, label: "All courses" },
                ...[...titles].map(([value, label]) => ({ value, label })),
              ]}
              onChange={([value]) => setCourseId(value)} />
            {shown.map(m => {
              const path = `StudyMaterial/${m.materialId}/file`;
              return (
                <Card key={m.materialId}>
                  <Title>{m.title}</Title>
                  <Sub>{m.courseTitle} · {m.topicName || "Whole course"}</Sub>
                  <Sub>Tutor: {m.tutorName}</Sub>
                  {m.description ? <Sub>{m.description}</Sub> : null}
                  <Sub>{m.fileName} · {fileSize(m.sizeBytes)} · {localDateTime(m.uploadedAt)}</Sub>
                  <View style={styles.row}>
                    <View style={styles.flex}>
                      <Button title="View" outline
                        onPress={() =>
                          navigation.navigate("FilePreview", { path, name: m.fileName })
                        } />
                    </View>
                    <View style={styles.flex}>
                      <Button title="Download" onPress={() => download(path, m.fileName)} />
                    </View>
                  </View>
                </Card>
              );
            })}
          </>
        );
      }}
    </Screen>
  );
}

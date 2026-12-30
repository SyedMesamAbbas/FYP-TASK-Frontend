// Optional extra skills, certificates and diplomas of a tutor's subject.
import React, {useEffect, useState} from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import ReactNativeBlobUtil from "react-native-blob-util";
import Icon from "react-native-vector-icons/MaterialIcons";
import colors from "../screens/utils/colors";
import {BASE_URL} from "../config/api";
import {openFile} from "../services/fileLinks";
import {localPath, pickFiles} from "../screens/Assessment/academicApi";

const PRIMARY = colors?.primary || "#1E8E7E";
const MAX_SKILLS = 10;

let lastKey = 0;
const newSkill = () => ({key: `skill-${++lastKey}`, name: ""});

const fromSaved = skill => ({
  key: `saved-${skill.skill_id}`,
  skillId: skill.skill_id,
  name: skill.skill_name,
  certificateDone: skill.certificate_done,
  certificateSaved: skill.certificate_file_name,
  diplomaDone: skill.diploma_done,
  diplomaSaved: skill.diploma_file_name,
});

// The first problem with the entered skills, or null.
export const checkExtraSkills = skills => {
  const names = new Set();

  for (const skill of skills) {
    const name = skill.name.trim();

    if (!name) {
      return "Enter a name for every extra skill, or remove the empty one.";
    }
    if (names.has(name.toLowerCase())) {
      return `The extra skill "${name}" is added more than once.`;
    }
    names.add(name.toLowerCase());

    if (skill.certificateDone && !skill.certificateFile && !skill.certificateSaved) {
      return `Upload the certificate for ${name}.`;
    }
    if (skill.diplomaDone && !skill.diplomaFile && !skill.diplomaSaved) {
      return `Upload the diploma transcript for ${name}.`;
    }
  }

  return null;
};

// Multipart form parts, e.g. prefix "Courses[0].ExtraSkills" or "Skills".
export const extraSkillParts = (skills, prefix) =>
  skills.flatMap((skill, index) => {
    const at = `${prefix}[${index}]`;
    const file = (name, picked) => ({
      name: `${at}.${name}`,
      filename: picked.name,
      type: picked.type,
      data: ReactNativeBlobUtil.wrap(localPath(picked.uri)),
    });

    return [
      skill.skillId && {name: `${at}.SkillId`, data: String(skill.skillId)},
      {name: `${at}.SkillName`, data: skill.name.trim()},
      {name: `${at}.CertificateDone`, data: skill.certificateDone ? "true" : "false"},
      skill.certificateDone && skill.certificateFile && file("CertificateFile", skill.certificateFile),
      {name: `${at}.DiplomaDone`, data: skill.diplomaDone ? "true" : "false"},
      skill.diplomaDone && skill.diplomaFile && file("DiplomaFile", skill.diplomaFile),
    ].filter(Boolean);
  });

// A checkbox; when ticked, the upload box for its document shows below it.
const DocumentField = ({label, uploadLabel, done, file, saved, onToggle, onPick, disabled}) => {
  const [picking, setPicking] = useState(false);

  const choose = async () => {
    setPicking(true);
    const [picked] = await pickFiles(false);
    setPicking(false);
    if (picked) {
      onPick(picked);
    }
  };

  return (
    <View>
      <TouchableOpacity
        style={styles.checkRow}
        onPress={onToggle}
        disabled={disabled}
        accessibilityRole="checkbox"
        accessibilityLabel={label}
        accessibilityState={{checked: !!done, disabled: !!disabled}}>
        <Icon
          name={done ? "check-box" : "check-box-outline-blank"}
          size={22}
          color={done ? PRIMARY : "#94A3B8"}
        />
        <Text style={styles.checkText}>{label}</Text>
      </TouchableOpacity>

      {done ? (
        <TouchableOpacity
          style={[styles.upload, (file || saved) && styles.uploadDone]}
          onPress={choose}
          disabled={disabled || picking}
          accessibilityRole="button"
          accessibilityLabel={uploadLabel}>
          <Icon
            name={file || saved ? "check-circle" : "upload-file"}
            size={20}
            color={file || saved ? PRIMARY : "#64748B"}
          />
          <View style={styles.flex}>
            <Text style={styles.uploadText} numberOfLines={2}>
              {picking ? "Opening file picker..." : file?.name || saved || uploadLabel}
            </Text>
            <Text style={styles.hint}>
              {file || saved ? "Tap to replace" : "PDF, JPG, JPEG or PNG, up to 10 MB"}
            </Text>
          </View>
        </TouchableOpacity>
      ) : saved ? (
        <Text style={styles.warning}>{saved} will be deleted when you save.</Text>
      ) : null}
    </View>
  );
};

const SkillEntries = ({skills, onChange, disabled}) => {
  const update = (key, change) =>
    onChange(skills.map(s => (s.key === key ? {...s, ...change} : s)));

  return (
    <View>
      {skills.map((skill, index) => (
        <View key={skill.key} style={styles.entry}>
          <View style={styles.row}>
            <Text style={styles.entryTitle}>Skill {index + 1}</Text>
            <TouchableOpacity
              onPress={() => onChange(skills.filter(s => s.key !== skill.key))}
              disabled={disabled}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Remove skill ${index + 1}`}>
              <Icon name="delete-outline" size={22} color="#DC2626" />
            </TouchableOpacity>
          </View>

          <TextInput
            style={styles.input}
            placeholder="e.g. Web Development"
            placeholderTextColor="#94A3B8"
            value={skill.name}
            maxLength={150}
            editable={!disabled}
            onChangeText={name => update(skill.key, {name})}
          />

          <DocumentField
            label="Certificate Done"
            uploadLabel="Upload certificate"
            done={skill.certificateDone}
            file={skill.certificateFile}
            saved={skill.certificateSaved}
            disabled={disabled}
            onToggle={() => update(skill.key, {certificateDone: !skill.certificateDone})}
            onPick={certificateFile => update(skill.key, {certificateFile})}
          />
          <DocumentField
            label="Diploma Done"
            uploadLabel="Upload Diploma Transcript"
            done={skill.diplomaDone}
            file={skill.diplomaFile}
            saved={skill.diplomaSaved}
            disabled={disabled}
            onToggle={() => update(skill.key, {diplomaDone: !skill.diplomaDone})}
            onPick={diplomaFile => update(skill.key, {diplomaFile})}
          />
        </View>
      ))}

      {skills.length < MAX_SKILLS ? (
        <TouchableOpacity
          style={styles.add}
          onPress={() => onChange([...skills, newSkill()])}
          disabled={disabled}
          accessibilityRole="button">
          <Icon name="add" size={20} color={PRIMARY} />
          <Text style={styles.addText}>{skills.length ? "Add another skill" : "Add a skill"}</Text>
        </TouchableOpacity>
      ) : (
        <Text style={styles.hint}>You can add at most {MAX_SKILLS} extra skills.</Text>
      )}
    </View>
  );
};

// The optional section of the Add Subject form.
export const ExtraSkillsFields = ({skills, onChange, disabled}) => {
  const [open, setOpen] = useState(false);

  const toggle = () => {
    if (!open && skills.length === 0) {
      onChange([newSkill()]);
    }
    // An entry that was opened but never filled in must not block saving.
    if (open) {
      onChange(skills.filter(s => s.name.trim() || s.certificateDone || s.diplomaDone));
    }
    setOpen(!open);
  };

  return (
    <View style={styles.section}>
      <TouchableOpacity
        style={styles.row}
        onPress={toggle}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityState={{expanded: open}}>
        <Icon name="workspace-premium" size={20} color={PRIMARY} />
        <Text style={styles.sectionTitle}>
          Extra Skill / Certificate / Diploma
          {!open && skills.length ? ` (${skills.length})` : ""}
        </Text>
        <Icon name={open ? "expand-less" : "expand-more"} size={22} color="#64748B" />
      </TouchableOpacity>
      <Text style={styles.hint}>Optional</Text>
      {open ? <SkillEntries skills={skills} onChange={onChange} disabled={disabled} /> : null}
    </View>
  );
};

// Changes the extra skills of a subject already added. `course` = null hides it.
export const EditExtraSkillsModal = ({course, skills: savedSkills, onClose, onSaved}) => {
  const [skills, setSkills] = useState([]);
  const [saving, setSaving] = useState(false);
  const courseId = course?.course_id;

  useEffect(() => {
    if (courseId) {
      setSkills(savedSkills.length ? savedSkills.map(fromSaved) : [newSkill()]);
    }
    // Reload only when another subject is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);

  const save = async () => {
    const error = checkExtraSkills(skills);

    if (error) {
      Alert.alert("Check Extra Skills", error);
      return;
    }

    try {
      setSaving(true);

      const token = await AsyncStorage.getItem("token");
      const response = await ReactNativeBlobUtil.fetch(
        "PUT",
        `${BASE_URL}/Tutor/extra-skills/${courseId}`,
        {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "Content-Type": "multipart/form-data",
        },
        [{name: "SkillCount", data: String(skills.length)}, ...extraSkillParts(skills, "Skills")],
      );
      const status = response.info().status;
      let data = {};
      try {
        data = JSON.parse(response.data);
      } catch (e) {
        // Some error responses have no JSON body.
      }

      if (status < 200 || status >= 300) {
        Alert.alert("Error", data.message || "Unable to save extra skills.");
        return;
      }

      onSaved();
      Alert.alert("Saved", data.message || "Extra skills saved.");
    } catch (e) {
      Alert.alert("Error", "Unable to connect to the server.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={!!course}
      transparent
      animationType="fade"
      onRequestClose={() => !saving && onClose()}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>Extra Skill / Certificate / Diploma</Text>
          <Text style={styles.subtitle}>{course?.course_name}</Text>

          <ScrollView keyboardShouldPersistTaps="handled">
            <SkillEntries skills={skills} onChange={setSkills} disabled={saving} />
          </ScrollView>

          <View style={styles.buttons}>
            <TouchableOpacity style={styles.cancel} onPress={onClose} disabled={saving}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.save} onPress={save} disabled={saving}>
              <Text style={styles.saveText}>{saving ? "Saving..." : "Save"}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const DocumentStatus = ({label, viewLabel, done, name, path}) => {
  const [opening, setOpening] = useState(false);

  const open = async () => {
    try {
      setOpening(true);
      await openFile(path);
    } catch (e) {
      Alert.alert("File", e.response?.data?.message || "Unable to open this file. Please try again.");
    } finally {
      setOpening(false);
    }
  };

  return (
    <View>
      <View style={styles.statusRow}>
        <Icon name={done ? "check-circle" : "cancel"} size={16} color={done ? "#16A34A" : "#94A3B8"} />
        <Text style={styles.statusText}>
          {label}: {done ? "Yes" : "No"}
        </Text>
      </View>
      {done && path ? (
        <TouchableOpacity
          style={styles.view}
          onPress={open}
          disabled={opening}
          accessibilityRole="button"
          accessibilityLabel={viewLabel}>
          {opening ? (
            <ActivityIndicator size="small" color={PRIMARY} />
          ) : (
            <Icon name="visibility" size={16} color={PRIMARY} />
          )}
          <View style={styles.flex}>
            <Text style={styles.viewText}>{viewLabel}</Text>
            <Text style={styles.hint} numberOfLines={1}>{name}</Text>
          </View>
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

// "Extra Skill" on a tutor card, with its dialog. Nothing shows when the tutor has none.
export const ExtraSkillsLink = ({skills, tutorName}) => {
  const [open, setOpen] = useState(false);

  if (!skills?.length) {
    return null;
  }

  const subjects = [...new Set(skills.map(s => s.course_id))].map(id =>
    skills.filter(s => s.course_id === id),
  );
  const close = () => setOpen(false);

  return (
    <>
      <TouchableOpacity
        style={styles.link}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Extra skills of ${tutorName || "this tutor"}`}>
        <Text style={styles.linkText}>Extra Skill</Text>
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.overlay}>
          <View style={styles.card}>
            <Text style={styles.title}>Extra Skills</Text>
            <Text style={styles.subtitle}>Added by {tutorName || "the tutor"}</Text>

            <ScrollView>
              {subjects.map(group => (
                <View key={group[0].course_id}>
                  <Text style={styles.subject}>{group[0].course_name}</Text>
                  {group.map(skill => (
                    <View key={skill.skill_id} style={styles.entry}>
                      <Text style={styles.entryTitle}>{skill.skill_name}</Text>
                      <DocumentStatus
                        label="Certificate Done"
                        viewLabel="View certificate"
                        done={skill.certificate_done}
                        name={skill.certificate_file_name}
                        path={skill.certificate_file_path}
                      />
                      <DocumentStatus
                        label="Diploma Done"
                        viewLabel="View Diploma Transcript"
                        done={skill.diploma_done}
                        name={skill.diploma_file_name}
                        path={skill.diploma_file_path}
                      />
                    </View>
                  ))}
                </View>
              ))}
            </ScrollView>

            <View style={styles.buttons}>
              <TouchableOpacity style={styles.save} onPress={close}>
                <Text style={styles.saveText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  flex: {flex: 1},
  row: {flexDirection: "row", alignItems: "center"},
  section: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
  sectionTitle: {flex: 1, marginLeft: 8, fontSize: 14, fontWeight: "700", color: "#1E293B"},
  entry: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
    backgroundColor: "#F8FAFC",
  },
  entryTitle: {flex: 1, fontSize: 14, fontWeight: "700", color: "#1E293B"},
  input: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginVertical: 6,
    color: "#1E293B",
    backgroundColor: "#FFFFFF",
  },
  checkRow: {flexDirection: "row", alignItems: "center", paddingVertical: 5},
  checkText: {marginLeft: 8, fontSize: 14, color: "#1E293B"},
  upload: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "#CBD5E1",
    borderRadius: 8,
    padding: 10,
    marginBottom: 6,
    backgroundColor: "#FFFFFF",
  },
  uploadDone: {borderColor: PRIMARY},
  uploadText: {fontSize: 13, color: "#1E293B"},
  hint: {fontSize: 11, color: "#64748B"},
  warning: {fontSize: 12, color: "#B45309", marginBottom: 6},
  add: {flexDirection: "row", alignItems: "center", paddingVertical: 10},
  addText: {marginLeft: 6, color: PRIMARY, fontWeight: "700"},
  overlay: {flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 20},
  card: {backgroundColor: "#FFFFFF", borderRadius: 14, padding: 18, maxHeight: "85%"},
  title: {fontSize: 17, fontWeight: "700", color: "#1E293B"},
  subtitle: {fontSize: 13, color: "#64748B", marginBottom: 6},
  subject: {marginTop: 10, fontSize: 14, fontWeight: "700", color: PRIMARY},
  buttons: {flexDirection: "row", justifyContent: "flex-end", marginTop: 12},
  cancel: {paddingHorizontal: 16, paddingVertical: 10},
  cancelText: {color: "#64748B", fontWeight: "600"},
  save: {backgroundColor: PRIMARY, borderRadius: 8, paddingHorizontal: 20, paddingVertical: 10},
  saveText: {color: "#FFFFFF", fontWeight: "700"},
  statusRow: {flexDirection: "row", alignItems: "center", marginTop: 6},
  statusText: {marginLeft: 6, fontSize: 13, color: "#334155"},
  view: {flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6, paddingLeft: 22},
  viewText: {fontSize: 13, fontWeight: "700", color: PRIMARY},
  link: {paddingHorizontal: 4},
  linkText: {color: PRIMARY, fontWeight: "700", fontSize: 13, textDecorationLine: "underline"},
});

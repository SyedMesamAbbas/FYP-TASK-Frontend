import React, { useState } from "react";
import { Alert } from "react-native";
import { api } from "../Attendance/api";
import { Screen, Sub, Input, Button } from "../Attendance/ui";

// Any signed-in user can change their own password here.
const ChangePasswordScreen = ({ navigation }) => {
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!oldPassword.trim() || !newPassword.trim()) {
      return Alert.alert("Required", "Enter your current password and a new one.");
    }
    if (newPassword !== confirm) {
      return Alert.alert("Not the same", "The new password and its confirmation do not match.");
    }
    setSaving(true);
    try {
      const result = await api("Auth/change-password", "POST", { oldPassword, newPassword });
      Alert.alert("Password changed", result.message, [{ text: "OK", onPress: () => navigation.goBack() }]);
    } catch (e) {
      Alert.alert("Password not changed", e.message);
    } finally {
      setSaving(false);
    }
  };

  const secret = { secureTextEntry: true, autoCapitalize: "none", autoCorrect: false, maxLength: 100 };

  return (
    <Screen navigation={navigation} title="Change Password">
      <Input label="Current password" value={oldPassword} onChangeText={setOldPassword} {...secret} />
      <Input label="New password" value={newPassword} onChangeText={setNewPassword} {...secret} />
      <Input label="Confirm new password" value={confirm} onChangeText={setConfirm} {...secret} />
      <Sub>At least 8 characters, with a capital letter, a small letter, a number and a special character.</Sub>
      <Button title="Change password" onPress={save} busy={saving} />
    </Screen>
  );
};

export default ChangePasswordScreen;

import React, { useCallback, useState } from "react";
import { ActivityIndicator, Alert, Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import Icon from "react-native-vector-icons/MaterialIcons";
import colors from "../screens/utils/colors";
import { api } from "../screens/Attendance/api";
import { pickPhoto, uploadPhoto } from "../services/profilePhoto";
import Avatar from "./Avatar";

// Optional photo on the signup screens. It is uploaded after the account is created.
export const SignupPhoto = ({ value, onChange }) => (
  <View style={styles.box}>
    <TouchableOpacity
      onPress={async () => {
        const asset = await pickPhoto();
        if (asset) onChange(asset);
      }}
      accessibilityRole="button"
      accessibilityLabel="Add profile photo">
      {value ? (
        <Image source={{ uri: value.uri }} style={styles.preview} />
      ) : (
        <View style={[styles.preview, styles.empty]}>
          <Icon name="add-a-photo" size={28} color={colors.muted} />
        </View>
      )}
    </TouchableOpacity>
    <Text style={styles.note}>Profile photo (optional)</Text>
    {value ? (
      <Text style={styles.link} onPress={() => onChange(null)}>Remove</Text>
    ) : null}
  </View>
);

// The signed-in student's or tutor's own photo, with a button to change it.
export const MyPhoto = () => {
  const [me, setMe] = useState(null);
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      api("ProfileImage/me").then((data) => active && setMe(data)).catch(() => {});
      return () => {
        active = false;
      };
    }, []),
  );

  const change = async () => {
    const asset = await pickPhoto();
    if (!asset) return;
    try {
      setBusy(true);
      const url = await uploadPhoto(asset);
      setMe((old) => ({ ...old, url }));
    } catch (e) {
      Alert.alert("Photo not saved", e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.box}>
      <Avatar url={me?.url} name={me?.name} size={88} />
      {busy ? (
        <ActivityIndicator color={colors.primary} style={styles.note} />
      ) : (
        <Text style={styles.link} onPress={change} accessibilityRole="button">
          {me?.url ? "Change photo" : "Add photo"}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  box: { alignItems: "center", marginVertical: 10 },
  preview: { width: 88, height: 88, borderRadius: 44 },
  empty: {
    alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.white,
  },
  note: { color: colors.muted, fontSize: 12, marginTop: 6 },
  link: { color: colors.primary, fontWeight: "700", marginTop: 6 },
});

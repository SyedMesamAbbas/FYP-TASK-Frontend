import React, { useEffect, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import colors from "../screens/utils/colors";
import { photoUri } from "../services/profilePhoto";

const initials = (name) =>
  String(name || "?").trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";

// The profile photo, or the person's initials when there is none.
const Avatar = ({ url, name, size = 48, style }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  const round = { width: size, height: size, borderRadius: size / 2 };
  return url && !failed ? (
    <Image source={{ uri: photoUri(url) }} style={[round, style]} onError={() => setFailed(true)} />
  ) : (
    <View style={[styles.circle, round, style]}>
      <Text style={[styles.text, { fontSize: size * 0.36 }]}>{initials(name)}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  circle: { backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  text: { color: "#fff", fontWeight: "700" },
});

export default Avatar;

import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Switch,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import {
  isExtendedRadiusEnabled,
  maximumExtendedRadiusOf,
  updateOutsideRadiusSetting,
} from "../services/extendedRadiusApi";
import { showToast } from "../screens/utils/toast";
import colors from "../screens/utils/colors";

/**
 * "Extended Teaching Radius" setting — drop-in card for TutorProfile.js.
 *
 * Port of the Flutter section in TutorMyProfile.dart:
 *   Switch "I Also Teach Outside My Radius" + Maximum Extended Radius (KM)
 *   -> PUT /Tutor/outside-radius-setting { acceptOutsideRadius, maximumExtendedRadius }
 *
 * Usage inside TutorProfile (see INTEGRATION.md for the exact patch):
 *   <ExtendedRadiusSetting profile={profile} onSaved={(data) => setProfile((p) => ({ ...p, ...data }))} />
 *
 * Props:
 *   profile       - tutor profile object from GET /Tutor/my-profile
 *   onSaved       - optional callback(data) after a successful save
 *   normalRadius  - optional override; defaults to profile.radius
 *
 * Rules (also enforced by the backend): Visiting tutors only; extended
 * must be > normal radius and <= 500 KM; double fee applies between them.
 */
import { useLimits } from "../services/limits";

const ExtendedRadiusSetting = ({ profile, onSaved, normalRadius }) => {
  const mode = String(profile?.teaching_mode ?? profile?.TeachingMode ?? "");
  const isVisiting = mode.toLowerCase() === "visiting";
  const storedRadius =
    normalRadius ??
    (profile?.radius !== null && profile?.radius !== undefined
      ? Number(profile.radius)
      : null);

  const serverEnabled = isExtendedRadiusEnabled(profile);
  const serverMax = maximumExtendedRadiusOf(profile);
  const { maxRadiusKm, extendedFeeMultiplier } = useLimits();
  const feeWords = extendedFeeMultiplier === 2 ? "DOUBLE" : `${extendedFeeMultiplier} times`;

  const [enabled, setEnabled] = useState(serverEnabled);
  const [maxText, setMaxText] = useState(
    serverMax !== null ? String(serverMax) : ""
  );
  const [saving, setSaving] = useState(false);

  // Refresh local state when the server profile changes (initial load /save).
  useEffect(() => {
    setEnabled(serverEnabled);
    setMaxText(serverMax !== null ? String(serverMax) : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverEnabled, serverMax]);

  const handleSave = async () => {
    let extendedValue = null;

    if (enabled) {
      if (!storedRadius || !(storedRadius > 0)) {
        Alert.alert(
          "Normal radius required",
          "Save your normal Service Radius in the profile above first, then enable extended-radius teaching."
        );
        return;
      }
      extendedValue = Number(maxText);
      if (!maxText.trim() || !Number.isFinite(extendedValue)) {
        Alert.alert(
          "Validation Error",
          "Enter the Maximum Extended Radius (KM)."
        );
        return;
      }
      if (extendedValue <= storedRadius) {
        Alert.alert(
          "Validation Error",
          `Maximum Extended Radius must be greater than your normal radius (${storedRadius} KM).`
        );
        return;
      }
      if (extendedValue > maxRadiusKm) {
        Alert.alert(
          "Validation Error",
          `Maximum Extended Radius cannot exceed ${maxRadiusKm} KM.`
        );
        return;
      }
    }

    try {
      setSaving(true);
      const data = await updateOutsideRadiusSetting(enabled, extendedValue);
      showToast(data?.message || "Extended radius setting saved.");
      if (onSaved) onSaved(data);
    } catch (e) {
      Alert.alert("Error", e?.message || "Unable to save the setting.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Icon name="place" size={20} color={colors.primary} />
        <Text style={styles.title}>Extended Teaching Radius</Text>
      </View>

      {!isVisiting && mode ? (
        <Text style={styles.hint}>
          Extended-radius teaching is available for Visiting tutors only.
        </Text>
      ) : (
        <>
          <Text style={styles.hint}>
            {enabled
              ? `Up to ${maxText || (serverMax ?? "-")} km — ${feeWords} fee applies outside your normal radius.`
              : "Normal fee applies — students must be inside your normal radius."}
          </Text>

          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>
              I Also Teach Outside My Radius
            </Text>
            <Switch
              value={enabled}
              onValueChange={setEnabled}
              disabled={saving}
              trackColor={{ false: "#D8D8D8", true: colors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>

          {enabled && (
            <>
              <Text style={styles.inputLabel}>
                Maximum Extended Radius (KM)
              </Text>
              <TextInput
                value={maxText}
                onChangeText={(t) =>
                  setMaxText(t.replace(/[^0-9.]/g, ""))
                }
                placeholder="e.g. 25"
                placeholderTextColor={colors.placeholder}
                keyboardType="decimal-pad"
                style={styles.input}
                editable={!saving}
              />
              <Text style={styles.hint}>
                Must be greater than your normal radius
                {storedRadius ? ` (${storedRadius} KM)` : ""} and up to{" "}
                {maxRadiusKm} KM. Students beyond your normal
                radius but within this radius are charged {feeWords} your normal
                fee; inside your normal radius the normal fee applies.
              </Text>
            </>
          )}

          <TouchableOpacity
            style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
            onPress={handleSave}
            disabled={saving}
            activeOpacity={0.85}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.saveBtnText}>Save Radius Setting</Text>
            )}
          </TouchableOpacity>
        </>
      )}
    </View>
  );
};

export default ExtendedRadiusSetting;

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 16,
    marginBottom: 14,
  },
  headerRow: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  title: { fontSize: 15, fontWeight: "700", color: colors.text, marginLeft: 8 },
  hint: { fontSize: 12.5, color: colors.muted, lineHeight: 18, marginBottom: 10 },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 6,
  },
  switchLabel: { flex: 1, fontSize: 14, fontWeight: "600", color: colors.text },
  inputLabel: { fontSize: 12.5, fontWeight: "600", color: colors.text, marginTop: 8, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    color: colors.text,
    backgroundColor: "#FFFFFF",
    marginBottom: 8,
  },
  saveBtn: {
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 6,
  },
  saveBtnDisabled: { opacity: 0.6 },
  saveBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 15 },
});

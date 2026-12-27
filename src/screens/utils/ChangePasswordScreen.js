import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { api } from "../Attendance/api";
import { Screen } from "../Attendance/ui";

const PALETTE = {
  teal: "#168779",
  tealDark: "#0F665B",
  tealSoft: "#E3F4F1",
  tealBorder: "#B4DFD7",
  bg: "#F3F7F6",
  surface: "#FFFFFF",
  surfaceAlt: "#F8FBFA",
  border: "#E2ECE9",
  text: "#17312E",
  textSecondary: "#546864",
  textMuted: "#7B8D89",
  success: "#15803D",
  successBg: "#DCFCE7",
  warning: "#B45309",
  danger: "#B91C1C",
  dangerBg: "#FEE2E2",
};

const evaluatePassword = (pw) => {
  const rules = [
    { key: "len", label: "At least 8 characters", met: pw.length >= 8 },
    { key: "upper", label: "One uppercase letter (A–Z)", met: /[A-Z]/.test(pw) },
    { key: "lower", label: "One lowercase letter (a–z)", met: /[a-z]/.test(pw) },
    { key: "num", label: "One number (0–9)", met: /\d/.test(pw) },
    { key: "sym", label: "One special character (!@#$…)", met: /[^A-Za-z0-9]/.test(pw) },
  ];
  const score = rules.filter((r) => r.met).length;
  return { rules, score, allMet: score === rules.length };
};

// Any signed-in user can change their own password here.
const ChangePasswordScreen = ({ navigation }) => {
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);

  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const strength = useMemo(() => evaluatePassword(newPassword), [newPassword]);
  const hasConfirm = confirm.length > 0;
  const passwordsMatch = newPassword === confirm;

  const strengthLabel = useMemo(() => {
    if (!newPassword) return "";
    if (strength.score <= 2) return "Weak";
    if (strength.score <= 4) return "Fair";
    return "Strong";
  }, [newPassword, strength.score]);

  const strengthColor = useMemo(() => {
    if (strength.score <= 2) return PALETTE.danger;
    if (strength.score <= 4) return PALETTE.warning;
    return PALETTE.success;
  }, [strength.score]);

  const save = async () => {
    if (!oldPassword.trim() || !newPassword.trim()) {
      return Alert.alert("Required", "Enter your current password and a new one.");
    }
    if (!strength.allMet) {
      return Alert.alert(
        "Weak password",
        "Please make sure your new password meets all the requirements listed below."
      );
    }
    if (newPassword !== confirm) {
      return Alert.alert(
        "Not the same",
        "The new password and its confirmation do not match."
      );
    }
    if (oldPassword === newPassword) {
      return Alert.alert(
        "Same password",
        "Your new password should be different from your current password."
      );
    }

    setSaving(true);
    try {
      const result = await api("Auth/change-password", "POST", {
        oldPassword,
        newPassword,
      });
      Alert.alert(
        "Password changed",
        result?.message || "Your password has been updated successfully.",
        [{ text: "OK", onPress: () => navigation.goBack() }]
      );
    } catch (e) {
      Alert.alert(
        "Password not changed",
        e?.message || "Please check your current password and try again."
      );
    } finally {
      setSaving(false);
    }
  };

  const canSubmit =
    oldPassword.trim().length > 0 &&
    newPassword.trim().length > 0 &&
    passwordsMatch &&
    !saving;

  return (
    <Screen navigation={navigation} title="Change Password">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={[styles.wrapper, isTablet && styles.responsiveWrapper]}
      >
        {/* Intro Banner */}
        <View style={styles.banner}>
          <View style={styles.iconCircle}>
            <Text style={styles.iconText}>🔒</Text>
          </View>
          <View style={styles.bannerTextBlock}>
            <Text style={styles.bannerTitle}>Keep your account secure</Text>
            <Text style={styles.bannerSub}>
              Choose a strong password that you don’t use on other websites.
            </Text>
          </View>
        </View>

        {/* Form Card */}
        <View style={styles.card}>
          <PasswordField
            label="Current password"
            value={oldPassword}
            onChangeText={setOldPassword}
            visible={showOld}
            onToggleVisible={() => setShowOld((v) => !v)}
            placeholder="Enter current password"
            editable={!saving}
          />

          <View style={styles.fieldDivider} />

          <PasswordField
            label="New password"
            value={newPassword}
            onChangeText={setNewPassword}
            visible={showNew}
            onToggleVisible={() => setShowNew((v) => !v)}
            placeholder="Enter new password"
            editable={!saving}
          />

          {/* Strength Bar */}
          {newPassword.length > 0 && (
            <View style={styles.strengthWrap}>
              <View style={styles.strengthBarRow}>
                {[1, 2, 3, 4, 5].map((step) => (
                  <View
                    key={step}
                    style={[
                      styles.strengthSegment,
                      {
                        backgroundColor:
                          step <= strength.score
                            ? strengthColor
                            : PALETTE.border,
                      },
                    ]}
                  />
                ))}
              </View>
              <Text style={[styles.strengthLabel, { color: strengthColor }]}>
                {strengthLabel}
              </Text>
            </View>
          )}

          <View style={styles.fieldSpacer} />

          <PasswordField
            label="Confirm new password"
            value={confirm}
            onChangeText={setConfirm}
            visible={showConfirm}
            onToggleVisible={() => setShowConfirm((v) => !v)}
            placeholder="Re-enter new password"
            editable={!saving}
            error={hasConfirm && !passwordsMatch}
          />

          {hasConfirm && !passwordsMatch && (
            <Text style={styles.mismatchText}>Passwords do not match.</Text>
          )}
          {hasConfirm && passwordsMatch && strength.allMet && (
            <Text style={styles.matchText}>Passwords match.</Text>
          )}

          {/* Requirements Checklist */}
          <View style={styles.rulesBox}>
            <Text style={styles.rulesTitle}>Password requirements</Text>
            {strength.rules.map((rule) => (
              <View key={rule.key} style={styles.ruleRow}>
                <View
                  style={[
                    styles.ruleDot,
                    rule.met && styles.ruleDotMet,
                  ]}
                >
                  <Text style={styles.ruleCheck}>{rule.met ? "✓" : ""}</Text>
                </View>
                <Text
                  style={[
                    styles.ruleLabel,
                    rule.met && styles.ruleLabelMet,
                  ]}
                >
                  {rule.label}
                </Text>
              </View>
            ))}
          </View>

          {/* Submit Button */}
          <TouchableOpacity
            onPress={save}
            disabled={saving}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityState={{ disabled: saving, busy: saving }}
            style={[
              styles.submitBtn,
              !canSubmit && styles.submitBtnMuted,
              saving && styles.submitBtnBusy,
            ]}
          >
            {saving ? (
              <View style={styles.busyRow}>
                <ActivityIndicator size="small" color={PALETTE.surface} />
                <Text style={styles.submitText}>Updating…</Text>
              </View>
            ) : (
              <Text style={styles.submitText}>Update Password</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
};

function PasswordField({
  label,
  value,
  onChangeText,
  visible,
  onToggleVisible,
  placeholder,
  editable,
  error,
}) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={[
          styles.inputWrap,
          error && styles.inputWrapError,
        ]}
      >
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={PALETTE.textMuted}
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={100}
          editable={editable}
          style={styles.input}
        />
        <TouchableOpacity
          onPress={onToggleVisible}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={visible ? `Hide ${label}` : `Show ${label}`}
          style={styles.toggleBtn}
        >
          <Text style={styles.toggleText}>{visible ? "Hide" : "Show"}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingBottom: 28,
  },
  responsiveWrapper: {
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: PALETTE.tealSoft,
    borderWidth: 1,
    borderColor: PALETTE.tealBorder,
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: PALETTE.surface,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: PALETTE.tealBorder,
  },
  iconText: {
    fontSize: 18,
  },
  bannerTextBlock: {
    flex: 1,
  },
  bannerTitle: {
    fontSize: 14.5,
    fontWeight: "800",
    color: PALETTE.tealDark,
  },
  bannerSub: {
    fontSize: 12.5,
    lineHeight: 17,
    color: PALETTE.textSecondary,
    marginTop: 2,
  },
  card: {
    backgroundColor: PALETTE.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: PALETTE.border,
    padding: 18,
    shadowColor: "#0F2925",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  fieldGroup: {
    marginBottom: 4,
  },
  label: {
    fontSize: 12.5,
    fontWeight: "700",
    color: PALETTE.text,
    marginBottom: 6,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: PALETTE.surfaceAlt,
    borderWidth: 1,
    borderColor: PALETTE.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 48,
  },
  inputWrapError: {
    borderColor: PALETTE.danger,
    backgroundColor: PALETTE.dangerBg,
  },
  input: {
    flex: 1,
    fontSize: 14.5,
    color: PALETTE.text,
    paddingVertical: 0,
  },
  toggleBtn: {
    paddingLeft: 10,
    paddingVertical: 4,
  },
  toggleText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: PALETTE.teal,
  },
  fieldDivider: {
    height: 1,
    backgroundColor: PALETTE.border,
    marginVertical: 14,
  },
  fieldSpacer: {
    height: 12,
  },
  strengthWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 8,
  },
  strengthBarRow: {
    flex: 1,
    flexDirection: "row",
    gap: 5,
  },
  strengthSegment: {
    flex: 1,
    height: 5,
    borderRadius: 999,
  },
  strengthLabel: {
    fontSize: 11.5,
    fontWeight: "800",
    minWidth: 44,
    textAlign: "right",
  },
  mismatchText: {
    fontSize: 12,
    fontWeight: "600",
    color: PALETTE.danger,
    marginTop: 5,
  },
  matchText: {
    fontSize: 12,
    fontWeight: "600",
    color: PALETTE.success,
    marginTop: 5,
  },
  rulesBox: {
    marginTop: 16,
    padding: 12,
    borderRadius: 12,
    backgroundColor: PALETTE.surfaceAlt,
    borderWidth: 1,
    borderColor: PALETTE.border,
    gap: 7,
  },
  rulesTitle: {
    fontSize: 11.5,
    fontWeight: "800",
    color: PALETTE.textSecondary,
    textTransform: "uppercase",
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  ruleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  ruleDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: PALETTE.border,
    backgroundColor: PALETTE.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  ruleDotMet: {
    backgroundColor: PALETTE.success,
    borderColor: PALETTE.success,
  },
  ruleCheck: {
    fontSize: 10,
    fontWeight: "800",
    color: PALETTE.surface,
  },
  ruleLabel: {
    fontSize: 12.5,
    color: PALETTE.textMuted,
  },
  ruleLabelMet: {
    color: PALETTE.text,
    fontWeight: "600",
  },
  submitBtn: {
    marginTop: 18,
    backgroundColor: PALETTE.teal,
    borderRadius: 12,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  submitBtnMuted: {
    backgroundColor: "#6BA8A0",
  },
  submitBtnBusy: {
    opacity: 0.85,
  },
  busyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  submitText: {
    color: PALETTE.surface,
    fontSize: 15,
    fontWeight: "800",
  },
});

export default ChangePasswordScreen;
















































// import React, { useState } from "react";
// import { Alert } from "react-native";
// import { api } from "../Attendance/api";
// import { Screen, Sub, Input, Button } from "../Attendance/ui";

// // Any signed-in user can change their own password here.
// const ChangePasswordScreen = ({ navigation }) => {
//   const [oldPassword, setOldPassword] = useState("");
//   const [newPassword, setNewPassword] = useState("");
//   const [confirm, setConfirm] = useState("");
//   const [saving, setSaving] = useState(false);

//   const save = async () => {
//     if (!oldPassword.trim() || !newPassword.trim()) {
//       return Alert.alert("Required", "Enter your current password and a new one.");
//     }
//     if (newPassword !== confirm) {
//       return Alert.alert("Not the same", "The new password and its confirmation do not match.");
//     }
//     setSaving(true);
//     try {
//       const result = await api("Auth/change-password", "POST", { oldPassword, newPassword });
//       Alert.alert("Password changed", result.message, [{ text: "OK", onPress: () => navigation.goBack() }]);
//     } catch (e) {
//       Alert.alert("Password not changed", e.message);
//     } finally {
//       setSaving(false);
//     }
//   };

//   const secret = { secureTextEntry: true, autoCapitalize: "none", autoCorrect: false, maxLength: 100 };

//   return (
//     <Screen navigation={navigation} title="Change Password">
//       <Input label="Current password" value={oldPassword} onChangeText={setOldPassword} {...secret} />
//       <Input label="New password" value={newPassword} onChangeText={setNewPassword} {...secret} />
//       <Input label="Confirm new password" value={confirm} onChangeText={setConfirm} {...secret} />
//       <Sub>At least 8 characters, with a capital letter, a small letter, a number and a special character.</Sub>
//       <Button title="Change password" onPress={save} busy={saving} />
//     </Screen>
//   );
// };

// export default ChangePasswordScreen;

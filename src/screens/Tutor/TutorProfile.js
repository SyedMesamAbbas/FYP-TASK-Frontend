
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  StatusBar,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from "react-native";

import Icon from "react-native-vector-icons/MaterialIcons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import colors from "../utils/colors";
import {BASE_URL, apiFetch} from "../../config/api";
import ExtendedRadiusSetting from "../../components/ExtendedRadiusSetting";

// =============================================
// SUB COMPONENTS
// =============================================

import { MyPhoto } from "../../components/ProfilePhoto";
import SubjectRecords from "../../components/SubjectRecord";
import { LocationPicker, LocationView } from "../../components/LocationMap";

const ProfileAvatar = ({ name, email }) => {
  return (
    <View style={styles.avatarCard}>
      <View style={styles.avatarHeaderBg} />

      <View style={styles.avatarContent}>
        <MyPhoto />

        <Text style={styles.avatarName}>
          {name || "Tutor Profile"}
        </Text>

        {email ? (
          <Text style={styles.avatarEmail}>{email}</Text>
        ) : null}

        <View style={styles.badgeRow}>
          <View style={styles.roleBadge}>
            <Icon
              name="verified-user"
              size={13}
              color={colors.primary || "#4F46E5"}
            />

            <Text style={styles.roleBadgeText}>
              Verified Tutor
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
};

const InfoCard = ({ title, icon, children }) => (
  <View style={styles.card}>
    <View style={styles.cardHeader}>
      <View style={styles.cardIconWrap}>
        <Icon
          name={icon}
          size={18}
          color={colors.primary || "#4F46E5"}
        />
      </View>

      <Text style={styles.cardTitle}>{title}</Text>
    </View>

    <View style={styles.cardBody}>{children}</View>
  </View>
);

const ProfileField = ({ label, value, icon, isLast }) => (
  <View style={[styles.field, isLast && styles.fieldLast]}>
    <View style={styles.fieldIconWrap}>
      <Icon
        name={icon}
        size={18}
        color={colors.primary || "#4F46E5"}
      />
    </View>

    <View style={styles.fieldTextGroup}>
      <Text style={styles.fieldLabel}>{label}</Text>

      <Text style={styles.fieldValue}>
        {value !== null && value !== undefined && value !== ""
          ? String(value)
          : "Not Specified"}
      </Text>
    </View>
  </View>
);

// =============================================
// EDITABLE PROFILE FIELD
// =============================================

const EditableField = ({
  label,
  icon,
  value,
  onChangeText,
  placeholder,
  keyboardType = "default",
  isLast = false,
  editable = true,
}) => (
  <View style={[styles.editField, isLast && styles.fieldLast]}>
    <View style={styles.fieldIconWrap}>
      <Icon
        name={icon}
        size={18}
        color={colors.primary || "#4F46E5"}
      />
    </View>

    <View style={styles.editFieldContent}>
      <Text style={styles.fieldLabel}>{label}</Text>

      <TextInput
        style={[
          styles.input,
          !editable && styles.disabledInput,
        ]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder || `Enter ${label}`}
        placeholderTextColor="#94A3B8"
        keyboardType={keyboardType}
        editable={editable}
        autoCapitalize="words"
      />
    </View>
  </View>
);

// =============================================
// MAIN SCREEN
// =============================================

const TutorProfile = ({ navigation }) => {
  const [profile, setProfile] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [isEditing, setIsEditing] = useState(false);

  // Editable profile states
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [cnic, setCnic] = useState("");
  const [experience, setExperience] = useState("");
  const [qualification, setQualification] = useState("");
  const [radius, setRadius] = useState("");
  const [point, setPoint] = useState(null); // a new pin, not yet saved

  // =============================================
  // FETCH PROFILE
  // =============================================

  useEffect(() => {
    fetchProfile();
  }, []);

  const fetchProfile = async () => {
    try {
      setLoading(true);

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert("Error", "User not logged in");
        return;
      }

      const response = await apiFetch(
        `${BASE_URL}/Tutor/my-profile`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const text = await response.text();

      let data = {};

      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = {};
      }

      if (!response.ok) {
        Alert.alert(
          "Error",
          data.message || "Failed to load profile"
        );
        return;
      }

      setProfile(data);

      // Populate editable fields
      setFullName(data.full_name || "");
      setPhone(data.phone || "");
      setCnic(data.cnic || "");
      setExperience(
        data.experience !== null &&
        data.experience !== undefined
          ? String(data.experience)
          : ""
      );
      setQualification(data.qualification || "");
      setRadius(
        data.radius !== null &&
        data.radius !== undefined
          ? String(data.radius)
          : ""
      );

    } catch (error) {
      Alert.alert("Error", error.message);
    } finally {
      setLoading(false);
    }
  };

  // =============================================
  // START EDITING
  // =============================================

  const handleEdit = () => {
    if (!profile) return;

    setFullName(profile.full_name || "");
    setPhone(profile.phone || "");
    setCnic(profile.cnic || "");

    setExperience(
      profile.experience !== null &&
      profile.experience !== undefined
        ? String(profile.experience)
        : ""
    );

    setQualification(profile.qualification || "");

    setRadius(
      profile.radius !== null &&
      profile.radius !== undefined
        ? String(profile.radius)
        : ""
    );

    setPoint(null);
    setIsEditing(true);
  };

  // =============================================
  // CANCEL EDITING
  // =============================================

  const handleCancel = () => {
    Alert.alert(
      "Discard Changes",
      "Are you sure you want to discard your changes?",
      [
        {
          text: "Continue Editing",
          style: "cancel",
        },
        {
          text: "Discard",
          style: "destructive",
          onPress: () => {
            setIsEditing(false);
            setPoint(null);
            handleEditReset();
          },
        },
      ]
    );
  };

  const handleEditReset = () => {
    setFullName(profile?.full_name || "");
    setPhone(profile?.phone || "");
    setCnic(profile?.cnic || "");

    setExperience(
      profile?.experience !== null &&
      profile?.experience !== undefined
        ? String(profile.experience)
        : ""
    );

    setQualification(profile?.qualification || "");

    setRadius(
      profile?.radius !== null &&
      profile?.radius !== undefined
        ? String(profile.radius)
        : ""
    );
  };

  // =============================================
  // SAVE PROFILE
  // PUT /Tutor/edit-profile
  // =============================================

  const handleSaveProfile = async () => {
    // Required field validation
    if (!fullName.trim()) {
      Alert.alert("Validation Error", "Full name is required");
      return;
    }

    if (!phone.trim()) {
      Alert.alert("Validation Error", "Phone number is required");
      return;
    }

    // Validate numeric values
    if (
      experience.trim() !== "" &&
      (
        !Number.isFinite(Number(experience)) ||
        Number(experience) < 0
      )
    ) {
      Alert.alert(
        "Validation Error",
        "Please enter a valid teaching experience"
      );
      return;
    }

    if (
      radius.trim() !== "" &&
      (
        !Number.isFinite(Number(radius)) ||
        Number(radius) < 0
      )
    ) {
      Alert.alert(
        "Validation Error",
        "Please enter a valid service radius"
      );
      return;
    }

    try {
      setSaving(true);

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert("Error", "User not logged in");
        return;
      }

      // Backend DTO properties
      const requestBody = {
        FullName: fullName.trim(),
        Phone: phone.trim(),
        Cnic: cnic.trim() || null,
        Experience:
          experience.trim() === ""
            ? null
            : Number(experience),
        Qualification: qualification.trim(),
        Radius:
          radius.trim() === ""
            ? null
            : Number(radius),
        ...(point ? { Latitude: point.latitude, Longitude: point.longitude } : {}),
      };

      const response = await apiFetch(
        `${BASE_URL}/Tutor/edit-profile`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(requestBody),
        }
      );

      const text = await response.text();

      let data = {};

      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = {};
      }

      if (!response.ok) {
        Alert.alert(
          "Update Failed",
          data.message ||
            data.error ||
            "Unable to update tutor profile"
        );
        return;
      }

      // Update local profile using backend response
      const updatedProfile = {
        ...profile,
        full_name: data.full_name ?? fullName.trim(),
        email: data.email ?? profile?.email,
        cnic: data.cnic ?? profile?.cnic,
        phone: data.phone ?? phone.trim(),
        experience: data.experience ?? (
          experience.trim() === ""
            ? null
            : Number(experience)
        ),
        qualification:
          data.qualification ?? qualification.trim(),
        radius: data.radius ?? (
          radius.trim() === ""
            ? null
            : Number(radius)
        ),
      };

      if (point) {
        updatedProfile.latitude = point.latitude;
        updatedProfile.longitude = point.longitude;
        await AsyncStorage.setItem("latitude", String(point.latitude));
        await AsyncStorage.setItem("longitude", String(point.longitude));
        setPoint(null);
      }

      setProfile(updatedProfile);

      // Refresh editable fields from updated data
      setFullName(updatedProfile.full_name || "");
      setPhone(updatedProfile.phone || "");
      setCnic(updatedProfile.cnic || "");
      setExperience(
        updatedProfile.experience != null
          ? String(updatedProfile.experience)
          : ""
      );
      setQualification(
        updatedProfile.qualification || ""
      );
      setRadius(
        updatedProfile.radius != null
          ? String(updatedProfile.radius)
          : ""
      );

      setIsEditing(false);

      Alert.alert(
        "Success",
        data.message || "Tutor profile updated successfully"
      );

    } catch (error) {
      Alert.alert(
        "Error",
        error.message || "Something went wrong"
      );
    } finally {
      setSaving(false);
    }
  };

  // =============================================
  // LOADING SCREEN
  // =============================================

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <StatusBar
          barStyle="dark-content"
          backgroundColor="#FFFFFF"
        />

        <ActivityIndicator
          size="large"
          color={colors.primary || "#4F46E5"}
        />

        <Text style={styles.loadingText}>
          Loading profile details...
        </Text>
      </SafeAreaView>
    );
  }

  // =============================================
  // MAIN UI
  // =============================================

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor="#FFFFFF"
      />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >

        {/* HEADER */}

        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => navigation.goBack()}
            hitSlop={{
              top: 10,
              bottom: 10,
              left: 10,
              right: 10,
            }}
          >
            <Icon
              name="arrow-back"
              size={20}
              color="#1E293B"
            />
          </TouchableOpacity>

          <View style={styles.headerCenter}>
            <View style={styles.headerLogoWrap}>
              <Icon
                name="school"
                size={16}
                color="#FFFFFF"
              />
            </View>

            <Text style={styles.headerTitle}>
              House of Tutor
            </Text>
          </View>

          <View style={{ width: 36 }} />
        </View>

        {/* CONTENT */}

        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >

          {/* AVATAR CARD */}

          <ProfileAvatar
            name={profile?.full_name}
            email={profile?.email}
          />

          {/* EDIT / CANCEL BUTTONS */}

          {!isEditing ? (
            <TouchableOpacity
              style={styles.editButton}
              onPress={handleEdit}
              activeOpacity={0.8}
            >
              <Icon
                name="edit"
                size={19}
                color="#FFFFFF"
              />

              <Text style={styles.editButtonText}>
                Edit Profile
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.actionButtons}>

              <TouchableOpacity
                style={styles.cancelButton}
                onPress={handleCancel}
                disabled={saving}
                activeOpacity={0.8}
              >
                <Icon
                  name="close"
                  size={19}
                  color="#475569"
                />

                <Text style={styles.cancelButtonText}>
                  Cancel
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.saveButton,
                  saving && styles.disabledButton,
                ]}
                onPress={handleSaveProfile}
                disabled={saving}
                activeOpacity={0.8}
              >
                {saving ? (
                  <ActivityIndicator
                    size="small"
                    color="#FFFFFF"
                  />
                ) : (
                  <Icon
                    name="save"
                    size={19}
                    color="#FFFFFF"
                  />
                )}

                <Text style={styles.saveButtonText}>
                  {saving ? "Saving..." : "Save Changes"}
                </Text>
              </TouchableOpacity>

            </View>
          )}

          {/* PERSONAL INFORMATION */}

          <InfoCard
            title="Personal Information"
            icon="badge"
          >

            {isEditing ? (
              <>
                <EditableField
                  label="Full Name"
                  icon="person"
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="Enter full name"
                />

                <EditableField
                  label="E-mail Address"
                  icon="email"
                  value={profile?.email || ""}
                  editable={false}
                  isLast
                />

                <EditableField
                  label="Contact Number"
                  icon="phone"
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="Enter phone number"
                  keyboardType="phone-pad"
                />

                <EditableField
                  label="CNIC / ID Number"
                  icon="credit-card"
                  value={cnic}
                  onChangeText={setCnic}
                  placeholder="Enter CNIC"
                  keyboardType="numeric"
                  isLast
                />
              </>
            ) : (
              <>
                <ProfileField
                  label="Full Name"
                  value={profile?.full_name}
                  icon="person"
                />

                <ProfileField
                  label="E-mail Address"
                  value={profile?.email}
                  icon="email"
                />

                <ProfileField
                  label="Contact Number"
                  value={profile?.phone}
                  icon="phone"
                />

                <ProfileField
                  label="CNIC / ID Number"
                  value={profile?.cnic}
                  icon="credit-card"
                  isLast
                />
              </>
            )}

          </InfoCard>

          {/* PROFESSIONAL INFORMATION */}

          <InfoCard
            title="Professional Details"
            icon="workspace-premium"
          >

            {isEditing ? (
              <>
                <EditableField
                  label="Highest Qualification"
                  icon="school"
                  value={qualification}
                  onChangeText={setQualification}
                  placeholder="Enter qualification"
                />

                <EditableField
                  label="Teaching Experience (Years)"
                  icon="work"
                  value={experience}
                  onChangeText={setExperience}
                  placeholder="Enter experience"
                  keyboardType="decimal-pad"
                />

                <EditableField
                  label="Service Radius (KM)"
                  icon="place"
                  value={radius}
                  onChangeText={setRadius}
                  placeholder="Enter service radius"
                  keyboardType="decimal-pad"
                  isLast
                />
              </>
            ) : (
              <>
                <ProfileField
                  label="Highest Qualification"
                  value={profile?.qualification}
                  icon="school"
                />

                <ProfileField
                  label="Teaching Experience"
                  value={
                    profile?.experience !== null &&
                    profile?.experience !== undefined
                      ? `${profile.experience} Years`
                      : null
                  }
                  icon="work"
                />

                <ProfileField
                  label="Service Radius"
                  value={
                    profile?.radius !== null &&
                    profile?.radius !== undefined
                      ? `${profile.radius} KM`
                      : null
                  }
                  icon="place"
                  isLast
                />
              </>
            )}

          </InfoCard>

          {isEditing ? (
            <LocationPicker
              latitude={point?.latitude ?? profile?.latitude}
              longitude={point?.longitude ?? profile?.longitude}
              onChange={setPoint}
            />
          ) : (
            <LocationView latitude={profile?.latitude} longitude={profile?.longitude} />
          )}

          {/* Extended Teaching Radius (Visiting tutors): quick setting */}
          <ExtendedRadiusSetting
            profile={profile}
            onSaved={(data) =>
              setProfile((prev) => ({
                ...prev,
                teach_outside_radius: data.teach_outside_radius,
                maximum_extended_radius: data.maximum_extended_radius,
                accept_outside_radius: data.accept_outside_radius,
                accepts_outside_radius: data.accepts_outside_radius,
              }))
            }
          />

          <SubjectRecords />

          {/* BOTTOM SAVE BUTTON */}

          {isEditing && (
            <TouchableOpacity
              style={[
                styles.bottomSaveButton,
                saving && styles.disabledButton,
              ]}
              onPress={handleSaveProfile}
              disabled={saving}
              activeOpacity={0.8}
            >
              {saving ? (
                <ActivityIndicator
                  size="small"
                  color="#FFFFFF"
                />
              ) : (
                <Icon
                  name="check-circle"
                  size={20}
                  color="#FFFFFF"
                />
              )}

              <Text style={styles.saveButtonText}>
                {saving ? "Updating Profile..." : "Update Profile"}
              </Text>
            </TouchableOpacity>
          )}

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default TutorProfile;

// =============================================
// STYLES
// =============================================

const styles = StyleSheet.create({

  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },

  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
  },

  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: "#64748B",
    fontWeight: "500",
  },

  // HEADER

  header: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },

  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
  },

  headerCenter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },

  headerLogoWrap: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: colors.primary || "#4F46E5",
    alignItems: "center",
    justifyContent: "center",
  },

  headerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.primary || "#4F46E5",
    letterSpacing: -0.2,
  },

  // CONTENT

  content: {
    padding: 16,
    paddingBottom: 32,
    gap: 16,
  },

  // AVATAR

  avatarCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    overflow: "hidden",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },

  avatarHeaderBg: {
    height: 60,
    backgroundColor: (colors.primary || "#4F46E5") + "12",
  },

  avatarContent: {
    alignItems: "center",
    marginTop: -36,
    paddingBottom: 20,
    paddingHorizontal: 16,
  },

  avatarWrapper: {
    position: "relative",
    marginBottom: 10,
  },

  avatarCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.primary || "#4F46E5",
    borderWidth: 4,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },

  avatarInitials: {
    fontSize: 26,
    fontWeight: "800",
    color: "#FFFFFF",
  },

  verifiedBadge: {
    position: "absolute",
    bottom: 2,
    right: 2,
    backgroundColor: "#10B981",
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },

  avatarName: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.2,
  },

  avatarEmail: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 2,
    fontWeight: "500",
  },

  badgeRow: {
    marginTop: 12,
  },

  roleBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: (colors.primary || "#4F46E5") + "12",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: (colors.primary || "#4F46E5") + "25",
  },

  roleBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.primary || "#4F46E5",
  },

  // CARDS

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    overflow: "hidden",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },

  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },

  cardIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: (colors.primary || "#4F46E5") + "15",
    alignItems: "center",
    justifyContent: "center",
  },

  cardTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
  },

  cardBody: {
    paddingHorizontal: 16,
  },

  // VIEW FIELDS

  field: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },

  fieldLast: {
    borderBottomWidth: 0,
  },

  fieldIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },

  fieldTextGroup: {
    flex: 1,
  },

  fieldLabel: {
    fontSize: 10,
    fontWeight: "700",
    color: "#94A3B8",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 2,
  },

  fieldValue: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1E293B",
  },

  // EDIT FIELDS

  editField: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },

  editFieldContent: {
    flex: 1,
  },

  input: {
    minHeight: 42,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 14,
    fontWeight: "500",
    color: "#1E293B",
    backgroundColor: "#FFFFFF",
  },

  disabledInput: {
    backgroundColor: "#F1F5F9",
    color: "#94A3B8",
  },

  // BUTTONS

  editButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    backgroundColor: colors.primary || "#4F46E5",
    paddingVertical: 14,
    borderRadius: 12,
    elevation: 2,
  },

  editButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },

  actionButtons: {
    flexDirection: "row",
    gap: 12,
  },

  cancelButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: "#E2E8F0",
  },

  cancelButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#475569",
  },

  saveButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: colors.primary || "#4F46E5",
  },

  saveButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#FFFFFF",
  },

  bottomSaveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    paddingVertical: 15,
    borderRadius: 12,
    backgroundColor: colors.primary || "#4F46E5",
    marginTop: 2,
    marginBottom: 10,
    elevation: 2,
  },

  disabledButton: {
    opacity: 0.6,
  },

});



























































// import React, { useEffect, useState } from "react";
// import {
//   View,
//   Text,
//   StyleSheet,
//   SafeAreaView,
//   TouchableOpacity,
//   ScrollView,
//   ActivityIndicator,
//   Alert,
//   StatusBar,
//   TextInput,
//   KeyboardAvoidingView,
//   Platform,
// } from "react-native";

// import Icon from "react-native-vector-icons/MaterialIcons";
// import AsyncStorage from "@react-native-async-storage/async-storage";
// import colors from "../utils/colors";
// import { BASE_URL } from "../../config/api";

// // =============================================
// // SUB COMPONENTS
// // =============================================

// const ProfileAvatar = ({ name, email }) => {
//   const initials = name
//     ? name
//         .split(" ")
//         .map((n) => n[0])
//         .join("")
//         .slice(0, 2)
//         .toUpperCase()
//     : "T";

//   return (
//     <View style={styles.avatarCard}>
//       <View style={styles.avatarHeaderBg} />

//       <View style={styles.avatarContent}>
//         <View style={styles.avatarWrapper}>
//           <View style={styles.avatarCircle}>
//             <Text style={styles.avatarInitials}>{initials}</Text>
//           </View>

//           <View style={styles.verifiedBadge}>
//             <Icon name="check" size={12} color="#FFFFFF" />
//           </View>
//         </View>

//         <Text style={styles.avatarName}>
//           {name || "Tutor Profile"}
//         </Text>

//         {email ? (
//           <Text style={styles.avatarEmail}>{email}</Text>
//         ) : null}

//         <View style={styles.badgeRow}>
//           <View style={styles.roleBadge}>
//             <Icon
//               name="verified-user"
//               size={13}
//               color={colors.primary || "#4F46E5"}
//             />

//             <Text style={styles.roleBadgeText}>
//               Verified Tutor
//             </Text>
//           </View>
//         </View>
//       </View>
//     </View>
//   );
// };

// const InfoCard = ({ title, icon, children }) => (
//   <View style={styles.card}>
//     <View style={styles.cardHeader}>
//       <View style={styles.cardIconWrap}>
//         <Icon
//           name={icon}
//           size={18}
//           color={colors.primary || "#4F46E5"}
//         />
//       </View>

//       <Text style={styles.cardTitle}>{title}</Text>
//     </View>

//     <View style={styles.cardBody}>{children}</View>
//   </View>
// );

// const ProfileField = ({ label, value, icon, isLast }) => (
//   <View style={[styles.field, isLast && styles.fieldLast]}>
//     <View style={styles.fieldIconWrap}>
//       <Icon
//         name={icon}
//         size={18}
//         color={colors.primary || "#4F46E5"}
//       />
//     </View>

//     <View style={styles.fieldTextGroup}>
//       <Text style={styles.fieldLabel}>{label}</Text>

//       <Text style={styles.fieldValue}>
//         {value !== null && value !== undefined && value !== ""
//           ? String(value)
//           : "Not Specified"}
//       </Text>
//     </View>
//   </View>
// );

// // =============================================
// // EDITABLE PROFILE FIELD
// // =============================================

// const EditableField = ({
//   label,
//   icon,
//   value,
//   onChangeText,
//   placeholder,
//   keyboardType = "default",
//   isLast = false,
//   editable = true,
// }) => (
//   <View style={[styles.editField, isLast && styles.fieldLast]}>
//     <View style={styles.fieldIconWrap}>
//       <Icon
//         name={icon}
//         size={18}
//         color={colors.primary || "#4F46E5"}
//       />
//     </View>

//     <View style={styles.editFieldContent}>
//       <Text style={styles.fieldLabel}>{label}</Text>

//       <TextInput
//         style={[
//           styles.input,
//           !editable && styles.disabledInput,
//         ]}
//         value={value}
//         onChangeText={onChangeText}
//         placeholder={placeholder || `Enter ${label}`}
//         placeholderTextColor="#94A3B8"
//         keyboardType={keyboardType}
//         editable={editable}
//         autoCapitalize="words"
//       />
//     </View>
//   </View>
// );

// // =============================================
// // MAIN SCREEN
// // =============================================

// const TutorProfile = ({ navigation }) => {
//   const [profile, setProfile] = useState(null);

//   const [loading, setLoading] = useState(true);
//   const [saving, setSaving] = useState(false);

//   const [isEditing, setIsEditing] = useState(false);

//   // Editable profile states
//   const [fullName, setFullName] = useState("");
//   const [phone, setPhone] = useState("");
//   const [cnic, setCnic] = useState("");
//   const [experience, setExperience] = useState("");
//   const [qualification, setQualification] = useState("");
//   const [radius, setRadius] = useState("");

//   // =============================================
//   // FETCH PROFILE
//   // =============================================

//   useEffect(() => {
//     fetchProfile();
//   }, []);

//   const fetchProfile = async () => {
//     try {
//       setLoading(true);

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         Alert.alert("Error", "User not logged in");
//         return;
//       }

//       const response = await fetch(
//         `${BASE_URL}/Tutor/my-profile`,
//         {
//           method: "GET",
//           headers: {
//             Authorization: `Bearer ${token}`,
//           },
//         }
//       );

//       const text = await response.text();

//       let data = {};

//       try {
//         data = text ? JSON.parse(text) : {};
//       } catch {
//         data = {};
//       }

//       if (!response.ok) {
//         Alert.alert(
//           "Error",
//           data.message || "Failed to load profile"
//         );
//         return;
//       }

//       setProfile(data);

//       // Populate editable fields
//       setFullName(data.full_name || "");
//       setPhone(data.phone || "");
//       setCnic(data.cnic || "");
//       setExperience(
//         data.experience !== null &&
//         data.experience !== undefined
//           ? String(data.experience)
//           : ""
//       );
//       setQualification(data.qualification || "");
//       setRadius(
//         data.radius !== null &&
//         data.radius !== undefined
//           ? String(data.radius)
//           : ""
//       );

//     } catch (error) {
//       Alert.alert("Error", error.message);
//     } finally {
//       setLoading(false);
//     }
//   };

//   // =============================================
//   // START EDITING
//   // =============================================

//   const handleEdit = () => {
//     if (!profile) return;

//     setFullName(profile.full_name || "");
//     setPhone(profile.phone || "");
//     setCnic(profile.cnic || "");

//     setExperience(
//       profile.experience !== null &&
//       profile.experience !== undefined
//         ? String(profile.experience)
//         : ""
//     );

//     setQualification(profile.qualification || "");

//     setRadius(
//       profile.radius !== null &&
//       profile.radius !== undefined
//         ? String(profile.radius)
//         : ""
//     );

//     setIsEditing(true);
//   };

//   // =============================================
//   // CANCEL EDITING
//   // =============================================

//   const handleCancel = () => {
//     Alert.alert(
//       "Discard Changes",
//       "Are you sure you want to discard your changes?",
//       [
//         {
//           text: "Continue Editing",
//           style: "cancel",
//         },
//         {
//           text: "Discard",
//           style: "destructive",
//           onPress: () => {
//             setIsEditing(false);
//             handleEditReset();
//           },
//         },
//       ]
//     );
//   };

//   const handleEditReset = () => {
//     setFullName(profile?.full_name || "");
//     setPhone(profile?.phone || "");
//     setCnic(profile?.cnic || "");

//     setExperience(
//       profile?.experience !== null &&
//       profile?.experience !== undefined
//         ? String(profile.experience)
//         : ""
//     );

//     setQualification(profile?.qualification || "");

//     setRadius(
//       profile?.radius !== null &&
//       profile?.radius !== undefined
//         ? String(profile.radius)
//         : ""
//     );
//   };

//   // =============================================
//   // SAVE PROFILE
//   // PUT /Tutor/edit-profile
//   // =============================================

//   const handleSaveProfile = async () => {
//     // Required field validation
//     if (!fullName.trim()) {
//       Alert.alert("Validation Error", "Full name is required");
//       return;
//     }

//     if (!phone.trim()) {
//       Alert.alert("Validation Error", "Phone number is required");
//       return;
//     }

//     // Validate numeric values
//     if (
//       experience.trim() !== "" &&
//       (
//         !Number.isFinite(Number(experience)) ||
//         Number(experience) < 0
//       )
//     ) {
//       Alert.alert(
//         "Validation Error",
//         "Please enter a valid teaching experience"
//       );
//       return;
//     }

//     if (
//       radius.trim() !== "" &&
//       (
//         !Number.isFinite(Number(radius)) ||
//         Number(radius) < 0
//       )
//     ) {
//       Alert.alert(
//         "Validation Error",
//         "Please enter a valid service radius"
//       );
//       return;
//     }

//     try {
//       setSaving(true);

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         Alert.alert("Error", "User not logged in");
//         return;
//       }

//       // Backend DTO properties
//       const requestBody = {
//         FullName: fullName.trim(),
//         Phone: phone.trim(),
//         Cnic: cnic.trim() || null,
//         Experience:
//           experience.trim() === ""
//             ? null
//             : Number(experience),
//         Qualification: qualification.trim(),
//         Radius:
//           radius.trim() === ""
//             ? null
//             : Number(radius),
//       };

//       const response = await fetch(
//         `${BASE_URL}/Tutor/edit-profile`,
//         {
//           method: "PUT",
//           headers: {
//             Authorization: `Bearer ${token}`,
//             "Content-Type": "application/json",
//             Accept: "application/json",
//           },
//           body: JSON.stringify(requestBody),
//         }
//       );

//       const text = await response.text();

//       let data = {};

//       try {
//         data = text ? JSON.parse(text) : {};
//       } catch {
//         data = {};
//       }

//       if (!response.ok) {
//         Alert.alert(
//           "Update Failed",
//           data.message ||
//             data.error ||
//             "Unable to update tutor profile"
//         );
//         return;
//       }

//       // Update local profile using backend response
//       const updatedProfile = {
//         ...profile,
//         full_name: data.full_name ?? fullName.trim(),
//         email: data.email ?? profile?.email,
//         cnic: data.cnic ?? profile?.cnic,
//         phone: data.phone ?? phone.trim(),
//         experience: data.experience ?? (
//           experience.trim() === ""
//             ? null
//             : Number(experience)
//         ),
//         qualification:
//           data.qualification ?? qualification.trim(),
//         radius: data.radius ?? (
//           radius.trim() === ""
//             ? null
//             : Number(radius)
//         ),
//       };

//       setProfile(updatedProfile);

//       // Refresh editable fields from updated data
//       setFullName(updatedProfile.full_name || "");
//       setPhone(updatedProfile.phone || "");
//       setCnic(updatedProfile.cnic || "");
//       setExperience(
//         updatedProfile.experience != null
//           ? String(updatedProfile.experience)
//           : ""
//       );
//       setQualification(
//         updatedProfile.qualification || ""
//       );
//       setRadius(
//         updatedProfile.radius != null
//           ? String(updatedProfile.radius)
//           : ""
//       );

//       setIsEditing(false);

//       Alert.alert(
//         "Success",
//         data.message || "Tutor profile updated successfully"
//       );

//     } catch (error) {
//       Alert.alert(
//         "Error",
//         error.message || "Something went wrong"
//       );
//     } finally {
//       setSaving(false);
//     }
//   };

//   // =============================================
//   // LOADING SCREEN
//   // =============================================

//   if (loading) {
//     return (
//       <SafeAreaView style={styles.loadingContainer}>
//         <StatusBar
//           barStyle="dark-content"
//           backgroundColor="#FFFFFF"
//         />

//         <ActivityIndicator
//           size="large"
//           color={colors.primary || "#4F46E5"}
//         />

//         <Text style={styles.loadingText}>
//           Loading profile details...
//         </Text>
//       </SafeAreaView>
//     );
//   }

//   // =============================================
//   // MAIN UI
//   // =============================================

//   return (
//     <SafeAreaView style={styles.container}>
//       <StatusBar
//         barStyle="dark-content"
//         backgroundColor="#FFFFFF"
//       />

//       <KeyboardAvoidingView
//         style={{ flex: 1 }}
//         behavior={Platform.OS === "ios" ? "padding" : undefined}
//       >

//         {/* HEADER */}

//         <View style={styles.header}>
//           <TouchableOpacity
//             style={styles.backBtn}
//             onPress={() => navigation.goBack()}
//             hitSlop={{
//               top: 10,
//               bottom: 10,
//               left: 10,
//               right: 10,
//             }}
//           >
//             <Icon
//               name="arrow-back"
//               size={20}
//               color="#1E293B"
//             />
//           </TouchableOpacity>

//           <View style={styles.headerCenter}>
//             <View style={styles.headerLogoWrap}>
//               <Icon
//                 name="school"
//                 size={16}
//                 color="#FFFFFF"
//               />
//             </View>

//             <Text style={styles.headerTitle}>
//               House of Tutor
//             </Text>
//           </View>

//           <View style={{ width: 36 }} />
//         </View>

//         {/* CONTENT */}

//         <ScrollView
//           contentContainerStyle={styles.content}
//           showsVerticalScrollIndicator={false}
//           keyboardShouldPersistTaps="handled"
//         >

//           {/* AVATAR CARD */}

//           <ProfileAvatar
//             name={profile?.full_name}
//             email={profile?.email}
//           />

//           {/* EDIT / CANCEL BUTTONS */}

//           {!isEditing ? (
//             <TouchableOpacity
//               style={styles.editButton}
//               onPress={handleEdit}
//               activeOpacity={0.8}
//             >
//               <Icon
//                 name="edit"
//                 size={19}
//                 color="#FFFFFF"
//               />

//               <Text style={styles.editButtonText}>
//                 Edit Profile
//               </Text>
//             </TouchableOpacity>
//           ) : (
//             <View style={styles.actionButtons}>

//               <TouchableOpacity
//                 style={styles.cancelButton}
//                 onPress={handleCancel}
//                 disabled={saving}
//                 activeOpacity={0.8}
//               >
//                 <Icon
//                   name="close"
//                   size={19}
//                   color="#475569"
//                 />

//                 <Text style={styles.cancelButtonText}>
//                   Cancel
//                 </Text>
//               </TouchableOpacity>

//               <TouchableOpacity
//                 style={[
//                   styles.saveButton,
//                   saving && styles.disabledButton,
//                 ]}
//                 onPress={handleSaveProfile}
//                 disabled={saving}
//                 activeOpacity={0.8}
//               >
//                 {saving ? (
//                   <ActivityIndicator
//                     size="small"
//                     color="#FFFFFF"
//                   />
//                 ) : (
//                   <Icon
//                     name="save"
//                     size={19}
//                     color="#FFFFFF"
//                   />
//                 )}

//                 <Text style={styles.saveButtonText}>
//                   {saving ? "Saving..." : "Save Changes"}
//                 </Text>
//               </TouchableOpacity>

//             </View>
//           )}

//           {/* PERSONAL INFORMATION */}

//           <InfoCard
//             title="Personal Information"
//             icon="badge"
//           >

//             {isEditing ? (
//               <>
//                 <EditableField
//                   label="Full Name"
//                   icon="person"
//                   value={fullName}
//                   onChangeText={setFullName}
//                   placeholder="Enter full name"
//                 />

//                 <EditableField
//                   label="E-mail Address"
//                   icon="email"
//                   value={profile?.email || ""}
//                   editable={false}
//                   isLast
//                 />

//                 <EditableField
//                   label="Contact Number"
//                   icon="phone"
//                   value={phone}
//                   onChangeText={setPhone}
//                   placeholder="Enter phone number"
//                   keyboardType="phone-pad"
//                 />

//                 <EditableField
//                   label="CNIC / ID Number"
//                   icon="credit-card"
//                   value={cnic}
//                   onChangeText={setCnic}
//                   placeholder="Enter CNIC"
//                   keyboardType="numeric"
//                   isLast
//                 />
//               </>
//             ) : (
//               <>
//                 <ProfileField
//                   label="Full Name"
//                   value={profile?.full_name}
//                   icon="person"
//                 />

//                 <ProfileField
//                   label="E-mail Address"
//                   value={profile?.email}
//                   icon="email"
//                 />

//                 <ProfileField
//                   label="Contact Number"
//                   value={profile?.phone}
//                   icon="phone"
//                 />

//                 <ProfileField
//                   label="CNIC / ID Number"
//                   value={profile?.cnic}
//                   icon="credit-card"
//                   isLast
//                 />
//               </>
//             )}

//           </InfoCard>

//           {/* PROFESSIONAL INFORMATION */}

//           <InfoCard
//             title="Professional Details"
//             icon="workspace-premium"
//           >

//             {isEditing ? (
//               <>
//                 <EditableField
//                   label="Highest Qualification"
//                   icon="school"
//                   value={qualification}
//                   onChangeText={setQualification}
//                   placeholder="Enter qualification"
//                 />

//                 <EditableField
//                   label="Teaching Experience (Years)"
//                   icon="work"
//                   value={experience}
//                   onChangeText={setExperience}
//                   placeholder="Enter experience"
//                   keyboardType="decimal-pad"
//                 />

//                 <EditableField
//                   label="Service Radius (KM)"
//                   icon="place"
//                   value={radius}
//                   onChangeText={setRadius}
//                   placeholder="Enter service radius"
//                   keyboardType="decimal-pad"
//                   isLast
//                 />
//               </>
//             ) : (
//               <>
//                 <ProfileField
//                   label="Highest Qualification"
//                   value={profile?.qualification}
//                   icon="school"
//                 />

//                 <ProfileField
//                   label="Teaching Experience"
//                   value={
//                     profile?.experience !== null &&
//                     profile?.experience !== undefined
//                       ? `${profile.experience} Years`
//                       : null
//                   }
//                   icon="work"
//                 />

//                 <ProfileField
//                   label="Service Radius"
//                   value={
//                     profile?.radius !== null &&
//                     profile?.radius !== undefined
//                       ? `${profile.radius} KM`
//                       : null
//                   }
//                   icon="place"
//                   isLast
//                 />
//               </>
//             )}

//           </InfoCard>

//           {/* BOTTOM SAVE BUTTON */}

//           {isEditing && (
//             <TouchableOpacity
//               style={[
//                 styles.bottomSaveButton,
//                 saving && styles.disabledButton,
//               ]}
//               onPress={handleSaveProfile}
//               disabled={saving}
//               activeOpacity={0.8}
//             >
//               {saving ? (
//                 <ActivityIndicator
//                   size="small"
//                   color="#FFFFFF"
//                 />
//               ) : (
//                 <Icon
//                   name="check-circle"
//                   size={20}
//                   color="#FFFFFF"
//                 />
//               )}

//               <Text style={styles.saveButtonText}>
//                 {saving ? "Updating Profile..." : "Update Profile"}
//               </Text>
//             </TouchableOpacity>
//           )}

//         </ScrollView>
//       </KeyboardAvoidingView>
//     </SafeAreaView>
//   );
// };

// export default TutorProfile;

// // =============================================
// // STYLES
// // =============================================

// const styles = StyleSheet.create({

//   container: {
//     flex: 1,
//     backgroundColor: "#F8FAFC",
//   },

//   loadingContainer: {
//     flex: 1,
//     justifyContent: "center",
//     alignItems: "center",
//     backgroundColor: "#F8FAFC",
//   },

//   loadingText: {
//     marginTop: 12,
//     fontSize: 14,
//     color: "#64748B",
//     fontWeight: "500",
//   },

//   // HEADER

//   header: {
//     height: 56,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     paddingHorizontal: 16,
//     backgroundColor: "#FFFFFF",
//     borderBottomWidth: 1,
//     borderBottomColor: "#F1F5F9",
//   },

//   backBtn: {
//     width: 36,
//     height: 36,
//     borderRadius: 18,
//     backgroundColor: "#F8FAFC",
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   headerCenter: {
//     flexDirection: "row",
//     alignItems: "center",
//     gap: 8,
//   },

//   headerLogoWrap: {
//     width: 28,
//     height: 28,
//     borderRadius: 8,
//     backgroundColor: colors.primary || "#4F46E5",
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   headerTitle: {
//     fontSize: 16,
//     fontWeight: "700",
//     color: colors.primary || "#4F46E5",
//     letterSpacing: -0.2,
//   },

//   // CONTENT

//   content: {
//     padding: 16,
//     paddingBottom: 32,
//     gap: 16,
//   },

//   // AVATAR

//   avatarCard: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 18,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     overflow: "hidden",
//     shadowColor: "#0F172A",
//     shadowOffset: { width: 0, height: 3 },
//     shadowOpacity: 0.04,
//     shadowRadius: 8,
//     elevation: 2,
//   },

//   avatarHeaderBg: {
//     height: 60,
//     backgroundColor: (colors.primary || "#4F46E5") + "12",
//   },

//   avatarContent: {
//     alignItems: "center",
//     marginTop: -36,
//     paddingBottom: 20,
//     paddingHorizontal: 16,
//   },

//   avatarWrapper: {
//     position: "relative",
//     marginBottom: 10,
//   },

//   avatarCircle: {
//     width: 76,
//     height: 76,
//     borderRadius: 38,
//     backgroundColor: colors.primary || "#4F46E5",
//     borderWidth: 4,
//     borderColor: "#FFFFFF",
//     alignItems: "center",
//     justifyContent: "center",
//     shadowColor: "#0F172A",
//     shadowOffset: { width: 0, height: 2 },
//     shadowOpacity: 0.1,
//     shadowRadius: 4,
//     elevation: 3,
//   },

//   avatarInitials: {
//     fontSize: 26,
//     fontWeight: "800",
//     color: "#FFFFFF",
//   },

//   verifiedBadge: {
//     position: "absolute",
//     bottom: 2,
//     right: 2,
//     backgroundColor: "#10B981",
//     width: 20,
//     height: 20,
//     borderRadius: 10,
//     borderWidth: 2,
//     borderColor: "#FFFFFF",
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   avatarName: {
//     fontSize: 18,
//     fontWeight: "800",
//     color: "#0F172A",
//     letterSpacing: -0.2,
//   },

//   avatarEmail: {
//     fontSize: 13,
//     color: "#64748B",
//     marginTop: 2,
//     fontWeight: "500",
//   },

//   badgeRow: {
//     marginTop: 12,
//   },

//   roleBadge: {
//     flexDirection: "row",
//     alignItems: "center",
//     gap: 6,
//     backgroundColor: (colors.primary || "#4F46E5") + "12",
//     paddingHorizontal: 12,
//     paddingVertical: 5,
//     borderRadius: 20,
//     borderWidth: 1,
//     borderColor: (colors.primary || "#4F46E5") + "25",
//   },

//   roleBadgeText: {
//     fontSize: 12,
//     fontWeight: "700",
//     color: colors.primary || "#4F46E5",
//   },

//   // CARDS

//   card: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 16,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     overflow: "hidden",
//     shadowColor: "#0F172A",
//     shadowOffset: { width: 0, height: 3 },
//     shadowOpacity: 0.04,
//     shadowRadius: 8,
//     elevation: 2,
//   },

//   cardHeader: {
//     flexDirection: "row",
//     alignItems: "center",
//     gap: 10,
//     paddingHorizontal: 16,
//     paddingVertical: 14,
//     backgroundColor: "#FFFFFF",
//     borderBottomWidth: 1,
//     borderBottomColor: "#F1F5F9",
//   },

//   cardIconWrap: {
//     width: 30,
//     height: 30,
//     borderRadius: 8,
//     backgroundColor: (colors.primary || "#4F46E5") + "15",
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   cardTitle: {
//     fontSize: 15,
//     fontWeight: "700",
//     color: "#0F172A",
//   },

//   cardBody: {
//     paddingHorizontal: 16,
//   },

//   // VIEW FIELDS

//   field: {
//     flexDirection: "row",
//     alignItems: "center",
//     paddingVertical: 13,
//     borderBottomWidth: 1,
//     borderBottomColor: "#F1F5F9",
//   },

//   fieldLast: {
//     borderBottomWidth: 0,
//   },

//   fieldIconWrap: {
//     width: 32,
//     height: 32,
//     borderRadius: 8,
//     backgroundColor: "#F8FAFC",
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     alignItems: "center",
//     justifyContent: "center",
//     marginRight: 12,
//   },

//   fieldTextGroup: {
//     flex: 1,
//   },

//   fieldLabel: {
//     fontSize: 10,
//     fontWeight: "700",
//     color: "#94A3B8",
//     textTransform: "uppercase",
//     letterSpacing: 0.5,
//     marginBottom: 2,
//   },

//   fieldValue: {
//     fontSize: 14,
//     fontWeight: "600",
//     color: "#1E293B",
//   },

//   // EDIT FIELDS

//   editField: {
//     flexDirection: "row",
//     alignItems: "center",
//     paddingVertical: 11,
//     borderBottomWidth: 1,
//     borderBottomColor: "#F1F5F9",
//   },

//   editFieldContent: {
//     flex: 1,
//   },

//   input: {
//     minHeight: 42,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     borderRadius: 9,
//     paddingHorizontal: 11,
//     paddingVertical: 8,
//     fontSize: 14,
//     fontWeight: "500",
//     color: "#1E293B",
//     backgroundColor: "#FFFFFF",
//   },

//   disabledInput: {
//     backgroundColor: "#F1F5F9",
//     color: "#94A3B8",
//   },

//   // BUTTONS

//   editButton: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     gap: 9,
//     backgroundColor: colors.primary || "#4F46E5",
//     paddingVertical: 14,
//     borderRadius: 12,
//     elevation: 2,
//   },

//   editButtonText: {
//     color: "#FFFFFF",
//     fontSize: 15,
//     fontWeight: "700",
//   },

//   actionButtons: {
//     flexDirection: "row",
//     gap: 12,
//   },

//   cancelButton: {
//     flex: 1,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     gap: 7,
//     paddingVertical: 13,
//     borderRadius: 12,
//     backgroundColor: "#E2E8F0",
//   },

//   cancelButtonText: {
//     fontSize: 14,
//     fontWeight: "700",
//     color: "#475569",
//   },

//   saveButton: {
//     flex: 1,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     gap: 8,
//     paddingVertical: 13,
//     borderRadius: 12,
//     backgroundColor: colors.primary || "#4F46E5",
//   },

//   saveButtonText: {
//     fontSize: 14,
//     fontWeight: "700",
//     color: "#FFFFFF",
//   },

//   bottomSaveButton: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     gap: 9,
//     paddingVertical: 15,
//     borderRadius: 12,
//     backgroundColor: colors.primary || "#4F46E5",
//     marginTop: 2,
//     marginBottom: 10,
//     elevation: 2,
//   },

//   disabledButton: {
//     opacity: 0.6,
//   },

// });

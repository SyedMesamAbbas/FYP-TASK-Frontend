
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  Image,
  StatusBar,
  ActivityIndicator,
  Alert,
  ScrollView,
  Platform,
  TextInput,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Icon from "react-native-vector-icons/MaterialIcons";
import colors from "../utils/colors";
import {BASE_URL, apiFetch} from "../../config/api";

const PRIMARY_COLOR = colors.primary || "#2563EB";

const StudentProfile = ({ navigation }) => {
  const [studentData, setStudentData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Edit profile states
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [cnic, setCnic] = useState("");
  const [location, setLocation] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");

  useEffect(() => {
    fetchStudentProfile();
  }, []);

  // =========================================
  // GET STUDENT PROFILE API
  // =========================================
  const fetchStudentProfile = async () => {
    try {
      setLoading(true);

      const token = await AsyncStorage.getItem("token");

      if (!token) {
        Alert.alert("Error", "User not logged in");
        return;
      }

      const response = await apiFetch(`${BASE_URL}/Student/my-profile`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const text = await response.text();
      console.log("RAW PROFILE RESPONSE:", text);

      let data = {};

      try {
        data = text ? JSON.parse(text) : {};
      } catch (e) {
        console.log("JSON Parse Error:", e);
      }

      if (response.ok) {
        const profile = data?.data || data;

        setStudentData(profile);

        // Fill edit fields with current profile data
        setFullName(profile?.full_name || "");
        setPhone(profile?.phone || "");
        setCnic(profile?.cnic || "");
        setLocation(profile?.location || "");
        setLatitude(
          profile?.latitude !== null && profile?.latitude !== undefined
            ? String(profile.latitude)
            : ""
        );
        setLongitude(
          profile?.longitude !== null && profile?.longitude !== undefined
            ? String(profile.longitude)
            : ""
        );
      } else {
        Alert.alert(
          "Error",
          data.message || "Failed to load profile"
        );
      }
    } catch (error) {
      console.log("Profile Error:", error);
      Alert.alert("Error", error.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  // =========================================
  // OPEN EDIT MODE
  // =========================================
  const handleEditProfile = () => {
    if (!studentData) return;

    setFullName(studentData.full_name || "");
    setPhone(studentData.phone || "");
    setCnic(studentData.cnic || "");
    setLocation(studentData.location || "");

    setLatitude(
      studentData.latitude !== null &&
        studentData.latitude !== undefined
        ? String(studentData.latitude)
        : ""
    );

    setLongitude(
      studentData.longitude !== null &&
        studentData.longitude !== undefined
        ? String(studentData.longitude)
        : ""
    );

    setIsEditing(true);
  };

  // =========================================
  // CANCEL EDIT
  // =========================================
  const handleCancelEdit = () => {
    setFullName(studentData?.full_name || "");
    setPhone(studentData?.phone || "");
    setCnic(studentData?.cnic || "");
    setLocation(studentData?.location || "");

    setLatitude(
      studentData?.latitude !== null &&
        studentData?.latitude !== undefined
        ? String(studentData.latitude)
        : ""
    );

    setLongitude(
      studentData?.longitude !== null &&
        studentData?.longitude !== undefined
        ? String(studentData.longitude)
        : ""
    );

    setIsEditing(false);
  };

  // =========================================
  // UPDATE STUDENT PROFILE API
  // PUT /Student/edit-profile
  // =========================================
  const handleSaveProfile = async () => {
    // Basic validation
    if (!fullName.trim()) {
      Alert.alert("Validation Error", "Full name is required");
      return;
    }

    if (!phone.trim()) {
      Alert.alert("Validation Error", "Phone number is required");
      return;
    }

    // Validate latitude and longitude if provided
    const parsedLatitude =
      latitude.trim() !== "" ? Number(latitude) : null;

    const parsedLongitude =
      longitude.trim() !== "" ? Number(longitude) : null;

    if (
      parsedLatitude !== null &&
      !Number.isFinite(parsedLatitude)
    ) {
      Alert.alert("Validation Error", "Please enter a valid latitude");
      return;
    }

    if (
      parsedLongitude !== null &&
      !Number.isFinite(parsedLongitude)
    ) {
      Alert.alert("Validation Error", "Please enter a valid longitude");
      return;
    }

    if (
      parsedLatitude !== null &&
      (parsedLatitude < -90 || parsedLatitude > 90)
    ) {
      Alert.alert("Validation Error", "Latitude must be between -90 and 90");
      return;
    }

    if (
      parsedLongitude !== null &&
      (parsedLongitude < -180 || parsedLongitude > 180)
    ) {
      Alert.alert(
        "Validation Error",
        "Longitude must be between -180 and 180"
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

      // Data according to EditStudentProfileDTO
      const requestBody = {
        fullName: fullName.trim(),
        phone: phone.trim(),
        cnic: cnic.trim(),
        location: location.trim(),
        latitude: parsedLatitude,
        longitude: parsedLongitude,
      };

      console.log("EDIT PROFILE REQUEST:", requestBody);

      const response = await apiFetch(`${BASE_URL}/Student/edit-profile`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(requestBody),
      });

      const text = await response.text();
      console.log("EDIT PROFILE RESPONSE:", text);

      let data = {};

      try {
        data = text ? JSON.parse(text) : {};
      } catch (e) {
        console.log("Edit Profile JSON Parse Error:", e);
      }

      if (response.ok) {
        // Update screen with backend response
        const updatedProfile = {
          ...studentData,
          ...data,
        };

        setStudentData(updatedProfile);

        // Update fields with saved values
        setFullName(updatedProfile.full_name || "");
        setPhone(updatedProfile.phone || "");
        setCnic(updatedProfile.cnic || "");
        setLocation(updatedProfile.location || "");

        setLatitude(
          updatedProfile.latitude !== null &&
            updatedProfile.latitude !== undefined
            ? String(updatedProfile.latitude)
            : ""
        );

        setLongitude(
          updatedProfile.longitude !== null &&
            updatedProfile.longitude !== undefined
            ? String(updatedProfile.longitude)
            : ""
        );

        setIsEditing(false);

        Alert.alert(
          "Success",
          data.message || "Profile updated successfully"
        );
      } else {
        Alert.alert(
          "Update Failed",
          data.message || "Failed to update profile"
        );
      }
    } catch (error) {
      console.log("Update Profile Error:", error);
      Alert.alert(
        "Error",
        error.message || "Something went wrong while updating profile"
      );
    } finally {
      setSaving(false);
    }
  };

  // =========================================
  // LOADING SCREEN
  // =========================================
  if (loading) {
    return (
      <SafeAreaView style={styles.loaderContainer}>
        <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />

        <View style={styles.loadingCard}>
          <ActivityIndicator size="large" color={PRIMARY_COLOR} />
          <Text style={styles.loadingText}>Loading Profile...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          activeOpacity={0.7}
          onPress={() => {
            if (isEditing) {
              handleCancelEdit();
            } else {
              navigation.goBack();
            }
          }}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Icon name="arrow-back-ios-new" size={18} color="#1E293B" />
        </TouchableOpacity>

        <Image
          source={require("../../../assets/images/logo.png")}
          style={styles.logo}
          resizeMode="contain"
        />

        <View style={styles.placeholderWidth} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* PROFILE HERO */}
        <View style={styles.profileHero}>
          <View style={styles.avatarRing}>
            <View style={styles.avatar}>
              <Icon name="person" size={48} color="#FFFFFF" />
            </View>
          </View>

          <Text style={styles.name}>
            {studentData?.full_name || "Student Name"}
          </Text>

          <View style={styles.badge}>
            <Icon name="verified" size={14} color={PRIMARY_COLOR} />
            <Text style={styles.badgeText}>Student Account</Text>
          </View>
        </View>

        {/* PERSONAL INFORMATION CARD */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardHeaderTitle}>
              {isEditing ? "EDIT PERSONAL INFORMATION" : "PERSONAL INFORMATION"}
            </Text>

            {!isEditing && (
              <TouchableOpacity
                style={styles.editButton}
                onPress={handleEditProfile}
                activeOpacity={0.8}
              >
                <Icon name="edit" size={16} color="#FFFFFF" />
                <Text style={styles.editButtonText}>Edit</Text>
              </TouchableOpacity>
            )}
          </View>

          {isEditing ? (
            <>
              {/* FULL NAME */}
              <EditProfileInput
                icon="person-outline"
                label="Full Name"
                value={fullName}
                onChangeText={setFullName}
                placeholder="Enter full name"
              />

              {/* EMAIL - READ ONLY */}
              <ProfileItem
                icon="mail-outline"
                label="Email Address"
                value={studentData?.email}
              />

              {/* CNIC */}
              <EditProfileInput
                icon="badge"
                label="CNIC Number"
                value={cnic}
                onChangeText={setCnic}
                placeholder="Enter CNIC number"
                keyboardType="numeric"
                maxLength={15}
              />

              {/* PHONE */}
              <EditProfileInput
                icon="phone"
                label="Contact Number"
                value={phone}
                onChangeText={setPhone}
                placeholder="Enter phone number"
                keyboardType="phone-pad"
              />

              {/* LOCATION */}
              <EditProfileInput
                icon="location-on"
                label="Primary Location"
                value={location}
                onChangeText={setLocation}
                placeholder="Enter your location"
              />

              {/* LATITUDE */}
              <EditProfileInput
                icon="my-location"
                label="Latitude"
                value={latitude}
                onChangeText={setLatitude}
                placeholder="Enter latitude (optional)"
                keyboardType="numeric"
              />

              {/* LONGITUDE */}
              <EditProfileInput
                icon="explore"
                label="Longitude"
                value={longitude}
                onChangeText={setLongitude}
                placeholder="Enter longitude (optional)"
                keyboardType="numeric"
                isLast
              />

              {/* SAVE AND CANCEL BUTTONS */}
              <View style={styles.actionButtons}>
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={handleCancelEdit}
                  disabled={saving}
                  activeOpacity={0.8}
                >
                  <Icon name="close" size={18} color="#475569" />
                  <Text style={styles.cancelButtonText}>Cancel</Text>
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
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Icon name="save" size={18} color="#FFFFFF" />
                      <Text style={styles.saveButtonText}>Save Changes</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <>
              <ProfileItem
                icon="person-outline"
                label="Full Name"
                value={studentData?.full_name}
              />

              <ProfileItem
                icon="mail-outline"
                label="Email Address"
                value={studentData?.email}
              />

              <ProfileItem
                icon="badge"
                label="CNIC Number"
                value={studentData?.cnic}
              />

              <ProfileItem
                icon="phone"
                label="Contact Number"
                value={studentData?.phone}
              />

              <ProfileItem
                icon="location-on"
                label="Primary Location"
                value={studentData?.location}
                isLast
              />
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

export default StudentProfile;

// =========================================
// REUSABLE PROFILE ITEM COMPONENT
// =========================================
const ProfileItem = ({ icon, label, value, isLast = false }) => (
  <View style={[styles.itemContainer, !isLast && styles.itemBorder]}>
    <View style={styles.iconBox}>
      <Icon name={icon} size={20} color={PRIMARY_COLOR} />
    </View>

    <View style={styles.itemTextContainer}>
      <Text style={styles.itemLabel}>{label}</Text>

      <Text style={[styles.itemValue, !value && styles.emptyValue]}>
        {value || "Not provided"}
      </Text>
    </View>
  </View>
);

// =========================================
// REUSABLE EDIT INPUT COMPONENT
// =========================================
const EditProfileInput = ({
  icon,
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = "default",
  maxLength,
  isLast = false,
}) => (
  <View style={[styles.editInputContainer, !isLast && styles.itemBorder]}>
    <View style={styles.iconBox}>
      <Icon name={icon} size={20} color={PRIMARY_COLOR} />
    </View>

    <View style={styles.itemTextContainer}>
      <Text style={styles.itemLabel}>{label}</Text>

      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#94A3B8"
        keyboardType={keyboardType}
        maxLength={maxLength}
        autoCapitalize="none"
      />
    </View>
  </View>
);

// =========================================
// STYLESHEET
// =========================================
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },

  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },

  loaderContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
  },

  loadingCard: {
    padding: 24,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    ...Platform.select({
      ios: {
        shadowColor: "#0F172A",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 12,
      },
      android: {
        elevation: 2,
      },
    }),
  },

  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: "#64748B",
    fontWeight: "500",
  },

  // HEADER
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
    ...Platform.select({
      ios: {
        shadowColor: "#0F172A",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
      },
      android: {
        elevation: 2,
      },
    }),
  },

  backButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },

  logo: {
    width: 110,
    height: 38,
  },

  placeholderWidth: {
    width: 38,
  },

  // PROFILE HERO
  profileHero: {
    alignItems: "center",
    marginTop: 24,
    marginBottom: 20,
  },

  avatarRing: {
    padding: 4,
    borderRadius: 50,
    backgroundColor: "#FFFFFF",
    borderWidth: 2,
    borderColor: PRIMARY_COLOR,
    ...Platform.select({
      ios: {
        shadowColor: PRIMARY_COLOR,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
      },
      android: {
        elevation: 4,
      },
    }),
  },

  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: PRIMARY_COLOR,
    justifyContent: "center",
    alignItems: "center",
  },

  name: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0F172A",
    marginTop: 12,
    letterSpacing: -0.3,
  },

  badge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    marginTop: 6,
    borderWidth: 1,
    borderColor: "#DBEAFE",
  },

  badgeText: {
    fontSize: 12,
    fontWeight: "600",
    color: PRIMARY_COLOR,
    marginLeft: 4,
  },

  // CARD
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    ...Platform.select({
      ios: {
        shadowColor: "#0F172A",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.04,
        shadowRadius: 10,
      },
      android: {
        elevation: 2,
      },
    }),
  },

  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },

  cardHeaderTitle: {
    fontSize: 11,
    fontWeight: "700",
    color: "#94A3B8",
    letterSpacing: 0.8,
    flex: 1,
  },

  editButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: PRIMARY_COLOR,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    marginLeft: 8,
  },

  editButtonText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#FFFFFF",
    marginLeft: 5,
  },

  // PROFILE ITEMS
  itemContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
  },

  itemBorder: {
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },

  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: "#EFF6FF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },

  itemTextContainer: {
    flex: 1,
  },

  itemLabel: {
    fontSize: 11,
    color: "#64748B",
    fontWeight: "500",
  },

  itemValue: {
    fontSize: 14,
    color: "#0F172A",
    fontWeight: "600",
    marginTop: 2,
  },

  emptyValue: {
    color: "#94A3B8",
    fontWeight: "400",
    fontStyle: "italic",
  },

  // EDIT INPUTS
  editInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
  },

  input: {
    minHeight: 42,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: Platform.OS === "ios" ? 10 : 6,
    marginTop: 5,
    color: "#0F172A",
    fontSize: 14,
    backgroundColor: "#FFFFFF",
  },

  // ACTION BUTTONS
  actionButtons: {
    flexDirection: "row",
    marginTop: 20,
    gap: 10,
  },

  cancelButton: {
    flex: 1,
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F1F5F9",
    borderRadius: 10,
  },

  cancelButtonText: {
    color: "#475569",
    fontSize: 13,
    fontWeight: "700",
    marginLeft: 5,
  },

  saveButton: {
    flex: 1.5,
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: PRIMARY_COLOR,
    borderRadius: 10,
  },

  saveButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
    marginLeft: 6,
  },

  disabledButton: {
    opacity: 0.7,
  },
});



























































// import React, { useEffect, useState } from "react";
// import {
//   View,
//   Text,
//   StyleSheet,
//   SafeAreaView,
//   TouchableOpacity,
//   Image,
//   StatusBar,
//   ActivityIndicator,
//   Alert,
//   ScrollView,
//   Platform,
//   TextInput,
// } from "react-native";
// import AsyncStorage from "@react-native-async-storage/async-storage";
// import Icon from "react-native-vector-icons/MaterialIcons";
// import colors from "../utils/colors";
// import { BASE_URL } from "../../config/api";

// const PRIMARY_COLOR = colors.primary || "#2563EB";

// const StudentProfile = ({ navigation }) => {
//   const [studentData, setStudentData] = useState(null);
//   const [loading, setLoading] = useState(true);

//   // Edit profile states
//   const [isEditing, setIsEditing] = useState(false);
//   const [saving, setSaving] = useState(false);

//   const [fullName, setFullName] = useState("");
//   const [phone, setPhone] = useState("");
//   const [cnic, setCnic] = useState("");
//   const [location, setLocation] = useState("");
//   const [latitude, setLatitude] = useState("");
//   const [longitude, setLongitude] = useState("");

//   useEffect(() => {
//     fetchStudentProfile();
//   }, []);

//   // =========================================
//   // GET STUDENT PROFILE API
//   // =========================================
//   const fetchStudentProfile = async () => {
//     try {
//       setLoading(true);

//       const token = await AsyncStorage.getItem("token");

//       if (!token) {
//         Alert.alert("Error", "User not logged in");
//         return;
//       }

//       const response = await fetch(`${BASE_URL}/Student/my-profile`, {
//         method: "GET",
//         headers: {
//           Authorization: `Bearer ${token}`,
//         },
//       });

//       const text = await response.text();
//       console.log("RAW PROFILE RESPONSE:", text);

//       let data = {};

//       try {
//         data = text ? JSON.parse(text) : {};
//       } catch (e) {
//         console.log("JSON Parse Error:", e);
//       }

//       if (response.ok) {
//         const profile = data?.data || data;

//         setStudentData(profile);

//         // Fill edit fields with current profile data
//         setFullName(profile?.full_name || "");
//         setPhone(profile?.phone || "");
//         setCnic(profile?.cnic || "");
//         setLocation(profile?.location || "");
//         setLatitude(
//           profile?.latitude !== null && profile?.latitude !== undefined
//             ? String(profile.latitude)
//             : ""
//         );
//         setLongitude(
//           profile?.longitude !== null && profile?.longitude !== undefined
//             ? String(profile.longitude)
//             : ""
//         );
//       } else {
//         Alert.alert(
//           "Error",
//           data.message || "Failed to load profile"
//         );
//       }
//     } catch (error) {
//       console.log("Profile Error:", error);
//       Alert.alert("Error", error.message || "Something went wrong");
//     } finally {
//       setLoading(false);
//     }
//   };

//   // =========================================
//   // OPEN EDIT MODE
//   // =========================================
//   const handleEditProfile = () => {
//     if (!studentData) return;

//     setFullName(studentData.full_name || "");
//     setPhone(studentData.phone || "");
//     setCnic(studentData.cnic || "");
//     setLocation(studentData.location || "");

//     setLatitude(
//       studentData.latitude !== null &&
//         studentData.latitude !== undefined
//         ? String(studentData.latitude)
//         : ""
//     );

//     setLongitude(
//       studentData.longitude !== null &&
//         studentData.longitude !== undefined
//         ? String(studentData.longitude)
//         : ""
//     );

//     setIsEditing(true);
//   };

//   // =========================================
//   // CANCEL EDIT
//   // =========================================
//   const handleCancelEdit = () => {
//     setFullName(studentData?.full_name || "");
//     setPhone(studentData?.phone || "");
//     setCnic(studentData?.cnic || "");
//     setLocation(studentData?.location || "");

//     setLatitude(
//       studentData?.latitude !== null &&
//         studentData?.latitude !== undefined
//         ? String(studentData.latitude)
//         : ""
//     );

//     setLongitude(
//       studentData?.longitude !== null &&
//         studentData?.longitude !== undefined
//         ? String(studentData.longitude)
//         : ""
//     );

//     setIsEditing(false);
//   };

//   // =========================================
//   // UPDATE STUDENT PROFILE API
//   // PUT /Student/edit-profile
//   // =========================================
//   const handleSaveProfile = async () => {
//     // Basic validation
//     if (!fullName.trim()) {
//       Alert.alert("Validation Error", "Full name is required");
//       return;
//     }

//     if (!phone.trim()) {
//       Alert.alert("Validation Error", "Phone number is required");
//       return;
//     }

//     // Validate latitude and longitude if provided
//     const parsedLatitude =
//       latitude.trim() !== "" ? Number(latitude) : null;

//     const parsedLongitude =
//       longitude.trim() !== "" ? Number(longitude) : null;

//     if (
//       parsedLatitude !== null &&
//       !Number.isFinite(parsedLatitude)
//     ) {
//       Alert.alert("Validation Error", "Please enter a valid latitude");
//       return;
//     }

//     if (
//       parsedLongitude !== null &&
//       !Number.isFinite(parsedLongitude)
//     ) {
//       Alert.alert("Validation Error", "Please enter a valid longitude");
//       return;
//     }

//     if (
//       parsedLatitude !== null &&
//       (parsedLatitude < -90 || parsedLatitude > 90)
//     ) {
//       Alert.alert("Validation Error", "Latitude must be between -90 and 90");
//       return;
//     }

//     if (
//       parsedLongitude !== null &&
//       (parsedLongitude < -180 || parsedLongitude > 180)
//     ) {
//       Alert.alert(
//         "Validation Error",
//         "Longitude must be between -180 and 180"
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

//       // Data according to EditStudentProfileDTO
//       const requestBody = {
//         fullName: fullName.trim(),
//         phone: phone.trim(),
//         cnic: cnic.trim(),
//         location: location.trim(),
//         latitude: parsedLatitude,
//         longitude: parsedLongitude,
//       };

//       console.log("EDIT PROFILE REQUEST:", requestBody);

//       const response = await fetch(`${BASE_URL}/Student/edit-profile`, {
//         method: "PUT",
//         headers: {
//           Authorization: `Bearer ${token}`,
//           "Content-Type": "application/json",
//           Accept: "application/json",
//         },
//         body: JSON.stringify(requestBody),
//       });

//       const text = await response.text();
//       console.log("EDIT PROFILE RESPONSE:", text);

//       let data = {};

//       try {
//         data = text ? JSON.parse(text) : {};
//       } catch (e) {
//         console.log("Edit Profile JSON Parse Error:", e);
//       }

//       if (response.ok) {
//         // Update screen with backend response
//         const updatedProfile = {
//           ...studentData,
//           ...data,
//         };

//         setStudentData(updatedProfile);

//         // Update fields with saved values
//         setFullName(updatedProfile.full_name || "");
//         setPhone(updatedProfile.phone || "");
//         setCnic(updatedProfile.cnic || "");
//         setLocation(updatedProfile.location || "");

//         setLatitude(
//           updatedProfile.latitude !== null &&
//             updatedProfile.latitude !== undefined
//             ? String(updatedProfile.latitude)
//             : ""
//         );

//         setLongitude(
//           updatedProfile.longitude !== null &&
//             updatedProfile.longitude !== undefined
//             ? String(updatedProfile.longitude)
//             : ""
//         );

//         setIsEditing(false);

//         Alert.alert(
//           "Success",
//           data.message || "Profile updated successfully"
//         );
//       } else {
//         Alert.alert(
//           "Update Failed",
//           data.message || "Failed to update profile"
//         );
//       }
//     } catch (error) {
//       console.log("Update Profile Error:", error);
//       Alert.alert(
//         "Error",
//         error.message || "Something went wrong while updating profile"
//       );
//     } finally {
//       setSaving(false);
//     }
//   };

//   // =========================================
//   // LOADING SCREEN
//   // =========================================
//   if (loading) {
//     return (
//       <SafeAreaView style={styles.loaderContainer}>
//         <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />

//         <View style={styles.loadingCard}>
//           <ActivityIndicator size="large" color={PRIMARY_COLOR} />
//           <Text style={styles.loadingText}>Loading Profile...</Text>
//         </View>
//       </SafeAreaView>
//     );
//   }

//   return (
//     <SafeAreaView style={styles.container}>
//       <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

//       {/* HEADER */}
//       <View style={styles.header}>
//         <TouchableOpacity
//           style={styles.backButton}
//           activeOpacity={0.7}
//           onPress={() => {
//             if (isEditing) {
//               handleCancelEdit();
//             } else {
//               navigation.goBack();
//             }
//           }}
//           hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
//         >
//           <Icon name="arrow-back-ios-new" size={18} color="#1E293B" />
//         </TouchableOpacity>

//         <Image
//           source={require("../../../assets/images/logo.png")}
//           style={styles.logo}
//           resizeMode="contain"
//         />

//         <View style={styles.placeholderWidth} />
//       </View>

//       <ScrollView
//         showsVerticalScrollIndicator={false}
//         contentContainerStyle={styles.scrollContent}
//       >
//         {/* PROFILE HERO */}
//         <View style={styles.profileHero}>
//           <View style={styles.avatarRing}>
//             <View style={styles.avatar}>
//               <Icon name="person" size={48} color="#FFFFFF" />
//             </View>
//           </View>

//           <Text style={styles.name}>
//             {studentData?.full_name || "Student Name"}
//           </Text>

//           <View style={styles.badge}>
//             <Icon name="verified" size={14} color={PRIMARY_COLOR} />
//             <Text style={styles.badgeText}>Student Account</Text>
//           </View>
//         </View>

//         {/* PERSONAL INFORMATION CARD */}
//         <View style={styles.card}>
//           <View style={styles.cardHeader}>
//             <Text style={styles.cardHeaderTitle}>
//               {isEditing ? "EDIT PERSONAL INFORMATION" : "PERSONAL INFORMATION"}
//             </Text>

//             {!isEditing && (
//               <TouchableOpacity
//                 style={styles.editButton}
//                 onPress={handleEditProfile}
//                 activeOpacity={0.8}
//               >
//                 <Icon name="edit" size={16} color="#FFFFFF" />
//                 <Text style={styles.editButtonText}>Edit</Text>
//               </TouchableOpacity>
//             )}
//           </View>

//           {isEditing ? (
//             <>
//               {/* FULL NAME */}
//               <EditProfileInput
//                 icon="person-outline"
//                 label="Full Name"
//                 value={fullName}
//                 onChangeText={setFullName}
//                 placeholder="Enter full name"
//               />

//               {/* EMAIL - READ ONLY */}
//               <ProfileItem
//                 icon="mail-outline"
//                 label="Email Address"
//                 value={studentData?.email}
//               />

//               {/* CNIC */}
//               <EditProfileInput
//                 icon="badge"
//                 label="CNIC Number"
//                 value={cnic}
//                 onChangeText={setCnic}
//                 placeholder="Enter CNIC number"
//                 keyboardType="numeric"
//                 maxLength={15}
//               />

//               {/* PHONE */}
//               <EditProfileInput
//                 icon="phone"
//                 label="Contact Number"
//                 value={phone}
//                 onChangeText={setPhone}
//                 placeholder="Enter phone number"
//                 keyboardType="phone-pad"
//               />

//               {/* LOCATION */}
//               <EditProfileInput
//                 icon="location-on"
//                 label="Primary Location"
//                 value={location}
//                 onChangeText={setLocation}
//                 placeholder="Enter your location"
//               />

//               {/* LATITUDE */}
//               <EditProfileInput
//                 icon="my-location"
//                 label="Latitude"
//                 value={latitude}
//                 onChangeText={setLatitude}
//                 placeholder="Enter latitude (optional)"
//                 keyboardType="numeric"
//               />

//               {/* LONGITUDE */}
//               <EditProfileInput
//                 icon="explore"
//                 label="Longitude"
//                 value={longitude}
//                 onChangeText={setLongitude}
//                 placeholder="Enter longitude (optional)"
//                 keyboardType="numeric"
//                 isLast
//               />

//               {/* SAVE AND CANCEL BUTTONS */}
//               <View style={styles.actionButtons}>
//                 <TouchableOpacity
//                   style={styles.cancelButton}
//                   onPress={handleCancelEdit}
//                   disabled={saving}
//                   activeOpacity={0.8}
//                 >
//                   <Icon name="close" size={18} color="#475569" />
//                   <Text style={styles.cancelButtonText}>Cancel</Text>
//                 </TouchableOpacity>

//                 <TouchableOpacity
//                   style={[
//                     styles.saveButton,
//                     saving && styles.disabledButton,
//                   ]}
//                   onPress={handleSaveProfile}
//                   disabled={saving}
//                   activeOpacity={0.8}
//                 >
//                   {saving ? (
//                     <ActivityIndicator size="small" color="#FFFFFF" />
//                   ) : (
//                     <>
//                       <Icon name="save" size={18} color="#FFFFFF" />
//                       <Text style={styles.saveButtonText}>Save Changes</Text>
//                     </>
//                   )}
//                 </TouchableOpacity>
//               </View>
//             </>
//           ) : (
//             <>
//               <ProfileItem
//                 icon="person-outline"
//                 label="Full Name"
//                 value={studentData?.full_name}
//               />

//               <ProfileItem
//                 icon="mail-outline"
//                 label="Email Address"
//                 value={studentData?.email}
//               />

//               <ProfileItem
//                 icon="badge"
//                 label="CNIC Number"
//                 value={studentData?.cnic}
//               />

//               <ProfileItem
//                 icon="phone"
//                 label="Contact Number"
//                 value={studentData?.phone}
//               />

//               <ProfileItem
//                 icon="location-on"
//                 label="Primary Location"
//                 value={studentData?.location}
//                 isLast
//               />
//             </>
//           )}
//         </View>
//       </ScrollView>
//     </SafeAreaView>
//   );
// };

// export default StudentProfile;

// // =========================================
// // REUSABLE PROFILE ITEM COMPONENT
// // =========================================
// const ProfileItem = ({ icon, label, value, isLast = false }) => (
//   <View style={[styles.itemContainer, !isLast && styles.itemBorder]}>
//     <View style={styles.iconBox}>
//       <Icon name={icon} size={20} color={PRIMARY_COLOR} />
//     </View>

//     <View style={styles.itemTextContainer}>
//       <Text style={styles.itemLabel}>{label}</Text>

//       <Text style={[styles.itemValue, !value && styles.emptyValue]}>
//         {value || "Not provided"}
//       </Text>
//     </View>
//   </View>
// );

// // =========================================
// // REUSABLE EDIT INPUT COMPONENT
// // =========================================
// const EditProfileInput = ({
//   icon,
//   label,
//   value,
//   onChangeText,
//   placeholder,
//   keyboardType = "default",
//   maxLength,
//   isLast = false,
// }) => (
//   <View style={[styles.editInputContainer, !isLast && styles.itemBorder]}>
//     <View style={styles.iconBox}>
//       <Icon name={icon} size={20} color={PRIMARY_COLOR} />
//     </View>

//     <View style={styles.itemTextContainer}>
//       <Text style={styles.itemLabel}>{label}</Text>

//       <TextInput
//         style={styles.input}
//         value={value}
//         onChangeText={onChangeText}
//         placeholder={placeholder}
//         placeholderTextColor="#94A3B8"
//         keyboardType={keyboardType}
//         maxLength={maxLength}
//         autoCapitalize="none"
//       />
//     </View>
//   </View>
// );

// // =========================================
// // STYLESHEET
// // =========================================
// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     backgroundColor: "#F8FAFC",
//   },

//   scrollContent: {
//     paddingHorizontal: 16,
//     paddingBottom: 40,
//   },

//   loaderContainer: {
//     flex: 1,
//     justifyContent: "center",
//     alignItems: "center",
//     backgroundColor: "#F8FAFC",
//   },

//   loadingCard: {
//     padding: 24,
//     borderRadius: 16,
//     backgroundColor: "#FFFFFF",
//     alignItems: "center",
//     ...Platform.select({
//       ios: {
//         shadowColor: "#0F172A",
//         shadowOffset: { width: 0, height: 4 },
//         shadowOpacity: 0.05,
//         shadowRadius: 12,
//       },
//       android: {
//         elevation: 2,
//       },
//     }),
//   },

//   loadingText: {
//     marginTop: 12,
//     fontSize: 14,
//     color: "#64748B",
//     fontWeight: "500",
//   },

//   // HEADER
//   header: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     backgroundColor: "#FFFFFF",
//     paddingHorizontal: 16,
//     paddingVertical: 12,
//     borderBottomWidth: 1,
//     borderBottomColor: "#F1F5F9",
//     ...Platform.select({
//       ios: {
//         shadowColor: "#0F172A",
//         shadowOffset: { width: 0, height: 2 },
//         shadowOpacity: 0.04,
//         shadowRadius: 8,
//       },
//       android: {
//         elevation: 2,
//       },
//     }),
//   },

//   backButton: {
//     width: 38,
//     height: 38,
//     borderRadius: 12,
//     backgroundColor: "#F1F5F9",
//     alignItems: "center",
//     justifyContent: "center",
//   },

//   logo: {
//     width: 110,
//     height: 38,
//   },

//   placeholderWidth: {
//     width: 38,
//   },

//   // PROFILE HERO
//   profileHero: {
//     alignItems: "center",
//     marginTop: 24,
//     marginBottom: 20,
//   },

//   avatarRing: {
//     padding: 4,
//     borderRadius: 50,
//     backgroundColor: "#FFFFFF",
//     borderWidth: 2,
//     borderColor: PRIMARY_COLOR,
//     ...Platform.select({
//       ios: {
//         shadowColor: PRIMARY_COLOR,
//         shadowOffset: { width: 0, height: 4 },
//         shadowOpacity: 0.2,
//         shadowRadius: 8,
//       },
//       android: {
//         elevation: 4,
//       },
//     }),
//   },

//   avatar: {
//     width: 80,
//     height: 80,
//     borderRadius: 40,
//     backgroundColor: PRIMARY_COLOR,
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   name: {
//     fontSize: 20,
//     fontWeight: "800",
//     color: "#0F172A",
//     marginTop: 12,
//     letterSpacing: -0.3,
//   },

//   badge: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#EFF6FF",
//     paddingHorizontal: 10,
//     paddingVertical: 4,
//     borderRadius: 20,
//     marginTop: 6,
//     borderWidth: 1,
//     borderColor: "#DBEAFE",
//   },

//   badgeText: {
//     fontSize: 12,
//     fontWeight: "600",
//     color: PRIMARY_COLOR,
//     marginLeft: 4,
//   },

//   // CARD
//   card: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 20,
//     padding: 16,
//     borderWidth: 1,
//     borderColor: "#F1F5F9",
//     ...Platform.select({
//       ios: {
//         shadowColor: "#0F172A",
//         shadowOffset: { width: 0, height: 4 },
//         shadowOpacity: 0.04,
//         shadowRadius: 10,
//       },
//       android: {
//         elevation: 2,
//       },
//     }),
//   },

//   cardHeader: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     marginBottom: 12,
//   },

//   cardHeaderTitle: {
//     fontSize: 11,
//     fontWeight: "700",
//     color: "#94A3B8",
//     letterSpacing: 0.8,
//     flex: 1,
//   },

//   editButton: {
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     backgroundColor: PRIMARY_COLOR,
//     paddingHorizontal: 12,
//     paddingVertical: 7,
//     borderRadius: 8,
//     marginLeft: 8,
//   },

//   editButtonText: {
//     fontSize: 12,
//     fontWeight: "700",
//     color: "#FFFFFF",
//     marginLeft: 5,
//   },

//   // PROFILE ITEMS
//   itemContainer: {
//     flexDirection: "row",
//     alignItems: "center",
//     paddingVertical: 12,
//   },

//   itemBorder: {
//     borderBottomWidth: 1,
//     borderBottomColor: "#F1F5F9",
//   },

//   iconBox: {
//     width: 38,
//     height: 38,
//     borderRadius: 10,
//     backgroundColor: "#EFF6FF",
//     justifyContent: "center",
//     alignItems: "center",
//     marginRight: 12,
//   },

//   itemTextContainer: {
//     flex: 1,
//   },

//   itemLabel: {
//     fontSize: 11,
//     color: "#64748B",
//     fontWeight: "500",
//   },

//   itemValue: {
//     fontSize: 14,
//     color: "#0F172A",
//     fontWeight: "600",
//     marginTop: 2,
//   },

//   emptyValue: {
//     color: "#94A3B8",
//     fontWeight: "400",
//     fontStyle: "italic",
//   },

//   // EDIT INPUTS
//   editInputContainer: {
//     flexDirection: "row",
//     alignItems: "center",
//     paddingVertical: 10,
//   },

//   input: {
//     minHeight: 42,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     borderRadius: 9,
//     paddingHorizontal: 10,
//     paddingVertical: Platform.OS === "ios" ? 10 : 6,
//     marginTop: 5,
//     color: "#0F172A",
//     fontSize: 14,
//     backgroundColor: "#FFFFFF",
//   },

//   // ACTION BUTTONS
//   actionButtons: {
//     flexDirection: "row",
//     marginTop: 20,
//     gap: 10,
//   },

//   cancelButton: {
//     flex: 1,
//     minHeight: 46,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     backgroundColor: "#F1F5F9",
//     borderRadius: 10,
//   },

//   cancelButtonText: {
//     color: "#475569",
//     fontSize: 13,
//     fontWeight: "700",
//     marginLeft: 5,
//   },

//   saveButton: {
//     flex: 1.5,
//     minHeight: 46,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     backgroundColor: PRIMARY_COLOR,
//     borderRadius: 10,
//   },

//   saveButtonText: {
//     color: "#FFFFFF",
//     fontSize: 13,
//     fontWeight: "700",
//     marginLeft: 6,
//   },

//   disabledButton: {
//     opacity: 0.7,
//   },
// });

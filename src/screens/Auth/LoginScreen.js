import React, { useState, useEffect } from "react";
import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {BASE_URL, apiFetch} from "../../config/api";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  Alert,
  ScrollView,
  SafeAreaView,
  ActivityIndicator,
  StatusBar,
} from "react-native";
import Ionicons from "react-native-vector-icons/Ionicons";
import AppButton from "../../components/AppButton";
import colors from "../utils/colors";

const PRIMARY_COLOR = colors?.primary || "#4F46E5";

const LoginScreen = ({ navigation }) => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Input Focus States for active dynamic border highlights
  const [emailFocused, setEmailFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);

  // Check saved remember email on mount if available
  useEffect(() => {
    const loadSavedEmail = async () => {
      try {
        const savedEmail = await AsyncStorage.getItem("rememberEmail");
        if (savedEmail) {
          setUsername(savedEmail);
          setRemember(true);
        }
      } catch (e) {
        console.log("Failed to load saved email:", e);
      }
    };
    loadSavedEmail();
  }, []);

  const handleLogin = async () => {
    if (!username.trim() || !password) {
      Alert.alert("Required Fields", "Please enter both email and password.");
      return;
    }

    try {
      setIsLoading(true);
      const response = await axios.post(`${BASE_URL}/Auth/login`, {
        email: username.trim(),
        password: password,
      });

      const user = response.data;

      // Store Auth Session Information safely as strings
      if (user.token) await AsyncStorage.setItem("token", String(user.token));
      if (user.userId !== undefined && user.userId !== null) {
        await AsyncStorage.setItem("userId", String(user.userId));
      }
      if (user.role) await AsyncStorage.setItem("role", String(user.role));
      await AsyncStorage.setItem("fullName", user.fullName || "");
      await AsyncStorage.setItem("email", user.email || "");

      if (
        user.latitude !== null &&
        user.longitude !== null &&
        user.latitude !== undefined &&
        user.longitude !== undefined
      ) {
        await AsyncStorage.setItem("latitude", user.latitude.toString());
        await AsyncStorage.setItem("longitude", user.longitude.toString());
      }

      // Use the canonical Users.account_status value returned by the API.
      const accountStatus = String(
        user.accountStatus || user.roleData?.status || "Active"
      );
      await AsyncStorage.setItem("accountStatus", accountStatus);

      if (remember) {
        await AsyncStorage.setItem("rememberEmail", username.trim());
      } else {
        await AsyncStorage.removeItem("rememberEmail");
      }

      if (accountStatus.toLowerCase() === "blocked") {
        // Never mount a Tutor/Student stack for a blocked account.
        navigation.getParent()?.replace("AccountRestricted");
        return;
      }

      Alert.alert("Success", "Login successful");

      if (user.role === "Admin") {
        navigation.replace("AdminStack");
      } else if (user.role === "Tutor") {
        navigation.replace("TutorStack");
      } else if (user.role === "Student") {
        navigation.replace("StudentStack");
      } else if (user.role === "Parent") {
        navigation.replace("ParentStack");
      } else {
        Alert.alert("Error", "Unknown user role.");
      }
    } catch (error) {
      console.log("FULL ERROR:", error);
      console.log("Response Error:", error.response?.data);

      // Extract serializable error message to avoid Bridge serialization crashes
      const errorMessage =
        error.response?.data?.message ||
        error.message ||
        "Invalid credentials or network issue. Please try again.";

      Alert.alert("Login Failed", String(errorMessage));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.container}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Top Brand Header */}
          <View style={styles.headerContainer}>
            <View style={styles.logoBadgeContainer}>
              <Image
                source={require("../../../assets/images/logo.png")}
                style={styles.logo}
                resizeMode="contain"
              />
            </View>
            <Text style={styles.welcomeTitle}>Welcome Back</Text>
            <Text style={styles.welcomeSubtitle}>
              Sign in to manage your tutoring sessions & schedule
            </Text>
          </View>

          {/* Form Card Surface */}
          <View style={styles.formCard}>
            {/* Email Input Field */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Email Address</Text>
              <View
                style={[
                  styles.inputContainer,
                  emailFocused && styles.inputContainerFocused,
                ]}
              >
                <Ionicons
                  name="mail-outline"
                  size={20}
                  color={emailFocused ? PRIMARY_COLOR : "#94A3B8"}
                  style={styles.inputLeftIcon}
                />
                <TextInput
                  placeholder="name@example.com"
                  value={username}
                  onChangeText={setUsername}
                  style={styles.input}
                  placeholderTextColor="#94A3B8"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  onFocus={() => setEmailFocused(true)}
                  onBlur={() => setEmailFocused(false)}
                  editable={!isLoading}
                />
              </View>
            </View>

            {/* Password Input Field */}
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Password</Text>
              <View
                style={[
                  styles.inputContainer,
                  passwordFocused && styles.inputContainerFocused,
                ]}
              >
                <Ionicons
                  name="lock-closed-outline"
                  size={20}
                  color={passwordFocused ? PRIMARY_COLOR : "#94A3B8"}
                  style={styles.inputLeftIcon}
                />
                <TextInput
                  placeholder="Enter your password"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  style={styles.input}
                  placeholderTextColor="#94A3B8"
                  onFocus={() => setPasswordFocused(true)}
                  onBlur={() => setPasswordFocused(false)}
                  editable={!isLoading}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  style={styles.eyeIconContainer}
                  activeOpacity={0.7}
                  disabled={isLoading}
                >
                  <Ionicons
                    name={showPassword ? "eye-off-outline" : "eye-outline"}
                    size={20}
                    color="#64748B"
                  />
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              onPress={() => navigation.navigate("ForgotPassword")}
              style={styles.forgotBtn}
              disabled={isLoading}
            >
              <Text style={styles.signupBtnText}>Forgot password?</Text>
            </TouchableOpacity>

            {/* Main Action Button */}
            <View style={styles.actionButtonWrapper}>
              {isLoading ? (
                <View style={styles.loadingButton}>
                  <ActivityIndicator size="small" color="#FFFFFF" />
                  <Text style={styles.loadingButtonText}>Signing in...</Text>
                </View>
              ) : (
                <AppButton title="Sign In" onPress={handleLogin} />
              )}
            </View>
          </View>

          {/* Footer Signup Prompt */}
          <View style={styles.footerContainer}>
            <Text style={styles.footerText}>Don't have an account yet?</Text>
            <TouchableOpacity
              onPress={() => navigation.navigate("Role")}
              style={styles.signupBtnWrapper}
              activeOpacity={0.85}
            >
              <Text style={styles.signupBtnText}>Create new account</Text>
              <Ionicons name="arrow-forward" size={16} color={PRIMARY_COLOR} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => navigation.navigate("VerifyStudent")}
              style={styles.signupBtnWrapper}
              activeOpacity={0.85}
            >
              <Ionicons name="shield-checkmark-outline" size={16} color={PRIMARY_COLOR} />
              <Text style={styles.signupBtnText}>Verify a student</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default LoginScreen;

const styles = StyleSheet.create({
  forgotBtn: {
    alignSelf: "flex-end",
    marginBottom: 14,
  },
  safeArea: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 32,
    justify: "center",
  },
  headerContainer: {
    alignItems: "center",
    marginBottom: 28,
  },
  logoBadgeContainer: {
    width: 90,
    height: 90,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 3,
  },
  logo: {
    width: 65,
    height: 65,
  },
  welcomeTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.5,
    textAlign: "center",
  },
  welcomeSubtitle: {
    fontSize: 14,
    color: "#64748B",
    textAlign: "center",
    marginTop: 6,
    lineHeight: 20,
    maxWidth: 280,
  },
  formCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 4,
  },
  inputGroup: {
    marginBottom: 18,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#334155",
    marginBottom: 8,
    letterSpacing: 0.2,
  },
  inputContainer: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    height: 52,
  },
  inputContainerFocused: {
    borderColor: PRIMARY_COLOR,
    backgroundColor: "#FFFFFF",
  },
  inputLeftIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    height: "100%",
    fontSize: 15,
    color: "#0F172A",
    fontWeight: "500",
  },
  eyeIconContainer: {
    padding: 6,
    marginLeft: 4,
  },
  actionButtonWrapper: {
    marginTop: 4,
  },
  loadingButton: {
    height: 50,
    backgroundColor: PRIMARY_COLOR,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    opacity: 0.85,
  },
  loadingButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
  footerContainer: {
    alignItems: "center",
    marginTop: 32,
    gap: 8,
  },
  footerText: {
    fontSize: 14,
    color: "#64748B",
  },
  signupBtnWrapper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  signupBtnText: {
    fontSize: 15,
    fontWeight: "700",
    color: PRIMARY_COLOR,
  },
});



























































// import React, { useState, useEffect } from "react";
// import axios from "axios";
// import AsyncStorage from "@react-native-async-storage/async-storage";
// import { BASE_URL } from "../../config/api";
// import {
//   View,
//   Text,
//   StyleSheet,
//   TouchableOpacity,
//   Image,
//   KeyboardAvoidingView,
//   Platform,
//   TextInput,
//   Alert,
//   ScrollView,
//   SafeAreaView,
//   ActivityIndicator,
//   StatusBar,
// } from "react-native";
// import Ionicons from "react-native-vector-icons/Ionicons";
// import AppButton from "../../components/AppButton";
// import colors from "../utils/colors";

// const PRIMARY_COLOR = colors?.primary || "#4F46E5";

// const LoginScreen = ({ navigation }) => {
//   const [username, setUsername] = useState("");
//   const [password, setPassword] = useState("");
//   const [remember, setRemember] = useState(false);
//   const [showPassword, setShowPassword] = useState(false);
//   const [isLoading, setIsLoading] = useState(false);

//   // Input Focus States for active dynamic border highlights
//   const [emailFocused, setEmailFocused] = useState(false);
//   const [passwordFocused, setPasswordFocused] = useState(false);

//   // Check saved remember email on mount if available
//   useEffect(() => {
//     const loadSavedEmail = async () => {
//       try {
//         const savedEmail = await AsyncStorage.getItem("rememberEmail");
//         if (savedEmail) {
//           setUsername(savedEmail);
//           setRemember(true);
//         }
//       } catch (e) {
//         console.log("Failed to load saved email:", e);
//       }
//     };
//     loadSavedEmail();
//   }, []);

//   const handleLogin = async () => {
//     if (!username.trim() || !password) {
//       Alert.alert("Required Fields", "Please enter both email and password.");
//       return;
//     }

//     try {
//       setIsLoading(true);
//       console.log("Sending:", {
//         email: username.trim(),
//         password: password,
//       });

//       const response = await axios.post(`${BASE_URL}/Auth/login`, {
//         email: username.trim(),
//         password: password,
//       });

//       console.log("Response:", response.data);

//       const user = response.data;

//       // Store Auth Session Information safely as strings
//       if (user.token) await AsyncStorage.setItem("token", String(user.token));
//       if (user.userId !== undefined && user.userId !== null) {
//         await AsyncStorage.setItem("userId", String(user.userId));
//       }
//       if (user.role) await AsyncStorage.setItem("role", String(user.role));
//       await AsyncStorage.setItem("fullName", user.fullName || "");
//       await AsyncStorage.setItem("email", user.email || "");

//       if (
//         user.latitude !== null &&
//         user.longitude !== null &&
//         user.latitude !== undefined &&
//         user.longitude !== undefined
//       ) {
//         await AsyncStorage.setItem("latitude", user.latitude.toString());
//         await AsyncStorage.setItem("longitude", user.longitude.toString());
//       }

//       // Account status (updated backend):
//       // roleData.status is "Approved", "Blocked", etc.
//       // Blocked accounts CAN log in, but their actions are
//       // restricted by the backend APIs.
//       const accountStatus = user.roleData?.status || "";

//       if (accountStatus) {
//         await AsyncStorage.setItem(
//           "accountStatus",
//           String(accountStatus)
//         );
//       }

//       if (remember) {
//         await AsyncStorage.setItem("rememberEmail", username.trim());
//       } else {
//         await AsyncStorage.removeItem("rememberEmail");
//       }

//       if (String(accountStatus).toLowerCase() === "blocked") {
//         Alert.alert(
//           "Account Blocked",
//           "Your account has been blocked by the administrator. " +
//             "You can log in, but most actions are restricted " +
//             "until your account is restored."
//         );
//       } else {
//         Alert.alert("Success", "Login successful");
//       }

//       // Navigate based on Role
//       if (user.role === "Admin") {
//         navigation.replace("AdminStack");
//       } else if (user.role === "Tutor") {
//         navigation.replace("TutorStack");
//       } else if (user.role === "Student") {
//         navigation.replace("StudentStack");
//       } else if (user.role === "Parent") {
//         navigation.replace("ParentStack");
//       } else {
//         Alert.alert("Error", "Unknown user role.");
//       }
//     } catch (error) {
//       console.log("FULL ERROR:", error);
//       console.log("Response Error:", error.response?.data);

//       // Extract serializable error message to avoid Bridge serialization crashes
//       const errorMessage =
//         error.response?.data?.message ||
//         error.message ||
//         "Invalid credentials or network issue. Please try again.";

//       Alert.alert("Login Failed", String(errorMessage));
//     } finally {
//       setIsLoading(false);
//     }
//   };

//   return (
//     <SafeAreaView style={styles.safeArea}>
//       <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />
//       <KeyboardAvoidingView
//         behavior={Platform.OS === "ios" ? "padding" : "height"}
//         style={styles.container}
//       >
//         <ScrollView
//           contentContainerStyle={styles.scrollContent}
//           showsVerticalScrollIndicator={false}
//           keyboardShouldPersistTaps="handled"
//         >
//           {/* Top Brand Header */}
//           <View style={styles.headerContainer}>
//             <View style={styles.logoBadgeContainer}>
//               <Image
//                 source={require("../../../assets/images/logo.png")}
//                 style={styles.logo}
//                 resizeMode="contain"
//               />
//             </View>
//             <Text style={styles.welcomeTitle}>Welcome Back</Text>
//             <Text style={styles.welcomeSubtitle}>
//               Sign in to manage your tutoring sessions & schedule
//             </Text>
//           </View>

//           {/* Form Card Surface */}
//           <View style={styles.formCard}>
//             {/* Email Input Field */}
//             <View style={styles.inputGroup}>
//               <Text style={styles.inputLabel}>Email Address</Text>
//               <View
//                 style={[
//                   styles.inputContainer,
//                   emailFocused && styles.inputContainerFocused,
//                 ]}
//               >
//                 <Ionicons
//                   name="mail-outline"
//                   size={20}
//                   color={emailFocused ? PRIMARY_COLOR : "#94A3B8"}
//                   style={styles.inputLeftIcon}
//                 />
//                 <TextInput
//                   placeholder="name@example.com"
//                   value={username}
//                   onChangeText={setUsername}
//                   style={styles.input}
//                   placeholderTextColor="#94A3B8"
//                   keyboardType="email-address"
//                   autoCapitalize="none"
//                   autoCorrect={false}
//                   onFocus={() => setEmailFocused(true)}
//                   onBlur={() => setEmailFocused(false)}
//                   editable={!isLoading}
//                 />
//               </View>
//             </View>

//             {/* Password Input Field */}
//             <View style={styles.inputGroup}>
//               <Text style={styles.inputLabel}>Password</Text>
//               <View
//                 style={[
//                   styles.inputContainer,
//                   passwordFocused && styles.inputContainerFocused,
//                 ]}
//               >
//                 <Ionicons
//                   name="lock-closed-outline"
//                   size={20}
//                   color={passwordFocused ? PRIMARY_COLOR : "#94A3B8"}
//                   style={styles.inputLeftIcon}
//                 />
//                 <TextInput
//                   placeholder="Enter your password"
//                   value={password}
//                   onChangeText={setPassword}
//                   secureTextEntry={!showPassword}
//                   style={styles.input}
//                   placeholderTextColor="#94A3B8"
//                   onFocus={() => setPasswordFocused(true)}
//                   onBlur={() => setPasswordFocused(false)}
//                   editable={!isLoading}
//                 />
//                 <TouchableOpacity
//                   onPress={() => setShowPassword(!showPassword)}
//                   style={styles.eyeIconContainer}
//                   activeOpacity={0.7}
//                   disabled={isLoading}
//                 >
//                   <Ionicons
//                     name={showPassword ? "eye-off-outline" : "eye-outline"}
//                     size={20}
//                     color="#64748B"
//                   />
//                 </TouchableOpacity>
//               </View>
//             </View>

//             {/* Main Action Button */}
//             <View style={styles.actionButtonWrapper}>
//               {isLoading ? (
//                 <View style={styles.loadingButton}>
//                   <ActivityIndicator size="small" color="#FFFFFF" />
//                   <Text style={styles.loadingButtonText}>Signing in...</Text>
//                 </View>
//               ) : (
//                 <AppButton title="Sign In" onPress={handleLogin} />
//               )}
//             </View>
//           </View>

//           {/* Footer Signup Prompt */}
//           <View style={styles.footerContainer}>
//             <Text style={styles.footerText}>Don't have an account yet?</Text>
//             <TouchableOpacity
//               onPress={() => navigation.navigate("Role")}
//               style={styles.signupBtnWrapper}
//               activeOpacity={0.85}
//             >
//               <Text style={styles.signupBtnText}>Create new account</Text>
//               <Ionicons name="arrow-forward" size={16} color={PRIMARY_COLOR} />
//             </TouchableOpacity>
//           </View>
//         </ScrollView>
//       </KeyboardAvoidingView>
//     </SafeAreaView>
//   );
// };

// export default LoginScreen;

// const styles = StyleSheet.create({
//   safeArea: {
//     flex: 1,
//     backgroundColor: "#F8FAFC",
//   },
//   container: {
//     flex: 1,
//   },
//   scrollContent: {
//     flexGrow: 1,
//     paddingHorizontal: 24,
//     paddingTop: 24,
//     paddingBottom: 32,
//     justify: "center",
//   },
//   headerContainer: {
//     alignItems: "center",
//     marginBottom: 28,
//   },
//   logoBadgeContainer: {
//     width: 90,
//     height: 90,
//     borderRadius: 24,
//     backgroundColor: colors.primary,
//     alignItems: "center",
//     justifyContent: "center",
//     marginBottom: 16,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     shadowColor: "#0F172A",
//     shadowOffset: { width: 0, height: 4 },
//     shadowOpacity: 0.06,
//     shadowRadius: 10,
//     elevation: 3,
//   },
//   logo: {
//     width: 65,
//     height: 65,
//   },
//   welcomeTitle: {
//     fontSize: 26,
//     fontWeight: "800",
//     color: "#0F172A",
//     letterSpacing: -0.5,
//     textAlign: "center",
//   },
//   welcomeSubtitle: {
//     fontSize: 14,
//     color: "#64748B",
//     textAlign: "center",
//     marginTop: 6,
//     lineHeight: 20,
//     maxWidth: 280,
//   },
//   formCard: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 20,
//     padding: 22,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     shadowColor: "#0F172A",
//     shadowOffset: { width: 0, height: 4 },
//     shadowOpacity: 0.05,
//     shadowRadius: 12,
//     elevation: 4,
//   },
//   inputGroup: {
//     marginBottom: 18,
//   },
//   inputLabel: {
//     fontSize: 13,
//     fontWeight: "600",
//     color: "#334155",
//     marginBottom: 8,
//     letterSpacing: 0.2,
//   },
//   inputContainer: {
//     backgroundColor: "#F8FAFC",
//     borderRadius: 12,
//     borderWidth: 1.5,
//     borderColor: "#E2E8F0",
//     paddingHorizontal: 14,
//     flexDirection: "row",
//     alignItems: "center",
//     height: 52,
//   },
//   inputContainerFocused: {
//     borderColor: PRIMARY_COLOR,
//     backgroundColor: "#FFFFFF",
//   },
//   inputLeftIcon: {
//     marginRight: 10,
//   },
//   input: {
//     flex: 1,
//     height: "100%",
//     fontSize: 15,
//     color: "#0F172A",
//     fontWeight: "500",
//   },
//   eyeIconContainer: {
//     padding: 6,
//     marginLeft: 4,
//   },
//   actionButtonWrapper: {
//     marginTop: 4,
//   },
//   loadingButton: {
//     height: 50,
//     backgroundColor: PRIMARY_COLOR,
//     borderRadius: 12,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     gap: 8,
//     opacity: 0.85,
//   },
//   loadingButtonText: {
//     color: "#FFFFFF",
//     fontSize: 16,
//     fontWeight: "600",
//   },
//   footerContainer: {
//     alignItems: "center",
//     marginTop: 32,
//     gap: 8,
//   },
//   footerText: {
//     fontSize: 14,
//     color: "#64748B",
//   },
//   signupBtnWrapper: {
//     flexDirection: "row",
//     alignItems: "center",
//     gap: 6,
//     paddingVertical: 6,
//     paddingHorizontal: 12,
//   },
//   signupBtnText: {
//     fontSize: 15,
//     fontWeight: "700",
//     color: PRIMARY_COLOR,
//   },
// });

















































// // import React, { useEffect, useState } from "react";
// // import {
// //   View,
// //   Text,
// //   StyleSheet,
// //   SafeAreaView,
// //   TouchableOpacity,
// //   ScrollView,
// //   Image,
// //   Alert,
// //   StatusBar,
// // } from "react-native";

// // import Icon from "react-native-vector-icons/MaterialIcons";
// // import DateTimePicker from "@react-native-community/datetimepicker";
// // import colors from "../utils/colors";
// // import AsyncStorage from "@react-native-async-storage/async-storage";
// // import { BASE_URL } from "../../config/api";

// // const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// // const timeSlots = [
// //   "8:00-9:00 am",
// //   "9:00-10:00 am",
// //   "10:00-11:00 am",
// //   "11:00-12:00 pm",
// //   "12:00-1:00 pm",
// //   "1:00-2:00 pm",
// //   "2:00-3:00 pm",
// //   "3:00-4:00 pm",
// //   "4:00-5:00 pm",
// //   "5:00-6:00 pm",
// //   "6:00-7:00 pm",
// //   "7:00-8:00 pm",
// //   "8:00-9:00 pm",
// //   "9:00-10:00 pm",
// // ];

// // const TutorHome = ({ navigation }) => {
// //   // =========================================
// //   // STATES
// //   // =========================================
// //   const [schedule, setSchedule] = useState({});
// //   const [slotStatus, setSlotStatus] = useState({});
// //   const [teachMode, setTeachMode] = useState("full");
// //   const [startDate, setStartDate] = useState(null);
// //   const [endDate, setEndDate] = useState(null);
// //   const [showStartPicker, setShowStartPicker] = useState(false);
// //   const [showEndPicker, setShowEndPicker] = useState(false);
// //   const [notificationCount, setNotificationCount] = useState(0);

// //   // =========================================
// //   // LOAD SCHEDULE ON MOUNT
// //   // =========================================
// //   useEffect(() => {
// //     fetchSchedule();
// //     fetchNotificationCount();
// //   }, []);

// //   // =========================================
// //   // FETCH SCHEDULE
// //   // =========================================
// //   const fetchSchedule = async () => {
// //     try {
// //       const token = await AsyncStorage.getItem("token");
// //       if (!token) return;

// //       const response = await fetch(`${BASE_URL}/Tutor/get-schedule`, {
// //         method: "GET",
// //         headers: {
// //           Authorization: `Bearer ${token}`,
// //         },
// //       });

// //       const data = await response.json();
// //       console.log("FETCHED SCHEDULE:", data);

// //       if (response.ok && Array.isArray(data)) {
// //         const loadedSchedule = {};
// //         const loadedStatus = {};

// //         data.forEach((item) => {
// //           const key = `${item.day}-${item.time}`;
// //           loadedSchedule[key] = true;
// //           loadedStatus[key] = item.slot_status || "green";
// //         });

// //         setSchedule(loadedSchedule);
// //         setSlotStatus(loadedStatus);

// //         const hasShortTime = data.some((x) => x.type === "Short Time");

// //         if (hasShortTime) {
// //           setTeachMode("specific");
// //           if (data[0]?.start_date) {
// //             setStartDate(new Date(data[0].start_date));
// //           }
// //           if (data[0]?.end_date) {
// //             setEndDate(new Date(data[0].end_date));
// //           }
// //         } else {
// //           setTeachMode("full");
// //         }
// //       }
// //     } catch (error) {
// //       console.log("FETCH SCHEDULE ERROR:", error);
// //     }
// //   };

// //   const fetchNotificationCount = async () => {
// //     try {
// //       const token = await AsyncStorage.getItem("token");
// //       if (!token) return;

// //       const response = await fetch(
// //         `${BASE_URL}/Tutor/notification-badge-count`,
// //         {
// //           method: "GET",
// //           headers: {
// //             Authorization: `Bearer ${token}`,
// //           },
// //         }
// //       );

// //       const data = await response.json();
// //       console.log("Notification Count:", data);

// //       if (response.ok) {
// //         setNotificationCount(data.count || 0);
// //       }
// //     } catch (error) {
// //       console.log("Notification Count Error:", error);
// //     }
// //   };

// //   // =========================================
// //   // TOGGLE SLOT
// //   // =========================================
// //   const toggleSlot = (day, time) => {
// //     const key = `${day}-${time}`;
// //     setSchedule((prev) => ({
// //       ...prev,
// //       [key]: !prev[key],
// //     }));
// //   };

// //   // =========================================
// //   // GET SELECTED SLOTS
// //   // =========================================
// //   const getSelectedSlots = () => {
// //     const selected = [];
// //     Object.keys(schedule).forEach((key) => {
// //       if (schedule[key]) {
// //         const parts = key.split("-");
// //         const day = parts[0];
// //         const time = parts.slice(1).join("-");
// //         selected.push({ day, time });
// //       }
// //     });
// //     return selected;
// //   };

// //   // =========================================
// //   // SAVE SCHEDULE
// //   // =========================================
// //   const handleSave = async () => {
// //     try {
// //       const token = await AsyncStorage.getItem("token");

// //       if (!token) {
// //         Alert.alert("Error", "User not logged in");
// //         return;
// //       }

// //       const selectedSlots = getSelectedSlots();

// //       if (selectedSlots.length === 0) {
// //         Alert.alert("Error", "Please select schedule slots");
// //         return;
// //       }

// //       if (teachMode === "specific") {
// //         if (!startDate || !endDate) {
// //           Alert.alert("Error", "Please select start and end date");
// //           return;
// //         }
// //       }

// //       const payload = {
// //         teachType: teachMode,
// //         startDate:
// //           teachMode === "specific" ? startDate.toISOString() : null,
// //         endDate: teachMode === "specific" ? endDate.toISOString() : null,
// //         slots: selectedSlots,
// //       };

// //       console.log("SAVE PAYLOAD:", JSON.stringify(payload));

// //       const response = await fetch(`${BASE_URL}/Tutor/save-schedule`, {
// //         method: "POST",
// //         headers: {
// //           "Content-Type": "application/json",
// //           Authorization: `Bearer ${token}`,
// //         },
// //         body: JSON.stringify(payload),
// //       });

// //       const text = await response.text();
// //       console.log("RAW RESPONSE:", text);

// //       let resData = {};
// //       try {
// //         resData = text ? JSON.parse(text) : {};
// //       } catch {
// //         resData = { message: text };
// //       }

// //       if (response.ok) {
// //         Alert.alert(
// //           "Success",
// //           resData.message || "Schedule saved successfully"
// //         );
// //         await fetchSchedule();
// //       } else {
// //         Alert.alert(
// //           "Error",
// //           resData.message || "Failed to save schedule"
// //         );
// //       }
// //     } catch (error) {
// //       console.log("SAVE ERROR:", error);
// //       Alert.alert("Error", error.message);
// //     }
// //   };

// //   // =========================================
// //   // RENDER CELL
// //   // =========================================
// //   const renderCell = (day, time) => {
// //     const key = `${day}-${time}`;
// //     const selected = schedule[key];
// //     const status = slotStatus[key];

// //     let cellStyle = styles.cell;

// //     if (selected) {
// //       if (status === "red") {
// //         cellStyle = [styles.cell, styles.redCell];
// //       } else if (status === "yellow") {
// //         cellStyle = [styles.cell, styles.yellowCell];
// //       } else {
// //         cellStyle = [styles.cell, styles.greenCell];
// //       }
// //     }

// //     return (
// //       <TouchableOpacity
// //         key={key}
// //         style={cellStyle}
// //         onPress={() => toggleSlot(day, time)}
// //         activeOpacity={0.7}
// //       >
// //         {selected && <Icon name="check" size={12} color="#FFFFFF" />}
// //       </TouchableOpacity>
// //     );
// //   };

// //   return (
// //     <SafeAreaView style={styles.container}>
// //       <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

// //       {/* ================= HEADER ================= */}
// //       <View style={styles.header}>
// //         <TouchableOpacity
// //           onPress={() => navigation.navigate("TutorDrawer")}
// //           style={styles.headerIconBtn}
// //           hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// //         >
// //           <Icon name="menu" size={24} color="#1E293B" />
// //         </TouchableOpacity>

// //         <View style={styles.headerCenter}>
// //           <Image
// //             source={require("../../../assets/images/logo.png")}
// //             style={styles.logoImage}
// //           />
// //           <Text style={styles.logoText}>House of Tutor</Text>
// //         </View>

// //         <View style={styles.notificationWrap}>
// //           <TouchableOpacity
// //             style={styles.headerIconBtn}
// //             onPress={() => navigation.navigate("Notification")}
// //             hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
// //           >
// //             <Icon name="notifications-none" size={24} color="#1E293B" />
// //           </TouchableOpacity>

// //           {notificationCount > 0 && (
// //             <View style={styles.badge}>
// //               <Text style={styles.badgeText}>{notificationCount}</Text>
// //             </View>
// //           )}
// //         </View>
// //       </View>

// //       {/* ================= BODY ================= */}
// //       <ScrollView
// //         style={styles.content}
// //         contentContainerStyle={{ paddingBottom: 110 }}
// //         showsVerticalScrollIndicator={false}
// //       >
// //         {/* <View style={styles.titleContainer}>
// //           <Text style={styles.welcome}>Select Availability</Text>
// //           <Text style={styles.subtitle}>
// //             Tap slots to update your weekly teaching schedule.
// //           </Text>
// //         </View> */}

// //         <View style={styles.titleContainer}>
// //           <Text style={styles.welcome}>Manage Availability</Text>
// //             <Text style={styles.subtitle}>
// //               View and manage your teaching schedule, available timings, and sessions.
// //             </Text>
// //         </View>

// //         {/* ================= TOGGLE ================= */}
// //         {/* <View style={styles.toggleContainer}>
// //           <TouchableOpacity
// //             style={[
// //               styles.toggleBtn,
// //               teachMode === "specific" && styles.toggleActive,
// //             ]}
// //             onPress={() => setTeachMode("specific")}
// //             activeOpacity={0.8}
// //           >
// //             <Text
// //               style={[
// //                 styles.toggleText,
// //                 teachMode === "specific" && styles.toggleActiveText,
// //               ]}
// //             >
// //               Specific Time
// //             </Text>
// //           </TouchableOpacity>

// //           <TouchableOpacity
// //             style={[
// //               styles.toggleBtn,
// //               teachMode === "full" && styles.toggleActive,
// //             ]}
// //             onPress={() => setTeachMode("full")}
// //             activeOpacity={0.8}
// //           >
// //             <Text
// //               style={[
// //                 styles.toggleText,
// //                 teachMode === "full" && styles.toggleActiveText,
// //               ]}
// //             >
// //               Full Time
// //             </Text>
// //           </TouchableOpacity>
// //         </View>*/}

// //         {/* ================= DATE PICKERS ================= */}
// //         {teachMode === "specific" && (
// //           <View style={styles.datePickerContainer}>
// //             <TouchableOpacity
// //               style={styles.dateBox}
// //               onPress={() => setShowStartPicker(true)}
// //               activeOpacity={0.7}
// //             >
// //               <Icon name="calendar-today" size={18} color="#64748B" />
// //               <Text style={styles.dateText}>
// //                 {startDate ? startDate.toDateString() : "Select Start Date"}
// //               </Text>
// //             </TouchableOpacity>

// //             <TouchableOpacity
// //               style={styles.dateBox}
// //               onPress={() => setShowEndPicker(true)}
// //               activeOpacity={0.7}
// //             >
// //               <Icon name="event" size={18} color="#64748B" />
// //               <Text style={styles.dateText}>
// //                 {endDate ? endDate.toDateString() : "Select End Date"}
// //               </Text>
// //             </TouchableOpacity>

// //             {showStartPicker && (
// //               <DateTimePicker
// //                 value={startDate || new Date()}
// //                 mode="date"
// //                 display="calendar"
// //                 onChange={(e, date) => {
// //                   setShowStartPicker(false);
// //                   if (date) setStartDate(date);
// //                 }}
// //               />
// //             )}

// //             {showEndPicker && (
// //               <DateTimePicker
// //                 value={endDate || new Date()}
// //                 mode="date"
// //                 display="calendar"
// //                 onChange={(e, date) => {
// //                   setShowEndPicker(false);
// //                   if (date) setEndDate(date);
// //                 }}
// //               />
// //             )}
// //           </View>
// //         )}

// //         {/* ================= COLOR LEGEND ================= */}
// //         <View style={styles.legendCard}>
// //           <View style={styles.legendItem}>
// //             <View style={[styles.legendDot, styles.greenCell]} />
// //             <Text style={styles.legendText}>Available</Text>
// //           </View>

// //           <View style={styles.legendItem}>
// //             <View style={[styles.legendDot, styles.redCell]} />
// //             <Text style={styles.legendText}>Booked</Text>
// //           </View>

// //           <View style={styles.legendItem}>
// //             <View style={[styles.legendDot, styles.yellowCell]} />
// //             <Text style={styles.legendText}>Rescheduled</Text>
// //           </View>
// //         </View>

// //         {/* ================= SCHEDULE TABLE ================= */}
// //         <View style={styles.card}>
// //           <View style={styles.row}>
// //             <View style={styles.timeHeader} />
// //             {days.map((day) => (
// //               <Text key={day} style={styles.dayHeader}>
// //                 {day}
// //               </Text>
// //             ))}
// //           </View>

// //           {timeSlots.map((time) => (
// //             <View key={time} style={styles.row}>
// //               <Text style={styles.timeText}>{time}</Text>
// //               {days.map((day) => renderCell(day, time))}
// //             </View>
// //           ))}
// //         </View>

// //         {/* ================= BUTTONS ================= */}
// //         <View style={styles.buttonRow}>
// //           <TouchableOpacity
// //             style={styles.primaryBtn}
// //             onPress={handleSave}
// //             activeOpacity={0.8}
// //           >
// //             <Icon name="check-circle" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
// //             <Text style={styles.primaryText}>Save Schedule</Text>
// //           </TouchableOpacity>

// //           <TouchableOpacity
// //             style={styles.secondaryBtn}
// //             onPress={() => {
// //               setSchedule({});
// //               setSlotStatus({});
// //             }}
// //             activeOpacity={0.8}
// //           >
// //             <Text style={styles.secondaryText}>Clear All</Text>
// //           </TouchableOpacity>
// //         </View>
// //       </ScrollView>

// //       {/* ================= BOTTOM NAV ================= */}
// //       <View style={styles.bottomNav}>
// //         <TouchableOpacity style={styles.navItem}>
// //           <Icon name="calendar-month" size={22} color={colors.primary || "#4F46E5"} />
// //           <Text style={styles.activeTab}>Schedule</Text>
// //         </TouchableOpacity>

// //         <TouchableOpacity
// //           style={styles.navItem}
// //           onPress={() => navigation.navigate("TutorStudentRequest")}
// //         >
// //           <Icon name="description" size={22} color="#94A3B8" />
// //           <Text style={styles.inactiveTab}>Request</Text>
// //         </TouchableOpacity>

// //         <TouchableOpacity
// //           style={styles.navItem}
// //           onPress={() => navigation.navigate("TutorTodayClasses")}
// //         >
// //           <Icon name="school" size={22} color="#94A3B8" />
// //           <Text style={styles.inactiveTab}>Today</Text>
// //         </TouchableOpacity>

// //         <TouchableOpacity
// //           style={styles.navItem}
// //           onPress={() => navigation.navigate("TutorAddSubject")}
// //         >
// //           <Icon name="add-box" size={22} color="#94A3B8" />
// //           <Text style={styles.inactiveTab}>Add</Text>
// //         </TouchableOpacity>
// //       </View>
// //     </SafeAreaView>
// //   );
// // };

// // export default TutorHome;

// // const styles = StyleSheet.create({
// //   container: {
// //     flex: 1,
// //     backgroundColor: "#F8FAFC",
// //   },

// //   content: {
// //     flex: 1,
// //   },

// //   /* Header */
// //   header: {
// //     height: 56,
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "space-between",
// //     paddingHorizontal: 16,
// //     backgroundColor: "#FFFFFF",
// //     borderBottomWidth: 1,
// //     borderBottomColor: "#F1F5F9",
// //   },
// //   headerIconBtn: {
// //     width: 36,
// //     height: 36,
// //     borderRadius: 18,
// //     alignItems: "center",
// //     justifyContent: "center",
// //     backgroundColor: "#F8FAFC",
// //   },
// //   headerCenter: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //   },
// //   logoImage: {
// //     width: 28,
// //     height: 28,
// //     resizeMode: "contain",
// //     marginRight: 8,
// //   },
// //   logoText: {
// //     fontSize: 16,
// //     fontWeight: "700",
// //     color: colors.primary || "#4F46E5",
// //     letterSpacing: -0.2,
// //   },
// //   notificationWrap: {
// //     position: "relative",
// //   },
// //   badge: {
// //     position: "absolute",
// //     top: -2,
// //     right: -2,
// //     minWidth: 18,
// //     height: 18,
// //     borderRadius: 9,
// //     backgroundColor: "#EF4444",
// //     justifyContent: "center",
// //     alignItems: "center",
// //     paddingHorizontal: 4,
// //     borderWidth: 1.5,
// //     borderColor: "#FFFFFF",
// //   },
// //   badgeText: {
// //     color: "#FFFFFF",
// //     fontSize: 10,
// //     fontWeight: "700",
// //   },

// //   /* Titles */
// //   titleContainer: {
// //     paddingHorizontal: 16,
// //     paddingTop: 16,
// //     paddingBottom: 8,
// //   },
// //   welcome: {
// //     fontSize: 20,
// //     fontWeight: "800",
// //     color: "#0F172A",
// //     letterSpacing: -0.3,
// //   },
// //   subtitle: {
// //     fontSize: 13,
// //     color: "#64748B",
// //     marginTop: 2,
// //   },

// //   /* Toggle Segmented Control */
// //   toggleContainer: {
// //     flexDirection: "row",
// //     marginHorizontal: 16,
// //     marginVertical: 10,
// //     backgroundColor: "#E2E8F0",
// //     borderRadius: 10,
// //     padding: 3,
// //   },
// //   toggleBtn: {
// //     flex: 1,
// //     paddingVertical: 8,
// //     borderRadius: 8,
// //     alignItems: "center",
// //   },
// //   toggleActive: {
// //     backgroundColor: "#FFFFFF",
// //     shadowColor: "#0F172A",
// //     shadowOffset: { width: 0, height: 1 },
// //     shadowOpacity: 0.1,
// //     shadowRadius: 2,
// //     elevation: 2,
// //   },
// //   toggleText: {
// //     fontSize: 13,
// //     fontWeight: "600",
// //     color: "#64748B",
// //   },
// //   toggleActiveText: {
// //     color: colors.primary || "#4F46E5",
// //   },

// //   /* Date Pickers */
// //   datePickerContainer: {
// //     marginHorizontal: 16,
// //     marginBottom: 8,
// //     gap: 8,
// //   },
// //   dateBox: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     padding: 12,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     borderRadius: 10,
// //     backgroundColor: "#FFFFFF",
// //   },
// //   dateText: {
// //     fontSize: 13,
// //     color: "#334155",
// //     fontWeight: "500",
// //     marginLeft: 10,
// //   },

// //   /* Legend */
// //   legendCard: {
// //     flexDirection: "row",
// //     marginHorizontal: 16,
// //     marginVertical: 8,
// //     padding: 10,
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 10,
// //     borderWidth: 1,
// //     borderColor: "#F1F5F9",
// //     justifyContent: "space-around",
// //     alignItems: "center",
// //   },
// //   legendItem: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //   },
// //   legendDot: {
// //     width: 10,
// //     height: 10,
// //     borderRadius: 5,
// //     marginRight: 6,
// //   },
// //   legendText: {
// //     fontSize: 12,
// //     color: "#475569",
// //     fontWeight: "500",
// //   },

// //   /* Grid Table */
// //   card: {
// //     backgroundColor: "#FFFFFF",
// //     marginHorizontal: 16,
// //     borderRadius: 14,
// //     padding: 10,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     shadowColor: "#0F172A",
// //     shadowOffset: { width: 0, height: 2 },
// //     shadowOpacity: 0.03,
// //     shadowRadius: 6,
// //     elevation: 1,
// //   },
// //   row: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     marginBottom: 3,
// //   },
// //   timeHeader: {
// //     width: 64,
// //   },
// //   dayHeader: {
// //     flex: 1,
// //     textAlign: "center",
// //     fontWeight: "700",
// //     fontSize: 11,
// //     color: "#475569",
// //     paddingBottom: 6,
// //   },
// //   timeText: {
// //     width: 64,
// //     fontSize: 8,
// //     color: "#64748B",
// //     fontWeight: "600",
// //   },
// //   cell: {
// //     flex: 1,
// //     height: 28,
// //     borderRadius: 5,
// //     margin: 1,
// //     backgroundColor: "#F1F5F9",
// //     justifyContent: "center",
// //     alignItems: "center",
// //   },

// //   /* Cell States */
// //   greenCell: {
// //     backgroundColor: "#22C55E",
// //   },
// //   redCell: {
// //     backgroundColor: "#EF4444",
// //   },
// //   yellowCell: {
// //     backgroundColor: "#F59E0B",
// //   },

// //   /* Buttons */
// //   buttonRow: {
// //     flexDirection: "row",
// //     marginHorizontal: 16,
// //     marginTop: 16,
// //     gap: 10,
// //   },
// //   primaryBtn: {
// //     flex: 2,
// //     flexDirection: "row",
// //     backgroundColor: colors.primary || "#4F46E5",
// //     paddingVertical: 12,
// //     borderRadius: 10,
// //     alignItems: "center",
// //     justifyContent: "center",
// //     shadowColor: colors.primary || "#4F46E5",
// //     shadowOffset: { width: 0, height: 4 },
// //     shadowOpacity: 0.2,
// //     shadowRadius: 6,
// //     elevation: 3,
// //   },
// //   secondaryBtn: {
// //     flex: 1,
// //     borderWidth: 1,
// //     borderColor: "#CBD5E1",
// //     paddingVertical: 12,
// //     borderRadius: 10,
// //     alignItems: "center",
// //     justifyContent: "center",
// //     backgroundColor: "#FFFFFF",
// //   },
// //   primaryText: {
// //     color: "#FFFFFF",
// //     fontWeight: "700",
// //     fontSize: 14,
// //   },
// //   secondaryText: {
// //     color: "#475569",
// //     fontWeight: "600",
// //     fontSize: 14,
// //   },

// //   /* Bottom Navigation */
// //   bottomNav: {
// //     position: "absolute",
// //     bottom: 0,
// //     width: "100%",
// //     flexDirection: "row",
// //     justifyContent: "space-around",
// //     paddingVertical: 10,
// //     backgroundColor: "#FFFFFF",
// //     borderTopWidth: 1,
// //     borderTopColor: "#E2E8F0",
// //   },
// //   navItem: {
// //     alignItems: "center",
// //   },
// //   activeTab: {
// //     fontSize: 11,
// //     fontWeight: "700",
// //     color: colors.primary || "#4F46E5",
// //     marginTop: 2,
// //   },
// //   inactiveTab: {
// //     fontSize: 11,
// //     fontWeight: "500",
// //     color: "#94A3B8",
// //     marginTop: 2,
// //   },
// // });

















































// // import React, { useState, useEffect } from "react";
// // import axios from "axios";
// // import AsyncStorage from "@react-native-async-storage/async-storage";
// // import { BASE_URL } from "../../config/api";
// // import {
// //   View,
// //   Text,
// //   StyleSheet,
// //   TouchableOpacity,
// //   Image,
// //   KeyboardAvoidingView,
// //   Platform,
// //   TextInput,
// //   Alert,
// //   ScrollView,
// //   SafeAreaView,
// //   ActivityIndicator,
// //   StatusBar,
// // } from "react-native";
// // import Ionicons from "react-native-vector-icons/Ionicons";
// // import AppButton from "../../components/AppButton";
// // import colors from "../utils/colors";

// // const PRIMARY_COLOR = colors?.primary || "#4F46E5";

// // const LoginScreen = ({ navigation }) => {
// //   const [username, setUsername] = useState("");
// //   const [password, setPassword] = useState("");
// //   const [remember, setRemember] = useState(false);
// //   const [showPassword, setShowPassword] = useState(false);
// //   const [isLoading, setIsLoading] = useState(false);

// //   // Input Focus States for active dynamic border highlights
// //   const [emailFocused, setEmailFocused] = useState(false);
// //   const [passwordFocused, setPasswordFocused] = useState(false);

// //   // Check saved remember email on mount if available
// //   useEffect(() => {
// //     const loadSavedEmail = async () => {
// //       try {
// //         const savedEmail = await AsyncStorage.getItem("rememberEmail");
// //         if (savedEmail) {
// //           setUsername(savedEmail);
// //           setRemember(true);
// //         }
// //       } catch (e) {
// //         console.log("Failed to load saved email:", e);
// //       }
// //     };
// //     loadSavedEmail();
// //   }, []);

// //   const handleLogin = async () => {
// //     if (!username.trim() || !password) {
// //       Alert.alert("Required Fields", "Please enter both email and password.");
// //       return;
// //     }

// //     try {
// //       setIsLoading(true);
// //       console.log("Sending:", {
// //         email: username.trim(),
// //         password: password,
// //       });

// //       const response = await axios.post(`${BASE_URL}/Auth/login`, {
// //         email: username.trim(),
// //         password: password,
// //       });

// //       console.log("Response:", response.data);

// //       const user = response.data;

// //       // Store Auth Session Information safely as strings
// //       if (user.token) await AsyncStorage.setItem("token", String(user.token));
// //       if (user.userId !== undefined && user.userId !== null) {
// //         await AsyncStorage.setItem("userId", String(user.userId));
// //       }
// //       if (user.role) await AsyncStorage.setItem("role", String(user.role));
// //       await AsyncStorage.setItem("fullName", user.fullName || "");
// //       await AsyncStorage.setItem("email", user.email || "");

// //       if (
// //         user.latitude !== null &&
// //         user.longitude !== null &&
// //         user.latitude !== undefined &&
// //         user.longitude !== undefined
// //       ) {
// //         await AsyncStorage.setItem("latitude", user.latitude.toString());
// //         await AsyncStorage.setItem("longitude", user.longitude.toString());
// //       }

// //       if (remember) {
// //         await AsyncStorage.setItem("rememberEmail", username.trim());
// //       } else {
// //         await AsyncStorage.removeItem("rememberEmail");
// //       }

// //       Alert.alert("Success", "Login successful");

// //       // Navigate based on Role
// //       if (user.role === "Admin") {
// //         navigation.replace("AdminStack");
// //       } else if (user.role === "Tutor") {
// //         navigation.replace("TutorStack");
// //       } else if (user.role === "Student") {
// //         navigation.replace("StudentStack");
// //       } else if (user.role === "Parent") {
// //         navigation.replace("ParentStack");
// //       } else {
// //         Alert.alert("Error", "Unknown user role.");
// //       }
// //     } catch (error) {
// //       console.log("FULL ERROR:", error);
// //       console.log("Response Error:", error.response?.data);

// //       // Extract serializable error message to avoid Bridge serialization crashes
// //       const errorMessage =
// //         error.response?.data?.message ||
// //         error.message ||
// //         "Invalid credentials or network issue. Please try again.";

// //       Alert.alert("Login Failed", String(errorMessage));
// //     } finally {
// //       setIsLoading(false);
// //     }
// //   };

// //   return (
// //     <SafeAreaView style={styles.safeArea}>
// //       <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />
// //       <KeyboardAvoidingView
// //         behavior={Platform.OS === "ios" ? "padding" : "height"}
// //         style={styles.container}
// //       >
// //         <ScrollView
// //           contentContainerStyle={styles.scrollContent}
// //           showsVerticalScrollIndicator={false}
// //           keyboardShouldPersistTaps="handled"
// //         >
// //           {/* Top Brand Header */}
// //           <View style={styles.headerContainer}>
// //             <View style={styles.logoBadgeContainer}>
// //               <Image
// //                 source={require("../../../assets/images/logo.png")}
// //                 style={styles.logo}
// //                 resizeMode="contain"
// //               />
// //             </View>
// //             <Text style={styles.welcomeTitle}>Welcome Back</Text>
// //             <Text style={styles.welcomeSubtitle}>
// //               Sign in to manage your tutoring sessions & schedule
// //             </Text>
// //           </View>

// //           {/* Form Card Surface */}
// //           <View style={styles.formCard}>
// //             {/* Email Input Field */}
// //             <View style={styles.inputGroup}>
// //               <Text style={styles.inputLabel}>Email Address</Text>
// //               <View
// //                 style={[
// //                   styles.inputContainer,
// //                   emailFocused && styles.inputContainerFocused,
// //                 ]}
// //               >
// //                 <Ionicons
// //                   name="mail-outline"
// //                   size={20}
// //                   color={emailFocused ? PRIMARY_COLOR : "#94A3B8"}
// //                   style={styles.inputLeftIcon}
// //                 />
// //                 <TextInput
// //                   placeholder="name@example.com"
// //                   value={username}
// //                   onChangeText={setUsername}
// //                   style={styles.input}
// //                   placeholderTextColor="#94A3B8"
// //                   keyboardType="email-address"
// //                   autoCapitalize="none"
// //                   autoCorrect={false}
// //                   onFocus={() => setEmailFocused(true)}
// //                   onBlur={() => setEmailFocused(false)}
// //                   editable={!isLoading}
// //                 />
// //               </View>
// //             </View>

// //             {/* Password Input Field */}
// //             <View style={styles.inputGroup}>
// //               <Text style={styles.inputLabel}>Password</Text>
// //               <View
// //                 style={[
// //                   styles.inputContainer,
// //                   passwordFocused && styles.inputContainerFocused,
// //                 ]}
// //               >
// //                 <Ionicons
// //                   name="lock-closed-outline"
// //                   size={20}
// //                   color={passwordFocused ? PRIMARY_COLOR : "#94A3B8"}
// //                   style={styles.inputLeftIcon}
// //                 />
// //                 <TextInput
// //                   placeholder="Enter your password"
// //                   value={password}
// //                   onChangeText={setPassword}
// //                   secureTextEntry={!showPassword}
// //                   style={styles.input}
// //                   placeholderTextColor="#94A3B8"
// //                   onFocus={() => setPasswordFocused(true)}
// //                   onBlur={() => setPasswordFocused(false)}
// //                   editable={!isLoading}
// //                 />
// //                 <TouchableOpacity
// //                   onPress={() => setShowPassword(!showPassword)}
// //                   style={styles.eyeIconContainer}
// //                   activeOpacity={0.7}
// //                   disabled={isLoading}
// //                 >
// //                   <Ionicons
// //                     name={showPassword ? "eye-off-outline" : "eye-outline"}
// //                     size={20}
// //                     color="#64748B"
// //                   />
// //                 </TouchableOpacity>
// //               </View>
// //             </View>

// //             {/* Main Action Button */}
// //             <View style={styles.actionButtonWrapper}>
// //               {isLoading ? (
// //                 <View style={styles.loadingButton}>
// //                   <ActivityIndicator size="small" color="#FFFFFF" />
// //                   <Text style={styles.loadingButtonText}>Signing in...</Text>
// //                 </View>
// //               ) : (
// //                 <AppButton title="Sign In" onPress={handleLogin} />
// //               )}
// //             </View>
// //           </View>

// //           {/* Footer Signup Prompt */}
// //           <View style={styles.footerContainer}>
// //             <Text style={styles.footerText}>Don't have an account yet?</Text>
// //             <TouchableOpacity
// //               onPress={() => navigation.navigate("Role")}
// //               style={styles.signupBtnWrapper}
// //               activeOpacity={0.85}
// //             >
// //               <Text style={styles.signupBtnText}>Create new account</Text>
// //               <Ionicons name="arrow-forward" size={16} color={PRIMARY_COLOR} />
// //             </TouchableOpacity>
// //           </View>
// //         </ScrollView>
// //       </KeyboardAvoidingView>
// //     </SafeAreaView>
// //   );
// // };

// // export default LoginScreen;

// // const styles = StyleSheet.create({
// //   safeArea: {
// //     flex: 1,
// //     backgroundColor: "#F8FAFC",
// //   },
// //   container: {
// //     flex: 1,
// //   },
// //   scrollContent: {
// //     flexGrow: 1,
// //     paddingHorizontal: 24,
// //     paddingTop: 24,
// //     paddingBottom: 32,
// //     justify: "center",
// //   },
// //   headerContainer: {
// //     alignItems: "center",
// //     marginBottom: 28,
// //   },
// //   logoBadgeContainer: {
// //     width: 90,
// //     height: 90,
// //     borderRadius: 24,
// //     backgroundColor: colors.primary,
// //     alignItems: "center",
// //     justifyContent: "center",
// //     marginBottom: 16,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     shadowColor: "#0F172A",
// //     shadowOffset: { width: 0, height: 4 },
// //     shadowOpacity: 0.06,
// //     shadowRadius: 10,
// //     elevation: 3,
// //   },
// //   logo: {
// //     width: 65,
// //     height: 65,
// //   },
// //   welcomeTitle: {
// //     fontSize: 26,
// //     fontWeight: "800",
// //     color: "#0F172A",
// //     letterSpacing: -0.5,
// //     textAlign: "center",
// //   },
// //   welcomeSubtitle: {
// //     fontSize: 14,
// //     color: "#64748B",
// //     textAlign: "center",
// //     marginTop: 6,
// //     lineHeight: 20,
// //     maxWidth: 280,
// //   },
// //   formCard: {
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 20,
// //     padding: 22,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     shadowColor: "#0F172A",
// //     shadowOffset: { width: 0, height: 4 },
// //     shadowOpacity: 0.05,
// //     shadowRadius: 12,
// //     elevation: 4,
// //   },
// //   inputGroup: {
// //     marginBottom: 18,
// //   },
// //   inputLabel: {
// //     fontSize: 13,
// //     fontWeight: "600",
// //     color: "#334155",
// //     marginBottom: 8,
// //     letterSpacing: 0.2,
// //   },
// //   inputContainer: {
// //     backgroundColor: "#F8FAFC",
// //     borderRadius: 12,
// //     borderWidth: 1.5,
// //     borderColor: "#E2E8F0",
// //     paddingHorizontal: 14,
// //     flexDirection: "row",
// //     alignItems: "center",
// //     height: 52,
// //   },
// //   inputContainerFocused: {
// //     borderColor: PRIMARY_COLOR,
// //     backgroundColor: "#FFFFFF",
// //   },
// //   inputLeftIcon: {
// //     marginRight: 10,
// //   },
// //   input: {
// //     flex: 1,
// //     height: "100%",
// //     fontSize: 15,
// //     color: "#0F172A",
// //     fontWeight: "500",
// //   },
// //   eyeIconContainer: {
// //     padding: 6,
// //     marginLeft: 4,
// //   },
// //   actionButtonWrapper: {
// //     marginTop: 4,
// //   },
// //   loadingButton: {
// //     height: 50,
// //     backgroundColor: PRIMARY_COLOR,
// //     borderRadius: 12,
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "center",
// //     gap: 8,
// //     opacity: 0.85,
// //   },
// //   loadingButtonText: {
// //     color: "#FFFFFF",
// //     fontSize: 16,
// //     fontWeight: "600",
// //   },
// //   footerContainer: {
// //     alignItems: "center",
// //     marginTop: 32,
// //     gap: 8,
// //   },
// //   footerText: {
// //     fontSize: 14,
// //     color: "#64748B",
// //   },
// //   signupBtnWrapper: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     gap: 6,
// //     paddingVertical: 6,
// //     paddingHorizontal: 12,
// //   },
// //   signupBtnText: {
// //     fontSize: 15,
// //     fontWeight: "700",
// //     color: PRIMARY_COLOR,
// //   },
// // });

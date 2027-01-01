import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  Image,
  StatusBar,
  Platform,
  ScrollView,
} from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import colors from "../utils/colors";
import { logout } from "../../services/session";
import { useDateChangeAllowed } from "../../services/limits";

const MENU_ITEMS = [
  {
    label: "Study Material",
    icon: "folder-open",
    route: "StudentMaterials",
    description: "Files shared by your tutors",
  },
  {
    label: "Help Center",
    icon: "help-outline",
    route: "HelpCenter",
    description: "Common questions and support tickets",
  },
  {
    label: "Notification Settings",
    icon: "notifications-none",
    route: "NotificationSettings",
    description: "Choose which notifications you get",
  },
  {
    label: "Announcements",
    icon: "campaign",
    route: "Announcements",
    description: "Messages from the admin",
  },
  {
    label: "Change Password",
    icon: "lock-outline",
    route: "ChangePassword",
    description: "Choose a new password for your account",
  },
  {
    label: "My Profile",
    icon: "person-outline",
    route: "StudentProfile",
    description: "View and edit your personal details",
  },
  {
    label: "My Tutor",
    icon: "school",
    route: "MyTutor",
    description: "View your assigned tutor profile",
  },
  {
    label: "Favourite Tutors",
    icon: "favorite-border",
    route: "StudentFavouriteTutors",
    description: "Tutors you saved with the heart icon",
  },
  {
    label: "Session History",
    icon: "history",
    route: "StudentHistory",
    description: "Past learning sessions and records",
  },
  {
    label: "Today Classes",
    icon: "event-note",
    route: "TodayClasses",
    description: "Manage your daily class schedule",
  },
  {
    label: "My Fee",
    icon: "account-balance-wallet",
    route: "StudentFee",
    description: "View and manage your course fee",
  },
  {
    label: "Assignments",
    icon: "upload-file",
    route: "StudentAssignments",
    description: "View, submit and download",
  },
  {
    label: "Assessments & Results",
    icon: "assignment",
    route: "StudentAssessments",
    description: "Quizzes, assignments, exams and results",
  },
  {
    label: "Final Quizzes",
    icon: "quiz",
    route: "StudentFinalQuizzes",
    description: "Course completion quizzes and results",
  },
  {
    label: "My Certificates",
    icon: "workspace-premium",
    route: "MyCertificates",
    description: "View and download your certificates",
  },
  {
    label: "My Lessons",
    icon: "menu-book",
    route: "StudentLessons",
    description: "Lesson plans, objectives and topic progress",
  },
  {
    label: "Topics and Tasks",
    icon: "list-alt",
    route: "SubjectTopics",
    description: "Subject topics, your own topics and their tasks",
  },
  {
    label: "Smart Study Plan",
    icon: "event-available",
    route: "StudyPlan",
    description: "Daily study tasks, weak topics and progress",
  },
  {
    label: "My Learning Goals",
    icon: "flag",
    route: "LearningGoals",
    description: "Weekly and monthly targets, progress and badges",
  },
  {
    label: "My Performance",
    icon: "insights",
    route: "StudentPerformance",
    description: "Attendance, marks and learning progress",
  },
  {
    label: "My Attendance",
    icon: "fact-check",
    route: "MyAttendance",
    description: "Your LT group attendance and missed topics",
  },
  {
    label: "Verify Attendance",
    icon: "task-alt",
    route: "StudentAttendanceVerify",
    description: "Confirm or reject the attendance your tutor submitted",
  },
  {
    label: "Attendance History",
    icon: "history",
    route: "StudentAttendanceHistory",
    description: "Group and individual classes with the topics covered",
  },
  {
    label: "Topic Help",
    icon: "help-outline",
    route: "TopicStudy",
    description: "Ask a tutor to teach one topic of your course",
  },
  {
    label: "Make-Up Classes",
    icon: "event-repeat",
    route: "MakeupList",
    description: "Classes scheduled to cover the topics you missed",
  },
  {
    label: "Friend List",
    icon: "people-outline",
    route: "StudentFriendList",
    description: "Connect and interact with peers",
  },
  {
    label: "Recommendations",
    icon: "thumb-up",
    route: "StudentRecommendations",
    description: "Tutors recommended by students, and requests to you",
  },
  {
    label: "Student Group",
    icon: "groups", // Valid MaterialIcons names: "groups", "group", "school", "people"
    route: "StudentGroup",
    description: "Find your tribe: Join study circles, share ideas, and grow together",
  },
  {
    label: "Feedback & Ratings",
    icon: "star",
    route: "MyFeedback",
    description: "See your ratings and rate your tutors",
  },
  {
    label: "Complaints",
    icon: "report-problem",
    route: "StudentComplaints",
    description: "Submit a complaint and follow Admin review",
  },
  {
    label: "Class Reminders",
    icon: "alarm",
    route: "StudentClassReminders",
    description: "See upcoming class reminders and acknowledge them",
  },
  {
    label: "Cancellation Requests",
    icon: "event-busy",
    route: "StudentCancellationRequests",
    description: "Track your class cancellation requests and decisions",
  },
  {
    label: "Tutor Replacement",
    icon: "swap-horiz",
    route: "StudentTutorReplacement",
    description: "Request a new tutor and track the transfer status",
  },
];

// Shown only while the Admin lets users change the app's date.
const DATE_ITEM = {
  label: "Change App Date",
  icon: "edit-calendar",
  route: "AppDate",
  description: "Use another date and time on this phone",
};

const StudentDrawer = ({ navigation }) => {
  const dateChangeAllowed = useDateChangeAllowed();
  const primaryColor = colors?.primary || "#4F46E5";

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: primaryColor }]}>
      <StatusBar barStyle="light-content" backgroundColor={primaryColor} />

      {/* BRANDING HEADER */}
      <View style={styles.header}>
        <View style={styles.headerBrand}>
          <View style={styles.logoWrapper}>
            <Image
              source={require("../../../assets/images/logo.png")}
              style={styles.logoImg}
            />
          </View>
          <View style={styles.brandTitleGroup}>
            <Text style={styles.logoText}>House of Tutor</Text>
            <Text style={styles.logoTagline}>Your learning companion</Text>
          </View>
        </View>

        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.closeBtn}
          activeOpacity={0.7}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Icon name="close" size={20} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* DRAWER SHEET */}
      <View style={styles.drawerSheet}>
        {/* VERTICAL ONLY SCROLL VIEW */}
        <ScrollView
          style={styles.scrollContainer}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          bounces={true}
        >
          <Text style={styles.sectionLabel}>NAVIGATION</Text>

          {/* MENU ITEMS LIST */}
          <View style={styles.menuList}>
            {[...MENU_ITEMS, ...(dateChangeAllowed ? [DATE_ITEM] : [])].map((item) => (
              <TouchableOpacity
                key={item.route}
                style={styles.menuItem}
                onPress={() => navigation.navigate(item.route)}
                activeOpacity={0.75}
              >
                <View
                  style={[
                    styles.menuIconWrapper,
                    { backgroundColor: `${primaryColor}12` },
                  ]}
                >
                  <Icon name={item.icon} size={22} color={primaryColor} />
                </View>

                <View style={styles.menuTextGroup}>
                  <Text style={styles.menuLabel}>{item.label}</Text>
                  <Text style={styles.menuDesc}>{item.description}</Text>
                </View>

                <Icon name="chevron-right" size={20} color="#CBD5E1" />
              </TouchableOpacity>
            ))}
          </View>

          {/* FOOTER / LOGOUT */}
          <View style={styles.footer}>
            <TouchableOpacity
              style={styles.logoutBtn}
              onPress={() => logout(navigation)}
              activeOpacity={0.75}
            >
              <View style={styles.logoutIconWrapper}>
                <Icon name="logout" size={20} color="#EF4444" />
              </View>
              <View style={styles.menuTextGroup}>
                <Text style={styles.logoutText}>Log Out</Text>
                <Text style={styles.logoutSubtext}>Sign out of your account</Text>
              </View>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
};

export default StudentDrawer;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  // ── HEADER ─────────────────────────────
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: Platform.OS === "android" ? 36 : 16,
    paddingBottom: 24,
  },

  headerBrand: {
    flexDirection: "row",
    alignItems: "center",
  },

  logoWrapper: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.3)",
  },

  logoImg: {
    width: 28,
    height: 28,
    resizeMode: "contain",
  },

  brandTitleGroup: {
    marginLeft: 14,
  },

  logoText: {
    fontSize: 18,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: -0.3,
  },

  logoTagline: {
    fontSize: 12,
    color: "rgba(255, 255, 255, 0.8)",
    marginTop: 2,
    fontWeight: "500",
  },

  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.3)",
  },

  // ── DRAWER SHEET ───────────────────────
  drawerSheet: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: "hidden",
  },

  scrollContainer: {
    flex: 1,
  },

  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: Platform.OS === "ios" ? 30 : 28,
  },

  sectionLabel: {
    fontSize: 11,
    fontWeight: "800",
    color: "#94A3B8",
    letterSpacing: 1.2,
    marginLeft: 4,
    marginBottom: 14,
  },

  // ── MENU ITEMS ─────────────────────────
  menuList: {
    gap: 12,
  },

  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },

  menuIconWrapper: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },

  menuTextGroup: {
    flex: 1,
  },

  menuLabel: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
    letterSpacing: -0.2,
  },

  menuDesc: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
    fontWeight: "400",
  },

  // ── FOOTER & LOGOUT ────────────────────
  footer: {
    marginTop: 24,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
  },

  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF2F2",
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: "#FEE2E2",
  },

  logoutIconWrapper: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: "#FEE2E2",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },

  logoutText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#EF4444",
  },

  logoutSubtext: {
    fontSize: 12,
    color: "#F87171",
    marginTop: 2,
  },
});

















































// import React from "react";
// import {
//   View,
//   Text,
//   StyleSheet,
//   TouchableOpacity,
//   SafeAreaView,
//   Image,
//   StatusBar,
//   Platform,
//   ScrollView,
// } from "react-native";
// import Icon from "react-native-vector-icons/MaterialIcons";
// import colors from "../utils/colors";

// const MENU_ITEMS = [
//   {
//     label: "My Profile",
//     icon: "person-outline",
//     route: "StudentProfile",
//     description: "View and edit your personal details",
//   },
//   {
//     label: "My Tutor",
//     icon: "school",
//     route: "MyTutor",
//     description: "View your assigned tutor profile",
//   },
//   {
//     label: "Favourite Tutors",
//     icon: "favorite-border",
//     route: "StudentFavouriteTutors",
//     description: "Tutors you saved with the heart icon",
//   },
//   {
//     label: "Session History",
//     icon: "history",
//     route: "StudentHistory",
//     description: "Past learning sessions and records",
//   },
//   {
//     label: "Today Classes",
//     icon: "event-note",
//     route: "TodayClasses",
//     description: "Manage your daily class schedule",
//   },
//   {
//     label: "My Fee",
//     icon: "account-balance-wallet",
//     route: "StudentFee",
//     description: "View and manage your course fee",
//   },
//   {
//     label: "My Performance",
//     icon: "insights",
//     route: "StudentPerformance",
//     description: "Attendance, marks and learning progress",
//   },
//   {
//     label: "Friend List",
//     icon: "people-outline",
//     route: "StudentFriendList",
//     description: "Connect and interact with peers",
//   },
//   {
//     label: "Student Group",
//     icon: "groups", // Valid MaterialIcons names: "groups", "group", "school", "people"
//     route: "StudentGroup",
//     description: "Find your tribe: Join study circles, share ideas, and grow together",
//   },
//   {
//     label: "Complaints",
//     icon: "report-problem",
//     route: "StudentComplaints",
//     description: "Submit a complaint and follow Admin review",
//   },
//   {
//     label: "Class Reminders",
//     icon: "alarm",
//     route: "StudentClassReminders",
//     description: "See upcoming class reminders and acknowledge them",
//   },
//   {
//     label: "Cancellation Requests",
//     icon: "event-busy",
//     route: "StudentCancellationRequests",
//     description: "Track your class cancellation requests and decisions",
//   },
// ];

// const StudentDrawer = ({ navigation }) => {
//   const primaryColor = colors?.primary || "#4F46E5";

//   return (
//     <SafeAreaView style={[styles.container, { backgroundColor: primaryColor }]}>
//       <StatusBar barStyle="light-content" backgroundColor={primaryColor} />

//       {/* BRANDING HEADER */}
//       <View style={styles.header}>
//         <View style={styles.headerBrand}>
//           <View style={styles.logoWrapper}>
//             <Image
//               source={require("../../../assets/images/logo.png")}
//               style={styles.logoImg}
//             />
//           </View>
//           <View style={styles.brandTitleGroup}>
//             <Text style={styles.logoText}>House of Tutor</Text>
//             <Text style={styles.logoTagline}>Your learning companion</Text>
//           </View>
//         </View>

//         <TouchableOpacity
//           onPress={() => navigation.goBack()}
//           style={styles.closeBtn}
//           activeOpacity={0.7}
//           hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
//         >
//           <Icon name="close" size={20} color="#FFFFFF" />
//         </TouchableOpacity>
//       </View>

//       {/* DRAWER SHEET */}
//       <View style={styles.drawerSheet}>
//         {/* VERTICAL ONLY SCROLL VIEW */}
//         <ScrollView
//           style={styles.scrollContainer}
//           contentContainerStyle={styles.scrollContent}
//           showsVerticalScrollIndicator={false}
//           bounces={true}
//         >
//           <Text style={styles.sectionLabel}>NAVIGATION</Text>

//           {/* MENU ITEMS LIST */}
//           <View style={styles.menuList}>
//             {MENU_ITEMS.map((item) => (
//               <TouchableOpacity
//                 key={item.route}
//                 style={styles.menuItem}
//                 onPress={() => navigation.navigate(item.route)}
//                 activeOpacity={0.75}
//               >
//                 <View
//                   style={[
//                     styles.menuIconWrapper,
//                     { backgroundColor: `${primaryColor}12` },
//                   ]}
//                 >
//                   <Icon name={item.icon} size={22} color={primaryColor} />
//                 </View>

//                 <View style={styles.menuTextGroup}>
//                   <Text style={styles.menuLabel}>{item.label}</Text>
//                   <Text style={styles.menuDesc}>{item.description}</Text>
//                 </View>

//                 <Icon name="chevron-right" size={20} color="#CBD5E1" />
//               </TouchableOpacity>
//             ))}
//           </View>

//           {/* FOOTER / LOGOUT */}
//           <View style={styles.footer}>
//             <TouchableOpacity
//               style={styles.logoutBtn}
//               onPress={() => navigation.navigate("AuthStack")}
//               activeOpacity={0.75}
//             >
//               <View style={styles.logoutIconWrapper}>
//                 <Icon name="logout" size={20} color="#EF4444" />
//               </View>
//               <View style={styles.menuTextGroup}>
//                 <Text style={styles.logoutText}>Log Out</Text>
//                 <Text style={styles.logoutSubtext}>Sign out of your account</Text>
//               </View>
//             </TouchableOpacity>
//           </View>
//         </ScrollView>
//       </View>
//     </SafeAreaView>
//   );
// };

// export default StudentDrawer;

// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//   },

//   // ── HEADER ─────────────────────────────
//   header: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//     paddingHorizontal: 24,
//     paddingTop: Platform.OS === "android" ? 36 : 16,
//     paddingBottom: 24,
//   },

//   headerBrand: {
//     flexDirection: "row",
//     alignItems: "center",
//   },

//   logoWrapper: {
//     width: 46,
//     height: 46,
//     borderRadius: 14,
//     backgroundColor: "rgba(255, 255, 255, 0.2)",
//     alignItems: "center",
//     justifyContent: "center",
//     borderWidth: 1,
//     borderColor: "rgba(255, 255, 255, 0.3)",
//   },

//   logoImg: {
//     width: 28,
//     height: 28,
//     resizeMode: "contain",
//   },

//   brandTitleGroup: {
//     marginLeft: 14,
//   },

//   logoText: {
//     fontSize: 18,
//     fontWeight: "800",
//     color: "#FFFFFF",
//     letterSpacing: -0.3,
//   },

//   logoTagline: {
//     fontSize: 12,
//     color: "rgba(255, 255, 255, 0.8)",
//     marginTop: 2,
//     fontWeight: "500",
//   },

//   closeBtn: {
//     width: 38,
//     height: 38,
//     borderRadius: 12,
//     backgroundColor: "rgba(255, 255, 255, 0.2)",
//     alignItems: "center",
//     justifyContent: "center",
//     borderWidth: 1,
//     borderColor: "rgba(255, 255, 255, 0.3)",
//   },

//   // ── DRAWER SHEET ───────────────────────
//   drawerSheet: {
//     flex: 1,
//     backgroundColor: "#F8FAFC",
//     borderTopLeftRadius: 28,
//     borderTopRightRadius: 28,
//     overflow: "hidden",
//   },

//   scrollContainer: {
//     flex: 1,
//   },

//   scrollContent: {
//     paddingHorizontal: 20,
//     paddingTop: 24,
//     paddingBottom: Platform.OS === "ios" ? 30 : 28,
//   },

//   sectionLabel: {
//     fontSize: 11,
//     fontWeight: "800",
//     color: "#94A3B8",
//     letterSpacing: 1.2,
//     marginLeft: 4,
//     marginBottom: 14,
//   },

//   // ── MENU ITEMS ─────────────────────────
//   menuList: {
//     gap: 12,
//   },

//   menuItem: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#FFFFFF",
//     borderRadius: 16,
//     paddingVertical: 12,
//     paddingHorizontal: 16,
//     borderWidth: 1,
//     borderColor: "#F1F5F9",
//     shadowColor: "#0F172A",
//     shadowOffset: { width: 0, height: 2 },
//     shadowOpacity: 0.04,
//     shadowRadius: 6,
//     elevation: 2,
//   },

//   menuIconWrapper: {
//     width: 42,
//     height: 42,
//     borderRadius: 12,
//     alignItems: "center",
//     justifyContent: "center",
//     marginRight: 14,
//   },

//   menuTextGroup: {
//     flex: 1,
//   },

//   menuLabel: {
//     fontSize: 15,
//     fontWeight: "700",
//     color: "#0F172A",
//     letterSpacing: -0.2,
//   },

//   menuDesc: {
//     fontSize: 12,
//     color: "#64748B",
//     marginTop: 2,
//     fontWeight: "400",
//   },

//   // ── FOOTER & LOGOUT ────────────────────
//   footer: {
//     marginTop: 24,
//     paddingTop: 12,
//     borderTopWidth: 1,
//     borderTopColor: "#E2E8F0",
//   },

//   logoutBtn: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#FEF2F2",
//     borderRadius: 16,
//     paddingVertical: 12,
//     paddingHorizontal: 16,
//     borderWidth: 1,
//     borderColor: "#FEE2E2",
//   },

//   logoutIconWrapper: {
//     width: 42,
//     height: 42,
//     borderRadius: 12,
//     backgroundColor: "#FEE2E2",
//     alignItems: "center",
//     justifyContent: "center",
//     marginRight: 14,
//   },

//   logoutText: {
//     fontSize: 15,
//     fontWeight: "700",
//     color: "#EF4444",
//   },

//   logoutSubtext: {
//     fontSize: 12,
//     color: "#F87171",
//     marginTop: 2,
//   },
// });
















































// // import React from "react";
// // import {
// //   View,
// //   Text,
// //   StyleSheet,
// //   TouchableOpacity,
// //   SafeAreaView,
// //   Image,
// //   StatusBar,
// //   Platform,
// //   ScrollView,
// // } from "react-native";
// // import Icon from "react-native-vector-icons/MaterialIcons";
// // import colors from "../utils/colors";

// // const MENU_ITEMS = [
// //   {
// //     label: "My Profile",
// //     icon: "person-outline",
// //     route: "StudentProfile",
// //     description: "View and edit your personal details",
// //   },
// //   {
// //     label: "My Tutor",
// //     icon: "school",
// //     route: "MyTutor",
// //     description: "View your assigned tutor profile",
// //   },
// //   {
// //     label: "Session History",
// //     icon: "history",
// //     route: "StudentHistory",
// //     description: "Past learning sessions and records",
// //   },
// //   {
// //     label: "Today Classes",
// //     icon: "event-note",
// //     route: "TodayClasses",
// //     description: "Manage your daily class schedule",
// //   },
// //   {
// //     label: "My Fee",
// //     icon: "account-balance-wallet",
// //     route: "StudentFee",
// //     description: "View and manage your course fee",
// //   },
// //   {
// //     label: "Friend List",
// //     icon: "people-outline",
// //     route: "StudentFriendList",
// //     description: "Connect and interact with peers",
// //   },
// //   {
// //     label: "Student Group",
// //     icon: "groups", // Valid MaterialIcons names: "groups", "group", "school", "people"
// //     route: "StudentGroup",
// //     description: "Find your tribe: Join study circles, share ideas, and grow together",
// //   },
// //   {
// //     label: "Complaints",
// //     icon: "report-problem",
// //     route: "StudentComplaints",
// //     description: "Submit a complaint and follow Admin review",
// //   },
// //   {
// //     label: "Class Reminders",
// //     icon: "alarm",
// //     route: "StudentClassReminders",
// //     description: "See upcoming class reminders and acknowledge them",
// //   },
// //   {
// //     label: "Cancellation Requests",
// //     icon: "event-busy",
// //     route: "StudentCancellationRequests",
// //     description: "Track your class cancellation requests and decisions",
// //   },
// // ];

// // const StudentDrawer = ({ navigation }) => {
// //   const primaryColor = colors?.primary || "#4F46E5";

// //   return (
// //     <SafeAreaView style={[styles.container, { backgroundColor: primaryColor }]}>
// //       <StatusBar barStyle="light-content" backgroundColor={primaryColor} />

// //       {/* BRANDING HEADER */}
// //       <View style={styles.header}>
// //         <View style={styles.headerBrand}>
// //           <View style={styles.logoWrapper}>
// //             <Image
// //               source={require("../../../assets/images/logo.png")}
// //               style={styles.logoImg}
// //             />
// //           </View>
// //           <View style={styles.brandTitleGroup}>
// //             <Text style={styles.logoText}>House of Tutor</Text>
// //             <Text style={styles.logoTagline}>Your learning companion</Text>
// //           </View>
// //         </View>

// //         <TouchableOpacity
// //           onPress={() => navigation.goBack()}
// //           style={styles.closeBtn}
// //           activeOpacity={0.7}
// //           hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
// //         >
// //           <Icon name="close" size={20} color="#FFFFFF" />
// //         </TouchableOpacity>
// //       </View>

// //       {/* DRAWER SHEET */}
// //       <View style={styles.drawerSheet}>
// //         {/* VERTICAL ONLY SCROLL VIEW */}
// //         <ScrollView
// //           style={styles.scrollContainer}
// //           contentContainerStyle={styles.scrollContent}
// //           showsVerticalScrollIndicator={false}
// //           bounces={true}
// //         >
// //           <Text style={styles.sectionLabel}>NAVIGATION</Text>

// //           {/* MENU ITEMS LIST */}
// //           <View style={styles.menuList}>
// //             {MENU_ITEMS.map((item) => (
// //               <TouchableOpacity
// //                 key={item.route}
// //                 style={styles.menuItem}
// //                 onPress={() => navigation.navigate(item.route)}
// //                 activeOpacity={0.75}
// //               >
// //                 <View
// //                   style={[
// //                     styles.menuIconWrapper,
// //                     { backgroundColor: `${primaryColor}12` },
// //                   ]}
// //                 >
// //                   <Icon name={item.icon} size={22} color={primaryColor} />
// //                 </View>

// //                 <View style={styles.menuTextGroup}>
// //                   <Text style={styles.menuLabel}>{item.label}</Text>
// //                   <Text style={styles.menuDesc}>{item.description}</Text>
// //                 </View>

// //                 <Icon name="chevron-right" size={20} color="#CBD5E1" />
// //               </TouchableOpacity>
// //             ))}
// //           </View>

// //           {/* FOOTER / LOGOUT */}
// //           <View style={styles.footer}>
// //             <TouchableOpacity
// //               style={styles.logoutBtn}
// //               onPress={() => navigation.navigate("AuthStack")}
// //               activeOpacity={0.75}
// //             >
// //               <View style={styles.logoutIconWrapper}>
// //                 <Icon name="logout" size={20} color="#EF4444" />
// //               </View>
// //               <View style={styles.menuTextGroup}>
// //                 <Text style={styles.logoutText}>Log Out</Text>
// //                 <Text style={styles.logoutSubtext}>Sign out of your account</Text>
// //               </View>
// //             </TouchableOpacity>
// //           </View>
// //         </ScrollView>
// //       </View>
// //     </SafeAreaView>
// //   );
// // };

// // export default StudentDrawer;

// // const styles = StyleSheet.create({
// //   container: {
// //     flex: 1,
// //   },

// //   // ── HEADER ─────────────────────────────
// //   header: {
// //     flexDirection: "row",
// //     justifyContent: "space-between",
// //     alignItems: "center",
// //     paddingHorizontal: 24,
// //     paddingTop: Platform.OS === "android" ? 36 : 16,
// //     paddingBottom: 24,
// //   },

// //   headerBrand: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //   },

// //   logoWrapper: {
// //     width: 46,
// //     height: 46,
// //     borderRadius: 14,
// //     backgroundColor: "rgba(255, 255, 255, 0.2)",
// //     alignItems: "center",
// //     justifyContent: "center",
// //     borderWidth: 1,
// //     borderColor: "rgba(255, 255, 255, 0.3)",
// //   },

// //   logoImg: {
// //     width: 28,
// //     height: 28,
// //     resizeMode: "contain",
// //   },

// //   brandTitleGroup: {
// //     marginLeft: 14,
// //   },

// //   logoText: {
// //     fontSize: 18,
// //     fontWeight: "800",
// //     color: "#FFFFFF",
// //     letterSpacing: -0.3,
// //   },

// //   logoTagline: {
// //     fontSize: 12,
// //     color: "rgba(255, 255, 255, 0.8)",
// //     marginTop: 2,
// //     fontWeight: "500",
// //   },

// //   closeBtn: {
// //     width: 38,
// //     height: 38,
// //     borderRadius: 12,
// //     backgroundColor: "rgba(255, 255, 255, 0.2)",
// //     alignItems: "center",
// //     justifyContent: "center",
// //     borderWidth: 1,
// //     borderColor: "rgba(255, 255, 255, 0.3)",
// //   },

// //   // ── DRAWER SHEET ───────────────────────
// //   drawerSheet: {
// //     flex: 1,
// //     backgroundColor: "#F8FAFC",
// //     borderTopLeftRadius: 28,
// //     borderTopRightRadius: 28,
// //     overflow: "hidden",
// //   },

// //   scrollContainer: {
// //     flex: 1,
// //   },

// //   scrollContent: {
// //     paddingHorizontal: 20,
// //     paddingTop: 24,
// //     paddingBottom: Platform.OS === "ios" ? 30 : 28,
// //   },

// //   sectionLabel: {
// //     fontSize: 11,
// //     fontWeight: "800",
// //     color: "#94A3B8",
// //     letterSpacing: 1.2,
// //     marginLeft: 4,
// //     marginBottom: 14,
// //   },

// //   // ── MENU ITEMS ─────────────────────────
// //   menuList: {
// //     gap: 12,
// //   },

// //   menuItem: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 16,
// //     paddingVertical: 12,
// //     paddingHorizontal: 16,
// //     borderWidth: 1,
// //     borderColor: "#F1F5F9",
// //     shadowColor: "#0F172A",
// //     shadowOffset: { width: 0, height: 2 },
// //     shadowOpacity: 0.04,
// //     shadowRadius: 6,
// //     elevation: 2,
// //   },

// //   menuIconWrapper: {
// //     width: 42,
// //     height: 42,
// //     borderRadius: 12,
// //     alignItems: "center",
// //     justifyContent: "center",
// //     marginRight: 14,
// //   },

// //   menuTextGroup: {
// //     flex: 1,
// //   },

// //   menuLabel: {
// //     fontSize: 15,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //     letterSpacing: -0.2,
// //   },

// //   menuDesc: {
// //     fontSize: 12,
// //     color: "#64748B",
// //     marginTop: 2,
// //     fontWeight: "400",
// //   },

// //   // ── FOOTER & LOGOUT ────────────────────
// //   footer: {
// //     marginTop: 24,
// //     paddingTop: 12,
// //     borderTopWidth: 1,
// //     borderTopColor: "#E2E8F0",
// //   },

// //   logoutBtn: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: "#FEF2F2",
// //     borderRadius: 16,
// //     paddingVertical: 12,
// //     paddingHorizontal: 16,
// //     borderWidth: 1,
// //     borderColor: "#FEE2E2",
// //   },

// //   logoutIconWrapper: {
// //     width: 42,
// //     height: 42,
// //     borderRadius: 12,
// //     backgroundColor: "#FEE2E2",
// //     alignItems: "center",
// //     justifyContent: "center",
// //     marginRight: 14,
// //   },

// //   logoutText: {
// //     fontSize: 15,
// //     fontWeight: "700",
// //     color: "#EF4444",
// //   },

// //   logoutSubtext: {
// //     fontSize: 12,
// //     color: "#F87171",
// //     marginTop: 2,
// //   },
// // });
















































// // // import React from "react";
// // // import {
// // //   View,
// // //   Text,
// // //   StyleSheet,
// // //   TouchableOpacity,
// // //   SafeAreaView,
// // //   Image,
// // //   StatusBar,
// // //   Platform,
// // //   ScrollView,
// // // } from "react-native";
// // // import Icon from "react-native-vector-icons/MaterialIcons";
// // // import colors from "../utils/colors";

// // // const MENU_ITEMS = [
// // //   {
// // //     label: "My Profile",
// // //     icon: "person-outline",
// // //     route: "StudentProfile",
// // //     description: "View and edit your personal details",
// // //   },
// // //   {
// // //     label: "My Tutor",
// // //     icon: "school",
// // //     route: "MyTutor",
// // //     description: "View your assigned tutor profile",
// // //   },
// // //   {
// // //     label: "Session History",
// // //     icon: "history",
// // //     route: "StudentHistory",
// // //     description: "Past learning sessions and records",
// // //   },
// // //   {
// // //     label: "Today Classes",
// // //     icon: "event-note",
// // //     route: "TodayClasses",
// // //     description: "Manage your daily class schedule",
// // //   },
// // //   {
// // //     label: "My Fee",
// // //     icon: "account-balance-wallet",
// // //     route: "StudentFee",
// // //     description: "View and manage your course fee",
// // //   },
// // //   {
// // //     label: "Friend List",
// // //     icon: "people-outline",
// // //     route: "StudentFriendList",
// // //     description: "Connect and interact with peers",
// // //   },
// // //   {
// // //     label: "Student Group",
// // //     icon: "groups", // Valid MaterialIcons names: "groups", "group", "school", "people"
// // //     route: "StudentGroup",
// // //     description: "Find your tribe: Join study circles, share ideas, and grow together",
// // //   },
// // //   {
// // //     label: "Complaints",
// // //     icon: "report-problem",
// // //     route: "StudentComplaints",
// // //     description: "Submit a complaint and follow Admin review",
// // //   },
// // //   {
// // //     label: "Class Reminders",
// // //     icon: "alarm",
// // //     route: "StudentClassReminders",
// // //     description: "See upcoming class reminders and acknowledge them",
// // //   },
// // // ];

// // // const StudentDrawer = ({ navigation }) => {
// // //   const primaryColor = colors?.primary || "#4F46E5";

// // //   return (
// // //     <SafeAreaView style={[styles.container, { backgroundColor: primaryColor }]}>
// // //       <StatusBar barStyle="light-content" backgroundColor={primaryColor} />

// // //       {/* BRANDING HEADER */}
// // //       <View style={styles.header}>
// // //         <View style={styles.headerBrand}>
// // //           <View style={styles.logoWrapper}>
// // //             <Image
// // //               source={require("../../../assets/images/logo.png")}
// // //               style={styles.logoImg}
// // //             />
// // //           </View>
// // //           <View style={styles.brandTitleGroup}>
// // //             <Text style={styles.logoText}>House of Tutor</Text>
// // //             <Text style={styles.logoTagline}>Your learning companion</Text>
// // //           </View>
// // //         </View>

// // //         <TouchableOpacity
// // //           onPress={() => navigation.goBack()}
// // //           style={styles.closeBtn}
// // //           activeOpacity={0.7}
// // //           hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
// // //         >
// // //           <Icon name="close" size={20} color="#FFFFFF" />
// // //         </TouchableOpacity>
// // //       </View>

// // //       {/* DRAWER SHEET */}
// // //       <View style={styles.drawerSheet}>
// // //         {/* VERTICAL ONLY SCROLL VIEW */}
// // //         <ScrollView
// // //           style={styles.scrollContainer}
// // //           contentContainerStyle={styles.scrollContent}
// // //           showsVerticalScrollIndicator={false}
// // //           bounces={true}
// // //         >
// // //           <Text style={styles.sectionLabel}>NAVIGATION</Text>

// // //           {/* MENU ITEMS LIST */}
// // //           <View style={styles.menuList}>
// // //             {MENU_ITEMS.map((item) => (
// // //               <TouchableOpacity
// // //                 key={item.route}
// // //                 style={styles.menuItem}
// // //                 onPress={() => navigation.navigate(item.route)}
// // //                 activeOpacity={0.75}
// // //               >
// // //                 <View
// // //                   style={[
// // //                     styles.menuIconWrapper,
// // //                     { backgroundColor: `${primaryColor}12` },
// // //                   ]}
// // //                 >
// // //                   <Icon name={item.icon} size={22} color={primaryColor} />
// // //                 </View>

// // //                 <View style={styles.menuTextGroup}>
// // //                   <Text style={styles.menuLabel}>{item.label}</Text>
// // //                   <Text style={styles.menuDesc}>{item.description}</Text>
// // //                 </View>

// // //                 <Icon name="chevron-right" size={20} color="#CBD5E1" />
// // //               </TouchableOpacity>
// // //             ))}
// // //           </View>

// // //           {/* FOOTER / LOGOUT */}
// // //           <View style={styles.footer}>
// // //             <TouchableOpacity
// // //               style={styles.logoutBtn}
// // //               onPress={() => navigation.navigate("AuthStack")}
// // //               activeOpacity={0.75}
// // //             >
// // //               <View style={styles.logoutIconWrapper}>
// // //                 <Icon name="logout" size={20} color="#EF4444" />
// // //               </View>
// // //               <View style={styles.menuTextGroup}>
// // //                 <Text style={styles.logoutText}>Log Out</Text>
// // //                 <Text style={styles.logoutSubtext}>Sign out of your account</Text>
// // //               </View>
// // //             </TouchableOpacity>
// // //           </View>
// // //         </ScrollView>
// // //       </View>
// // //     </SafeAreaView>
// // //   );
// // // };

// // // export default StudentDrawer;

// // // const styles = StyleSheet.create({
// // //   container: {
// // //     flex: 1,
// // //   },

// // //   // ── HEADER ─────────────────────────────
// // //   header: {
// // //     flexDirection: "row",
// // //     justifyContent: "space-between",
// // //     alignItems: "center",
// // //     paddingHorizontal: 24,
// // //     paddingTop: Platform.OS === "android" ? 36 : 16,
// // //     paddingBottom: 24,
// // //   },

// // //   headerBrand: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //   },

// // //   logoWrapper: {
// // //     width: 46,
// // //     height: 46,
// // //     borderRadius: 14,
// // //     backgroundColor: "rgba(255, 255, 255, 0.2)",
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     borderWidth: 1,
// // //     borderColor: "rgba(255, 255, 255, 0.3)",
// // //   },

// // //   logoImg: {
// // //     width: 28,
// // //     height: 28,
// // //     resizeMode: "contain",
// // //   },

// // //   brandTitleGroup: {
// // //     marginLeft: 14,
// // //   },

// // //   logoText: {
// // //     fontSize: 18,
// // //     fontWeight: "800",
// // //     color: "#FFFFFF",
// // //     letterSpacing: -0.3,
// // //   },

// // //   logoTagline: {
// // //     fontSize: 12,
// // //     color: "rgba(255, 255, 255, 0.8)",
// // //     marginTop: 2,
// // //     fontWeight: "500",
// // //   },

// // //   closeBtn: {
// // //     width: 38,
// // //     height: 38,
// // //     borderRadius: 12,
// // //     backgroundColor: "rgba(255, 255, 255, 0.2)",
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     borderWidth: 1,
// // //     borderColor: "rgba(255, 255, 255, 0.3)",
// // //   },

// // //   // ── DRAWER SHEET ───────────────────────
// // //   drawerSheet: {
// // //     flex: 1,
// // //     backgroundColor: "#F8FAFC",
// // //     borderTopLeftRadius: 28,
// // //     borderTopRightRadius: 28,
// // //     overflow: "hidden",
// // //   },

// // //   scrollContainer: {
// // //     flex: 1,
// // //   },

// // //   scrollContent: {
// // //     paddingHorizontal: 20,
// // //     paddingTop: 24,
// // //     paddingBottom: Platform.OS === "ios" ? 30 : 28,
// // //   },

// // //   sectionLabel: {
// // //     fontSize: 11,
// // //     fontWeight: "800",
// // //     color: "#94A3B8",
// // //     letterSpacing: 1.2,
// // //     marginLeft: 4,
// // //     marginBottom: 14,
// // //   },

// // //   // ── MENU ITEMS ─────────────────────────
// // //   menuList: {
// // //     gap: 12,
// // //   },

// // //   menuItem: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     backgroundColor: "#FFFFFF",
// // //     borderRadius: 16,
// // //     paddingVertical: 12,
// // //     paddingHorizontal: 16,
// // //     borderWidth: 1,
// // //     borderColor: "#F1F5F9",
// // //     shadowColor: "#0F172A",
// // //     shadowOffset: { width: 0, height: 2 },
// // //     shadowOpacity: 0.04,
// // //     shadowRadius: 6,
// // //     elevation: 2,
// // //   },

// // //   menuIconWrapper: {
// // //     width: 42,
// // //     height: 42,
// // //     borderRadius: 12,
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     marginRight: 14,
// // //   },

// // //   menuTextGroup: {
// // //     flex: 1,
// // //   },

// // //   menuLabel: {
// // //     fontSize: 15,
// // //     fontWeight: "700",
// // //     color: "#0F172A",
// // //     letterSpacing: -0.2,
// // //   },

// // //   menuDesc: {
// // //     fontSize: 12,
// // //     color: "#64748B",
// // //     marginTop: 2,
// // //     fontWeight: "400",
// // //   },

// // //   // ── FOOTER & LOGOUT ────────────────────
// // //   footer: {
// // //     marginTop: 24,
// // //     paddingTop: 12,
// // //     borderTopWidth: 1,
// // //     borderTopColor: "#E2E8F0",
// // //   },

// // //   logoutBtn: {
// // //     flexDirection: "row",
// // //     alignItems: "center",
// // //     backgroundColor: "#FEF2F2",
// // //     borderRadius: 16,
// // //     paddingVertical: 12,
// // //     paddingHorizontal: 16,
// // //     borderWidth: 1,
// // //     borderColor: "#FEE2E2",
// // //   },

// // //   logoutIconWrapper: {
// // //     width: 42,
// // //     height: 42,
// // //     borderRadius: 12,
// // //     backgroundColor: "#FEE2E2",
// // //     alignItems: "center",
// // //     justifyContent: "center",
// // //     marginRight: 14,
// // //   },

// // //   logoutText: {
// // //     fontSize: 15,
// // //     fontWeight: "700",
// // //     color: "#EF4444",
// // //   },

// // //   logoutSubtext: {
// // //     fontSize: 12,
// // //     color: "#F87171",
// // //     marginTop: 2,
// // //   },
// // // });
















































// // // // import React from "react";
// // // // import {
// // // //   View,
// // // //   Text,
// // // //   StyleSheet,
// // // //   TouchableOpacity,
// // // //   SafeAreaView,
// // // //   Image,
// // // //   StatusBar,
// // // //   Platform,
// // // //   ScrollView,
// // // // } from "react-native";
// // // // import Icon from "react-native-vector-icons/MaterialIcons";
// // // // import colors from "../utils/colors";

// // // // const MENU_ITEMS = [
// // // //   {
// // // //     label: "My Profile",
// // // //     icon: "person-outline",
// // // //     route: "StudentProfile",
// // // //     description: "View and edit your personal details",
// // // //   },
// // // //   {
// // // //     label: "My Tutor",
// // // //     icon: "school",
// // // //     route: "MyTutor",
// // // //     description: "View your assigned tutor profile",
// // // //   },
// // // //   {
// // // //     label: "Session History",
// // // //     icon: "history",
// // // //     route: "StudentHistory",
// // // //     description: "Past learning sessions and records",
// // // //   },
// // // //   {
// // // //     label: "Today Classes",
// // // //     icon: "event-note",
// // // //     route: "TodayClasses",
// // // //     description: "Manage your daily class schedule",
// // // //   },
// // // //   {
// // // //     label: "My Fee",
// // // //     icon: "account-balance-wallet",
// // // //     route: "StudentFee",
// // // //     description: "View and manage your course fee",
// // // //   },
// // // //   {
// // // //     label: "Friend List",
// // // //     icon: "people-outline",
// // // //     route: "StudentFriendList",
// // // //     description: "Connect and interact with peers",
// // // //   },
// // // //   {
// // // //     label: "Student Group",
// // // //     icon: "groups", // Valid MaterialIcons names: "groups", "group", "school", "people"
// // // //     route: "StudentGroup",
// // // //     description: "Find your tribe: Join study circles, share ideas, and grow together",
// // // //   },
// // // //   {
// // // //     label: "Complaints",
// // // //     icon: "report-problem",
// // // //     route: "StudentComplaints",
// // // //     description: "Submit a complaint and follow Admin review",
// // // //   },
// // // // ];

// // // // const StudentDrawer = ({ navigation }) => {
// // // //   const primaryColor = colors?.primary || "#4F46E5";

// // // //   return (
// // // //     <SafeAreaView style={[styles.container, { backgroundColor: primaryColor }]}>
// // // //       <StatusBar barStyle="light-content" backgroundColor={primaryColor} />

// // // //       {/* BRANDING HEADER */}
// // // //       <View style={styles.header}>
// // // //         <View style={styles.headerBrand}>
// // // //           <View style={styles.logoWrapper}>
// // // //             <Image
// // // //               source={require("../../../assets/images/logo.png")}
// // // //               style={styles.logoImg}
// // // //             />
// // // //           </View>
// // // //           <View style={styles.brandTitleGroup}>
// // // //             <Text style={styles.logoText}>House of Tutor</Text>
// // // //             <Text style={styles.logoTagline}>Your learning companion</Text>
// // // //           </View>
// // // //         </View>

// // // //         <TouchableOpacity
// // // //           onPress={() => navigation.goBack()}
// // // //           style={styles.closeBtn}
// // // //           activeOpacity={0.7}
// // // //           hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
// // // //         >
// // // //           <Icon name="close" size={20} color="#FFFFFF" />
// // // //         </TouchableOpacity>
// // // //       </View>

// // // //       {/* DRAWER SHEET */}
// // // //       <View style={styles.drawerSheet}>
// // // //         {/* VERTICAL ONLY SCROLL VIEW */}
// // // //         <ScrollView
// // // //           style={styles.scrollContainer}
// // // //           contentContainerStyle={styles.scrollContent}
// // // //           showsVerticalScrollIndicator={false}
// // // //           bounces={true}
// // // //         >
// // // //           <Text style={styles.sectionLabel}>NAVIGATION</Text>

// // // //           {/* MENU ITEMS LIST */}
// // // //           <View style={styles.menuList}>
// // // //             {MENU_ITEMS.map((item) => (
// // // //               <TouchableOpacity
// // // //                 key={item.route}
// // // //                 style={styles.menuItem}
// // // //                 onPress={() => navigation.navigate(item.route)}
// // // //                 activeOpacity={0.75}
// // // //               >
// // // //                 <View
// // // //                   style={[
// // // //                     styles.menuIconWrapper,
// // // //                     { backgroundColor: `${primaryColor}12` },
// // // //                   ]}
// // // //                 >
// // // //                   <Icon name={item.icon} size={22} color={primaryColor} />
// // // //                 </View>

// // // //                 <View style={styles.menuTextGroup}>
// // // //                   <Text style={styles.menuLabel}>{item.label}</Text>
// // // //                   <Text style={styles.menuDesc}>{item.description}</Text>
// // // //                 </View>

// // // //                 <Icon name="chevron-right" size={20} color="#CBD5E1" />
// // // //               </TouchableOpacity>
// // // //             ))}
// // // //           </View>

// // // //           {/* FOOTER / LOGOUT */}
// // // //           <View style={styles.footer}>
// // // //             <TouchableOpacity
// // // //               style={styles.logoutBtn}
// // // //               onPress={() => navigation.navigate("AuthStack")}
// // // //               activeOpacity={0.75}
// // // //             >
// // // //               <View style={styles.logoutIconWrapper}>
// // // //                 <Icon name="logout" size={20} color="#EF4444" />
// // // //               </View>
// // // //               <View style={styles.menuTextGroup}>
// // // //                 <Text style={styles.logoutText}>Log Out</Text>
// // // //                 <Text style={styles.logoutSubtext}>Sign out of your account</Text>
// // // //               </View>
// // // //             </TouchableOpacity>
// // // //           </View>
// // // //         </ScrollView>
// // // //       </View>
// // // //     </SafeAreaView>
// // // //   );
// // // // };

// // // // export default StudentDrawer;

// // // // const styles = StyleSheet.create({
// // // //   container: {
// // // //     flex: 1,
// // // //   },

// // // //   // ── HEADER ─────────────────────────────
// // // //   header: {
// // // //     flexDirection: "row",
// // // //     justifyContent: "space-between",
// // // //     alignItems: "center",
// // // //     paddingHorizontal: 24,
// // // //     paddingTop: Platform.OS === "android" ? 36 : 16,
// // // //     paddingBottom: 24,
// // // //   },

// // // //   headerBrand: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //   },

// // // //   logoWrapper: {
// // // //     width: 46,
// // // //     height: 46,
// // // //     borderRadius: 14,
// // // //     backgroundColor: "rgba(255, 255, 255, 0.2)",
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //     borderWidth: 1,
// // // //     borderColor: "rgba(255, 255, 255, 0.3)",
// // // //   },

// // // //   logoImg: {
// // // //     width: 28,
// // // //     height: 28,
// // // //     resizeMode: "contain",
// // // //   },

// // // //   brandTitleGroup: {
// // // //     marginLeft: 14,
// // // //   },

// // // //   logoText: {
// // // //     fontSize: 18,
// // // //     fontWeight: "800",
// // // //     color: "#FFFFFF",
// // // //     letterSpacing: -0.3,
// // // //   },

// // // //   logoTagline: {
// // // //     fontSize: 12,
// // // //     color: "rgba(255, 255, 255, 0.8)",
// // // //     marginTop: 2,
// // // //     fontWeight: "500",
// // // //   },

// // // //   closeBtn: {
// // // //     width: 38,
// // // //     height: 38,
// // // //     borderRadius: 12,
// // // //     backgroundColor: "rgba(255, 255, 255, 0.2)",
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //     borderWidth: 1,
// // // //     borderColor: "rgba(255, 255, 255, 0.3)",
// // // //   },

// // // //   // ── DRAWER SHEET ───────────────────────
// // // //   drawerSheet: {
// // // //     flex: 1,
// // // //     backgroundColor: "#F8FAFC",
// // // //     borderTopLeftRadius: 28,
// // // //     borderTopRightRadius: 28,
// // // //     overflow: "hidden",
// // // //   },

// // // //   scrollContainer: {
// // // //     flex: 1,
// // // //   },

// // // //   scrollContent: {
// // // //     paddingHorizontal: 20,
// // // //     paddingTop: 24,
// // // //     paddingBottom: Platform.OS === "ios" ? 30 : 28,
// // // //   },

// // // //   sectionLabel: {
// // // //     fontSize: 11,
// // // //     fontWeight: "800",
// // // //     color: "#94A3B8",
// // // //     letterSpacing: 1.2,
// // // //     marginLeft: 4,
// // // //     marginBottom: 14,
// // // //   },

// // // //   // ── MENU ITEMS ─────────────────────────
// // // //   menuList: {
// // // //     gap: 12,
// // // //   },

// // // //   menuItem: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     backgroundColor: "#FFFFFF",
// // // //     borderRadius: 16,
// // // //     paddingVertical: 12,
// // // //     paddingHorizontal: 16,
// // // //     borderWidth: 1,
// // // //     borderColor: "#F1F5F9",
// // // //     shadowColor: "#0F172A",
// // // //     shadowOffset: { width: 0, height: 2 },
// // // //     shadowOpacity: 0.04,
// // // //     shadowRadius: 6,
// // // //     elevation: 2,
// // // //   },

// // // //   menuIconWrapper: {
// // // //     width: 42,
// // // //     height: 42,
// // // //     borderRadius: 12,
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //     marginRight: 14,
// // // //   },

// // // //   menuTextGroup: {
// // // //     flex: 1,
// // // //   },

// // // //   menuLabel: {
// // // //     fontSize: 15,
// // // //     fontWeight: "700",
// // // //     color: "#0F172A",
// // // //     letterSpacing: -0.2,
// // // //   },

// // // //   menuDesc: {
// // // //     fontSize: 12,
// // // //     color: "#64748B",
// // // //     marginTop: 2,
// // // //     fontWeight: "400",
// // // //   },

// // // //   // ── FOOTER & LOGOUT ────────────────────
// // // //   footer: {
// // // //     marginTop: 24,
// // // //     paddingTop: 12,
// // // //     borderTopWidth: 1,
// // // //     borderTopColor: "#E2E8F0",
// // // //   },

// // // //   logoutBtn: {
// // // //     flexDirection: "row",
// // // //     alignItems: "center",
// // // //     backgroundColor: "#FEF2F2",
// // // //     borderRadius: 16,
// // // //     paddingVertical: 12,
// // // //     paddingHorizontal: 16,
// // // //     borderWidth: 1,
// // // //     borderColor: "#FEE2E2",
// // // //   },

// // // //   logoutIconWrapper: {
// // // //     width: 42,
// // // //     height: 42,
// // // //     borderRadius: 12,
// // // //     backgroundColor: "#FEE2E2",
// // // //     alignItems: "center",
// // // //     justifyContent: "center",
// // // //     marginRight: 14,
// // // //   },

// // // //   logoutText: {
// // // //     fontSize: 15,
// // // //     fontWeight: "700",
// // // //     color: "#EF4444",
// // // //   },

// // // //   logoutSubtext: {
// // // //     fontSize: 12,
// // // //     color: "#F87171",
// // // //     marginTop: 2,
// // // //   },
// // // // });
















































// // // // // import React from "react";
// // // // // import {
// // // // //   View,
// // // // //   Text,
// // // // //   StyleSheet,
// // // // //   TouchableOpacity,
// // // // //   SafeAreaView,
// // // // //   Image,
// // // // //   StatusBar,
// // // // //   Platform,
// // // // //   ScrollView,
// // // // // } from "react-native";
// // // // // import Icon from "react-native-vector-icons/MaterialIcons";
// // // // // import colors from "../utils/colors";

// // // // // const MENU_ITEMS = [
// // // // //   {
// // // // //     label: "My Profile",
// // // // //     icon: "person-outline",
// // // // //     route: "StudentProfile",
// // // // //     description: "View and edit your personal details",
// // // // //   },
// // // // //   {
// // // // //     label: "My Tutor",
// // // // //     icon: "school",
// // // // //     route: "MyTutor",
// // // // //     description: "View your assigned tutor profile",
// // // // //   },
// // // // //   {
// // // // //     label: "Session History",
// // // // //     icon: "history",
// // // // //     route: "StudentHistory",
// // // // //     description: "Past learning sessions and records",
// // // // //   },
// // // // //   {
// // // // //     label: "Today Classes",
// // // // //     icon: "event-note",
// // // // //     route: "TodayClasses",
// // // // //     description: "Manage your daily class schedule",
// // // // //   },
// // // // //   {
// // // // //     label: "My Fee",
// // // // //     icon: "account-balance-wallet",
// // // // //     route: "StudentFee",
// // // // //     description: "View and manage your course fee",
// // // // //   },
// // // // //   {
// // // // //     label: "Friend List",
// // // // //     icon: "people-outline",
// // // // //     route: "StudentFriendList",
// // // // //     description: "Connect and interact with peers",
// // // // //   },
// // // // //   {
// // // // //     label: "Student Group",
// // // // //     icon: "groups", // Valid MaterialIcons names: "groups", "group", "school", "people"
// // // // //     route: "StudentGroup",
// // // // //     description: "Find your tribe: Join study circles, share ideas, and grow together",
// // // // //   },
// // // // // ];

// // // // // const StudentDrawer = ({ navigation }) => {
// // // // //   const primaryColor = colors?.primary || "#4F46E5";

// // // // //   return (
// // // // //     <SafeAreaView style={[styles.container, { backgroundColor: primaryColor }]}>
// // // // //       <StatusBar barStyle="light-content" backgroundColor={primaryColor} />

// // // // //       {/* BRANDING HEADER */}
// // // // //       <View style={styles.header}>
// // // // //         <View style={styles.headerBrand}>
// // // // //           <View style={styles.logoWrapper}>
// // // // //             <Image
// // // // //               source={require("../../../assets/images/logo.png")}
// // // // //               style={styles.logoImg}
// // // // //             />
// // // // //           </View>
// // // // //           <View style={styles.brandTitleGroup}>
// // // // //             <Text style={styles.logoText}>House of Tutor</Text>
// // // // //             <Text style={styles.logoTagline}>Your learning companion</Text>
// // // // //           </View>
// // // // //         </View>

// // // // //         <TouchableOpacity
// // // // //           onPress={() => navigation.goBack()}
// // // // //           style={styles.closeBtn}
// // // // //           activeOpacity={0.7}
// // // // //           hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
// // // // //         >
// // // // //           <Icon name="close" size={20} color="#FFFFFF" />
// // // // //         </TouchableOpacity>
// // // // //       </View>

// // // // //       {/* DRAWER SHEET */}
// // // // //       <View style={styles.drawerSheet}>
// // // // //         {/* VERTICAL ONLY SCROLL VIEW */}
// // // // //         <ScrollView
// // // // //           style={styles.scrollContainer}
// // // // //           contentContainerStyle={styles.scrollContent}
// // // // //           showsVerticalScrollIndicator={false}
// // // // //           bounces={true}
// // // // //         >
// // // // //           <Text style={styles.sectionLabel}>NAVIGATION</Text>

// // // // //           {/* MENU ITEMS LIST */}
// // // // //           <View style={styles.menuList}>
// // // // //             {MENU_ITEMS.map((item) => (
// // // // //               <TouchableOpacity
// // // // //                 key={item.route}
// // // // //                 style={styles.menuItem}
// // // // //                 onPress={() => navigation.navigate(item.route)}
// // // // //                 activeOpacity={0.75}
// // // // //               >
// // // // //                 <View
// // // // //                   style={[
// // // // //                     styles.menuIconWrapper,
// // // // //                     { backgroundColor: `${primaryColor}12` },
// // // // //                   ]}
// // // // //                 >
// // // // //                   <Icon name={item.icon} size={22} color={primaryColor} />
// // // // //                 </View>

// // // // //                 <View style={styles.menuTextGroup}>
// // // // //                   <Text style={styles.menuLabel}>{item.label}</Text>
// // // // //                   <Text style={styles.menuDesc}>{item.description}</Text>
// // // // //                 </View>

// // // // //                 <Icon name="chevron-right" size={20} color="#CBD5E1" />
// // // // //               </TouchableOpacity>
// // // // //             ))}
// // // // //           </View>

// // // // //           {/* FOOTER / LOGOUT */}
// // // // //           <View style={styles.footer}>
// // // // //             <TouchableOpacity
// // // // //               style={styles.logoutBtn}
// // // // //               onPress={() => navigation.navigate("AuthStack")}
// // // // //               activeOpacity={0.75}
// // // // //             >
// // // // //               <View style={styles.logoutIconWrapper}>
// // // // //                 <Icon name="logout" size={20} color="#EF4444" />
// // // // //               </View>
// // // // //               <View style={styles.menuTextGroup}>
// // // // //                 <Text style={styles.logoutText}>Log Out</Text>
// // // // //                 <Text style={styles.logoutSubtext}>Sign out of your account</Text>
// // // // //               </View>
// // // // //             </TouchableOpacity>
// // // // //           </View>
// // // // //         </ScrollView>
// // // // //       </View>
// // // // //     </SafeAreaView>
// // // // //   );
// // // // // };

// // // // // export default StudentDrawer;

// // // // // const styles = StyleSheet.create({
// // // // //   container: {
// // // // //     flex: 1,
// // // // //   },

// // // // //   // ── HEADER ─────────────────────────────
// // // // //   header: {
// // // // //     flexDirection: "row",
// // // // //     justifyContent: "space-between",
// // // // //     alignItems: "center",
// // // // //     paddingHorizontal: 24,
// // // // //     paddingTop: Platform.OS === "android" ? 36 : 16,
// // // // //     paddingBottom: 24,
// // // // //   },

// // // // //   headerBrand: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //   },

// // // // //   logoWrapper: {
// // // // //     width: 46,
// // // // //     height: 46,
// // // // //     borderRadius: 14,
// // // // //     backgroundColor: "rgba(255, 255, 255, 0.2)",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //     borderWidth: 1,
// // // // //     borderColor: "rgba(255, 255, 255, 0.3)",
// // // // //   },

// // // // //   logoImg: {
// // // // //     width: 28,
// // // // //     height: 28,
// // // // //     resizeMode: "contain",
// // // // //   },

// // // // //   brandTitleGroup: {
// // // // //     marginLeft: 14,
// // // // //   },

// // // // //   logoText: {
// // // // //     fontSize: 18,
// // // // //     fontWeight: "800",
// // // // //     color: "#FFFFFF",
// // // // //     letterSpacing: -0.3,
// // // // //   },

// // // // //   logoTagline: {
// // // // //     fontSize: 12,
// // // // //     color: "rgba(255, 255, 255, 0.8)",
// // // // //     marginTop: 2,
// // // // //     fontWeight: "500",
// // // // //   },

// // // // //   closeBtn: {
// // // // //     width: 38,
// // // // //     height: 38,
// // // // //     borderRadius: 12,
// // // // //     backgroundColor: "rgba(255, 255, 255, 0.2)",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //     borderWidth: 1,
// // // // //     borderColor: "rgba(255, 255, 255, 0.3)",
// // // // //   },

// // // // //   // ── DRAWER SHEET ───────────────────────
// // // // //   drawerSheet: {
// // // // //     flex: 1,
// // // // //     backgroundColor: "#F8FAFC",
// // // // //     borderTopLeftRadius: 28,
// // // // //     borderTopRightRadius: 28,
// // // // //     overflow: "hidden",
// // // // //   },

// // // // //   scrollContainer: {
// // // // //     flex: 1,
// // // // //   },

// // // // //   scrollContent: {
// // // // //     paddingHorizontal: 20,
// // // // //     paddingTop: 24,
// // // // //     paddingBottom: Platform.OS === "ios" ? 30 : 28,
// // // // //   },

// // // // //   sectionLabel: {
// // // // //     fontSize: 11,
// // // // //     fontWeight: "800",
// // // // //     color: "#94A3B8",
// // // // //     letterSpacing: 1.2,
// // // // //     marginLeft: 4,
// // // // //     marginBottom: 14,
// // // // //   },

// // // // //   // ── MENU ITEMS ─────────────────────────
// // // // //   menuList: {
// // // // //     gap: 12,
// // // // //   },

// // // // //   menuItem: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     backgroundColor: "#FFFFFF",
// // // // //     borderRadius: 16,
// // // // //     paddingVertical: 12,
// // // // //     paddingHorizontal: 16,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#F1F5F9",
// // // // //     shadowColor: "#0F172A",
// // // // //     shadowOffset: { width: 0, height: 2 },
// // // // //     shadowOpacity: 0.04,
// // // // //     shadowRadius: 6,
// // // // //     elevation: 2,
// // // // //   },

// // // // //   menuIconWrapper: {
// // // // //     width: 42,
// // // // //     height: 42,
// // // // //     borderRadius: 12,
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //     marginRight: 14,
// // // // //   },

// // // // //   menuTextGroup: {
// // // // //     flex: 1,
// // // // //   },

// // // // //   menuLabel: {
// // // // //     fontSize: 15,
// // // // //     fontWeight: "700",
// // // // //     color: "#0F172A",
// // // // //     letterSpacing: -0.2,
// // // // //   },

// // // // //   menuDesc: {
// // // // //     fontSize: 12,
// // // // //     color: "#64748B",
// // // // //     marginTop: 2,
// // // // //     fontWeight: "400",
// // // // //   },

// // // // //   // ── FOOTER & LOGOUT ────────────────────
// // // // //   footer: {
// // // // //     marginTop: 24,
// // // // //     paddingTop: 12,
// // // // //     borderTopWidth: 1,
// // // // //     borderTopColor: "#E2E8F0",
// // // // //   },

// // // // //   logoutBtn: {
// // // // //     flexDirection: "row",
// // // // //     alignItems: "center",
// // // // //     backgroundColor: "#FEF2F2",
// // // // //     borderRadius: 16,
// // // // //     paddingVertical: 12,
// // // // //     paddingHorizontal: 16,
// // // // //     borderWidth: 1,
// // // // //     borderColor: "#FEE2E2",
// // // // //   },

// // // // //   logoutIconWrapper: {
// // // // //     width: 42,
// // // // //     height: 42,
// // // // //     borderRadius: 12,
// // // // //     backgroundColor: "#FEE2E2",
// // // // //     alignItems: "center",
// // // // //     justifyContent: "center",
// // // // //     marginRight: 14,
// // // // //   },

// // // // //   logoutText: {
// // // // //     fontSize: 15,
// // // // //     fontWeight: "700",
// // // // //     color: "#EF4444",
// // // // //   },

// // // // //   logoutSubtext: {
// // // // //     fontSize: 12,
// // // // //     color: "#F87171",
// // // // //     marginTop: 2,
// // // // //   },
// // // // // });
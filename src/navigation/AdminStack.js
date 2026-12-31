import React from "react";
import NotificationScreen from "../screens/utils/NotificationScreen";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import ChangePasswordScreen from "../screens/utils/ChangePasswordScreen";
import AdminAnnouncements from "../screens/Admin/AdminAnnouncements";
import AdminHome from "../screens/Admin/AdminHome";
import AdminTutorScreen from "../screens/Admin/AdminTutorScreen";
import AdminStudentScreen from "../screens/Admin/AdminStudentScreen";
import AdminSubjectScreen from "../screens/Admin/AdminSubjectScreen";
import AdminDrawerScreen from "../screens/Admin/AdminDrawerScreen";
import AdminClassesScreen from "../screens/Admin/AdminClassesScreen";
import AdminBlockListScreen from "../screens/Admin/AdminBlockListScreen";
import AdminBlockedStudent from "../screens/Admin/AdminBlockedStudents";
import AdminFeedbackScreen from "../screens/Admin/AdminFeedbackScreen";
import AdminProfileScreen from "../screens/Admin/AdminProfileScreen";
import AdminTutorDetailScreen from "../screens/Admin/AdminTutorDetailScreen"
import AdminTutorCourses from "../screens/Admin/TutorCourses"
import AdminApprovedTutor from "../screens/Admin/AdminApprovedTutor"
import AdminVenueManagement from "../screens/Admin/AdminVenueManagement"
import AdminTutorPendingCourse from "../screens/Admin/AdminTutorPendingCourses"
import AdminRestoreRequestsScreen from "../screens/Admin/AdminRestoreRequestsScreen";
import AdminComplaintManagement from "../screens/Admin/AdminComplaintManagement";
import { AdminTopics } from "../screens/Attendance/TopicScreens";
import AdminReplacementDetails from "../screens/Admin/AdminReplacementDetail"
import AdminTutorReplacement from "../screens/Admin/AdminTutorReplacement"
import AdminPaymentsScreen from "../screens/Admin/AdminPaymentsScreen";
import AdminAttendance from "../screens/Admin/AdminAttendance";
import AdminTutorMonitoring from "../screens/Admin/AdminTutorMonitoring";
import AdminMonitoringDetail from "../screens/Admin/AdminMonitoringDetail";
import AdminTutorPerformance from "../screens/Admin/AdminPerformance";
import AdminSettings from "../screens/Admin/AdminSettings";


import { AdminAcademics, AcademicSettings } from "../screens/Assessment/AdminAcademics";
import AcademicDashboard from "../screens/Assessment/AcademicDashboard";

import TicketDetail from "../screens/Support/TicketDetail";
import AdminPasswordResets from "../screens/Admin/AdminPasswordResets";
import AdminSupport from "../screens/Admin/AdminSupport";

const Stack = createNativeStackNavigator();

const AdminStack = () => {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="AdminHome" component={AdminHome} />
      <Stack.Screen name="InAppNotifications" component={NotificationScreen} />
      <Stack.Screen
          name="AdminDrawer"
          component={AdminDrawerScreen}
          options={{ headerShown: false, presentation: "modal" }}
        />
      <Stack.Screen name="AdminTutor" component={AdminTutorScreen} />
      <Stack.Screen name="AdminStudent" component={AdminStudentScreen} />
      <Stack.Screen name="AdminSubject" component={AdminSubjectScreen} />
      <Stack.Screen name="AdminClasses" component={AdminClassesScreen} />
      <Stack.Screen name="BlockList" component={AdminBlockListScreen} />
      <Stack.Screen name="AdminBlockedStudent" component={AdminBlockedStudent} />
      <Stack.Screen name="Feedback" component={AdminFeedbackScreen} />
      <Stack.Screen name="AdminProfile" component={AdminProfileScreen} />
      <Stack.Screen name="AdminTutorDetailScreen" component={AdminTutorDetailScreen} />
      {/* <Stack.Screen name="AdminTutorCourses" component={AdminTutorCourses} /> */}
      <Stack.Screen name="AdminApprovedTutor" component={AdminApprovedTutor} />
      <Stack.Screen name="AdminVenueManagement" component={AdminVenueManagement} />
      <Stack.Screen name="AdminTutorPendingCourse" component={AdminTutorPendingCourse} />
      <Stack.Screen name="AdminRestoreRequests" component={AdminRestoreRequestsScreen} />
      <Stack.Screen name="AdminComplaints" component={AdminComplaintManagement} />
      <Stack.Screen name="AdminTopics" component={AdminTopics} />
      <Stack.Screen name="AdminAcademics" component={AdminAcademics} />
      <Stack.Screen name="AcademicSettings" component={AcademicSettings} />
      <Stack.Screen name="AcademicDashboard" component={AcademicDashboard} />
      <Stack.Screen name="AdminTutorReplacement" component={AdminTutorReplacement} />
      <Stack.Screen name="AdminPayments" component={AdminPaymentsScreen} />
      <Stack.Screen name="AdminAttendance" component={AdminAttendance} />
      <Stack.Screen name="AdminTutorMonitoring" component={AdminTutorMonitoring} />
      <Stack.Screen name="AdminMonitoringDetail" component={AdminMonitoringDetail} />
      <Stack.Screen name="AdminTutorPerformance" component={AdminTutorPerformance} />
      <Stack.Screen name="AdminSettings" component={AdminSettings} />
      <Stack.Screen name="AdminAnnouncements" component={AdminAnnouncements} />
      <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
      <Stack.Screen name="AdminReplacementDetail" component={AdminReplacementDetails} />
      <Stack.Screen name="SupportTicketDetail" component={TicketDetail} />
      <Stack.Screen name="AdminPasswordResets" component={AdminPasswordResets} />
      <Stack.Screen name="AdminSupport" component={AdminSupport} />
    </Stack.Navigator>
  );
};

export default AdminStack;

















































// import React from "react";
// import NotificationScreen from "../screens/utils/NotificationScreen";
// import { createNativeStackNavigator } from "@react-navigation/native-stack";
// import AdminHome from "../screens/Admin/AdminHome";
// import AdminTutorScreen from "../screens/Admin/AdminTutorScreen";
// import AdminStudentScreen from "../screens/Admin/AdminStudentScreen";
// import AdminSubjectScreen from "../screens/Admin/AdminSubjectScreen";
// import AdminDrawerScreen from "../screens/Admin/AdminDrawerScreen";
// import AdminClassesScreen from "../screens/Admin/AdminClassesScreen";
// import AdminBlockListScreen from "../screens/Admin/AdminBlockListScreen";
// import AdminBlockedStudent from "../screens/Admin/AdminBlockedStudents";
// import AdminFeedbackScreen from "../screens/Admin/AdminFeedbackScreen";
// import AdminProfileScreen from "../screens/Admin/AdminProfileScreen";
// import AdminTutorDetailScreen from "../screens/Admin/AdminTutorDetailScreen"
// import AdminTutorCourses from "../screens/Admin/TutorCourses"
// import AdminApprovedTutor from "../screens/Admin/AdminApprovedTutor"
// import AdminVenueManagement from "../screens/Admin/AdminVenueManagement"
// import AdminTutorPendingCourse from "../screens/Admin/AdminTutorPendingCourses"
// import AdminRestoreRequestsScreen from "../screens/Admin/AdminRestoreRequestsScreen";
// import AdminComplaintManagement from "../screens/Admin/AdminComplaintManagement";



// const Stack = createNativeStackNavigator();

// const AdminStack = () => {
//   return (
//     <Stack.Navigator screenOptions={{ headerShown: false }}>
//       <Stack.Screen name="AdminHome" component={AdminHome} />
//       <Stack.Screen name="InAppNotifications" component={NotificationScreen} />
//       <Stack.Screen
//           name="AdminDrawer"
//           component={AdminDrawerScreen}
//           options={{ headerShown: false, presentation: "modal" }}
//         />
//       <Stack.Screen name="AdminTutor" component={AdminTutorScreen} />
//       <Stack.Screen name="AdminStudent" component={AdminStudentScreen} />
//       <Stack.Screen name="AdminSubject" component={AdminSubjectScreen} />
//       <Stack.Screen name="AdminClasses" component={AdminClassesScreen} />
//       <Stack.Screen name="BlockList" component={AdminBlockListScreen} />
//       <Stack.Screen name="AdminBlockedStudent" component={AdminBlockedStudent} />
//       <Stack.Screen name="Feedback" component={AdminFeedbackScreen} />
//       <Stack.Screen name="AdminProfile" component={AdminProfileScreen} />
//       <Stack.Screen name="AdminTutorDetailScreen" component={AdminTutorDetailScreen} />
//       {/* <Stack.Screen name="AdminTutorCourses" component={AdminTutorCourses} /> */}
//       <Stack.Screen name="AdminApprovedTutor" component={AdminApprovedTutor} />
//       <Stack.Screen name="AdminVenueManagement" component={AdminVenueManagement} />
//       <Stack.Screen name="AdminTutorPendingCourse" component={AdminTutorPendingCourse} />
//       <Stack.Screen name="AdminRestoreRequests" component={AdminRestoreRequestsScreen} />
//       <Stack.Screen name="AdminComplaints" component={AdminComplaintManagement} />
//     </Stack.Navigator>
//   );
// };

// export default AdminStack;
















































// // import React from "react";
// // import { createNativeStackNavigator } from "@react-navigation/native-stack";
// // import AdminHome from "../screens/Admin/AdminHome";
// // import AdminTutorScreen from "../screens/Admin/AdminTutorScreen";
// // import AdminStudentScreen from "../screens/Admin/AdminStudentScreen";
// // import AdminSubjectScreen from "../screens/Admin/AdminSubjectScreen";
// // import AdminDrawerScreen from "../screens/Admin/AdminDrawerScreen";
// // import AdminClassesScreen from "../screens/Admin/AdminClassesScreen";
// // import AdminBlockListScreen from "../screens/Admin/AdminBlockListScreen";
// // import AdminBlockedStudent from "../screens/Admin/AdminBlockedStudents";
// // import AdminFeedbackScreen from "../screens/Admin/AdminFeedbackScreen";
// // import AdminProfileScreen from "../screens/Admin/AdminProfileScreen";
// // import AdminTutorDetailScreen from "../screens/Admin/AdminTutorDetailScreen"
// // import AdminTutorCourses from "../screens/Admin/TutorCourses"
// // import AdminApprovedTutor from "../screens/Admin/AdminApprovedTutor"
// // import AdminVenueManagement from "../screens/Admin/AdminVenueManagement"
// // import AdminTutorPendingCourse from "../screens/Admin/AdminTutorPendingCourses"
// // import AdminRestoreRequestsScreen from "../screens/Admin/AdminRestoreRequestsScreen";
// // import AdminComplaintManagement from "../screens/Admin/AdminComplaintManagement";



// // const Stack = createNativeStackNavigator();

// // const AdminStack = () => {
// //   return (
// //     <Stack.Navigator screenOptions={{ headerShown: false }}>
// //       <Stack.Screen name="AdminHome" component={AdminHome} />
// //       <Stack.Screen
// //           name="AdminDrawer"
// //           component={AdminDrawerScreen}
// //           options={{ headerShown: false, presentation: "modal" }}
// //         />
// //       <Stack.Screen name="AdminTutor" component={AdminTutorScreen} />
// //       <Stack.Screen name="AdminStudent" component={AdminStudentScreen} />
// //       <Stack.Screen name="AdminSubject" component={AdminSubjectScreen} />
// //       <Stack.Screen name="AdminClasses" component={AdminClassesScreen} />
// //       <Stack.Screen name="BlockList" component={AdminBlockListScreen} />
// //       <Stack.Screen name="AdminBlockedStudent" component={AdminBlockedStudent} />
// //       <Stack.Screen name="Feedback" component={AdminFeedbackScreen} />
// //       <Stack.Screen name="AdminProfile" component={AdminProfileScreen} />
// //       <Stack.Screen name="AdminTutorDetailScreen" component={AdminTutorDetailScreen} />
// //       {/* <Stack.Screen name="AdminTutorCourses" component={AdminTutorCourses} /> */}
// //       <Stack.Screen name="AdminApprovedTutor" component={AdminApprovedTutor} />
// //       <Stack.Screen name="AdminVenueManagement" component={AdminVenueManagement} />
// //       <Stack.Screen name="AdminTutorPendingCourse" component={AdminTutorPendingCourse} />
// //       <Stack.Screen name="AdminRestoreRequests" component={AdminRestoreRequestsScreen} />
// //       <Stack.Screen name="AdminComplaints" component={AdminComplaintManagement} />
// //     </Stack.Navigator>
// //   );
// // };

// // export default AdminStack;

















































// // // import React from "react";
// // // import { createNativeStackNavigator } from "@react-navigation/native-stack";
// // // import AdminHome from "../screens/Admin/AdminHome";
// // // import AdminTutorScreen from "../screens/Admin/AdminTutorScreen";
// // // import AdminStudentScreen from "../screens/Admin/AdminStudentScreen";
// // // import AdminSubjectScreen from "../screens/Admin/AdminSubjectScreen";
// // // import AdminDrawerScreen from "../screens/Admin/AdminDrawerScreen";
// // // import AdminClassesScreen from "../screens/Admin/AdminClassesScreen";
// // // import AdminBlockListScreen from "../screens/Admin/AdminBlockListScreen";
// // // import AdminBlockedStudent from "../screens/Admin/AdminBlockedStudents";
// // // import AdminFeedbackScreen from "../screens/Admin/AdminFeedbackScreen";
// // // import AdminProfileScreen from "../screens/Admin/AdminProfileScreen";
// // // import AdminTutorDetailScreen from "../screens/Admin/AdminTutorDetailScreen"
// // // import AdminTutorCourses from "../screens/Admin/TutorCourses"
// // // import AdminApprovedTutor from "../screens/Admin/AdminApprovedTutor"
// // // import AdminVenueManagement from "../screens/Admin/AdminVenueManagement"
// // // import AdminTutorPendingCourse from "../screens/Admin/AdminTutorPendingCourses"
// // // import AdminRestoreRequestsScreen from "../screens/Admin/AdminRestoreRequestsScreen";



// // // const Stack = createNativeStackNavigator();

// // // const AdminStack = () => {
// // //   return (
// // //     <Stack.Navigator screenOptions={{ headerShown: false }}>
// // //       <Stack.Screen name="AdminHome" component={AdminHome} />
// // //       <Stack.Screen
// // //           name="AdminDrawer"
// // //           component={AdminDrawerScreen}
// // //           options={{ headerShown: false, presentation: "modal" }}
// // //         />
// // //       <Stack.Screen name="AdminTutor" component={AdminTutorScreen} />
// // //       <Stack.Screen name="AdminStudent" component={AdminStudentScreen} />
// // //       <Stack.Screen name="AdminSubject" component={AdminSubjectScreen} />
// // //       <Stack.Screen name="AdminClasses" component={AdminClassesScreen} />
// // //       <Stack.Screen name="BlockList" component={AdminBlockListScreen} />
// // //       <Stack.Screen name="AdminBlockedStudent" component={AdminBlockedStudent} />
// // //       <Stack.Screen name="Feedback" component={AdminFeedbackScreen} />
// // //       <Stack.Screen name="AdminProfile" component={AdminProfileScreen} />
// // //       <Stack.Screen name="AdminTutorDetailScreen" component={AdminTutorDetailScreen} />
// // //       {/* <Stack.Screen name="AdminTutorCourses" component={AdminTutorCourses} /> */}
// // //       <Stack.Screen name="AdminApprovedTutor" component={AdminApprovedTutor} />
// // //       <Stack.Screen name="AdminVenueManagement" component={AdminVenueManagement} />
// // //       <Stack.Screen name="AdminTutorPendingCourse" component={AdminTutorPendingCourse} />
// // //       <Stack.Screen name="AdminRestoreRequests" component={AdminRestoreRequestsScreen} />
// // //     </Stack.Navigator>
// // //   );
// // // };

// // // export default AdminStack;
















































// // // // import React from "react";
// // // // import { createNativeStackNavigator } from "@react-navigation/native-stack";
// // // // import AdminHome from "../screens/Admin/AdminHome";
// // // // import AdminTutorScreen from "../screens/Admin/AdminTutorScreen";
// // // // import AdminStudentScreen from "../screens/Admin/AdminStudentScreen";
// // // // import AdminSubjectScreen from "../screens/Admin/AdminSubjectScreen";
// // // // import AdminDrawerScreen from "../screens/Admin/AdminDrawerScreen";
// // // // import AdminClassesScreen from "../screens/Admin/AdminClassesScreen";
// // // // import AdminBlockListScreen from "../screens/Admin/AdminBlockListScreen";
// // // // import AdminBlockedStudent from "../screens/Admin/AdminBlockedStudents";
// // // // import AdminFeedbackScreen from "../screens/Admin/AdminFeedbackScreen";
// // // // import AdminProfileScreen from "../screens/Admin/AdminProfileScreen";
// // // // import AdminTutorDetailScreen from "../screens/Admin/AdminTutorDetailScreen"
// // // // import AdminTutorCourses from "../screens/Admin/TutorCourses"
// // // // import AdminApprovedTutor from "../screens/Admin/AdminApprovedTutor"
// // // // import AdminVenueManagement from "../screens/Admin/AdminVenueManagement"
// // // // import AdminTutorPendingCourse from "../screens/Admin/AdminTutorPendingCourses"



// // // // const Stack = createNativeStackNavigator();

// // // // const AdminStack = () => {
// // // //   return (
// // // //     <Stack.Navigator screenOptions={{ headerShown: false }}>
// // // //       <Stack.Screen name="AdminHome" component={AdminHome} />
// // // //       <Stack.Screen
// // // //           name="AdminDrawer"
// // // //           component={AdminDrawerScreen}
// // // //           options={{ headerShown: false, presentation: "modal" }}
// // // //         />
// // // //       <Stack.Screen name="AdminTutor" component={AdminTutorScreen} />
// // // //       <Stack.Screen name="AdminStudent" component={AdminStudentScreen} />
// // // //       <Stack.Screen name="AdminSubject" component={AdminSubjectScreen} />
// // // //       <Stack.Screen name="AdminClasses" component={AdminClassesScreen} />
// // // //       <Stack.Screen name="BlockList" component={AdminBlockListScreen} />
// // // //       <Stack.Screen name="AdminBlockedStudent" component={AdminBlockedStudent} />
// // // //       <Stack.Screen name="Feedback" component={AdminFeedbackScreen} />
// // // //       <Stack.Screen name="AdminProfile" component={AdminProfileScreen} />
// // // //       <Stack.Screen name="AdminTutorDetailScreen" component={AdminTutorDetailScreen} />
// // // //       {/* <Stack.Screen name="AdminTutorCourses" component={AdminTutorCourses} /> */}
// // // //       <Stack.Screen name="AdminApprovedTutor" component={AdminApprovedTutor} />
// // // //       <Stack.Screen name="AdminVenueManagement" component={AdminVenueManagement} />
// // // //       <Stack.Screen name="AdminTutorPendingCourse" component={AdminTutorPendingCourse} />
// // // //     </Stack.Navigator>
// // // //   );
// // // // };

// // // // export default AdminStack;
import React from "react";
import NotificationScreen from "../screens/utils/NotificationScreen";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import ChangePasswordScreen from "../screens/utils/ChangePasswordScreen";
import AnnouncementsScreen from "../screens/utils/AnnouncementsScreen";
import ComplaintUserScreen from "../screens/utils/ComplaintUserScreen";
import Dashboard from "../screens/Parents/Dashboard";
import ParentChildProfile from "../screens/Parents/ParentChildProfile";
import ParentChildCourses from "../screens/Parents/ParentChildCourses";
import ParentChildSchedule from "../screens/Parents/ParentChildSchedule";
import ParentChildTutors from "../screens/Parents/ParentChildTutors";
import ParentChildDetail from "../screens/Parents/ParentChildDetail";
import ParentChildClasses from "../screens/Parents/ParentChildClasses";
import ParentChildFee from "../screens/Parents/ParentChildFee";
import ParentChildReplacement from "../screens/Parents/ParentChildReplacement";
import { MyAttendance, AttendanceReport } from "../screens/Attendance/AttendanceViews";
import { MakeupList, MakeupDetail } from "../screens/Attendance/MakeupScreens";
import { Updates } from "../screens/Attendance/Updates";
import {
  AttendanceHistoryScreen,
  AttendanceRecordDetail,
  ChildAttendanceSummary,
} from "../screens/Attendance/AttendanceHistory";

import AcademicDashboard from "../screens/Assessment/AcademicDashboard";

const Stack = createNativeStackNavigator();

const AuthStack = () => {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Dashboard" component={Dashboard} />
      <Stack.Screen name="InAppNotifications" component={NotificationScreen} />
      <Stack.Screen name="ParentChildProfile" component={ParentChildProfile}/>
      <Stack.Screen name="ParentChildCourses" component={ParentChildCourses}/>
      <Stack.Screen name="ParentChildSchedule" component={ParentChildSchedule}/>
      <Stack.Screen name="ParentChildDetail" component={ParentChildDetail}/>
      <Stack.Screen name="ParentChildTutors" component={ParentChildTutors}/>
      <Stack.Screen name="ParentChildClasses" component={ParentChildClasses}/>
      <Stack.Screen name="ParentChildFee" component={ParentChildFee}/>
      <Stack.Screen name="ParentChildReplacement" component={ParentChildReplacement} />
      <Stack.Screen name="ParentComplaints">{props => <ComplaintUserScreen {...props} role="Parent" />}</Stack.Screen>
      <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
      <Stack.Screen name="Announcements" component={AnnouncementsScreen} initialParams={{ role: "parent" }} />
      <Stack.Screen name="MyAttendance" component={MyAttendance} />
      <Stack.Screen name="AttendanceReport" component={AttendanceReport} />
      <Stack.Screen name="MakeupList" component={MakeupList} initialParams={{ role: "parent" }} />
      <Stack.Screen name="MakeupDetail" component={MakeupDetail} />
      <Stack.Screen name="Updates" component={Updates} initialParams={{ role: "parent" }} />
      <Stack.Screen name="ChildAttendanceSummary" component={ChildAttendanceSummary} />
      <Stack.Screen name="ParentAttendanceHistory" component={AttendanceHistoryScreen} initialParams={{ role: "parent" }} />
      <Stack.Screen name="AttendanceRecordDetail" component={AttendanceRecordDetail} />
      <Stack.Screen name="AcademicDashboard" component={AcademicDashboard} />
    </Stack.Navigator>
  );
};

export default AuthStack;

















































// import React from "react";
// import NotificationScreen from "../screens/utils/NotificationScreen";
// import { createNativeStackNavigator } from "@react-navigation/native-stack";
// import Dashboard from "../screens/Parents/Dashboard";
// import ParentChildProfile from "../screens/Parents/ParentChildProfile";
// import ParentChildCourses from "../screens/Parents/ParentChildCourses";
// import ParentChildSchedule from "../screens/Parents/ParentChildSchedule";
// import ParentChildTutors from "../screens/Parents/ParentChildTutors";
// import ParentChildDetail from "../screens/Parents/ParentChildDetail";
// import ParentChildClasses from "../screens/Parents/ParentChildClasses";
// import ParentChildFee from "../screens/Parents/ParentChildFee";

// const Stack = createNativeStackNavigator();

// const AuthStack = () => {
//   return (
//     <Stack.Navigator screenOptions={{ headerShown: false }}>
//       <Stack.Screen name="Dashboard" component={Dashboard} />
//       <Stack.Screen name="InAppNotifications" component={NotificationScreen} />
//       <Stack.Screen name="ParentChildProfile" component={ParentChildProfile}/>
//       <Stack.Screen name="ParentChildCourses" component={ParentChildCourses}/>
//       <Stack.Screen name="ParentChildSchedule" component={ParentChildSchedule}/>
//       <Stack.Screen name="ParentChildDetail" component={ParentChildDetail}/>
//       <Stack.Screen name="ParentChildTutors" component={ParentChildTutors}/>
//       <Stack.Screen name="ParentChildClasses" component={ParentChildClasses}/>
//       <Stack.Screen name="ParentChildFee" component={ParentChildFee}/>
//     </Stack.Navigator>
//   );
// };

// export default AuthStack;
















































// // import React from "react";
// // import { createNativeStackNavigator } from "@react-navigation/native-stack";
// // import Dashboard from "../screens/Parents/Dashboard";
// // import ParentChildProfile from "../screens/Parents/ParentChildProfile";
// // import ParentChildCourses from "../screens/Parents/ParentChildCourses";
// // import ParentChildSchedule from "../screens/Parents/ParentChildSchedule";
// // import ParentChildTutors from "../screens/Parents/ParentChildTutors";
// // import ParentChildDetail from "../screens/Parents/ParentChildDetail";
// // import ParentChildClasses from "../screens/Parents/ParentChildClasses";
// // import ParentChildFee from "../screens/Parents/ParentChildFee";

// // const Stack = createNativeStackNavigator();

// // const AuthStack = () => {
// //   return (
// //     <Stack.Navigator screenOptions={{ headerShown: false }}>
// //       <Stack.Screen name="Dashboard" component={Dashboard} />
// //       <Stack.Screen name="ParentChildProfile" component={ParentChildProfile}/>
// //       <Stack.Screen name="ParentChildCourses" component={ParentChildCourses}/>
// //       <Stack.Screen name="ParentChildSchedule" component={ParentChildSchedule}/>
// //       <Stack.Screen name="ParentChildDetail" component={ParentChildDetail}/>
// //       <Stack.Screen name="ParentChildTutors" component={ParentChildTutors}/>
// //       <Stack.Screen name="ParentChildClasses" component={ParentChildClasses}/>
// //       <Stack.Screen name="ParentChildFee" component={ParentChildFee}/>
// //     </Stack.Navigator>
// //   );
// // };

// // export default AuthStack;
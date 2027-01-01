import SubjectTopics from "../screens/SubjectTopics";
import React from "react";
import NotificationScreen from "../screens/utils/NotificationScreen";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import ChangePasswordScreen from "../screens/utils/ChangePasswordScreen";
import AnnouncementsScreen from "../screens/utils/AnnouncementsScreen";
import { EndGroup } from "../screens/Attendance/EndGroup";
import TutorHome from "../screens/Tutor/TutorHome";
import TutorDrawer from "../screens/Tutor/TutorDrawer"
import TutorStudentRequest from "../screens/Tutor/TutorStudentRequest";
import TutorTodayClasses from "../screens/Tutor/TutorTodayClasses";
import TutorAllClasses from "../screens/Tutor/TutorAllClasses"
import TutorAddSubject from "../screens/Tutor/TutorAddSubject";
import TutorDashboard from "../screens/Tutor/TutorDashboard"
import TutorCourses from "../screens/Tutor/MarkCourseDoneScreen"
import MyStudent from "../screens/Tutor/MyStudentsScreen"
import ScheduleRequests from "../screens/utils/ScheduleRequests";
import TutorProfile from "../screens/Tutor/TutorProfile"
import StudentProfile from "../screens/Tutor/StudentProfile"
import History from "../screens/Tutor/History"
import PaymentScreen from "../screens/Tutor/TutorPaymentScreen"
import CancelClasses from "../screens/Tutor/TutorCancelClasses"
import TutorReplacementAssignments from "../screens/Tutor/TutorReplacementAssignments";
import ComplaintUserScreen from "../screens/utils/ComplaintUserScreen"
import MyFeedbackScreen, { FeedbackDetailScreen } from "../screens/utils/MyFeedbackScreen";
import ClassRemindersScreen from "../screens/utils/ClassRemindersScreen"
import ClassCancellationRequestsScreen from "../screens/utils/ClassCancellationRequestsScreen"
import ChatListScreen from "../screens/Chat/ChatListScreen"
import ChatThreadScreen from "../screens/Chat/ChatThreadScreen"
import { TutorGroups, TutorGroup, ClassForm } from "../screens/Attendance/TutorAttendance";
import {
  TutorAttendanceHome,
  TutorIndividualClasses,
  IndividualAttendanceForm,
} from "../screens/Attendance/TutorIndividualAttendance";
import { AttendanceHistoryScreen, AttendanceRecordDetail } from "../screens/Attendance/AttendanceHistory";
import { AttendanceReport } from "../screens/Attendance/AttendanceViews";
import { MakeupList, MakeupDetail, MakeupCreate } from "../screens/Attendance/MakeupScreens";
import { IndividualMakeups } from "../screens/Attendance/IndividualMakeups";
import StudentPerformanceScreen from "../screens/utils/StudentPerformanceScreen";


import TutorAssessments from "../screens/Assessment/TutorAssessments";
import TutorLeave from "../screens/Tutor/TutorLeave";
import TutorAssessmentForm from "../screens/Assessment/TutorAssessmentForm";
import TutorAssessmentDetail from "../screens/Assessment/TutorAssessmentDetail";
import FilePreview from "../screens/Assessment/FilePreview";
import TutorFinalQuizzes from "../screens/FinalQuiz/TutorFinalQuizzes";
import FinalQuizForm from "../screens/FinalQuiz/FinalQuizForm";
import FinalQuizPerformance from "../screens/FinalQuiz/FinalQuizPerformance";
import TutorProgress from "../screens/Assessment/TutorProgress";
import AcademicDashboard from "../screens/Assessment/AcademicDashboard";
import EarlyWarnings from "../screens/Tutor/EarlyWarnings";
import TutorStudyPlans, { TutorStudyPlanDetail } from "../screens/StudyPlan/TutorStudyPlans";
import TutorLessons from "../screens/Lessons/TutorLessons";
import LessonPlanForm from "../screens/Lessons/LessonPlanForm";
import LessonProgressForm from "../screens/Lessons/LessonProgressForm";
import LessonDetail from "../screens/Lessons/LessonDetail";
import ClassFeedbackHistory from "../screens/ClassFeedback/ClassFeedbackHistory";
import ClassFeedbackDetail from "../screens/ClassFeedback/ClassFeedbackDetail";
import TutorClassFeedback from "../screens/ClassFeedback/TutorClassFeedback";
import ClassFeedbackForm from "../screens/ClassFeedback/ClassFeedbackForm";
import TutorWorkload from "../screens/Tutor/TutorWorkload";
import TutorRecord from "../screens/Tutor/TutorRecord";

import HelpCenter from "../screens/Support/HelpCenter";
import TicketDetail from "../screens/Support/TicketDetail";
import NotificationSettings from "../screens/utils/NotificationSettings";
import AppDateScreen from "../screens/utils/AppDateScreen";
import ParentChatList from "../screens/Chat/ParentChatList";
import ParentChatThread from "../screens/Chat/ParentChatThread";
import TutorMaterials from "../screens/StudyMaterial/TutorMaterials";

const Stack = createNativeStackNavigator();

const TutorStack = () => {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="TutorHome" component={TutorHome} />
          <Stack.Screen
          name="TutorDrawer"
          component={TutorDrawer}
          options={{ headerShown: false, presentation: "modal" }}/>
        <Stack.Screen name="TutorStudentRequest" component={TutorStudentRequest} />
        <Stack.Screen name="TutorTodayClasses" component={TutorTodayClasses} />
        <Stack.Screen name="TutorAllClasses" component={TutorAllClasses} />
        <Stack.Screen name="TutorAddSubject" component={TutorAddSubject} />
        <Stack.Screen name="TutorProfile" component={TutorProfile} />
        <Stack.Screen name="StudentProfile" component={StudentProfile} />
        <Stack.Screen name="History" component={History} />
        <Stack.Screen name="TutorDashboard" component={TutorDashboard} />
        <Stack.Screen name="TutorWorkload" component={TutorWorkload} />
        <Stack.Screen name="TutorRecord" component={TutorRecord} />
        <Stack.Screen name="TutorCourses" component={TutorCourses} />
        <Stack.Screen name="MyStudent" component={MyStudent} />
        <Stack.Screen name="TutorStudentPerformance">
          {props => <StudentPerformanceScreen {...props} tutorMode />}
        </Stack.Screen>
        <Stack.Screen name="ChatList" component={ChatListScreen} />
        <Stack.Screen name="ChatThread" component={ChatThreadScreen} />
        <Stack.Screen name="Notification" component={ScheduleRequests} initialParams={{ role: "Tutor" }} />
        <Stack.Screen name="InAppNotifications" component={NotificationScreen} />
        <Stack.Screen name="PaymentScreen" component={PaymentScreen} />
        <Stack.Screen name="CancelClasses" component={CancelClasses} />
        <Stack.Screen name="TutorReplacementAssignments" component={TutorReplacementAssignments} />
        <Stack.Screen name="TutorCancellationRequests">{props => <ClassCancellationRequestsScreen {...props} role="Tutor" />}</Stack.Screen>
        <Stack.Screen name="MyFeedback" component={MyFeedbackScreen} />
        <Stack.Screen name="FeedbackDetail" component={FeedbackDetailScreen} />
        <Stack.Screen name="TutorComplaints">{props => <ComplaintUserScreen {...props} role="Tutor" />}</Stack.Screen>
        <Stack.Screen name="TutorClassReminders">{props => <ClassRemindersScreen {...props} role="Tutor" />}</Stack.Screen>
        <Stack.Screen name="TutorAttendance" component={TutorAttendanceHome} />
        <Stack.Screen name="TutorGroups" component={TutorGroups} />
        <Stack.Screen name="TutorIndividualClasses" component={TutorIndividualClasses} />
        <Stack.Screen name="IndividualAttendanceForm" component={IndividualAttendanceForm} />
        <Stack.Screen name="TutorAttendanceHistory" component={AttendanceHistoryScreen} initialParams={{ role: "tutor" }} />
        <Stack.Screen name="AttendanceRecordDetail" component={AttendanceRecordDetail} />
        <Stack.Screen name="TutorGroup" component={TutorGroup} />
        <Stack.Screen name="EndGroup" component={EndGroup} />
        <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
        <Stack.Screen name="Announcements" component={AnnouncementsScreen} />
        <Stack.Screen name="ClassForm" component={ClassForm} />
        <Stack.Screen name="AttendanceReport" component={AttendanceReport} />
        <Stack.Screen name="MakeupList" component={MakeupList} initialParams={{ role: "tutor" }} />
        <Stack.Screen name="MakeupDetail" component={MakeupDetail} />
        <Stack.Screen name="IndividualMakeups" component={IndividualMakeups} />
        <Stack.Screen name="MakeupCreate" component={MakeupCreate} />
      <Stack.Screen name="TutorAssessments" component={TutorAssessments} />
      <Stack.Screen name="TutorLeave" component={TutorLeave} />
      <Stack.Screen name="TutorExams" component={TutorAssessments} initialParams={{ examsOnly: true }} />
      <Stack.Screen name="TutorAssignments" component={TutorAssessments} initialParams={{ assignmentsOnly: true }} />
      <Stack.Screen name="TutorAssessmentForm" component={TutorAssessmentForm} />
      <Stack.Screen name="TutorAssessmentDetail" component={TutorAssessmentDetail} />
      <Stack.Screen name="FilePreview" component={FilePreview} />
      <Stack.Screen name="TutorProgress" component={TutorProgress} />
      <Stack.Screen name="AcademicDashboard" component={AcademicDashboard} />
      <Stack.Screen name="EarlyWarnings" component={EarlyWarnings} />
      <Stack.Screen name="TutorStudyPlans" component={TutorStudyPlans} />
      <Stack.Screen name="TutorLessons" component={TutorLessons} />
      <Stack.Screen name="LessonPlanForm" component={LessonPlanForm} />
      <Stack.Screen name="LessonProgressForm" component={LessonProgressForm} />
      <Stack.Screen name="LessonDetail" component={LessonDetail} />
      <Stack.Screen name="ClassFeedbackHistory" component={ClassFeedbackHistory} />
      <Stack.Screen name="ClassFeedbackDetail" component={ClassFeedbackDetail} />
      <Stack.Screen name="TutorClassFeedback" component={TutorClassFeedback} />
      <Stack.Screen name="ClassFeedbackForm" component={ClassFeedbackForm} />
      <Stack.Screen name="TutorStudyPlanDetail" component={TutorStudyPlanDetail} />
      <Stack.Screen name="TutorFinalQuizzes" component={TutorFinalQuizzes} />
      <Stack.Screen name="FinalQuizForm" component={FinalQuizForm} />
      <Stack.Screen name="FinalQuizPerformance" component={FinalQuizPerformance} />
      <Stack.Screen name="HelpCenter" component={HelpCenter} />
      <Stack.Screen name="SupportTicketDetail" component={TicketDetail} />
      <Stack.Screen name="NotificationSettings" component={NotificationSettings} />
      <Stack.Screen name="AppDate" component={AppDateScreen} />
      <Stack.Screen name="ParentChatList" component={ParentChatList} />
      <Stack.Screen name="ParentChatThread" component={ParentChatThread} />
      <Stack.Screen name="TutorMaterials" component={TutorMaterials} />
      <Stack.Screen name="SubjectTopics" component={SubjectTopics} />
    </Stack.Navigator>
  );
};

export default TutorStack;

















































// import React from "react";
// import NotificationScreen from "../screens/utils/NotificationScreen";
// import { createNativeStackNavigator } from "@react-navigation/native-stack";
// import TutorHome from "../screens/Tutor/TutorHome";
// import TutorDrawer from "../screens/Tutor/TutorDrawer"
// import TutorStudentRequest from "../screens/Tutor/TutorStudentRequest";
// import TutorTodayClasses from "../screens/Tutor/TutorTodayClasses";
// import TutorAllClasses from "../screens/Tutor/TutorAllClasses"
// import TutorAddSubject from "../screens/Tutor/TutorAddSubject";
// import TutorDashboard from "../screens/Tutor/TutorDashboard"
// import TutorCourses from "../screens/Tutor/MarkCourseDoneScreen"
// import MyStudent from "../screens/Tutor/MyStudentsScreen"
// import Notification from "../screens/Tutor/Notification"
// import TutorProfile from "../screens/Tutor/TutorProfile"
// import StudentProfile from "../screens/Tutor/StudentProfile"
// import History from "../screens/Tutor/History"
// import PaymentScreen from "../screens/Tutor/TutorPaymentScreen"
// import CancelClasses from "../screens/Tutor/TutorCancelClasses"
// import ComplaintUserScreen from "../screens/utils/ComplaintUserScreen"
// import ClassRemindersScreen from "../screens/utils/ClassRemindersScreen"
// import ClassCancellationRequestsScreen from "../screens/utils/ClassCancellationRequestsScreen"
// import ChatListScreen from "../screens/Chat/ChatListScreen"
// import ChatThreadScreen from "../screens/Chat/ChatThreadScreen"
// import { TutorGroups, TutorGroup, ClassForm } from "../screens/Attendance/TutorAttendance";
// import { AttendanceReport } from "../screens/Attendance/AttendanceViews";
// import { MakeupList, MakeupDetail, MakeupCreate } from "../screens/Attendance/MakeupScreens";


// const Stack = createNativeStackNavigator();

// const TutorStack = () => {
//   return (
//     <Stack.Navigator screenOptions={{ headerShown: false }}>
//         <Stack.Screen name="TutorHome" component={TutorHome} />
//           <Stack.Screen
//           name="TutorDrawer"
//           component={TutorDrawer}
//           options={{ headerShown: false, presentation: "modal" }}/>
//         <Stack.Screen name="TutorStudentRequest" component={TutorStudentRequest} />
//         <Stack.Screen name="TutorTodayClasses" component={TutorTodayClasses} />
//         <Stack.Screen name="TutorAllClasses" component={TutorAllClasses} />
//         <Stack.Screen name="TutorAddSubject" component={TutorAddSubject} />
//         <Stack.Screen name="TutorProfile" component={TutorProfile} />
//         <Stack.Screen name="StudentProfile" component={StudentProfile} />
//         <Stack.Screen name="History" component={History} />
//         <Stack.Screen name="TutorDashboard" component={TutorDashboard} />
//         <Stack.Screen name="TutorCourses" component={TutorCourses} />
//         <Stack.Screen name="MyStudent" component={MyStudent} />
//         <Stack.Screen name="ChatList" component={ChatListScreen} />
//         <Stack.Screen name="ChatThread" component={ChatThreadScreen} />
//         <Stack.Screen name="Notification" component={Notification} />
//         <Stack.Screen name="InAppNotifications" component={NotificationScreen} />
//         <Stack.Screen name="PaymentScreen" component={PaymentScreen} />
//         <Stack.Screen name="CancelClasses" component={CancelClasses} />
//         <Stack.Screen name="TutorCancellationRequests">{props => <ClassCancellationRequestsScreen {...props} role="Tutor" />}</Stack.Screen>
//         <Stack.Screen name="TutorComplaints">{props => <ComplaintUserScreen {...props} role="Tutor" />}</Stack.Screen>
//         <Stack.Screen name="TutorClassReminders">{props => <ClassRemindersScreen {...props} role="Tutor" />}</Stack.Screen>
//         <Stack.Screen name="TutorGroups" component={TutorGroups} />
//         <Stack.Screen name="TutorGroup" component={TutorGroup} />
//         <Stack.Screen name="ClassForm" component={ClassForm} />
//         <Stack.Screen name="AttendanceReport" component={AttendanceReport} />
//         <Stack.Screen name="MakeupList" component={MakeupList} initialParams={{ role: "tutor" }} />
//         <Stack.Screen name="MakeupDetail" component={MakeupDetail} />
//         <Stack.Screen name="MakeupCreate" component={MakeupCreate} />
//     </Stack.Navigator>
//   );
// };

// export default TutorStack;
















































// // import React from "react";
// // import NotificationScreen from "../screens/utils/NotificationScreen";
// // import { createNativeStackNavigator } from "@react-navigation/native-stack";
// // import TutorHome from "../screens/Tutor/TutorHome";
// // import TutorDrawer from "../screens/Tutor/TutorDrawer"
// // import TutorStudentRequest from "../screens/Tutor/TutorStudentRequest";
// // import TutorTodayClasses from "../screens/Tutor/TutorTodayClasses";
// // import TutorAllClasses from "../screens/Tutor/TutorAllClasses"
// // import TutorAddSubject from "../screens/Tutor/TutorAddSubject";
// // import TutorDashboard from "../screens/Tutor/TutorDashboard"
// // import TutorCourses from "../screens/Tutor/MarkCourseDoneScreen"
// // import MyStudent from "../screens/Tutor/MyStudentsScreen"
// // import Notification from "../screens/Tutor/Notification"
// // import TutorProfile from "../screens/Tutor/TutorProfile"
// // import StudentProfile from "../screens/Tutor/StudentProfile"
// // import History from "../screens/Tutor/History"
// // import PaymentScreen from "../screens/Tutor/TutorPaymentScreen"
// // import CancelClasses from "../screens/Tutor/TutorCancelClasses"
// // import ComplaintUserScreen from "../screens/utils/ComplaintUserScreen"
// // import ClassRemindersScreen from "../screens/utils/ClassRemindersScreen"
// // import ClassCancellationRequestsScreen from "../screens/utils/ClassCancellationRequestsScreen"
// // import ChatListScreen from "../screens/Chat/ChatListScreen"
// // import ChatThreadScreen from "../screens/Chat/ChatThreadScreen"


// // const Stack = createNativeStackNavigator();

// // const TutorStack = () => {
// //   return (
// //     <Stack.Navigator screenOptions={{ headerShown: false }}>
// //         <Stack.Screen name="TutorHome" component={TutorHome} />
// //           <Stack.Screen
// //           name="TutorDrawer"
// //           component={TutorDrawer}
// //           options={{ headerShown: false, presentation: "modal" }}/>
// //         <Stack.Screen name="TutorStudentRequest" component={TutorStudentRequest} />
// //         <Stack.Screen name="TutorTodayClasses" component={TutorTodayClasses} />
// //         <Stack.Screen name="TutorAllClasses" component={TutorAllClasses} />
// //         <Stack.Screen name="TutorAddSubject" component={TutorAddSubject} />
// //         <Stack.Screen name="TutorProfile" component={TutorProfile} />
// //         <Stack.Screen name="StudentProfile" component={StudentProfile} />
// //         <Stack.Screen name="History" component={History} />
// //         <Stack.Screen name="TutorDashboard" component={TutorDashboard} />
// //         <Stack.Screen name="TutorCourses" component={TutorCourses} />
// //         <Stack.Screen name="MyStudent" component={MyStudent} />
// //         <Stack.Screen name="ChatList" component={ChatListScreen} />
// //         <Stack.Screen name="ChatThread" component={ChatThreadScreen} />
// //         <Stack.Screen name="Notification" component={Notification} />
// //         <Stack.Screen name="InAppNotifications" component={NotificationScreen} />
// //         <Stack.Screen name="PaymentScreen" component={PaymentScreen} />
// //         <Stack.Screen name="CancelClasses" component={CancelClasses} />
// //         <Stack.Screen name="TutorCancellationRequests">{props => <ClassCancellationRequestsScreen {...props} role="Tutor" />}</Stack.Screen>
// //         <Stack.Screen name="TutorComplaints">{props => <ComplaintUserScreen {...props} role="Tutor" />}</Stack.Screen>
// //         <Stack.Screen name="TutorClassReminders">{props => <ClassRemindersScreen {...props} role="Tutor" />}</Stack.Screen>
// //     </Stack.Navigator>
// //   );
// // };

// // export default TutorStack;







































// // // import React from "react";
// // // import NotificationScreen from "../screens/utils/NotificationScreen";
// // // import { createNativeStackNavigator } from "@react-navigation/native-stack";
// // // import TutorHome from "../screens/Tutor/TutorHome";
// // // import TutorDrawer from "../screens/Tutor/TutorDrawer"
// // // import TutorStudentRequest from "../screens/Tutor/TutorStudentRequest";
// // // import TutorTodayClasses from "../screens/Tutor/TutorTodayClasses";
// // // import TutorAllClasses from "../screens/Tutor/TutorAllClasses"
// // // import TutorAddSubject from "../screens/Tutor/TutorAddSubject";
// // // import TutorDashboard from "../screens/Tutor/TutorDashboard"
// // // import TutorCourses from "../screens/Tutor/MarkCourseDoneScreen"
// // // import MyStudent from "../screens/Tutor/MyStudentsScreen"
// // // import Notification from "../screens/Tutor/Notification"
// // // import TutorProfile from "../screens/Tutor/TutorProfile"
// // // import StudentProfile from "../screens/Tutor/StudentProfile"
// // // import History from "../screens/Tutor/History"
// // // import PaymentScreen from "../screens/Tutor/TutorPaymentScreen"
// // // import CancelClasses from "../screens/Tutor/TutorCancelClasses"
// // // import ComplaintUserScreen from "../screens/utils/ComplaintUserScreen"
// // // import ClassRemindersScreen from "../screens/utils/ClassRemindersScreen"
// // // import ClassCancellationRequestsScreen from "../screens/utils/ClassCancellationRequestsScreen"


// // // const Stack = createNativeStackNavigator();

// // // const TutorStack = () => {
// // //   return (
// // //     <Stack.Navigator screenOptions={{ headerShown: false }}>
// // //         <Stack.Screen name="TutorHome" component={TutorHome} />
// // //           <Stack.Screen
// // //           name="TutorDrawer"
// // //           component={TutorDrawer}
// // //           options={{ headerShown: false, presentation: "modal" }}/>
// // //         <Stack.Screen name="TutorStudentRequest" component={TutorStudentRequest} />
// // //         <Stack.Screen name="TutorTodayClasses" component={TutorTodayClasses} />
// // //         <Stack.Screen name="TutorAllClasses" component={TutorAllClasses} />
// // //         <Stack.Screen name="TutorAddSubject" component={TutorAddSubject} />
// // //         <Stack.Screen name="TutorProfile" component={TutorProfile} />
// // //         <Stack.Screen name="StudentProfile" component={StudentProfile} />
// // //         <Stack.Screen name="History" component={History} />
// // //         <Stack.Screen name="TutorDashboard" component={TutorDashboard} />
// // //         <Stack.Screen name="TutorCourses" component={TutorCourses} />
// // //         <Stack.Screen name="MyStudent" component={MyStudent} />
// // //         <Stack.Screen name="Notification" component={Notification} />
// // //         <Stack.Screen name="InAppNotifications" component={NotificationScreen} />
// // //         <Stack.Screen name="PaymentScreen" component={PaymentScreen} />
// // //         <Stack.Screen name="CancelClasses" component={CancelClasses} />
// // //         <Stack.Screen name="TutorCancellationRequests">{props => <ClassCancellationRequestsScreen {...props} role="Tutor" />}</Stack.Screen>
// // //         <Stack.Screen name="TutorComplaints">{props => <ComplaintUserScreen {...props} role="Tutor" />}</Stack.Screen>
// // //         <Stack.Screen name="TutorClassReminders">{props => <ClassRemindersScreen {...props} role="Tutor" />}</Stack.Screen>
// // //     </Stack.Navigator>
// // //   );
// // // };

// // // export default TutorStack;
















































// // // // import React from "react";
// // // // import NotificationScreen from "../screens/utils/NotificationScreen";
// // // // import { createNativeStackNavigator } from "@react-navigation/native-stack";
// // // // import TutorHome from "../screens/Tutor/TutorHome";
// // // // import TutorDrawer from "../screens/Tutor/TutorDrawer"
// // // // import TutorStudentRequest from "../screens/Tutor/TutorStudentRequest";
// // // // import TutorTodayClasses from "../screens/Tutor/TutorTodayClasses";
// // // // import TutorAllClasses from "../screens/Tutor/TutorAllClasses"
// // // // import TutorAddSubject from "../screens/Tutor/TutorAddSubject";
// // // // import TutorDashboard from "../screens/Tutor/TutorDashboard"
// // // // import TutorCourses from "../screens/Tutor/MarkCourseDoneScreen"
// // // // import MyStudent from "../screens/Tutor/MyStudentsScreen"
// // // // import Notification from "../screens/Tutor/Notification"
// // // // import TutorProfile from "../screens/Tutor/TutorProfile"
// // // // import StudentProfile from "../screens/Tutor/StudentProfile"
// // // // import History from "../screens/Tutor/History"
// // // // import PaymentScreen from "../screens/Tutor/TutorPaymentScreen"
// // // // import CancelClasses from "../screens/Tutor/TutorCancelClasses"
// // // // import ComplaintUserScreen from "../screens/utils/ComplaintUserScreen"
// // // // import ClassRemindersScreen from "../screens/utils/ClassRemindersScreen"


// // // // const Stack = createNativeStackNavigator();

// // // // const TutorStack = () => {
// // // //   return (
// // // //     <Stack.Navigator screenOptions={{ headerShown: false }}>
// // // //         <Stack.Screen name="TutorHome" component={TutorHome} />
// // // //           <Stack.Screen
// // // //           name="TutorDrawer"
// // // //           component={TutorDrawer}
// // // //           options={{ headerShown: false, presentation: "modal" }}/>
// // // //         <Stack.Screen name="TutorStudentRequest" component={TutorStudentRequest} />
// // // //         <Stack.Screen name="TutorTodayClasses" component={TutorTodayClasses} />
// // // //         <Stack.Screen name="TutorAllClasses" component={TutorAllClasses} />
// // // //         <Stack.Screen name="TutorAddSubject" component={TutorAddSubject} />
// // // //         <Stack.Screen name="TutorProfile" component={TutorProfile} />
// // // //         <Stack.Screen name="StudentProfile" component={StudentProfile} />
// // // //         <Stack.Screen name="History" component={History} />
// // // //         <Stack.Screen name="TutorDashboard" component={TutorDashboard} />
// // // //         <Stack.Screen name="TutorCourses" component={TutorCourses} />
// // // //         <Stack.Screen name="MyStudent" component={MyStudent} />
// // // //         <Stack.Screen name="Notification" component={Notification} />
// // // //         <Stack.Screen name="InAppNotifications" component={NotificationScreen} />
// // // //         <Stack.Screen name="PaymentScreen" component={PaymentScreen} />
// // // //         <Stack.Screen name="CancelClasses" component={CancelClasses} />
// // // //         <Stack.Screen name="TutorComplaints">{props => <ComplaintUserScreen {...props} role="Tutor" />}</Stack.Screen>
// // // //         <Stack.Screen name="TutorClassReminders">{props => <ClassRemindersScreen {...props} role="Tutor" />}</Stack.Screen>
// // // //     </Stack.Navigator>
// // // //   );
// // // // };

// // // // export default TutorStack;






































// // // // // import React from "react";
// // // // // import { createNativeStackNavigator } from "@react-navigation/native-stack";
// // // // // import TutorHome from "../screens/Tutor/TutorHome";
// // // // // import TutorDrawer from "../screens/Tutor/TutorDrawer"
// // // // // import TutorStudentRequest from "../screens/Tutor/TutorStudentRequest";
// // // // // import TutorTodayClasses from "../screens/Tutor/TutorTodayClasses";
// // // // // import TutorAllClasses from "../screens/Tutor/TutorAllClasses"
// // // // // import TutorAddSubject from "../screens/Tutor/TutorAddSubject";
// // // // // import TutorDashboard from "../screens/Tutor/TutorDashboard"
// // // // // import TutorCourses from "../screens/Tutor/MarkCourseDoneScreen"
// // // // // import MyStudent from "../screens/Tutor/MyStudentsScreen"
// // // // // import Notification from "../screens/Tutor/Notification"
// // // // // import TutorProfile from "../screens/Tutor/TutorProfile"
// // // // // import StudentProfile from "../screens/Tutor/StudentProfile"
// // // // // import History from "../screens/Tutor/History"
// // // // // import PaymentScreen from "../screens/Tutor/TutorPaymentScreen"
// // // // // import CancelClasses from "../screens/Tutor/TutorCancelClasses"
// // // // // import ComplaintUserScreen from "../screens/utils/ComplaintUserScreen"
// // // // // import ClassRemindersScreen from "../screens/utils/ClassRemindersScreen"


// // // // // const Stack = createNativeStackNavigator();

// // // // // const TutorStack = () => {
// // // // //   return (
// // // // //     <Stack.Navigator screenOptions={{ headerShown: false }}>
// // // // //         <Stack.Screen name="TutorHome" component={TutorHome} />
// // // // //           <Stack.Screen
// // // // //           name="TutorDrawer"
// // // // //           component={TutorDrawer}
// // // // //           options={{ headerShown: false, presentation: "modal" }}/>
// // // // //         <Stack.Screen name="TutorStudentRequest" component={TutorStudentRequest} />
// // // // //         <Stack.Screen name="TutorTodayClasses" component={TutorTodayClasses} />
// // // // //         <Stack.Screen name="TutorAllClasses" component={TutorAllClasses} />
// // // // //         <Stack.Screen name="TutorAddSubject" component={TutorAddSubject} />
// // // // //         <Stack.Screen name="TutorProfile" component={TutorProfile} />
// // // // //         <Stack.Screen name="StudentProfile" component={StudentProfile} />
// // // // //         <Stack.Screen name="History" component={History} />
// // // // //         <Stack.Screen name="TutorDashboard" component={TutorDashboard} />
// // // // //         <Stack.Screen name="TutorCourses" component={TutorCourses} />
// // // // //         <Stack.Screen name="MyStudent" component={MyStudent} />
// // // // //         <Stack.Screen name="Notification" component={Notification} />
// // // // //         <Stack.Screen name="PaymentScreen" component={PaymentScreen} />
// // // // //         <Stack.Screen name="CancelClasses" component={CancelClasses} />
// // // // //         <Stack.Screen name="TutorComplaints">{props => <ComplaintUserScreen {...props} role="Tutor" />}</Stack.Screen>
// // // // //         <Stack.Screen name="TutorClassReminders">{props => <ClassRemindersScreen {...props} role="Tutor" />}</Stack.Screen>
// // // // //     </Stack.Navigator>
// // // // //   );
// // // // // };

// // // // // export default TutorStack;
















































// // // // // // import React from "react";
// // // // // // import { createNativeStackNavigator } from "@react-navigation/native-stack";
// // // // // // import TutorHome from "../screens/Tutor/TutorHome";
// // // // // // import TutorDrawer from "../screens/Tutor/TutorDrawer"
// // // // // // import TutorStudentRequest from "../screens/Tutor/TutorStudentRequest";
// // // // // // import TutorTodayClasses from "../screens/Tutor/TutorTodayClasses";
// // // // // // import TutorAllClasses from "../screens/Tutor/TutorAllClasses"
// // // // // // import TutorAddSubject from "../screens/Tutor/TutorAddSubject";
// // // // // // import TutorDashboard from "../screens/Tutor/TutorDashboard"
// // // // // // import TutorCourses from "../screens/Tutor/MarkCourseDoneScreen"
// // // // // // import MyStudent from "../screens/Tutor/MyStudentsScreen"
// // // // // // import Notification from "../screens/Tutor/Notification"
// // // // // // import TutorProfile from "../screens/Tutor/TutorProfile"
// // // // // // import StudentProfile from "../screens/Tutor/StudentProfile"
// // // // // // import History from "../screens/Tutor/History"
// // // // // // import PaymentScreen from "../screens/Tutor/TutorPaymentScreen"
// // // // // // import CancelClasses from "../screens/Tutor/TutorCancelClasses"
// // // // // // import ComplaintUserScreen from "../screens/utils/ComplaintUserScreen"


// // // // // // const Stack = createNativeStackNavigator();

// // // // // // const TutorStack = () => {
// // // // // //   return (
// // // // // //     <Stack.Navigator screenOptions={{ headerShown: false }}>
// // // // // //         <Stack.Screen name="TutorHome" component={TutorHome} />
// // // // // //           <Stack.Screen
// // // // // //           name="TutorDrawer"
// // // // // //           component={TutorDrawer}
// // // // // //           options={{ headerShown: false, presentation: "modal" }}/>
// // // // // //         <Stack.Screen name="TutorStudentRequest" component={TutorStudentRequest} />
// // // // // //         <Stack.Screen name="TutorTodayClasses" component={TutorTodayClasses} />
// // // // // //         <Stack.Screen name="TutorAllClasses" component={TutorAllClasses} />
// // // // // //         <Stack.Screen name="TutorAddSubject" component={TutorAddSubject} />
// // // // // //         <Stack.Screen name="TutorProfile" component={TutorProfile} />
// // // // // //         <Stack.Screen name="StudentProfile" component={StudentProfile} />
// // // // // //         <Stack.Screen name="History" component={History} />
// // // // // //         <Stack.Screen name="TutorDashboard" component={TutorDashboard} />
// // // // // //         <Stack.Screen name="TutorCourses" component={TutorCourses} />
// // // // // //         <Stack.Screen name="MyStudent" component={MyStudent} />
// // // // // //         <Stack.Screen name="Notification" component={Notification} />
// // // // // //         <Stack.Screen name="PaymentScreen" component={PaymentScreen} />
// // // // // //         <Stack.Screen name="CancelClasses" component={CancelClasses} />
// // // // // //         <Stack.Screen name="TutorComplaints">{props => <ComplaintUserScreen {...props} role="Tutor" />}</Stack.Screen>
// // // // // //     </Stack.Navigator>
// // // // // //   );
// // // // // // };

// // // // // // export default TutorStack;
















































// // // // // // // import React from "react";
// // // // // // // import { createNativeStackNavigator } from "@react-navigation/native-stack";
// // // // // // // import TutorHome from "../screens/Tutor/TutorHome";
// // // // // // // import TutorDrawer from "../screens/Tutor/TutorDrawer"
// // // // // // // import TutorStudentRequest from "../screens/Tutor/TutorStudentRequest";
// // // // // // // import TutorTodayClasses from "../screens/Tutor/TutorTodayClasses";
// // // // // // // import TutorAllClasses from "../screens/Tutor/TutorAllClasses"
// // // // // // // import TutorAddSubject from "../screens/Tutor/TutorAddSubject";
// // // // // // // import TutorDashboard from "../screens/Tutor/TutorDashboard"
// // // // // // // import TutorCourses from "../screens/Tutor/MarkCourseDoneScreen"
// // // // // // // import MyStudent from "../screens/Tutor/MyStudentsScreen"
// // // // // // // import Notification from "../screens/Tutor/Notification"
// // // // // // // import TutorProfile from "../screens/Tutor/TutorProfile"
// // // // // // // import StudentProfile from "../screens/Tutor/StudentProfile"
// // // // // // // import History from "../screens/Tutor/History"
// // // // // // // import PaymentScreen from "../screens/Tutor/TutorPaymentScreen"
// // // // // // // import CancelClasses from "../screens/Tutor/TutorCancelClasses"


// // // // // // // const Stack = createNativeStackNavigator();

// // // // // // // const TutorStack = () => {
// // // // // // //   return (
// // // // // // //     <Stack.Navigator screenOptions={{ headerShown: false }}>
// // // // // // //         <Stack.Screen name="TutorHome" component={TutorHome} />
// // // // // // //           <Stack.Screen
// // // // // // //           name="TutorDrawer"
// // // // // // //           component={TutorDrawer}
// // // // // // //           options={{ headerShown: false, presentation: "modal" }}/>
// // // // // // //         <Stack.Screen name="TutorStudentRequest" component={TutorStudentRequest} />
// // // // // // //         <Stack.Screen name="TutorTodayClasses" component={TutorTodayClasses} />
// // // // // // //         <Stack.Screen name="TutorAllClasses" component={TutorAllClasses} />
// // // // // // //         <Stack.Screen name="TutorAddSubject" component={TutorAddSubject} />
// // // // // // //         <Stack.Screen name="TutorProfile" component={TutorProfile} />
// // // // // // //         <Stack.Screen name="StudentProfile" component={StudentProfile} />
// // // // // // //         <Stack.Screen name="History" component={History} />
// // // // // // //         <Stack.Screen name="TutorDashboard" component={TutorDashboard} />
// // // // // // //         <Stack.Screen name="TutorCourses" component={TutorCourses} />
// // // // // // //         <Stack.Screen name="MyStudent" component={MyStudent} />
// // // // // // //         <Stack.Screen name="Notification" component={Notification} />
// // // // // // //         <Stack.Screen name="PaymentScreen" component={PaymentScreen} />
// // // // // // //         <Stack.Screen name="CancelClasses" component={CancelClasses} />
// // // // // // //     </Stack.Navigator>
// // // // // // //   );
// // // // // // // };

// // // // // // // export default TutorStack;
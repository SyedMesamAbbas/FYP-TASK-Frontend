import SubjectTopics from "../screens/SubjectTopics";
import React from "react";
import NotificationScreen from "../screens/utils/NotificationScreen";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import ChangePasswordScreen from "../screens/utils/ChangePasswordScreen";
import AnnouncementsScreen from "../screens/utils/AnnouncementsScreen";
import StudentHome from "../screens/Student/StudentHome";
import StudentFindTutor from "../screens/Student/StudentFindTutor";
import StudentAllClasses from "../screens/Student/StudentAllClasses";
import TodayClasses from "../screens/Student/TodayClasses"
import StudentDrawer from "../screens/Student/StudentDrawer";
import StudentCourses from "../screens/Student/StudentCourses";
import StudentAddCourses from "../screens/Student/StudentAddCourses";
import MyTutor from "../screens/Student/MyTutor"
import ScheduleRequests from "../screens/utils/ScheduleRequests";
import StudentHistory from "../screens/Student/StudentHistory";
import StudentProfile from "../screens/Student/StudentProfile";
import StudentFee from "../screens/Student/StudentFee";
import StudentFindTutorNonVisting from "../screens/Student/StudentFindTutorNonVisiting"
import TopicStudy from "../screens/Student/TopicStudy";
import { withTopic } from "../components/TopicStudyBooking";
import StudentAddFriend from "../screens/Student/StudentAddFriend"
import StudentFriendList from "../screens/Student/StudentFriendList"
import StudentGroup from '../screens/Student/StudentGroup';
import ComplaintUserScreen from "../screens/utils/ComplaintUserScreen";
import MyFeedbackScreen, { FeedbackDetailScreen } from "../screens/utils/MyFeedbackScreen";
import ClassRemindersScreen from "../screens/utils/ClassRemindersScreen";
import TopTutorsScreen from "../screens/Student/TopTutorsScreen";
import CompareTutorsScreen from "../screens/Student/CompareTutorsScreen";
import ClassCancellationRequestsScreen from "../screens/utils/ClassCancellationRequestsScreen";
import ChatListScreen from "../screens/Chat/ChatListScreen";
import ChatThreadScreen from "../screens/Chat/ChatThreadScreen";
import { MyAttendance, AttendanceReport } from "../screens/Attendance/AttendanceViews";
import { MakeupList, MakeupDetail } from "../screens/Attendance/MakeupScreens";
import { IndividualMakeups } from "../screens/Attendance/IndividualMakeups";
import { Updates } from "../screens/Attendance/Updates";
import { GroupClasses } from "../screens/Attendance/GroupClasses";
import { StudentAttendanceVerify } from "../screens/Attendance/StudentVerification";
import { AttendanceHistoryScreen, AttendanceRecordDetail } from "../screens/Attendance/AttendanceHistory";
import StudentPerformanceScreen from "../screens/utils/StudentPerformanceScreen";

import StudentAssessments from "../screens/Assessment/StudentAssessments";
import StudentAssessmentDetail from "../screens/Assessment/StudentAssessmentDetail";
import AcademicDashboard from "../screens/Assessment/AcademicDashboard";
import StudyPlan, { StudyHistory } from "../screens/StudyPlan/StudyPlan";
import StudyPreferences from "../screens/StudyPlan/StudyPreferences";
import StudentLessons from "../screens/Lessons/StudentLessons";
import LessonDetail from "../screens/Lessons/LessonDetail";
import ClassFeedbackHistory from "../screens/ClassFeedback/ClassFeedbackHistory";
import ClassFeedbackDetail from "../screens/ClassFeedback/ClassFeedbackDetail";
import FilePreview from "../screens/Assessment/FilePreview";
import StudentFinalQuizzes, { StudentFinalQuiz } from "../screens/FinalQuiz/StudentFinalQuiz";
import FinalQuizPerformance from "../screens/FinalQuiz/FinalQuizPerformance";
import MyCertificates from "../screens/FinalQuiz/MyCertificates";
import LearningGoals from "../screens/Goals/LearningGoals";
import GoalForm from "../screens/Goals/GoalForm";
import GoalDetail from "../screens/Goals/GoalDetail";
import StudentTutorReplacement from "../screens/Student/StudentTutorReplacement";
import RequestTutorReplacement from "../screens/Student/RequestTutorReplacement";
import StudentFavouriteTutors from "../screens/Student/StudentFavouriteTutors";
import StudentRecommendations from "../screens/Student/StudentRecommendations";
import SelectAnotherTutor from "../screens/Student/SelectAnotherTutor";

import HelpCenter from "../screens/Support/HelpCenter";
import TicketDetail from "../screens/Support/TicketDetail";
import NotificationSettings from "../screens/utils/NotificationSettings";
import AppDateScreen from "../screens/utils/AppDateScreen";
import TutorReviews from "../screens/utils/TutorReviews";
import StudentMaterials from "../screens/StudyMaterial/StudentMaterials";

const Stack = createNativeStackNavigator();
const FindTutorScreen = withTopic(StudentFindTutor);
const FindNonVisitingScreen = withTopic(StudentFindTutorNonVisting);

const StudentDrawerNavigator = () => {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="StudentHome" component={StudentHome} />
      <Stack.Screen name="StudentDrawer" component={StudentDrawer} options={{ headerShown: false, presentation: "modal" }}/>
      <Stack.Screen name="StudentCourses" component={StudentCourses} />
      <Stack.Screen name="StudentAddCourses" component={StudentAddCourses} />
      <Stack.Screen name="StudentFindTutor" component={FindTutorScreen} />
      <Stack.Screen name="CompareTutors" component={CompareTutorsScreen} />
      {/* <Stack.Screen name="ClassCancellationRequests" component={ClassCancellationRequestsScreen} /> */}
      <Stack.Screen name="StudentFindTutorNonVisting" component={FindNonVisitingScreen} />
      <Stack.Screen name="TopicStudy" component={TopicStudy} />
      <Stack.Screen name="SubjectTopics" component={SubjectTopics} />
      <Stack.Screen name="StudentAllClasses" component={StudentAllClasses} />
      <Stack.Screen name="TodayClasses" component={TodayClasses} />
      <Stack.Screen name="Notification" component={ScheduleRequests} initialParams={{ role: "Student" }} />
      <Stack.Screen name="InAppNotifications" component={NotificationScreen} />
      <Stack.Screen name="StudentHistory" component={StudentHistory} />
      <Stack.Screen name="StudentProfile" component={StudentProfile} />
      <Stack.Screen name="StudentFee" component={StudentFee} />
      <Stack.Screen name="StudentPerformance" component={StudentPerformanceScreen} />
      <Stack.Screen name="MyTutor" component={MyTutor} />
      <Stack.Screen name="ChatList" component={ChatListScreen} />
      <Stack.Screen name="ChatThread" component={ChatThreadScreen} />
      <Stack.Screen name="StudentAddFriend" component={StudentAddFriend} />
      <Stack.Screen name="StudentFriendList" component={StudentFriendList} />
      <Stack.Screen name="StudentGroup" component={StudentGroup}/>
      <Stack.Screen name="TopTutors" component={TopTutorsScreen} />
      <Stack.Screen name="MyFeedback" component={MyFeedbackScreen} />
      <Stack.Screen name="FeedbackDetail" component={FeedbackDetailScreen} />
      <Stack.Screen name="StudentComplaints">{props => <ComplaintUserScreen {...props} role="Student" />}</Stack.Screen>
      <Stack.Screen name="StudentClassReminders">{props => <ClassRemindersScreen {...props} role="Student" />}</Stack.Screen>
      <Stack.Screen name="StudentCancellationRequests">{props => <ClassCancellationRequestsScreen {...props} role="Student" />}</Stack.Screen>
      <Stack.Screen name="MyAttendance" component={MyAttendance} />
      <Stack.Screen name="AttendanceReport" component={AttendanceReport} />
      <Stack.Screen name="MakeupList" component={MakeupList} initialParams={{ role: "student" }} />
      <Stack.Screen name="MakeupDetail" component={MakeupDetail} />
      <Stack.Screen name="IndividualMakeups" component={IndividualMakeups} />
      <Stack.Screen name="Updates" component={Updates} initialParams={{ role: "student" }} />
      <Stack.Screen name="GroupClasses" component={GroupClasses} />
      <Stack.Screen name="StudentAttendanceVerify" component={StudentAttendanceVerify} />
      <Stack.Screen name="StudentAttendanceHistory" component={AttendanceHistoryScreen} initialParams={{ role: "student" }} />
      <Stack.Screen name="AttendanceRecordDetail" component={AttendanceRecordDetail} />
      <Stack.Screen name="StudentAssessments" component={StudentAssessments} />
      <Stack.Screen name="StudentAssignments" component={StudentAssessments} initialParams={{ initialFilter: "Available" }} />
      <Stack.Screen name="FilePreview" component={FilePreview} />
      <Stack.Screen name="StudentAssessmentDetail" component={StudentAssessmentDetail} />
      <Stack.Screen name="StudentTutorReplacement" component={StudentTutorReplacement} />
      <Stack.Screen name="RequestTutorReplacement" component={RequestTutorReplacement} />
      <Stack.Screen name="SelectAnotherTutor" component={SelectAnotherTutor} />
      <Stack.Screen name="StudentFavouriteTutors" component={StudentFavouriteTutors} />
      <Stack.Screen name="StudentRecommendations" component={StudentRecommendations} />
      <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
      <Stack.Screen name="Announcements" component={AnnouncementsScreen} />
      <Stack.Screen name="AcademicDashboard" component={AcademicDashboard} />
      <Stack.Screen name="StudyPlan" component={StudyPlan} />
      <Stack.Screen name="StudentLessons" component={StudentLessons} />
      <Stack.Screen name="LessonDetail" component={LessonDetail} />
      <Stack.Screen name="ClassFeedbackHistory" component={ClassFeedbackHistory} />
      <Stack.Screen name="ClassFeedbackDetail" component={ClassFeedbackDetail} />
      <Stack.Screen name="StudyHistory" component={StudyHistory} />
      <Stack.Screen name="StudyPreferences" component={StudyPreferences} />
      <Stack.Screen name="StudentFinalQuizzes" component={StudentFinalQuizzes} />
      <Stack.Screen name="StudentFinalQuiz" component={StudentFinalQuiz} />
      <Stack.Screen name="FinalQuizPerformance" component={FinalQuizPerformance} />
      <Stack.Screen name="MyCertificates" component={MyCertificates} />
      <Stack.Screen name="LearningGoals" component={LearningGoals} />
      <Stack.Screen name="GoalForm" component={GoalForm} />
      <Stack.Screen name="GoalDetail" component={GoalDetail} />
      
      <Stack.Screen name="HelpCenter" component={HelpCenter} />
      <Stack.Screen name="SupportTicketDetail" component={TicketDetail} />
      <Stack.Screen name="NotificationSettings" component={NotificationSettings} />
      <Stack.Screen name="AppDate" component={AppDateScreen} />
      <Stack.Screen name="TutorReviews" component={TutorReviews} />
      <Stack.Screen name="StudentMaterials" component={StudentMaterials} />
    </Stack.Navigator>
  );
};

export default StudentDrawerNavigator;





































// import React from "react";
// import NotificationScreen from "../screens/utils/NotificationScreen";
// import { createNativeStackNavigator } from "@react-navigation/native-stack";
// import StudentHome from "../screens/Student/StudentHome";
// import StudentFindTutor from "../screens/Student/StudentFindTutor";
// import StudentAllClasses from "../screens/Student/StudentAllClasses";
// import TodayClasses from "../screens/Student/TodayClasses"
// import StudentDrawer from "../screens/Student/StudentDrawer";
// import StudentCourses from "../screens/Student/StudentCourses";
// import StudentAddCourses from "../screens/Student/StudentAddCourses";
// import MyTutor from "../screens/Student/MyTutor"
// import Notification from "../screens/Student/Notification";
// import StudentHistory from "../screens/Student/StudentHistory";
// import StudentProfile from "../screens/Student/StudentProfile";
// import StudentFee from "../screens/Student/StudentFee";
// import StudentFindTutorNonVisting from "../screens/Student/StudentFindTutorNonVisiting"
// import StudentAddFiend from "../screens/Student/StudentAddFriend"
// import StudentFriendList from "../screens/Student/StudentFriendList"
// import StudentGroup from '../screens/Student/StudentGroup';
// import ComplaintUserScreen from "../screens/utils/ComplaintUserScreen";
// import ClassRemindersScreen from "../screens/utils/ClassRemindersScreen";
// import TopTutorsScreen from "../screens/Student/TopTutorsScreen";
// import CompareTutorsScreen from "../screens/Student/CompareTutorsScreen";
// import ClassCancellationRequestsScreen from "../screens/utils/ClassCancellationRequestsScreen";
// import ChatListScreen from "../screens/Chat/ChatListScreen";
// import ChatThreadScreen from "../screens/Chat/ChatThreadScreen";
// import { MyAttendance, AttendanceReport } from "../screens/Attendance/AttendanceViews";
// import { MakeupList, MakeupDetail } from "../screens/Attendance/MakeupScreens";
// import { Updates } from "../screens/Attendance/Updates";
// import { GroupClasses } from "../screens/Attendance/GroupClasses";

// const Stack = createNativeStackNavigator();

// const StudentDrawerNavigator = () => {
//   return (
//     <Stack.Navigator screenOptions={{ headerShown: false }}>
//       <Stack.Screen name="StudentHome" component={StudentHome} />
//       <Stack.Screen name="StudentDrawer" component={StudentDrawer} options={{ headerShown: false, presentation: "modal" }}/>
//       <Stack.Screen name="StudentCourses" component={StudentCourses} />
//       <Stack.Screen name="StudentAddCourses" component={StudentAddCourses} />
//       <Stack.Screen name="StudentFindTutor" component={StudentFindTutor} />
//       <Stack.Screen name="CompareTutors" component={CompareTutorsScreen} />
//       {/* <Stack.Screen name="ClassCancellationRequests" component={ClassCancellationRequestsScreen} /> */}
//       <Stack.Screen name="StudentFindTutorNonVisting" component={StudentFindTutorNonVisting} />
//       <Stack.Screen name="StudentAllClasses" component={StudentAllClasses} />
//       <Stack.Screen name="TodayClasses" component={TodayClasses} />
//       <Stack.Screen name="Notification" component={Notification} />
//       <Stack.Screen name="InAppNotifications" component={NotificationScreen} />
//       <Stack.Screen name="StudentHistory" component={StudentHistory} />
//       <Stack.Screen name="StudentProfile" component={StudentProfile} />
//       <Stack.Screen name="StudentFee" component={StudentFee} />
//       <Stack.Screen name="MyTutor" component={MyTutor} />
//       <Stack.Screen name="ChatList" component={ChatListScreen} />
//       <Stack.Screen name="ChatThread" component={ChatThreadScreen} />
//       <Stack.Screen name="StudentAddFiend" component={StudentAddFiend} />
//       <Stack.Screen name="StudentFriendList" component={StudentFriendList} />
//       <Stack.Screen name="StudentGroup" component={StudentGroup}/>
//       <Stack.Screen name="TopTutors" component={TopTutorsScreen} />
//       <Stack.Screen name="StudentComplaints">{props => <ComplaintUserScreen {...props} role="Student" />}</Stack.Screen>
//       <Stack.Screen name="StudentClassReminders">{props => <ClassRemindersScreen {...props} role="Student" />}</Stack.Screen>
//       <Stack.Screen name="StudentCancellationRequests">{props => <ClassCancellationRequestsScreen {...props} role="Student" />}</Stack.Screen>
//       <Stack.Screen name="MyAttendance" component={MyAttendance} />
//       <Stack.Screen name="AttendanceReport" component={AttendanceReport} />
//       <Stack.Screen name="MakeupList" component={MakeupList} initialParams={{ role: "student" }} />
//       <Stack.Screen name="MakeupDetail" component={MakeupDetail} />
//       <Stack.Screen name="Updates" component={Updates} initialParams={{ role: "student" }} />
//       <Stack.Screen name="GroupClasses" component={GroupClasses} />
//     </Stack.Navigator>
//   );
// };

// export default StudentDrawerNavigator;
















































// // import React from "react";
// // import NotificationScreen from "../screens/utils/NotificationScreen";
// // import { createNativeStackNavigator } from "@react-navigation/native-stack";
// // import StudentHome from "../screens/Student/StudentHome";
// // import StudentFindTutor from "../screens/Student/StudentFindTutor";
// // import StudentAllClasses from "../screens/Student/StudentAllClasses";
// // import TodayClasses from "../screens/Student/TodayClasses"
// // import StudentDrawer from "../screens/Student/StudentDrawer";
// // import StudentCourses from "../screens/Student/StudentCourses";
// // import StudentAddCourses from "../screens/Student/StudentAddCourses";
// // import MyTutor from "../screens/Student/MyTutor"
// // import Notification from "../screens/Student/Notification";
// // import StudentHistory from "../screens/Student/StudentHistory";
// // import StudentProfile from "../screens/Student/StudentProfile";
// // import StudentFee from "../screens/Student/StudentFee";
// // import StudentFindTutorNonVisting from "../screens/Student/StudentFindTutorNonVisiting"
// // import StudentAddFiend from "../screens/Student/StudentAddFriend"
// // import StudentFriendList from "../screens/Student/StudentFriendList"
// // import StudentGroup from '../screens/Student/StudentGroup';
// // import ComplaintUserScreen from "../screens/utils/ComplaintUserScreen";
// // import ClassRemindersScreen from "../screens/utils/ClassRemindersScreen";
// // import TopTutorsScreen from "../screens/Student/TopTutorsScreen";
// // import CompareTutorsScreen from "../screens/Student/CompareTutorsScreen";
// // import ClassCancellationRequestsScreen from "../screens/utils/ClassCancellationRequestsScreen";
// // import ChatListScreen from "../screens/Chat/ChatListScreen";
// // import ChatThreadScreen from "../screens/Chat/ChatThreadScreen";

// // const Stack = createNativeStackNavigator();

// // const StudentDrawerNavigator = () => {
// //   return (
// //     <Stack.Navigator screenOptions={{ headerShown: false }}>
// //       <Stack.Screen name="StudentHome" component={StudentHome} />
// //       <Stack.Screen name="StudentDrawer" component={StudentDrawer} options={{ headerShown: false, presentation: "modal" }}/>
// //       <Stack.Screen name="StudentCourses" component={StudentCourses} />
// //       <Stack.Screen name="StudentAddCourses" component={StudentAddCourses} />
// //       <Stack.Screen name="StudentFindTutor" component={StudentFindTutor} />
// //       <Stack.Screen name="CompareTutors" component={CompareTutorsScreen} />
// //       {/* <Stack.Screen name="ClassCancellationRequests" component={ClassCancellationRequestsScreen} /> */}
// //       <Stack.Screen name="StudentFindTutorNonVisting" component={StudentFindTutorNonVisting} />
// //       <Stack.Screen name="StudentAllClasses" component={StudentAllClasses} />
// //       <Stack.Screen name="TodayClasses" component={TodayClasses} />
// //       <Stack.Screen name="Notification" component={Notification} />
// //       <Stack.Screen name="InAppNotifications" component={NotificationScreen} />
// //       <Stack.Screen name="StudentHistory" component={StudentHistory} />
// //       <Stack.Screen name="StudentProfile" component={StudentProfile} />
// //       <Stack.Screen name="StudentFee" component={StudentFee} />
// //       <Stack.Screen name="MyTutor" component={MyTutor} />
// //       <Stack.Screen name="ChatList" component={ChatListScreen} />
// //       <Stack.Screen name="ChatThread" component={ChatThreadScreen} />
// //       <Stack.Screen name="StudentAddFiend" component={StudentAddFiend} />
// //       <Stack.Screen name="StudentFriendList" component={StudentFriendList} />
// //       <Stack.Screen name="StudentGroup" component={StudentGroup}/>
// //       <Stack.Screen name="TopTutors" component={TopTutorsScreen} />
// //       <Stack.Screen name="StudentComplaints">{props => <ComplaintUserScreen {...props} role="Student" />}</Stack.Screen>
// //       <Stack.Screen name="StudentClassReminders">{props => <ClassRemindersScreen {...props} role="Student" />}</Stack.Screen>
// //       <Stack.Screen name="StudentCancellationRequests">{props => <ClassCancellationRequestsScreen {...props} role="Student" />}</Stack.Screen>
// //     </Stack.Navigator>
// //   );
// // };

// // export default StudentDrawerNavigator;







































// // // import React from "react";
// // // import NotificationScreen from "../screens/utils/NotificationScreen";
// // // import { createNativeStackNavigator } from "@react-navigation/native-stack";
// // // import StudentHome from "../screens/Student/StudentHome";
// // // import StudentFindTutor from "../screens/Student/StudentFindTutor";
// // // import StudentAllClasses from "../screens/Student/StudentAllClasses";
// // // import TodayClasses from "../screens/Student/TodayClasses"
// // // import StudentDrawer from "../screens/Student/StudentDrawer";
// // // import StudentCourses from "../screens/Student/StudentCourses";
// // // import StudentAddCourses from "../screens/Student/StudentAddCourses";
// // // import MyTutor from "../screens/Student/MyTutor"
// // // import Notification from "../screens/Student/Notification";
// // // import StudentHistory from "../screens/Student/StudentHistory";
// // // import StudentProfile from "../screens/Student/StudentProfile";
// // // import StudentFee from "../screens/Student/StudentFee";
// // // import StudentFindTutorNonVisting from "../screens/Student/StudentFindTutorNonVisiting"
// // // import StudentAddFiend from "../screens/Student/StudentAddFriend"
// // // import StudentFriendList from "../screens/Student/StudentFriendList"
// // // import StudentGroup from '../screens/Student/StudentGroup';
// // // import ComplaintUserScreen from "../screens/utils/ComplaintUserScreen";
// // // import ClassRemindersScreen from "../screens/utils/ClassRemindersScreen";
// // // import TopTutorsScreen from "../screens/Student/TopTutorsScreen";
// // // import CompareTutorsScreen from "../screens/Student/CompareTutorsScreen";
// // // import ClassCancellationRequestsScreen from "../screens/utils/ClassCancellationRequestsScreen";
// // // import StudentFavouriteTutors from "../screens/Student/StudentFavouriteTutors";

// // // const Stack = createNativeStackNavigator();

// // // const StudentDrawerNavigator = () => {
// // //   return (
// // //     <Stack.Navigator screenOptions={{ headerShown: false }}>
// // //       <Stack.Screen name="StudentHome" component={StudentHome} />
// // //       <Stack.Screen name="StudentDrawer" component={StudentDrawer} options={{ headerShown: false, presentation: "modal" }}/>
// // //       <Stack.Screen name="StudentCourses" component={StudentCourses} />
// // //       <Stack.Screen name="StudentAddCourses" component={StudentAddCourses} />
// // //       <Stack.Screen name="StudentFindTutor" component={StudentFindTutor} />
// // //       <Stack.Screen name="CompareTutors" component={CompareTutorsScreen} />
// // //       {/* <Stack.Screen name="ClassCancellationRequests" component={ClassCancellationRequestsScreen} /> */}
// // //       <Stack.Screen name="StudentFindTutorNonVisting" component={StudentFindTutorNonVisting} />
// // //       <Stack.Screen name="StudentAllClasses" component={StudentAllClasses} />
// // //       <Stack.Screen name="TodayClasses" component={TodayClasses} />
// // //       <Stack.Screen name="Notification" component={Notification} />
// // //       <Stack.Screen name="InAppNotifications" component={NotificationScreen} />
// // //       <Stack.Screen name="StudentHistory" component={StudentHistory} />
// // //       <Stack.Screen name="StudentProfile" component={StudentProfile} />
// // //       <Stack.Screen name="StudentFee" component={StudentFee} />
// // //       <Stack.Screen name="MyTutor" component={MyTutor} />
// // //       <Stack.Screen name="StudentFavouriteTutors" component={StudentFavouriteTutors} />
// // //       <Stack.Screen name="StudentAddFiend" component={StudentAddFiend} />
// // //       <Stack.Screen name="StudentFriendList" component={StudentFriendList} />
// // //       <Stack.Screen name="StudentGroup" component={StudentGroup}/>
// // //       <Stack.Screen name="TopTutors" component={TopTutorsScreen} />
// // //       <Stack.Screen name="StudentComplaints">{props => <ComplaintUserScreen {...props} role="Student" />}</Stack.Screen>
// // //       <Stack.Screen name="StudentClassReminders">{props => <ClassRemindersScreen {...props} role="Student" />}</Stack.Screen>
// // //       <Stack.Screen name="StudentCancellationRequests">{props => <ClassCancellationRequestsScreen {...props} role="Student" />}</Stack.Screen>
// // //     </Stack.Navigator>
// // //   );
// // // };

// // // export default StudentDrawerNavigator;
















































// // // // import React from "react";
// // // // import NotificationScreen from "../screens/utils/NotificationScreen";
// // // // import { createNativeStackNavigator } from "@react-navigation/native-stack";
// // // // import StudentHome from "../screens/Student/StudentHome";
// // // // import StudentFindTutor from "../screens/Student/StudentFindTutor";
// // // // import StudentAllClasses from "../screens/Student/StudentAllClasses";
// // // // import TodayClasses from "../screens/Student/TodayClasses"
// // // // import StudentDrawer from "../screens/Student/StudentDrawer";
// // // // import StudentCourses from "../screens/Student/StudentCourses";
// // // // import StudentAddCourses from "../screens/Student/StudentAddCourses";
// // // // import MyTutor from "../screens/Student/MyTutor"
// // // // import Notification from "../screens/Student/Notification";
// // // // import StudentHistory from "../screens/Student/StudentHistory";
// // // // import StudentProfile from "../screens/Student/StudentProfile";
// // // // import StudentFee from "../screens/Student/StudentFee";
// // // // import StudentFindTutorNonVisting from "../screens/Student/StudentFindTutorNonVisiting"
// // // // import StudentAddFiend from "../screens/Student/StudentAddFriend"
// // // // import StudentFriendList from "../screens/Student/StudentFriendList"
// // // // import StudentGroup from '../screens/Student/StudentGroup';
// // // // import ComplaintUserScreen from "../screens/utils/ComplaintUserScreen";
// // // // import ClassRemindersScreen from "../screens/utils/ClassRemindersScreen";
// // // // import TopTutorsScreen from "../screens/Student/TopTutorsScreen";
// // // // import CompareTutorsScreen from "../screens/Student/CompareTutorsScreen";
// // // // import ClassCancellationRequestsScreen from "../screens/utils/ClassCancellationRequestsScreen";

// // // // const Stack = createNativeStackNavigator();

// // // // const StudentDrawerNavigator = () => {
// // // //   return (
// // // //     <Stack.Navigator screenOptions={{ headerShown: false }}>
// // // //       <Stack.Screen name="StudentHome" component={StudentHome} />
// // // //       <Stack.Screen name="StudentDrawer" component={StudentDrawer} options={{ headerShown: false, presentation: "modal" }}/>
// // // //       <Stack.Screen name="StudentCourses" component={StudentCourses} />
// // // //       <Stack.Screen name="StudentAddCourses" component={StudentAddCourses} />
// // // //       <Stack.Screen name="StudentFindTutor" component={StudentFindTutor} />
// // // //       <Stack.Screen name="CompareTutors" component={CompareTutorsScreen} />
// // // //       {/* <Stack.Screen name="ClassCancellationRequests" component={ClassCancellationRequestsScreen} /> */}
// // // //       <Stack.Screen name="StudentFindTutorNonVisting" component={StudentFindTutorNonVisting} />
// // // //       <Stack.Screen name="StudentAllClasses" component={StudentAllClasses} />
// // // //       <Stack.Screen name="TodayClasses" component={TodayClasses} />
// // // //       <Stack.Screen name="Notification" component={Notification} />
// // // //       <Stack.Screen name="InAppNotifications" component={NotificationScreen} />
// // // //       <Stack.Screen name="StudentHistory" component={StudentHistory} />
// // // //       <Stack.Screen name="StudentProfile" component={StudentProfile} />
// // // //       <Stack.Screen name="StudentFee" component={StudentFee} />
// // // //       <Stack.Screen name="MyTutor" component={MyTutor} />
// // // //       <Stack.Screen name="StudentAddFiend" component={StudentAddFiend} />
// // // //       <Stack.Screen name="StudentFriendList" component={StudentFriendList} />
// // // //       <Stack.Screen name="StudentGroup" component={StudentGroup}/>
// // // //       <Stack.Screen name="TopTutors" component={TopTutorsScreen} />
// // // //       <Stack.Screen name="StudentComplaints">{props => <ComplaintUserScreen {...props} role="Student" />}</Stack.Screen>
// // // //       <Stack.Screen name="StudentClassReminders">{props => <ClassRemindersScreen {...props} role="Student" />}</Stack.Screen>
// // // //       <Stack.Screen name="StudentCancellationRequests">{props => <ClassCancellationRequestsScreen {...props} role="Student" />}</Stack.Screen>
// // // //     </Stack.Navigator>
// // // //   );
// // // // };

// // // // export default StudentDrawerNavigator;


















































// // // // // import React from "react";
// // // // // import { createNativeStackNavigator } from "@react-navigation/native-stack";
// // // // // import StudentHome from "../screens/Student/StudentHome";
// // // // // import StudentFindTutor from "../screens/Student/StudentFindTutor";
// // // // // import StudentAllClasses from "../screens/Student/StudentAllClasses";
// // // // // import TodayClasses from "../screens/Student/TodayClasses"
// // // // // import StudentDrawer from "../screens/Student/StudentDrawer";
// // // // // import StudentCourses from "../screens/Student/StudentCourses";
// // // // // import StudentAddCourses from "../screens/Student/StudentAddCourses";
// // // // // import MyTutor from "../screens/Student/MyTutor"
// // // // // import Notification from "../screens/Student/Notification";
// // // // // import StudentHistory from "../screens/Student/StudentHistory";
// // // // // import StudentProfile from "../screens/Student/StudentProfile";
// // // // // import StudentFee from "../screens/Student/StudentFee";
// // // // // import StudentFindTutorNonVisting from "../screens/Student/StudentFindTutorNonVisiting"
// // // // // import StudentAddFiend from "../screens/Student/StudentAddFriend"
// // // // // import StudentFriendList from "../screens/Student/StudentFriendList"
// // // // // import StudentGroup from '../screens/Student/StudentGroup';
// // // // // import ComplaintUserScreen from "../screens/utils/ComplaintUserScreen";
// // // // // import ClassRemindersScreen from "../screens/utils/ClassRemindersScreen";


// // // // // const Stack = createNativeStackNavigator();

// // // // // const StudentDrawerNavigator = () => {
// // // // //   return (
// // // // //     <Stack.Navigator screenOptions={{ headerShown: false }}>
// // // // //       <Stack.Screen name="StudentHome" component={StudentHome} />
// // // // //       <Stack.Screen name="StudentDrawer" component={StudentDrawer} options={{ headerShown: false, presentation: "modal" }}/>
// // // // //       <Stack.Screen name="StudentCourses" component={StudentCourses} />
// // // // //       <Stack.Screen name="StudentAddCourses" component={StudentAddCourses} />
// // // // //       <Stack.Screen name="StudentFindTutor" component={StudentFindTutor} />
// // // // //       <Stack.Screen name="StudentFindTutorNonVisting" component={StudentFindTutorNonVisting} />
// // // // //       <Stack.Screen name="StudentAllClasses" component={StudentAllClasses} />
// // // // //       <Stack.Screen name="TodayClasses" component={TodayClasses} />
// // // // //       <Stack.Screen name="Notification" component={Notification} />
// // // // //       <Stack.Screen name="StudentHistory" component={StudentHistory} />
// // // // //       <Stack.Screen name="StudentProfile" component={StudentProfile} />
// // // // //       <Stack.Screen name="StudentFee" component={StudentFee} />
// // // // //       <Stack.Screen name="MyTutor" component={MyTutor} />
// // // // //       <Stack.Screen name="StudentAddFiend" component={StudentAddFiend} />
// // // // //       <Stack.Screen name="StudentFriendList" component={StudentFriendList} />
// // // // //       <Stack.Screen name="StudentGroup" component={StudentGroup}/>
// // // // //       <Stack.Screen name="StudentComplaints">{props => <ComplaintUserScreen {...props} role="Student" />}</Stack.Screen>
// // // // //       <Stack.Screen name="StudentClassReminders">{props => <ClassRemindersScreen {...props} role="Student" />}</Stack.Screen>
// // // // //     </Stack.Navigator>
// // // // //   );
// // // // // };

// // // // // export default StudentDrawerNavigator;







































// // // // // // import React from "react";
// // // // // // import { createNativeStackNavigator } from "@react-navigation/native-stack";
// // // // // // import StudentHome from "../screens/Student/StudentHome";
// // // // // // import StudentFindTutor from "../screens/Student/StudentFindTutor";
// // // // // // import StudentAllClasses from "../screens/Student/StudentAllClasses";
// // // // // // import TodayClasses from "../screens/Student/TodayClasses"
// // // // // // import StudentDrawer from "../screens/Student/StudentDrawer";
// // // // // // import StudentCourses from "../screens/Student/StudentCourses";
// // // // // // import StudentAddCourses from "../screens/Student/StudentAddCourses";
// // // // // // import MyTutor from "../screens/Student/MyTutor"
// // // // // // import Notification from "../screens/Student/Notification";
// // // // // // import StudentHistory from "../screens/Student/StudentHistory";
// // // // // // import StudentProfile from "../screens/Student/StudentProfile";
// // // // // // import StudentFee from "../screens/Student/StudentFee";
// // // // // // import StudentFindTutorNonVisting from "../screens/Student/StudentFindTutorNonVisiting"
// // // // // // import StudentAddFiend from "../screens/Student/StudentAddFriend"
// // // // // // import StudentFriendList from "../screens/Student/StudentFriendList"
// // // // // // import StudentGroup from '../screens/Student/StudentGroup';
// // // // // // import ComplaintUserScreen from "../screens/utils/ComplaintUserScreen";


// // // // // // const Stack = createNativeStackNavigator();

// // // // // // const StudentDrawerNavigator = () => {
// // // // // //   return (
// // // // // //     <Stack.Navigator screenOptions={{ headerShown: false }}>
// // // // // //       <Stack.Screen name="StudentHome" component={StudentHome} />
// // // // // //       <Stack.Screen name="StudentDrawer" component={StudentDrawer} options={{ headerShown: false, presentation: "modal" }}/>
// // // // // //       <Stack.Screen name="StudentCourses" component={StudentCourses} />
// // // // // //       <Stack.Screen name="StudentAddCourses" component={StudentAddCourses} />
// // // // // //       <Stack.Screen name="StudentFindTutor" component={StudentFindTutor} />
// // // // // //       <Stack.Screen name="StudentFindTutorNonVisting" component={StudentFindTutorNonVisting} />
// // // // // //       <Stack.Screen name="StudentAllClasses" component={StudentAllClasses} />
// // // // // //       <Stack.Screen name="TodayClasses" component={TodayClasses} />
// // // // // //       <Stack.Screen name="Notification" component={Notification} />
// // // // // //       <Stack.Screen name="StudentHistory" component={StudentHistory} />
// // // // // //       <Stack.Screen name="StudentProfile" component={StudentProfile} />
// // // // // //       <Stack.Screen name="StudentFee" component={StudentFee} />
// // // // // //       <Stack.Screen name="MyTutor" component={MyTutor} />
// // // // // //       <Stack.Screen name="StudentAddFiend" component={StudentAddFiend} />
// // // // // //       <Stack.Screen name="StudentFriendList" component={StudentFriendList} />
// // // // // //       <Stack.Screen name="StudentGroup" component={StudentGroup}/>
// // // // // //       <Stack.Screen name="StudentComplaints">{props => <ComplaintUserScreen {...props} role="Student" />}</Stack.Screen>
// // // // // //     </Stack.Navigator>
// // // // // //   );
// // // // // // };

// // // // // // export default StudentDrawerNavigator;

















































// // // // // // // import React from "react";
// // // // // // // import { createNativeStackNavigator } from "@react-navigation/native-stack";
// // // // // // // import StudentHome from "../screens/Student/StudentHome";
// // // // // // // import StudentFindTutor from "../screens/Student/StudentFindTutor";
// // // // // // // import StudentAllClasses from "../screens/Student/StudentAllClasses";
// // // // // // // import TodayClasses from "../screens/Student/TodayClasses"
// // // // // // // import StudentDrawer from "../screens/Student/StudentDrawer";
// // // // // // // import StudentCourses from "../screens/Student/StudentCourses";
// // // // // // // import StudentAddCourses from "../screens/Student/StudentAddCourses";
// // // // // // // import MyTutor from "../screens/Student/MyTutor"
// // // // // // // import Notification from "../screens/Student/Notification";
// // // // // // // import StudentHistory from "../screens/Student/StudentHistory";
// // // // // // // import StudentProfile from "../screens/Student/StudentProfile";
// // // // // // // import StudentFee from "../screens/Student/StudentFee";
// // // // // // // import StudentFindTutorNonVisting from "../screens/Student/StudentFindTutorNonVisiting"
// // // // // // // import StudentAddFiend from "../screens/Student/StudentAddFriend"
// // // // // // // import StudentFriendList from "../screens/Student/StudentFriendList"
// // // // // // // import StudentGroup from '../screens/Student/StudentGroup';


// // // // // // // const Stack = createNativeStackNavigator();

// // // // // // // const StudentDrawerNavigator = () => {
// // // // // // //   return (
// // // // // // //     <Stack.Navigator screenOptions={{ headerShown: false }}>
// // // // // // //       <Stack.Screen name="StudentHome" component={StudentHome} />
// // // // // // //       <Stack.Screen name="StudentDrawer" component={StudentDrawer} options={{ headerShown: false, presentation: "modal" }}/>
// // // // // // //       <Stack.Screen name="StudentCourses" component={StudentCourses} />
// // // // // // //       <Stack.Screen name="StudentAddCourses" component={StudentAddCourses} />
// // // // // // //       <Stack.Screen name="StudentFindTutor" component={StudentFindTutor} />
// // // // // // //       <Stack.Screen name="StudentFindTutorNonVisting" component={StudentFindTutorNonVisting} />
// // // // // // //       <Stack.Screen name="StudentAllClasses" component={StudentAllClasses} />
// // // // // // //       <Stack.Screen name="TodayClasses" component={TodayClasses} />
// // // // // // //       <Stack.Screen name="Notification" component={Notification} />
// // // // // // //       <Stack.Screen name="StudentHistory" component={StudentHistory} />
// // // // // // //       <Stack.Screen name="StudentProfile" component={StudentProfile} />
// // // // // // //       <Stack.Screen name="StudentFee" component={StudentFee} />
// // // // // // //       <Stack.Screen name="MyTutor" component={MyTutor} />
// // // // // // //       <Stack.Screen name="StudentAddFiend" component={StudentAddFiend} />
// // // // // // //       <Stack.Screen name="StudentFriendList" component={StudentFriendList} />
// // // // // // //       <Stack.Screen name="StudentGroup" component={StudentGroup}/>
// // // // // // //     </Stack.Navigator>
// // // // // // //   );
// // // // // // // };

// // // // // // // export default StudentDrawerNavigator;

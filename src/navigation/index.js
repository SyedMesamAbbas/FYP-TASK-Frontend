import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import AuthStack from "./AuthStack";
import TutorStack from "./TutorStack";
import StudentStack from "./StudentStack";
import AdminStack from "./AdminStack"
import ParentStack from "./ParentStack"
import AccountRestrictedScreen from "../screens/Auth/AccountRestrictedScreen";
import ClassReminderWatcher from "../screens/utils/ClassReminderWatcher";
import { AppDateStrip } from "../screens/utils/AppDateScreen";

const Stack = createNativeStackNavigator();

const RootNavigator = ({ navigationRef }) => {
  return (
    <>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="AuthStack" component={AuthStack} />
        <Stack.Screen name="TutorStack" component={TutorStack} />
        <Stack.Screen name="StudentStack" component={StudentStack} />
        <Stack.Screen name="AdminStack" component={AdminStack} />
        <Stack.Screen name="ParentStack" component={ParentStack} />
        <Stack.Screen name="AccountRestricted" component={AccountRestrictedScreen} />
      </Stack.Navigator>
      <AppDateStrip navigationRef={navigationRef} />
      <ClassReminderWatcher navigationRef={navigationRef} />
    </>
  );
};

export default RootNavigator;





























// import React from "react";
// import { createNativeStackNavigator } from "@react-navigation/native-stack";

// import AuthStack from "./AuthStack";
// import TutorStack from "./TutorStack";
// import StudentStack from "./StudentStack";
// import AdminStack from "./AdminStack"
// import ParentStack from "./ParentStack"
// import AccountRestrictedScreen from "../screens/Auth/AccountRestrictedScreen";

// const Stack = createNativeStackNavigator();

// const RootNavigator = () => {
//   return (
//     <Stack.Navigator screenOptions={{ headerShown: false }}>
//       <Stack.Screen name="AuthStack" component={AuthStack} />
//       <Stack.Screen name="TutorStack" component={TutorStack} />
//       <Stack.Screen name="StudentStack" component={StudentStack} />
//       <Stack.Screen name="AdminStack" component={AdminStack} />
//       <Stack.Screen name="ParentStack" component={ParentStack} />
//       <Stack.Screen name="AccountRestricted" component={AccountRestrictedScreen} />
//     </Stack.Navigator>
//   );
// };

// export default RootNavigator;
















































// // import React from "react";
// // import { createNativeStackNavigator } from "@react-navigation/native-stack";

// // import AuthStack from "./AuthStack";
// // import TutorStack from "./TutorStack";
// // import StudentStack from "./StudentStack";
// // import AdminStack from "./AdminStack"
// // import ParentStack from "./ParentStack"

// // const Stack = createNativeStackNavigator();

// // const RootNavigator = () => {
// //   return (
// //     <Stack.Navigator screenOptions={{ headerShown: false }}>
// //       <Stack.Screen name="AuthStack" component={AuthStack} />
// //       <Stack.Screen name="TutorStack" component={TutorStack} />
// //       <Stack.Screen name="StudentStack" component={StudentStack} />
// //       <Stack.Screen name="AdminStack" component={AdminStack} />
// //       <Stack.Screen name="ParentStack" component={ParentStack} />
// //     </Stack.Navigator>
// //   );
// // };

// // export default RootNavigator;
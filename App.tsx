import React from "react";
import RootNavigator from "./src/navigation";
import { NavigationContainer, useNavigationContainerRef } from "@react-navigation/native";
import { NotificationProvider } from "./src/context/NotificationContext";

const App = () => {
  const navigationRef = useNavigationContainerRef();
  return (
    <NotificationProvider>
      <NavigationContainer ref={navigationRef}>
        <RootNavigator navigationRef={navigationRef} />
      </NavigationContainer>
    </NotificationProvider>
  );
};

export default App;











// import React from "react";
// import RootNavigator from "./src/navigation";
// import { NavigationContainer, useNavigationContainerRef } from "@react-navigation/native";

// const App = () => {
//   const navigationRef = useNavigationContainerRef();
//   return (
//     <NavigationContainer ref={navigationRef}>
//       <RootNavigator navigationRef={navigationRef} />
//     </NavigationContainer>
//   );
// };

// export default App;




























// import React from "react";
// import RootNavigator from "./src/navigation";
// import { NavigationContainer } from "@react-navigation/native";
// const App = () => {
//   return (
//   <NavigationContainer>
//     <RootNavigator />
//   </NavigationContainer>
//   );
// };

// export default App;
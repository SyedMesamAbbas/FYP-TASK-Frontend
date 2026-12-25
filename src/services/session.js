import AsyncStorage from "@react-native-async-storage/async-storage";

const SESSION_KEYS = [
  "token", "userId", "role", "fullName", "email", "accountStatus",
  "latitude", "longitude",
];

// Ends the session and leaves only the login screen in the history, so the
// phone's Back button cannot return to the account.
export async function logout(navigation) {
  try {
    await AsyncStorage.multiRemove(SESSION_KEYS);
  } finally {
    let root = navigation;
    while (root.getParent()) root = root.getParent();
    root.reset({ index: 0, routes: [{ name: "AuthStack" }] });
  }
}

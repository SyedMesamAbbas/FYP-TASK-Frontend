import { Alert, Platform, ToastAndroid } from "react-native";

// ===========================================================================
// Tiny cross-platform toast (the SnackBar equivalent used by the Flutter
// favourite-heart feedback).
//
//   * Android: native ToastAndroid (non-blocking, like SnackBar).
//   * iOS:     no built-in toast - pass { forceAlert: true } when the
//              message must be seen (e.g. errors); success messages stay
//              silent because the heart flipping is the visible feedback.
// ===========================================================================

export function showToast(message, { forceAlert = false } = {}) {
  const text = String(message ?? "");
  if (!text) return;

  if (Platform.OS === "android") {
    ToastAndroid.show(text, ToastAndroid.SHORT);
  } else if (forceAlert) {
    Alert.alert(text);
  }
}

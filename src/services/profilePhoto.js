import AsyncStorage from "@react-native-async-storage/async-storage";
import ReactNativeBlobUtil from "react-native-blob-util";
import { launchImageLibrary } from "react-native-image-picker";
import { BASE_URL } from "../config/api";

// The API gives a path with a signed link; an Image needs the whole address.
export const photoUri = (url) =>
  url ? `${BASE_URL.replace(/\/api\/?$/i, "")}/${String(url).replace(/^\/+/, "")}` : null;

// Returns the chosen picture, or null when the user closes the gallery.
export async function pickPhoto() {
  const result = await launchImageLibrary({
    mediaType: "photo",
    maxWidth: 800,
    maxHeight: 800,
    quality: 0.8,
  });
  return result?.assets?.[0]?.uri ? result.assets[0] : null;
}

// signupToken is given during registration, when there is no login yet.
export async function uploadPhoto(asset, signupToken) {
  const token = signupToken ? null : await AsyncStorage.getItem("token");
  const body = [
    {
      name: "file",
      filename: asset.fileName || "photo.jpg",
      type: asset.type || "image/jpeg",
      data: ReactNativeBlobUtil.wrap(String(asset.uri).replace("file://", "")),
    },
  ];
  if (signupToken) body.push({ name: "locationToken", data: signupToken });

  const response = await ReactNativeBlobUtil.fetch(
    "POST",
    `${BASE_URL}/ProfileImage`,
    { "Content-Type": "multipart/form-data", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body,
  );
  let data = {};
  try {
    data = JSON.parse(response.data);
  } catch (e) {
    // Some error responses have no body.
  }
  if (response.info().status !== 200) throw new Error(data.message || "The photo could not be saved.");
  return data.url;
}

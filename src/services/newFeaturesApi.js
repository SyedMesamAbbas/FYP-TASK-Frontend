import AsyncStorage from "@react-native-async-storage/async-storage";
import ReactNativeBlobUtil from "react-native-blob-util";
import { BASE_URL } from "../config/api";

const localPath = uri => decodeURIComponent(uri.replace("file://", ""));

/** Uploads one study material file with its details. */
export const uploadMaterial = async ({ courseId, topicId, title, description, file }) => {
  const token = await AsyncStorage.getItem("token");
  const fields = [
    { name: "courseId", data: String(courseId) },
    { name: "title", data: title },
    { name: "description", data: description },
  ];
  if (topicId) fields.push({ name: "topicId", data: String(topicId) });
  fields.push({
    name: "file",
    filename: file.name,
    type: file.type,
    data: ReactNativeBlobUtil.wrap(localPath(file.uri)),
  });

  const response = await ReactNativeBlobUtil.fetch(
    "POST",
    `${BASE_URL}/StudyMaterial`,
    {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      "Content-Type": "multipart/form-data",
    },
    fields,
  );
  const status = response.info().status;
  let data = {};
  try {
    data = JSON.parse(response.data);
  } catch (e) {
    // The answer was not JSON; the status below decides.
  }
  if (status < 200 || status >= 300) {
    throw new Error(data.message || `Upload failed (${status}).`);
  }
  return data;
};

export const fileSize = bytes =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

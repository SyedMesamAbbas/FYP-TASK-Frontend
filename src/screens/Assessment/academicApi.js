// Helpers for the Assessment screens. Normal JSON calls reuse api() from Attendance.
import { Alert, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import ReactNativeBlobUtil from "react-native-blob-util";
import { pick, types, keepLocalCopy, errorCodes, isErrorWithCode } from "@react-native-documents/picker";
import { BASE_URL } from "../../config/api";
import { api, niceDate, niceTime } from "../Attendance/api";

export const ASSESSMENT_TYPES = {
  Quiz: "Quiz",
  Assignment: "Assignment",
  MonthlyTest: "Monthly Test",
  MidTerm: "Mid-Term Exam",
  Final: "Final Exam",
};

export const num = v => (typeof v === "number" ? String(Math.round(v * 100) / 100) : "-");
export const percent = v => (typeof v === "number" ? `${num(v)}%` : "-");
export const day = v => (v ? niceDate(String(v)) : "-");
// Server times have no time zone (they are Pakistan time), so they are shown as sent.
export const dayTime = v => (v ? `${niceDate(v)}, ${niceTime(v.slice(11, 16))}` : "-");

export const trendText = trend =>
  !trend || trend.change == null
    ? "Not enough results yet"
    : `${trend.status} (${trend.change > 0 ? "+" : ""}${num(trend.change)} points)`;

export const confirm = (title, message, onYes) =>
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: "Confirm", onPress: onYes },
  ]);

// Runs a request, shows the server's message and returns true on success.
export const runAction = async (action) => {
  try {
    const result = await action();
    Alert.alert("Success", result?.message || "Done.");
    return true;
  } catch (e) {
    Alert.alert("Error", e.message);
    return false;
  }
};

// The only formats an assignment may be uploaded in, and previewed.
export const isAllowedFile = name => /\.(pdf|jpe?g|png)$/i.test(String(name));
export const isPdf = name => /\.pdf$/i.test(String(name));

export const localPath = uri => decodeURIComponent(uri.replace("file://", ""));

// Lets the user choose files. Returns [] when the picker is cancelled.
export const pickFiles = async (multiple = true) => {
  try {
    const picked = await pick({
      allowMultiSelection: multiple,
      allowVirtualFiles: false,
      type: [types.pdf, types.images],
    });
    const refused = picked.find(f => !isAllowedFile(f.name));
    if (refused) {
      Alert.alert("Files", `${refused.name || "This file"}: only PDF, JPG, JPEG and PNG files are allowed.`);
      return [];
    }
    if (picked.length > 5 || picked.some(f => (f.size || 0) > 10 * 1024 * 1024)) {
      Alert.alert("Files", "Choose up to 5 files of 10 MB or less each.");
      return [];
    }
    const files = [];
    for (const f of picked) {
      const name = f.name || `file_${Date.now()}`;
      const [copy] = await keepLocalCopy({
        files: [{ uri: f.uri, fileName: name }],
        destination: "cachesDirectory",
      });
      if (copy.status !== "success") throw new Error(copy.copyError || "Unable to read the file.");
      files.push({ name, type: f.type || "application/octet-stream", uri: copy.localUri });
    }
    return files;
  } catch (e) {
    if (!(isErrorWithCode(e) && e.code === errorCodes.OPERATION_CANCELED)) {
      Alert.alert("File error", e.message);
    }
    return [];
  }
};

const uploadFiles = async (path, field, files) => {
  const token = await AsyncStorage.getItem("token");
  const response = await ReactNativeBlobUtil.fetch(
    "POST",
    `${BASE_URL}/${path}`,
    { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "multipart/form-data" },
    files.map(f => ({
      name: field,
      filename: f.name,
      type: f.type,
      data: ReactNativeBlobUtil.wrap(localPath(f.uri)),
    })),
  );
  const status = response.info().status;
  let data = {};
  try {
    data = JSON.parse(response.data);
  } catch (e) {
    // Some error responses have no JSON body.
  }
  if (status < 200 || status >= 300) throw new Error(data.message || `Upload failed (${status}).`);
  return data;
};

export const submitAssignment = (assessmentId, files) =>
  uploadFiles(`student/assessments/${assessmentId}/submit`, "files", files);

// The tutor's question file (at most one per assessment).
export const questionFilePath = assessmentId => `assessments/${assessmentId}/question-file`;
export const attachQuestion = (assessmentId, file) =>
  uploadFiles(questionFilePath(assessmentId), "file", [file]);

// Fetches a file from the API into the app's own cache.
const fetchToCache = async (path, target) => {
  const token = await AsyncStorage.getItem("token");
  const response = await ReactNativeBlobUtil.config({ path: target })
    .fetch("GET", `${BASE_URL}/${path}`, { Authorization: `Bearer ${token}` });
  const status = response.info().status;
  if (status !== 200) {
    await ReactNativeBlobUtil.fs.unlink(target).catch(() => {});
    throw new Error(status === 404 ? "File not found." : `Download failed (${status}).`);
  }
  return response;
};

// A temporary copy for the in-app viewer; nothing is saved to Downloads.
export const fetchPreview = async (path, fileName) => {
  const extension = String(fileName).split(".").pop().toLowerCase();
  const target = `${ReactNativeBlobUtil.fs.dirs.CacheDir}/preview_${Date.now()}.${extension}`;
  await fetchToCache(path, target);
  return target;
};

export const removePreview = target => ReactNativeBlobUtil.fs.unlink(target).catch(() => {});

// Downloads a PDF report or a submitted file (Android: Downloads folder).
export const download = async (path, fileName) => {
  try {
    const safe = String(fileName).replace(/[\\/:*?"<>|]/g, "_");
    const target = `${ReactNativeBlobUtil.fs.dirs.CacheDir}/${safe}`;
    const response = await fetchToCache(path, target);
    if (Platform.OS === "ios") {
      ReactNativeBlobUtil.ios.openDocument(target);
      return;
    }
    if (Platform.Version >= 29) {
      await ReactNativeBlobUtil.MediaCollection.copyToMediaStore(
        { name: safe, parentFolder: "", mimeType: response.info().headers["Content-Type"] || "application/octet-stream" },
        "Download",
        target,
      );
    } else {
      await ReactNativeBlobUtil.fs.cp(target, `${ReactNativeBlobUtil.fs.dirs.DownloadDir}/${safe}`);
    }
    Alert.alert("Saved", `${safe} is in your Downloads folder.`);
  } catch (e) {
    Alert.alert("Download", e.message);
  }
};

export { api };

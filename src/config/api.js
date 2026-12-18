import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";
import ReactNativeBlobUtil from "react-native-blob-util";

// BUILD MARKER: after reloading the app, this line MUST appear
// in the Metro console. If it does not, the phone is still
// running an old JS bundle (stale build) - restart Metro with
// --reset-cache and reload.
console.log(
  "[HouseOfTutor] payment upload fix v3 loaded (blob-util + ping pre-flight)"
);

//For Emulator
// export const BASE_URL = "http://10.0.2.2:5000/api";

//cls for terminal clear in cmd 


//For Mobile
// export const BASE_URL =    "http://192.168.43.74:5000/api";
//For Sherazi 5G
// export const BASE_URL =       "http://192.168.18.67:5000/api";

//For Sherazi 
export const BASE_URL =       "http://192.168.137.1:5000/api";

// Attach the current session token to Axios API calls. Existing screens can
// continue to pass explicit Authorization headers; those headers are retained.
axios.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem("token");
  const requestUrl = String(config.url || "");
  const backendRequest = requestUrl.startsWith(BASE_URL) ||
    String(config.baseURL || "").startsWith(BASE_URL);
  if (backendRequest && token && !config.headers?.Authorization) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Native fetch helper used by screens that call this API with fetch().
// External requests (e.g. map/geocoding services) never receive the app token.
export async function apiFetch(input, options = {}) {
  const url = typeof input === "string" ? input : input?.url || "";
  const headers = { ...(options.headers || {}) };
  if (url.startsWith(BASE_URL)) {
    const token = await AsyncStorage.getItem("token");
    const hasAuthorization = Object.keys(headers).some(
      (key) => key.toLowerCase() === "authorization"
    );
    if (token && !hasAuthorization) headers.Authorization = `Bearer ${token}`;
  }
  return fetch(input, { ...options, headers });
}

// =====================================================
// CONNECTIVITY CHECK
// GET /api/Student/ping (anonymous). Used when a payment
// upload fails with "Network Error" so the app can tell
// "backend not reachable / wrong IP" apart from
// "upload failed". ANY HTTP response counts as reachable
// (works even against an older backend without /ping).
// =====================================================
export async function checkServerReachable(timeoutMs = 6000) {
  try {
    const controller =
      typeof AbortController !== "undefined"
        ? new AbortController()
        : null;

    const timer = controller
      ? setTimeout(() => controller.abort(), timeoutMs)
      : null;

    await fetch(`${BASE_URL}/Student/ping`, {
      method: "GET",
      ...(controller ? { signal: controller.signal } : {}),
    });

    if (timer) clearTimeout(timer);
    console.log(
      "[ping]",
      `${BASE_URL}/Student/ping`,
      "-> reachable"
    );
    return true;
  } catch (e) {
    console.log(
      "[ping]",
      `${BASE_URL}/Student/ping`,
      "-> unreachable:",
      e?.message
    );
    return false;
  }
}

// =====================================================
// PAYMENT PROOF UPLOAD (multipart)
// Uses ReactNativeBlobUtil - the SAME uploader the app
// already uses for course content uploads in
// StudentAddCourses (axios FormData uploads are not used
// anywhere else in this app).
// =====================================================
export async function uploadPaymentProof(url, fields, token) {
  const body = [
    { name: "feeId", data: String(fields.feeId) },
    { name: "amount", data: String(fields.amount) },
  ];

  if (fields.transactionReference) {
    body.push({
      name: "transactionReference",
      data: String(fields.transactionReference),
    });
  }

  const filePath = String(fields.fileUri || "").startsWith(
    "file://"
  )
    ? String(fields.fileUri).replace("file://", "")
    : fields.fileUri;

  body.push({
    name: "screenshot",
    filename: fields.fileName || `payment_${Date.now()}.jpg`,
    type: fields.fileType || "image/jpeg",
    data: ReactNativeBlobUtil.wrap(filePath),
  });

  const response = await ReactNativeBlobUtil.fetch(
    "POST",
    url,
    {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      "Content-Type": "multipart/form-data",
    },
    body
  );

  const status = response.info().status;

  let data = {};
  try {
    data = response.data ? JSON.parse(response.data) : {};
  } catch (e) {
    data = { message: response.data };
  }

  if (status < 200 || status >= 300) {
    const error = new Error(
      data?.message ||
        (typeof response.data === "string"
          ? response.data
          : null) ||
        `Request failed with status code ${status}.`
    );
    error.response = { status, data };
    error.code = "ERR_BAD_RESPONSE";
    throw error;
  }

  return data;
}
















































// import axios from "axios";
// import AsyncStorage from "@react-native-async-storage/async-storage";

// //For Emulator
// // export const BASE_URL = "http://10.0.2.2:5000/api";

// //cls for terminal clear in cmd 


// //For Mobile
// // export const BASE_URL =    "http://192.168.43.74:5000/api";
// //For Sherazi 5G
// // export const BASE_URL =       "http://192.168.18.67:5000/api";

// //For Sherazi 
// export const BASE_URL =       "http://192.168.137.1:5000/api";

// // Attach the current session token to Axios API calls. Existing screens can
// // continue to pass explicit Authorization headers; those headers are retained.
// axios.interceptors.request.use(async (config) => {
//   const token = await AsyncStorage.getItem("token");
//   const requestUrl = String(config.url || "");
//   const backendRequest = requestUrl.startsWith(BASE_URL) ||
//     String(config.baseURL || "").startsWith(BASE_URL);
//   if (backendRequest && token && !config.headers?.Authorization) {
//     config.headers = config.headers || {};
//     config.headers.Authorization = `Bearer ${token}`;
//   }
//   return config;
// });

// // Native fetch helper used by screens that call this API with fetch().
// // External requests (e.g. map/geocoding services) never receive the app token.
// export async function apiFetch(input, options = {}) {
//   const url = typeof input === "string" ? input : input?.url || "";
//   const headers = { ...(options.headers || {}) };
//   if (url.startsWith(BASE_URL)) {
//     const token = await AsyncStorage.getItem("token");
//     const hasAuthorization = Object.keys(headers).some(
//       (key) => key.toLowerCase() === "authorization"
//     );
//     if (token && !hasAuthorization) headers.Authorization = `Bearer ${token}`;
//   }
//   return fetch(input, { ...options, headers });
// }
















































// // //For Emulator
// // // export const BASE_URL = "http://10.0.2.2:5000/api";

// // //cls for terminal clear in cmd 


// // //For Mobile
// // // export const BASE_URL =    "http://192.168.43.74:5000/api";
// // //For Sherazi 5G
// // // export const BASE_URL =       "http://192.168.18.67:5000/api";

// // //For Sherazi 
// // export const BASE_URL =       "http://192.168.137.1:5000/api";

// // //for Bhena Hotspot
// // // export const BASE_URL =    "http://10.56.100.19:5000/api";

// // //For Zaryab Hotspot
// // //export const BASE_URL =       "http://192.168.43.74:5000/api";

// // //For Faizan Hotspot Hotspot
// // // export const BASE_URL =       "http://192.168.43.74:5000/api";

// // //For My Mobile Hotspot
// // // export const BASE_URL = "http://192.168.43.74:5000/api";

// // //===============================================To Run API===============================================
// // // dotnet clean
// // // dotnet build
// // // dotnet run

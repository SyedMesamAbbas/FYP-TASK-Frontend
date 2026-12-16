import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";

//For Emulator
// export const BASE_URL = "http://10.0.2.2:5000/api";

//cls for terminal clear in cmd 


//For Mobile
// export const BASE_URL =    "http://192.168.43.74:5000/api";
//For Sherazi 5G
// export const BASE_URL =       "http://192.168.18.67:5000/api";

//For Sherazi 
export const BASE_URL =       "http://192.168.43.74:5000/api";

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
















































// //For Emulator
// // export const BASE_URL = "http://10.0.2.2:5000/api";

// //cls for terminal clear in cmd 


// //For Mobile
// // export const BASE_URL =    "http://192.168.43.74:5000/api";
// //For Sherazi 5G
// // export const BASE_URL =       "http://192.168.18.67:5000/api";

// //For Sherazi 
// export const BASE_URL =       "http://192.168.137.1:5000/api";

// //for Bhena Hotspot
// // export const BASE_URL =    "http://10.56.100.19:5000/api";

// //For Zaryab Hotspot
// //export const BASE_URL =       "http://192.168.43.74:5000/api";

// //For Faizan Hotspot Hotspot
// // export const BASE_URL =       "http://192.168.43.74:5000/api";

// //For My Mobile Hotspot
// // export const BASE_URL = "http://192.168.43.74:5000/api";

// //===============================================To Run API===============================================
// // dotnet clean
// // dotnet build
// // dotnet run

import AsyncStorage from "@react-native-async-storage/async-storage";
import {BASE_URL, apiFetch} from "../config/api";

async function request(path, {method = "GET", body} = {}) {
  const token = await AsyncStorage.getItem("token");
  if (!token) throw new Error("Your session has expired. Please sign in again.");
  const response = await apiFetch(`${BASE_URL}/ClassCancellation${path}`, {
    method,
    headers: {Authorization: `Bearer ${token}`, Accept: "application/json", ...(body ? {"Content-Type": "application/json"} : {})},
    ...(body ? {body: JSON.stringify(body)} : {}),
  });
  const text = await response.text();
  let data = {};
  if (text) { try { data = JSON.parse(text); } catch { data = {message: text}; } }
  if (!response.ok) throw new Error(data?.message || `Cancellation request failed (${response.status}).`);
  return data;
}

export const classCancellationApi = {
  list(role) { return request(`/${role === "Tutor" ? "tutor" : "student"}`); },
  decide(cancellationId, decision, response) {
    return request(`/${encodeURIComponent(cancellationId)}/decision`, {method: "PUT", body: {decision, response: response?.trim() || null}});
  },
};

import AsyncStorage from "@react-native-async-storage/async-storage";
import { BASE_URL, apiFetch } from "../config/api";

async function send(path, { method = "GET", body } = {}) {
  const token = await AsyncStorage.getItem("token");
  if (!token) throw new Error("Your session has expired. Please sign in again.");

  const response = await apiFetch(`${BASE_URL}/Reminder${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const text = await response.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }

  if (response.status === 404 && path === "/pending") return { count: 0, reminders: [] };
  if (!response.ok) {
    throw new Error(data.message || `Reminder request failed (${response.status}).`);
  }
  return data;
}

export const classReminderApi = {
  async pending() {
    const result = await send("/pending");
    return Array.isArray(result.reminders) ? result.reminders : [];
  },
  accept(requestId) {
    return send("/accept", {
      method: "POST",
      body: { requestId: Number(requestId) },
    });
  },
  status(requestId) {
    return send(`/status/${encodeURIComponent(requestId)}`);
  },
};

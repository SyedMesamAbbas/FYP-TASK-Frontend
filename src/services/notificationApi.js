import AsyncStorage from "@react-native-async-storage/async-storage";
import { BASE_URL, apiFetch } from "../config/api";

const endpoint = `${BASE_URL}/Notification`;

async function request(path, options = {}) {
  const token = await AsyncStorage.getItem("token");
  if (!token) throw new Error("Your login session has expired. Please sign in again.");
  const response = await apiFetch(`${endpoint}${path}`, {
    ...options,
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(body || `Notification request failed (${response.status}).`);
  }
  if (response.status === 204) return null;
  return response.json();
}

export const getMyNotifications = () => request("/my-notifications");
export const getUnreadCount = async () => {
  const result = await request("/unread-count");
  return Number(result?.count || 0);
};
export const markNotificationRead = (id) => request(`/mark-read/${id}`, { method: "PUT" });
export const markAllNotificationsRead = () => request("/mark-all-read", { method: "PUT" });
export const getNotification = (id) => request(`/${id}`);

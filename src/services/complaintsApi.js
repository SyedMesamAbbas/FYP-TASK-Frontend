import AsyncStorage from "@react-native-async-storage/async-storage";
import { BASE_URL, apiFetch } from "../config/api";

async function request(path, { method = "GET", body } = {}) {
  const token = await AsyncStorage.getItem("token");
  if (!token) throw new Error("Your session has expired. Please log in again.");

  const response = await apiFetch(`${BASE_URL}/Complaint${path}`, {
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

  if (!response.ok || data.success === false) {
    throw new Error(data.message || `Request failed (${response.status}).`);
  }
  return data;
}

export const complaintsApi = {
  eligiblePeople: () => request("/eligible-people"),
  myComplaints: () => request("/my"),
  received: () => request("/received"),
  children: () => request("/children"),
  update: (id, body) => request(`/${encodeURIComponent(id)}`, { method: "PUT", body }),
  remove: id => request(`/${encodeURIComponent(id)}`, { method: "DELETE" }),
  myComplaint: id => request(`/my/${encodeURIComponent(id)}`),
  submit: body => request("", { method: "POST", body }),
  adminComplaints: status =>
    request(`/admin${status ? `?status=${encodeURIComponent(status)}` : ""}`),
  adminComplaint: id => request(`/admin/${encodeURIComponent(id)}`),
  review: (id, body) =>
    request(`/admin/${encodeURIComponent(id)}/review`, { method: "PUT", body }),
};

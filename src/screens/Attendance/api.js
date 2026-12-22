import { useCallback, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
import { BASE_URL } from "../../config/api";

// Authenticated JSON request. Throws an Error carrying the server's message.
export const api = async (path, method = "GET", body) => {
  const token = await AsyncStorage.getItem("token");
  let response;
  try {
    response = await fetch(`${BASE_URL}/${path}`, {
      method,
      headers: {
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    throw new Error("Unable to connect to server.");
  }
  let data = null;
  try {
    data = await response.json();
  } catch (e) {
    // Some error responses have no body.
  }
  if (!response.ok) {
    if (response.status === 401) throw new Error("Your session has expired. Please log in again.");
    throw new Error(data?.message || `Request failed (${response.status}).`);
  }
  return data;
};

// Loads on every focus, so screens are current after returning from a form.
export const useLoad = (loader, deps) => {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const latest = useRef(0);
  const reload = useCallback(async () => {
    const id = ++latest.current;
    setState(s => ({ ...s, loading: true }));
    try {
      const data = await loader();
      if (id === latest.current) setState({ data, error: null, loading: false });
    } catch (e) {
      if (id === latest.current) setState(s => ({ data: s.data, error: e.message, loading: false }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  return { ...state, reload };
};

const pad = n => String(n).padStart(2, "0");
export const toDate = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toTime = d => `${pad(d.getHours())}:${pad(d.getMinutes())}:00`;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const niceDate = value => {
  if (!value) return "";
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};
export const niceTime = value => {
  if (!value) return "";
  const [h, m] = value.split(":").map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? "am" : "pm"}`;
};
export const STATUSES = ["Present", "Absent", "Late", "Excused"];

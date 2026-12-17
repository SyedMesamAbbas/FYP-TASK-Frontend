import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getUnreadCount } from "../services/notificationApi";

const NotificationContext = createContext({ unreadCount: 0, refreshUnreadCount: async () => {} });
export const useNotifications = () => useContext(NotificationContext);

export function NotificationProvider({ children, pollIntervalMs = 20000 }) {
  const [unreadCount, setUnreadCount] = useState(0);
  const [appState, setAppState] = useState(AppState.currentState || "active");
  const mounted = useRef(true);
  const inFlight = useRef(false);

  const refreshUnreadCount = useCallback(async () => {
    if (inFlight.current || (AppState.currentState && AppState.currentState !== "active")) return;
    inFlight.current = true;
    try {
      const token = await AsyncStorage.getItem("token");
      if (!token) {
        if (mounted.current) setUnreadCount(0);
        return;
      }
      const count = await getUnreadCount();
      if (mounted.current) setUnreadCount(count);
    } catch (error) {
      // Keep the last known badge when the network is temporarily unavailable.
      console.log("Unread notification refresh failed:", error.message);
    } finally {
      inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    const subscription = AppState.addEventListener("change", (next) => {
      setAppState(next);
      if (next === "active") refreshUnreadCount();
    });
    refreshUnreadCount();
    return () => {
      mounted.current = false;
      subscription.remove();
    };
  }, [refreshUnreadCount]);

  useEffect(() => {
    if (appState !== "active") return undefined;
    const timer = setInterval(refreshUnreadCount, pollIntervalMs);
    return () => clearInterval(timer);
  }, [appState, pollIntervalMs, refreshUnreadCount]);

  const value = useMemo(() => ({ unreadCount, refreshUnreadCount }), [unreadCount, refreshUnreadCount]);
  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

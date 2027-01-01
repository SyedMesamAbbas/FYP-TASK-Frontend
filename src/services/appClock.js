// The app's own clock. An app cannot change the phone's date, so a chosen date is saved on this
// phone and the app's screens use it as "now". The API always uses the real date.
import { useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "simulatedAppNow";

// chosen: { simulatedMs, realNowMs }, or null for the real date.
// allowed: the Admin's switch, or null until the server has answered.
let clock = { chosen: null, allowed: null };
let touched = false;
const listeners = new Set();

const update = change => {
  clock = { ...clock, ...change };
  listeners.forEach(listener => listener());
};

/** "Now" for the app: the chosen time plus the real time that has passed since it was chosen. */
export const appNow = () =>
  clock.chosen
    ? new Date(clock.chosen.simulatedMs + (Date.now() - clock.chosen.realNowMs))
    : new Date();

/** Reads the saved date when the app starts. */
export const loadAppClock = async () => {
  try {
    const chosen = JSON.parse(await AsyncStorage.getItem(KEY));
    if (!touched && clock.allowed !== false && chosen?.simulatedMs && chosen?.realNowMs) update({ chosen });
  } catch (e) {
    // Nothing usable is saved, so the real date stays.
  }
};

export const setAppNow = async date => {
  touched = true;
  const chosen = { simulatedMs: date.getTime(), realNowMs: Date.now() };
  update({ chosen });
  await AsyncStorage.setItem(KEY, JSON.stringify(chosen));
};

export const clearAppNow = async () => {
  touched = true;
  update({ chosen: null });
  await AsyncStorage.removeItem(KEY);
};

/** The Admin's switch. Turning it off puts this phone back on the real date. */
export const setDateChangeAllowed = async allowed => {
  if (clock.allowed !== allowed) update({ allowed });
  if (!allowed) await clearAppNow();
};

const subscribe = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** { chosen, allowed }, and draws the component again when one of them changes. */
export const useAppClock = () => useSyncExternalStore(subscribe, () => clock);

const pad = n => String(n).padStart(2, "0");

/** The chosen day as "yyyy-MM-dd", or null while the app is on the real date. */
export const chosenDay = () => {
  if (!clock.chosen) return null;
  const d = appNow();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** The classes of one day, in the same order as the API's today-classes. */
export const classesOn = (day, classes) =>
  classes
    .filter(c => String(c.class_date || "").slice(0, 10) === day)
    .sort((a, b) => String(a.time || "").localeCompare(String(b.time || "")));

import React from "react";
import ReactTestRenderer from "react-test-renderer";
import { Alert, Text, TouchableOpacity } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Button, Tabs } from "../src/screens/Attendance/ui";
import AppDateScreen, { AppDateStrip } from "../src/screens/utils/AppDateScreen";
import StudentDrawer from "../src/screens/Student/StudentDrawer";
import TutorDrawer from "../src/screens/Tutor/TutorDrawer";
import ParentHome from "../src/screens/Parents/Dashboard";
import AdminSettings from "../src/screens/Admin/AdminSettings";
import TodayClasses from "../src/screens/Student/TodayClasses";
import TutorTodayClasses from "../src/screens/Tutor/TutorTodayClasses";
import * as clock from "../src/services/appClock";
import { loadLimits } from "../src/services/limits";
import { api } from "../src/screens/Attendance/api";
import { apiFetch } from "../src/config/api";

// The first render is slow on a cold run.
jest.setTimeout(60000);

jest.mock("react-native-vector-icons/MaterialIcons", () => "Icon");
jest.mock("react-native-vector-icons/Ionicons", () => "Icon");
jest.mock("@react-native-community/datetimepicker", () => "DateTimePicker");
jest.mock("react-native-safe-area-context", () => ({ initialWindowMetrics: null }));
jest.mock("axios", () => ({ get: jest.fn(() => Promise.resolve({ data: [] })) }));
jest.mock("@react-navigation/native", () => ({
  useFocusEffect: effect => require("react").useEffect(effect, [effect]),
  useNavigation: () => ({ navigate: jest.fn() }),
  useIsFocused: () => true,
}));
jest.mock("@react-native-async-storage/async-storage", () => {
  const store = { token: "t" };
  return {
    store,
    getItem: jest.fn(key => Promise.resolve(store[key] ?? null)),
    setItem: jest.fn((key, value) => { store[key] = value; return Promise.resolve(); }),
    removeItem: jest.fn(key => { delete store[key]; return Promise.resolve(); }),
  };
});
jest.mock("../src/screens/Attendance/api", () => ({
  ...jest.requireActual("../src/screens/Attendance/api"), api: jest.fn(),
}));
jest.mock("../src/config/api", () => ({ BASE_URL: "http://x/api", apiFetch: jest.fn() }));
jest.mock("../src/components/NotificationBell", () => "Bell");
jest.mock("../src/screens/Attendance/Updates", () => ({ UpdatesBanner: () => null }));
jest.mock("../src/components/ScheduleOptions", () => "ScheduleOptions");
jest.mock("../src/components/RescheduleDialog", () => "RescheduleDialog");

const act = fn => ReactTestRenderer.act(async () => { await fn?.(); });
const textOf = node => (typeof node === "string" ? node : (node.children || []).map(textOf).join(""));
const allText = tree => tree.root.findAllByType(Text).map(textOf).join("\n");
const button = (tree, title) => tree.root.findAllByType(Button).find(b => b.props.title === title);
const picker = tree => tree.root.findAllByType("DateTimePicker")[0];
const render = async element => {
  let tree;
  await act(() => { tree = ReactTestRenderer.create(element); });
  return tree;
};
const navigation = { navigate: jest.fn(), goBack: jest.fn() };
const DAY = new Date(2027, 1, 9, 15, 20);
let allowed;

beforeEach(async () => {
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
  jest.spyOn(console, "log").mockImplementation(() => {});
  allowed = true;
  api.mockImplementation(path => Promise.resolve(path === "Auth/limits"
    ? { studentsPerGroup: 10, dateChangeAllowed: allowed } : []));
  await act(() => clock.clearAppNow());
  await act(() => clock.setDateChangeAllowed(true));
});
afterEach(() => jest.restoreAllMocks());

test("the clock runs on from the chosen time, and goes back to the real date", async () => {
  const real = jest.spyOn(Date, "now").mockReturnValue(1_000_000);
  await act(() => clock.setAppNow(DAY));
  real.mockReturnValue(1_000_000 + 90_000);
  expect(clock.appNow().getTime()).toBe(DAY.getTime() + 90_000);
  expect(clock.chosenDay()).toBe("2027-02-09");
  real.mockRestore();
  await act(() => clock.clearAppNow());
  expect(Math.abs(clock.appNow().getTime() - Date.now())).toBeLessThan(1000);
  expect(clock.chosenDay()).toBeNull();
  expect(AsyncStorage.store.simulatedAppNow).toBeUndefined();
});

test("the chosen date is still there after the app is closed, and bad saved data is ignored", async () => {
  await act(() => clock.setAppNow(DAY));
  let fresh;
  jest.isolateModules(() => {
    jest.doMock("@react-native-async-storage/async-storage", () => AsyncStorage);
    fresh = require("../src/services/appClock");
  });
  expect(fresh.chosenDay()).toBeNull();
  await fresh.loadAppClock();
  expect(fresh.chosenDay()).toBe("2027-02-09");
  AsyncStorage.store.simulatedAppNow = "not json";
  jest.isolateModules(() => { fresh = require("../src/services/appClock"); });
  await fresh.loadAppClock();
  expect(fresh.chosenDay()).toBeNull();
});

test("date first, then time, are saved together; cancel saves nothing", async () => {
  // Use the Android flow: the picker closes by itself after each choice.
  const { Platform } = require("react-native");
  const before = Platform.OS;
  Platform.OS = "android";
  const tree = await render(<AppDateScreen navigation={navigation} />);
  const open = () => act(() => button(tree, "Change date and time").props.onPress());
  await open();
  expect(picker(tree).props.mode).toBe("date");
  await act(() => picker(tree).props.onDismiss());
  expect(picker(tree)).toBeUndefined();
  await open();
  await act(() => picker(tree).props.onValueChange({ type: "set" }, new Date(2027, 1, 9, 1, 1)));
  expect(picker(tree).props.mode).toBe("time");
  await act(() => picker(tree).props.onDismiss());
  expect(clock.chosenDay()).toBeNull();
  await open();
  await act(() => picker(tree).props.onValueChange({ type: "set" }, new Date(2027, 1, 9, 1, 1)));
  await act(() => picker(tree).props.onValueChange({ type: "set" }, new Date(2030, 5, 5, 15, 20)));
  expect(picker(tree)).toBeUndefined();
  expect(clock.chosenDay()).toBe("2027-02-09");
  expect(allText(tree)).toContain("Tuesday, 9 Feb 2027");
  expect(allText(tree)).toContain("3:20 pm");
  await act(() => button(tree, "Back to real date").props.onPress());
  expect(clock.chosenDay()).toBeNull();
  await act(() => tree.unmount());
  Platform.OS = before;
});

test("on iPhone the Next and Done buttons move on", async () => {
  const { Platform } = require("react-native");
  expect(Platform.OS).toBe("ios");
  const tree = await render(<AppDateScreen navigation={navigation} />);
  await act(() => button(tree, "Change date and time").props.onPress());
  await act(() => picker(tree).props.onValueChange({ type: "set" }, new Date(2027, 1, 9)));
  expect(picker(tree).props.mode).toBe("date");
  await act(() => button(tree, "Next: time").props.onPress());
  await act(() => picker(tree).props.onValueChange({ type: "set" }, new Date(2030, 1, 1, 8, 5)));
  await act(() => button(tree, "Done").props.onPress());
  expect(clock.chosenDay()).toBe("2027-02-09");
  expect(clock.appNow().getHours()).toBe(8);
  await act(() => tree.unmount());
});

test.each([["student", StudentDrawer], ["tutor", TutorDrawer], ["parent", ParentHome]])(
  "the %s button follows the admin's switch", async (_, Menu) => {
    const tree = await render(<Menu navigation={navigation} />);
    expect(allText(tree)).toContain("Change App Date");
    await act(() => tree.root.findAllByType(TouchableOpacity)
      .find(t => textOf(t).includes("Change App Date")).props.onPress());
    expect(navigation.navigate).toHaveBeenLastCalledWith("AppDate");
    allowed = false;
    await act(() => loadLimits());
    expect(allText(tree)).not.toContain("Change App Date");
    await act(() => tree.unmount());
  });

test("switching it off puts the phone back on the real date; no answer leaves it", async () => {
  await act(() => clock.setAppNow(DAY));
  api.mockRejectedValueOnce(new Error("offline"));
  await act(() => loadLimits());
  expect(clock.chosenDay()).toBe("2027-02-09");
  allowed = undefined; // an API without the switch
  await act(() => loadLimits());
  expect(clock.chosenDay()).toBeNull();
  const tree = await render(<AppDateScreen navigation={navigation} />);
  expect(button(tree, "Change date and time")).toBeUndefined();
  await act(() => tree.unmount());
});

test("the strip shows for students, tutors and parents, not for admin or login", async () => {
  await act(() => clock.setAppNow(DAY));
  let route = "AuthStack";
  let changed;
  const ref = {
    isReady: () => true, getRootState: () => ({ index: 0, routes: [{ name: route }] }),
    addListener: (_, fn) => { changed = fn; return () => {}; }, navigate: jest.fn(),
  };
  const tree = await render(<AppDateStrip navigationRef={ref} />);
  const goTo = name => act(() => { route = name; changed(); });
  expect(tree.toJSON()).toBeNull();
  for (const name of ["StudentStack", "TutorStack", "ParentStack"]) {
    await goTo(name);
    expect(allText(tree)).toContain("App date: Tue, 9 Feb 2027, 3:20 pm");
  }
  await act(() => tree.root.findByType(TouchableOpacity).props.onPress());
  expect(ref.navigate).toHaveBeenCalledWith("AppDate");
  await goTo("AdminStack");
  expect(tree.toJSON()).toBeNull();
  await goTo("TutorStack");
  await act(() => clock.clearAppNow());
  expect(tree.toJSON()).toBeNull();
  await act(() => tree.unmount());
});

test.each([["Student", TodayClasses], ["Tutor", TutorTodayClasses]])(
  "%s: today's classes are the chosen day's classes", async (side, Today) => {
    const row = (id, date, time) => ({
      request_id: id, class_date: date, time, course_name: `Course ${id}`, status: "Accepted",
      tutor_name: "T", student_name: "S", day: "Tue",
    });
    const all = [row(1, "2027-02-10", "8:00-9:00 am"), row(2, "2027-02-09", "9:00-10:00 am"), row(3, "2027-02-09", "8:00-9:00 am")];
    apiFetch.mockImplementation(url => {
      const body = { success: true, data: url.endsWith("all-classes") ? all : [row(9, "2026-01-01", "8:00-9:00 am")] };
      return Promise.resolve({ ok: true, json: async () => body, text: async () => JSON.stringify(body) });
    });
    const tree = await render(<Today navigation={navigation} />);
    expect(apiFetch.mock.calls.at(-1)[0]).toBe(`http://x/api/${side}/today-classes`);
    expect(allText(tree)).toContain("Course 9");
    await act(() => clock.setAppNow(DAY));
    expect(apiFetch.mock.calls.at(-1)[0]).toBe(`http://x/api/${side}/all-classes`);
    const shown = allText(tree);
    expect(shown).not.toContain("Course 1");
    expect(shown).not.toContain("Course 9");
    expect(shown.indexOf("Course 3")).toBeGreaterThan(-1);
    expect(shown.indexOf("Course 3")).toBeLessThan(shown.indexOf("Course 2"));
    await act(() => tree.unmount());
  });

test("the admin saves the switch with the other settings", async () => {
  const numbers = {
    tutorsPerLtRoom: 3, studentsPerGroup: 10, tutorReplyMinutes: 2, attendanceAutoAcceptDays: 3, maxRadiusKm: 50,
    extendedFeeMultiplier: 2, quizPassPercentage: 50, reminderLeadMinutes: 15, feedbackEditDays: 7,
    resetRequestsPerDay: 3, resetApprovedHours: 24,
  };
  api.mockImplementation((path, method) => Promise.resolve(method === "PUT"
    ? { message: "Settings saved." } : { settingId: 1, ...numbers, dateChangeAllowed: false }));
  const tree = await render(<AdminSettings navigation={navigation} />);
  expect(tree.root.findByType(Tabs).props.value).toBe("Off");
  await act(() => tree.root.findByType(Tabs).props.onChange("On"));
  await act(() => button(tree, "Save settings").props.onPress());
  expect(api).toHaveBeenCalledWith("Admin/settings", "PUT", { ...numbers, dateChangeAllowed: true });
  await act(() => tree.unmount());
});

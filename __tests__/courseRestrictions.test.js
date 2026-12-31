import React from "react";
import ReactTestRenderer from "react-test-renderer";
import { Alert, Text, TextInput, TouchableOpacity } from "react-native";
import { StudentRestrictionCards, TutorRestrictionCards } from "../src/components/CourseRestrictionCards";
import { RestrictionList, RestrictionRules } from "../src/screens/Admin/CourseRestrictions";
import { api } from "../src/screens/Attendance/api";

jest.mock("react-native-vector-icons/MaterialIcons", () => "Icon");
jest.mock("@react-native-community/datetimepicker", () => "DateTimePicker");
jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: jest.fn() }));
jest.mock("@react-navigation/native", () => ({
  useFocusEffect: effect => require("react").useEffect(effect, [effect]),
}));
jest.mock("../src/screens/Attendance/api", () => ({
  ...jest.requireActual("../src/screens/Attendance/api"), api: jest.fn(),
}));

let responses;
beforeEach(() => {
  responses = {};
  api.mockReset();
  api.mockImplementation((path, method) => (method && method !== "GET"
    ? Promise.resolve({ message: "ok" }) : Promise.resolve(responses[path])));
  // Confirm every dialog.
  jest.spyOn(Alert, "alert").mockImplementation((title, message, buttons) => buttons?.[1]?.onPress());
});

const act = fn => ReactTestRenderer.act(async () => { await fn?.(); });
const textOf = node => (typeof node === "string" ? node : (node.children || []).map(textOf).join(""));
const screenText = tree => tree.root.findAllByType(Text).map(textOf).join("\n");
const press = (tree, label) => act(() => tree.root.findAllByType(TouchableOpacity)
  .find(b => textOf(b) === label).props.onPress());
const render = async element => {
  let tree;
  await act(() => { tree = ReactTestRenderer.create(element); });
  return tree;
};

test("a student is asked to stay or replace, and each choice does its own thing", async () => {
  responses["Student/course-restrictions"] = [
    { restrictionId: 3, tutorId: 5, tutorName: "Ahmed", courseId: 9, courseName: "Mathematics", cause: "poor feedback" },
  ];
  const navigation = { navigate: jest.fn() };
  const tree = await render(<StudentRestrictionCards navigation={navigation} />);
  expect(screenText(tree)).toContain("Because of poor feedback, Mathematics of Ahmed is blocked");

  await press(tree, "Replace tutor");
  expect(navigation.navigate).toHaveBeenCalledWith("RequestTutorReplacement", {
    preselectedTutorId: 5, preselectedCourseId: 9, preselectedTutorName: "Ahmed", preselectedCourseName: "Mathematics",
  });
  await press(tree, "Stay with same tutor");
  expect(api).toHaveBeenCalledWith("Student/course-restrictions/3/stay", "POST");
  await act(() => tree.unmount());
});

test("a restricted tutor can ask for restoration, and nothing shows without restrictions", async () => {
  responses["Tutor/restrictions"] = [];
  const empty = await render(<TutorRestrictionCards />);
  expect(screenText(empty)).toBe("");
  await act(() => empty.unmount());

  responses["Tutor/restrictions"] = [
    { restrictionId: 4, courseName: "Physics", type: "Manual", reason: "Complaints", endAt: null },
  ];
  const tree = await render(<TutorRestrictionCards />);
  expect(screenText(tree)).toContain("Physics is restricted");
  await act(() => tree.root.findByType(TextInput).props.onChangeText("I have improved"));
  await press(tree, "Send to Admin");
  expect(api).toHaveBeenCalledWith("Tutor/restrictions/4/restoration-request", "POST", { message: "I have improved" });
  await act(() => tree.unmount());
});

test("admin restores a course with a note after confirming", async () => {
  responses["Admin/restrictions?status=Active"] = [{
    restrictionId: 4, tutorName: "Ahmed", courseName: "Mathematics", status: "Active", type: "Automatic",
    startAt: "2026-12-01T00:00:00Z", endAt: null, averageRating: 2.1, ratingCount: 6, complaintCount: 0, reason: "Low",
  }];
  responses["Admin/restrictions/4"] = {
    restriction: { status: "Active", endAt: null }, feedback: [], complaints: [], history: [],
  };
  const tree = await render(<RestrictionList />);
  expect(screenText(tree)).toContain("Ahmed · Mathematics");
  await press(tree, "View details");
  await act(() => tree.root.findByType(TextInput).props.onChangeText("Reviewed"));
  await press(tree, "Restore course");
  expect(api).toHaveBeenCalledWith("Admin/restrictions/4/restore", "PUT", { note: "Reviewed" });
  await act(() => tree.unmount());
});

test("admin saves the rules as numbers", async () => {
  responses["Admin/restriction-settings"] = {
    autoEnabled: false, minFeedback: 5, minRating: 2.5, feedbackDays: 90, minComplaints: 2, complaintDays: 90,
    failuresNeeded: 2, daysBetween: 7, restrictionDays: null,
  };
  const tree = await render(<RestrictionRules />);
  await press(tree, "Save rules");
  expect(api).toHaveBeenCalledWith("Admin/restriction-settings", "PUT", {
    autoEnabled: false, minFeedback: 5, minRating: 2.5, feedbackDays: 90, minComplaints: 2, complaintDays: 90,
    failuresNeeded: 2, daysBetween: 7, restrictionDays: null,
  });
  await act(() => tree.unmount());
});

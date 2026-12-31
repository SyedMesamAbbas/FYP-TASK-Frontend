import React from "react";
import ReactTestRenderer from "react-test-renderer";
import { Alert, Text, TouchableOpacity } from "react-native";
import { IndividualMakeups } from "../src/screens/Attendance/IndividualMakeups";
import { Dropdown, DateField } from "../src/screens/Attendance/ui";
import SlotClock, { SLOTS } from "../src/components/SlotClock";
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

const missedClass = (requestId, studentId, courseId, classDate, onLeave, topics) => ({
  requestId, studentId, studentName: `Student ${studentId}`, courseId, courseTitle: courseId === 1 ? "Maths" : "Physics",
  classDate, time: "09:00 am-10:00 am", reason: "Student was absent", onLeave,
  topics: topics.map(id => ({ topicId: id, topicName: `Topic ${id}` })),
});

const act = fn => ReactTestRenderer.act(async () => { await fn?.(); });
const textOf = node => (typeof node === "string" ? node : (node.children || []).map(textOf).join(""));

test("subject, student, topics, then one make-up for the oldest absent class with a chosen topic", async () => {
  api.mockImplementation((path, method) => {
    if (method === "POST") return Promise.resolve({ message: "ok" });
    if (path === "IndividualMakeup/offers") return Promise.resolve([]);
    return Promise.resolve([
      missedClass(10, 5, 1, "2026-11-01", true, [1, 2, 3]),
      missedClass(11, 5, 1, "2026-12-09", false, [2]),
      missedClass(12, 5, 1, "2026-12-02", false, [1]),
      missedClass(13, 6, 1, "2026-12-03", false, [7]),
      missedClass(14, 5, 2, "2026-12-04", false, [9]),
    ]);
  });
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
  let tree;
  await act(() => {
    tree = ReactTestRenderer.create(
      <IndividualMakeups navigation={{ getState: () => ({ routeNames: [] }) }} route={{ params: { role: "tutor" } }} />);
  });
  const dropdown = label => tree.root.findAllByType(Dropdown).find(d => d.props.label === label);
  await act(() => dropdown("1. Subject").props.onChange([1]));
  await act(() => dropdown("2. Student").props.onChange([5]));
  // Only this student's Maths topics.
  expect(dropdown("3. Missed topics").props.options.map(o => o.value).sort()).toEqual([1, 2, 3]);
  await act(() => dropdown("3. Missed topics").props.onChange([2]));
  expect(tree.root.findAllByType(Text).map(textOf).join("\n")).toContain("Replaces the class of");

  await act(() => tree.root.findByType(DateField).props.onChange("2027-01-05"));
  await act(() => tree.root.findByType(SlotClock).props.onChange(SLOTS[1].start));
  await act(() => tree.root.findAllByType(TouchableOpacity).find(b => textOf(b) === "Send to student").props.onPress());
  expect(api).toHaveBeenCalledWith("IndividualMakeup/tutor/11", "POST",
    expect.objectContaining({ classDate: "2027-01-05", startTime: SLOTS[1].start, topicIds: [2] }));
  await act(() => tree.unmount());
});

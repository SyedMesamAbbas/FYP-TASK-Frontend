import React from "react";
import ReactTestRenderer from "react-test-renderer";
import { Text, TouchableOpacity } from "react-native";
import axios from "axios";
import AdminFeedbackScreen from "../src/screens/Admin/AdminFeedbackScreen";

jest.mock("axios", () => ({
  get: jest.fn(), delete: jest.fn(), interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
}));
jest.mock("react-native-vector-icons/MaterialIcons", () => "Icon");
jest.mock("@react-native-community/datetimepicker", () => "DateTimePicker");

const item = {
  id: 1, studentName: "Ali", tutorName: "Ahmed", courseName: "Mathematics", feedbackText: "Great", rating: 5,
  feedbackBy: "Student", giverRole: "Student", giverName: "Ali", receiverRole: "Tutor", receiverName: "Ahmed",
};
const options = {
  tutors: [{ id: 3, name: "Ahmed" }, { id: 4, name: "Sara" }],
  students: [{ id: 7, name: "Ali" }],
  courses: [{ id: 9, name: "Mathematics" }],
};

let list;
let failing;
beforeEach(() => {
  list = [item];
  failing = false;
  axios.get.mockReset();
  axios.get.mockImplementation(url => {
    if (url.endsWith("/options")) return Promise.resolve({ data: options });
    return failing ? Promise.reject(new Error("offline")) : Promise.resolve({ data: list });
  });
});

const act = fn => ReactTestRenderer.act(async () => { await fn?.(); });
const textOf = node => (typeof node === "string" ? node : (node.children || []).map(textOf).join(""));
const screenText = tree => tree.root.findAllByType(Text).map(textOf).join("\n");
const press = (tree, label) => act(() => tree.root.findAllByType(TouchableOpacity)
  .find(b => textOf(b) === label).props.onPress());
const lastParams = () => axios.get.mock.calls.filter(c => c[0].endsWith("/Admin/all-feedback")).pop()[1].params;

const open = async () => {
  let tree;
  await act(() => { tree = ReactTestRenderer.create(<AdminFeedbackScreen navigation={{ goBack: jest.fn() }} />); });
  return tree;
};

test("every card says who the feedback is for and by", async () => {
  const tree = await open();
  expect(screenText(tree)).toContain("Feedback for: Tutor Ahmed");
  expect(screenText(tree)).toContain("Feedback by: Student Ali");
  expect(lastParams()).toEqual({});
  await act(() => tree.unmount());
});

test("chosen filters are sent together and can be cleared", async () => {
  const tree = await open();
  await press(tree, "Filters");
  await press(tree, "All"); // the tutor dropdown is the first
  await press(tree, "Ahmed");
  expect(lastParams()).toEqual({ tutorId: 3 });

  const dropdown = label => tree.root.findAll(n => n.props.label === label && n.props.onChange)[0];
  await act(() => dropdown("Student").props.onChange([7]));
  await act(() => dropdown("Course").props.onChange([9]));
  await act(() => dropdown("Given by").props.onChange(["Tutor"]));
  expect(lastParams()).toEqual({ tutorId: 3, studentId: 7, courseId: 9, givenBy: "Tutor" });

  await press(tree, "Clear filters");
  expect(lastParams()).toEqual({});
  await act(() => tree.unmount());
});

test("an empty result says so and a failed load can be retried", async () => {
  list = [];
  const tree = await open();
  expect(screenText(tree)).toContain("No Feedback Found");

  failing = true;
  await press(tree, "Filters");
  await act(() => tree.root.findAll(n => n.props.label === "Course" && n.props.onChange)[0].props.onChange([9]));
  expect(screenText(tree)).toContain("Failed to load feedback.");
  expect(screenText(tree)).not.toContain("No Feedback Found");

  failing = false;
  list = [item];
  await press(tree, "Try again");
  expect(screenText(tree)).toContain("Feedback for: Tutor Ahmed");
  await act(() => tree.unmount());
});

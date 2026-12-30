import React from "react";
import { Text, TextInput, TouchableOpacity } from "react-native";
import renderer, { act } from "react-test-renderer";
import VerifyStudent from "../src/screens/Verification/VerifyStudent";

jest.mock("../src/config/api", () => ({ BASE_URL: "http://test/api" }));
jest.mock("react-native-vector-icons/MaterialIcons", () => "Icon");
jest.mock("@react-native-community/datetimepicker", () => "DateTimePicker");
jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: jest.fn() }));
jest.mock("@react-navigation/native", () => ({ useFocusEffect: jest.fn() }));

const reply = (body, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });
const texts = tree => tree.root.findAllByType(Text).map(t => [t.props.children].flat(5).join(""));
const press = (tree, label) =>
  act(async () => {
    tree.root.findAllByType(TouchableOpacity)
      .find(b => b.findAllByType(Text).some(t => t.props.children === label)).props.onPress();
  });
const type = (tree, index, value) =>
  act(async () => tree.root.findAllByType(TextInput)[index].props.onChangeText(value));

let answer;
beforeEach(() => {
  global.fetch = jest.fn(url =>
    url.endsWith("/courses") ? reply([{ courseId: 1, courseTitle: "Databases" }]) : answer());
});
const open = async () => {
  let tree;
  await act(async () => {
    tree = renderer.create(<VerifyStudent navigation={{ goBack: jest.fn() }} />);
  });
  return tree;
};
const fill = async tree => {
  await type(tree, 0, "35202-1234567-1");
  await type(tree, 1, "Ali Khan");
  await press(tree, "Select a course");
  await press(tree, "Databases");
};

test("nothing is sent until the form is complete", async () => {
  const tree = await open();
  await press(tree, "Verify Student");
  expect(texts(tree)).toContain("Enter the student's 13-digit CNIC.");
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

test("a completed course is shown, without a login token", async () => {
  answer = () => reply({
    result: "COURSE_COMPLETED", title: "Student Verified - Course Completed", message: "m", studentName: "Ali Khan",
    courseName: "Databases", courseStatus: "Completed", completionDate: "2026-12-15", tutorName: "Sara",
    certificateNumber: "HOT-2026-ABCDEFGH",
    finalAssessment: { obtainedMarks: 8, totalMarks: 10, percentage: 80, result: "Passed" },
  });
  const tree = await open();
  await fill(tree);
  await press(tree, "Verify Student");
  expect(texts(tree)).toEqual(expect.arrayContaining(["Student Verified - Course Completed", "15 Dec 2026",
    "HOT-2026-ABCDEFGH (valid)", "Passed: 8 / 10 (80%)"]));
  const [, request] = global.fetch.mock.calls[1];
  expect(JSON.parse(request.body)).toEqual({ cnic: "35202-1234567-1", studentName: "Ali Khan", courseId: 1 });
  expect(global.fetch.mock.calls.every(([, r]) => !r.headers.Authorization)).toBe(true);

  await type(tree, 1, "Ali");
  expect(texts(tree)).not.toContain("Student Verified - Course Completed");
});

test("studying is never shown as completed", async () => {
  answer = () => reply({ result: "CURRENTLY_STUDYING", title: "Student Verified - Currently Studying", message: "m",
    studentName: "Ali Khan", courseName: "Databases", courseStatus: "Classes in progress", startDate: "2026-12-01" });
  const tree = await open();
  await fill(tree);
  await press(tree, "Verify Student");
  expect(texts(tree)).toEqual(expect.arrayContaining(["Classes in progress", "1 Dec 2026"]));
  expect(texts(tree)).not.toContain("Completion date");
  expect(texts(tree)).not.toContain("Final assessment");
});

test("a certificate check sends the number and shows the server's message", async () => {
  answer = () => reply({ message: "Too many requests. Please wait a minute and try again." }, 429);
  const tree = await open();
  await press(tree, "Certificate number");
  await type(tree, 0, "HOT-2026-ABCDEFGH");
  await type(tree, 1, "Ali Khan");
  await press(tree, "Select a course");
  await press(tree, "Databases");
  await press(tree, "Verify Student");
  expect(JSON.parse(global.fetch.mock.calls[1][1].body).certificateNumber).toBe("HOT-2026-ABCDEFGH");
  expect(texts(tree)).toContain("Too many requests. Please wait a minute and try again.");
});

test("the course list can be loaded again after a connection problem", async () => {
  global.fetch.mockImplementationOnce(() => Promise.reject(new Error("offline")));
  const tree = await open();
  expect(texts(tree)).toContain("Unable to connect to server. Check your connection and try again.");
  await press(tree, "Load courses again");
  expect(texts(tree)).toContain("Select a course");
});

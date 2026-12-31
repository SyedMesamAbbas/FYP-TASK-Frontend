import React from "react";
import ReactTestRenderer from "react-test-renderer";
import { Alert, Text, TextInput, TouchableOpacity } from "react-native";
import axios from "axios";
import MyFeedbackScreen from "../src/screens/utils/MyFeedbackScreen";
import AdminFeedbackScreen from "../src/screens/Admin/AdminFeedbackScreen";
import { api } from "../src/screens/Attendance/api";

jest.mock("axios", () => ({
  get: jest.fn(), delete: jest.fn(), interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
}));
jest.mock("react-native-vector-icons/MaterialIcons", () => "Icon");
jest.mock("@react-native-community/datetimepicker", () => "DateTimePicker");
jest.mock("../src/components/FeedbackReplyBox", () => "FeedbackReplyBox");
jest.mock("@react-navigation/native", () => ({
  useFocusEffect: effect => require("react").useEffect(effect, [effect]),
}));
jest.mock("../src/screens/Attendance/api", () => ({
  ...jest.requireActual("../src/screens/Attendance/api"), api: jest.fn(),
}));

const open1 = {
  classKind: "Group", classId: 5, topicId: 2, studentId: 7, topicName: "Fractions", courseName: "Mathematics",
  classDate: "2026-12-20", counterpartName: "Ahmed", canGive: true, mine: null,
  theirs: { rating: 4, comment: "Keen", date: "2026-12-21T10:00:00Z" },
};
const done = { ...open1, topicId: 3, topicName: "Decimals", canGive: false, theirs: null,
  mine: { rating: 5, comment: "Clear", date: "2026-12-21T10:00:00Z" } };

let topics;
beforeEach(() => {
  topics = () => Promise.resolve([open1, done]);
  api.mockReset();
  api.mockImplementation((path, method) => {
    if (method === "POST") return Promise.resolve({ message: "Feedback submitted successfully" });
    if (path === "Feedback/topics") return topics();
    if (path === "Feedback/received") return Promise.resolve({ averageRating: 0, totalCount: 0, starCounts: [0, 0, 0, 0, 0], items: [] });
    return Promise.resolve([]);
  });
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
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
const navigation = { goBack: jest.fn(), navigate: jest.fn() };

test("topics show both sides and only a pending one can be rated", async () => {
  const tree = await render(<MyFeedbackScreen navigation={navigation} route={{ params: { tab: "Topics" } }} />);
  const text = screenText(tree);
  for (const part of ["Fractions", "Decimals", "Pending", "Given", "From Ahmed", "Keen", "Clear"]) expect(text).toContain(part);
  expect(tree.root.findAllByType(TouchableOpacity).filter(b => textOf(b) === "Give Feedback")).toHaveLength(1);

  await press(tree, "Give Feedback");
  await act(() => tree.root.findByType(TextInput).props.onChangeText("Good lesson"));
  await press(tree, "Submit");
  expect(api).toHaveBeenCalledWith("Feedback/topics", "POST",
    { classKind: "Group", classId: 5, topicId: 2, studentId: 7, rating: 5, comment: "Good lesson" });
  await act(() => tree.unmount());
});

test("a topic list that fails to load leaves the other tabs working", async () => {
  topics = () => Promise.reject(new Error("Topics are unavailable."));
  const tree = await render(<MyFeedbackScreen navigation={navigation} />);
  expect(screenText(tree)).toContain("No feedback received yet.");
  await press(tree, "Topics");
  expect(screenText(tree)).toContain("Topics are unavailable.");
  await act(() => tree.unmount());
});

test("the admin Topics tab lists topic feedback from its own endpoint", async () => {
  axios.get.mockImplementation(url => Promise.resolve({
    data: url.endsWith("/options") ? { tutors: [], students: [], courses: [] }
      : url.endsWith("/all-feedback/topics")
        ? [{ id: 1, topicName: "Fractions", classDate: "2026-12-20", courseName: "Mathematics", rating: 4,
          giverRole: "Tutor", giverName: "Ahmed", receiverRole: "Student", receiverName: "Ali" }]
        : [],
  }));
  const tree = await render(<AdminFeedbackScreen navigation={navigation} />);
  await press(tree, "Topics");
  expect(screenText(tree)).toContain("Topic: Fractions");
  expect(screenText(tree)).toContain("Feedback for: Student Ali");
  await press(tree, "General");
  expect(screenText(tree)).not.toContain("Topic: Fractions");
  await act(() => tree.unmount());
});

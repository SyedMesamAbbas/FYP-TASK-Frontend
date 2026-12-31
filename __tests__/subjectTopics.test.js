import React from "react";
import ReactTestRenderer from "react-test-renderer";
import { Alert, Text } from "react-native";
import SubjectTopics from "../src/screens/SubjectTopics";
import TutorAssessmentForm from "../src/screens/Assessment/TutorAssessmentForm";
import TutorMaterials from "../src/screens/StudyMaterial/TutorMaterials";
import { Button, Dropdown, Input } from "../src/screens/Attendance/ui";
import { api } from "../src/screens/Attendance/api";

jest.setTimeout(30000);
jest.mock("react-native-vector-icons/MaterialIcons", () => "Icon");
jest.mock("@react-native-community/datetimepicker", () => "DateTimePicker");
jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: jest.fn(() => Promise.resolve("t")) }));
jest.mock("react-native-blob-util", () => ({ __esModule: true, default: { fs: { dirs: {} } } }));
jest.mock("react-native-image-picker", () => ({ launchImageLibrary: jest.fn() }));
jest.mock("@react-navigation/native", () => ({
  useFocusEffect: effect => require("react").useEffect(effect, [effect]),
}));
jest.mock("../src/screens/Attendance/api", () => ({
  ...jest.requireActual("../src/screens/Attendance/api"), api: jest.fn(),
}));

const act = fn => ReactTestRenderer.act(async () => { await fn?.(); });
const textOf = node => (typeof node === "string" ? node : (node.children || []).map(textOf).join(""));
const allText = tree => tree.root.findAllByType(Text).map(textOf).join("\n");
const button = (tree, title) => tree.root.findAllByType(Button).find(b => b.props.title === title);
const dropdown = (tree, label) => tree.root.findAllByType(Dropdown).find(d => d.props.label === label);
const render = async element => {
  let tree;
  await act(() => { tree = ReactTestRenderer.create(element); });
  return tree;
};
const topic = (topicId, extra) => ({
  topicId, topicName: `Topic ${topicId}`, isSpecial: false, canAddTasks: false, canDelete: false,
  assessments: [], tasks: [], materials: [], classDates: [], ...extra,
});
const general = { assessments: [], materials: [] };

beforeEach(() => {
  api.mockReset();
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
});

test("a student adds an own topic, deletes an unused one and opens a task", async () => {
  api.mockImplementation((path, method) => Promise.resolve(
    method ? { message: "ok" }
      : path === "SubjectTopics/courses" ? [{ courseId: 1, courseName: "Maths" }]
        : { topics: [
          topic(3, { assessments: [{ assessmentId: 9, type: "Quiz", title: "Q1", date: "2027-01-04", published: false }] }),
          topic(4, { isSpecial: true, canDelete: true }),
        ], general }));
  const navigate = jest.fn();
  const tree = await render(<SubjectTopics navigation={{ navigate }} route={{ params: { courseId: 1 } }} />);
  expect(button(tree, "Give task")).toBeUndefined();

  await act(() => button(tree, "Add my own topic").props.onPress());
  expect(button(tree, "Save topic").props.disabled).toBe(true);
  await act(() => tree.root.findAllByType(Input).find(i => i.props.label === "Topic name").props.onChangeText("Chain rule"));
  await act(() => button(tree, "Save topic").props.onPress());
  expect(api).toHaveBeenCalledWith("SubjectTopics/1", "POST", { topicName: "Chain rule", description: "" });
  expect(button(tree, "Save topic")).toBeUndefined();

  await act(() => tree.root.findAllByType(Text).find(t => t.props.accessibilityRole === "link").props.onPress());
  expect(navigate).toHaveBeenCalledWith("StudentAssessmentDetail", { assessmentId: 9 });

  await act(() => button(tree, "Delete topic").props.onPress());
  const [, , choices] = Alert.alert.mock.calls.at(-1);
  await act(() => choices.at(-1).onPress());
  expect(api).toHaveBeenCalledWith("SubjectTopics/special/4", "DELETE");
  await act(() => tree.unmount());
});

test("a tutor gives a task or file from a topic, but not on an inactive one", async () => {
  api.mockImplementation(path => Promise.resolve(path === "SubjectTopics/courses"
    ? [{ courseId: 1, courseName: "Maths", students: [{ studentId: 5, name: "Ali" }] }]
    : { topics: [topic(3, { canAddTasks: true }), topic(8)], general }));
  const navigate = jest.fn();
  const tree = await render(<SubjectTopics navigation={{ navigate }} route={{ params: { courseId: 1, studentId: 5 } }} />);
  expect(button(tree, "Add my own topic")).toBeUndefined();
  expect(tree.root.findAllByType(Button).filter(b => b.props.title === "Give task")).toHaveLength(1);
  await act(() => button(tree, "Give task").props.onPress());
  expect(navigate).toHaveBeenLastCalledWith("TutorAssessmentForm", { initialType: "Assignment", courseId: 1, topicIds: [3] });
  await act(() => button(tree, "Share file").props.onPress());
  expect(navigate).toHaveBeenLastCalledWith("TutorMaterials", { courseId: 1, topicId: 3 });
  await act(() => tree.unmount());
});

const topics = [
  { topicId: 3, topicName: "Limits", studentId: null, studentName: null },
  { topicId: 4, topicName: "Chain rule", studentId: 5, studentName: "Ali" },
  { topicId: 6, topicName: "Series", studentId: 7, studentName: "Sara" },
];

test("an assessment on a special topic is for its student only", async () => {
  api.mockResolvedValue([{ courseId: 1, courseTitle: "Maths", studentCount: 2, topics, groups: [{ studyGroupId: 2, groupName: "G" }] }]);
  const tree = await render(<TutorAssessmentForm navigation={{}} route={{ params: { courseId: 1 } }} />);
  await act(() => dropdown(tree, "Students").props.onChange([2]));
  await act(() => dropdown(tree, "Topics covered").props.onChange([4]));
  expect(allText(tree)).toContain("Only Ali will get this");
  expect(dropdown(tree, "Students")).toBeUndefined();
  expect(dropdown(tree, "Topics covered").props.options.map(o => o.value)).toEqual([3, 4]);
  await act(() => dropdown(tree, "Topics covered").props.onChange([3]));
  expect(dropdown(tree, "Students").props.selected).toEqual([0]);
  await act(() => tree.unmount());
});

test("Share file opens the form with the topic chosen and says who gets it", async () => {
  api.mockImplementation(path => Promise.resolve(path.endsWith("options")
    ? { courses: [{ courseId: 1, courseTitle: "Maths" }], topics: topics.map(t => ({ ...t, courseId: 1 })) } : []));
  const tree = await render(<TutorMaterials navigation={{}} route={{ params: { courseId: 1, topicId: 4 } }} />);
  expect(dropdown(tree, "Topic (optional)").props.selected).toEqual([4]);
  expect(button(tree, "Share with Ali")).toBeDefined();
  await act(() => tree.unmount());
});

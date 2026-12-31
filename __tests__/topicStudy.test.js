import React from "react";
import ReactTestRenderer from "react-test-renderer";
import { Alert, Text, TouchableOpacity } from "react-native";
import TopicStudy from "../src/screens/Student/TopicStudy";
import TutorTopicRequests from "../src/components/TutorTopicRequests";
import TutorSlotChips from "../src/components/TutorSlotChips";
import { LevelSelector } from "../src/components/TeachingLevels";
import { TopicContext } from "../src/components/TopicStudyBooking";
import { Dropdown, DateField, Button } from "../src/screens/Attendance/ui";
import { api } from "../src/screens/Attendance/api";

// The first render is slow on a cold run.
jest.setTimeout(30000);

jest.mock("react-native-vector-icons/MaterialIcons", () => "Icon");
jest.mock("@react-native-community/datetimepicker", () => "DateTimePicker");
jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: jest.fn(() => Promise.resolve("33.6")) }));
jest.mock("@react-navigation/native", () => ({
  useFocusEffect: effect => require("react").useEffect(effect, [effect]),
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock("../src/screens/Attendance/api", () => ({
  ...jest.requireActual("../src/screens/Attendance/api"), api: jest.fn(),
}));

const act = fn => ReactTestRenderer.act(async () => { await fn?.(); });
const textOf = node => (typeof node === "string" ? node : (node.children || []).map(textOf).join(""));
const allText = tree => tree.root.findAllByType(Text).map(textOf).join("\n");
const dropdown = (tree, label) => tree.root.findAllByType(Dropdown).find(d => d.props.label === label);
const button = (tree, title) => tree.root.findAllByType(Button).find(b => b.props.title === title);
const render = async element => {
  let tree;
  await act(() => { tree = ReactTestRenderer.create(element); });
  return tree;
};
const topic = { courseId: 1, topicId: 3, topicName: "Limits", level: "Medium", sessions: 2, problem: "Stuck" };

beforeEach(() => {
  api.mockReset();
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
});

test("the form opens the ordinary tutor search with the chosen topic", async () => {
  api.mockImplementation(path => Promise.resolve(path.endsWith("courses")
    ? [{ courseId: 1, courseName: "Maths", topics: [{ topicId: 3, topicName: "Limits" }] }] : []));
  const navigate = jest.fn();
  const tree = await render(<TopicStudy navigation={{ navigate, goBack: jest.fn() }} />);
  expect(button(tree, "Find Visiting Tutor").props.disabled).toBe(true);
  await act(() => dropdown(tree, "Course").props.onChange([1]));
  await act(() => dropdown(tree, "Topic").props.onChange([3]));
  await act(() => dropdown(tree, "Duration (each class is 1 hour)").props.onChange([2]));
  await act(() => button(tree, "Find Non-Visiting Tutor").props.onPress());
  expect(navigate).toHaveBeenCalledWith("StudentFindTutorNonVisting", {
    courseId: 1, courseName: "Maths",
    topic: { courseId: 1, topicId: 3, topicName: "Limits", level: "Beginner", sessions: 2, problem: "" },
  });
  await act(() => button(tree, "Find Visiting Tutor").props.onPress());
  expect(navigate).toHaveBeenLastCalledWith("StudentFindTutor", expect.objectContaining({ userLat: 33.6, userLng: 33.6 }));
  await act(() => tree.unmount());
});

test("a normal search keeps weekly slots and the level choice; a topic search replaces them", async () => {
  api.mockResolvedValue([]);
  const rows = [{ id: 1, tutor_id: 7, tutor_name: "Sir A", day: "Mon", time: "09:00-10:00 am" }];
  const chips = <TutorSlotChips rows={rows} requiredSlots={2} selectedCount={0} isSlotSelected={() => false} onToggleSlot={() => {}} />;
  const normal = await render(<>{chips}<LevelSelector value="Beginner" onChange={() => {}} /></>);
  expect(allText(normal)).toContain("Advanced");
  expect(allText(normal)).not.toContain("on this topic");
  await act(() => normal.unmount());

  const forTopic = await render(
    <TopicContext.Provider value={topic}>{chips}<LevelSelector value="Medium" onChange={() => {}} /></TopicContext.Provider>);
  expect(allText(forTopic)).toContain("Request 2 session(s) on this topic");
  expect(allText(forTopic)).not.toContain("Advanced");
  await act(() => forTopic.unmount());
});

test("the student picks every session, sees the fee and sends once", async () => {
  api.mockImplementation((path, method) => {
    if (method === "POST") return Promise.resolve({ message: "sent" });
    return Promise.resolve({
      slots: [{ time: "9:00-10:00 am" }, { time: "10:00-11:00 am" }],
      hourlyFee: 1600, normalHourlyFee: 800, multiplier: 2, teachingMode: "Visiting",
    });
  });
  const tree = await render(
    <TopicContext.Provider value={topic}>
      <TutorSlotChips rows={[{ tutor_id: 7, tutor_name: "Sir A" }]} />
    </TopicContext.Provider>);
  await act(() => button(tree, "Request 2 session(s) on this topic").props.onPress());
  expect(allText(tree)).toContain("Estimated fee: Rs. 3,200");
  expect(allText(tree)).toContain("2× (Rs. 1,600)");
  expect(button(tree, "Send request").props.disabled).toBe(true);

  const date = i => tree.root.findAllByType(DateField)[i];
  await act(() => date(0).props.onChange("2027-01-04"));
  await act(() => dropdown(tree, "Session 1 time").props.onChange(["9:00-10:00 am"]));
  await act(() => date(1).props.onChange("2027-01-04"));
  // The hour of session 1 is not offered again on the same date.
  expect(dropdown(tree, "Session 2 time").props.options.map(o => o.value)).toEqual(["10:00-11:00 am"]);
  await act(() => dropdown(tree, "Session 2 time").props.onChange(["10:00-11:00 am"]));
  await act(() => button(tree, "Send request").props.onPress());

  const posts = api.mock.calls.filter(c => c[1] === "POST");
  expect(posts).toEqual([["Student/topic-study", "POST", {
    tutorId: 7, courseId: 1, topicId: 3, topicName: "Limits", level: "Medium", problem: "Stuck",
    slots: [{ date: "2027-01-04", time: "9:00-10:00 am" }, { date: "2027-01-04", time: "10:00-11:00 am" }],
  }]]);
  await act(() => tree.unmount());
});

test("the tutor sees a topic request and cannot accept busy times, but can suggest or reject", async () => {
  const request = {
    topicRequestId: 4, status: "Pending", topicName: "Limits", courseName: "Maths", level: "Medium",
    studentName: "Ali", teachingMode: "Non-Visiting", sessionCount: 1, totalHours: 1, estimatedFee: 800, feeMultiplier: 1,
    sessions: [{ date: "2027-01-04", time: "9:00-10:00 am", problem: "You already have a class then." }],
  };
  api.mockImplementation((path, method) => Promise.resolve(method === "PUT" ? { message: "ok" } : [request]));
  const tree = await render(<TutorTopicRequests />);
  expect(allText(tree)).toContain("TOPIC STUDY REQUEST");
  expect(allText(tree)).toContain("Not available: You already have a class then.");
  expect(button(tree, "Accept").props.disabled).toBe(true);
  await act(() => button(tree, "Reject").props.onPress());
  expect(button(tree, "Confirm rejection").props.disabled).toBe(true);
  await act(() => tree.root.findByProps({ label: "Why are you rejecting it?" }).props.onChangeText(" Busy "));
  await act(() => button(tree, "Confirm rejection").props.onPress());
  expect(api).toHaveBeenCalledWith("Tutor/topic-study/4/reject", "PUT", { reason: "Busy" });
  expect(tree.root.findAllByType(TouchableOpacity).length).toBeGreaterThan(0);
  await act(() => tree.unmount());
});

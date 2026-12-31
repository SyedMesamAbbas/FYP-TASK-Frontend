import React from "react";
import ReactTestRenderer from "react-test-renderer";
import { Alert, Switch, Text } from "react-native";
import Visiting from "../src/screens/Student/StudentFindTutor";
import NonVisiting from "../src/screens/Student/StudentFindTutorNonVisiting";
import { LevelSelector } from "../src/components/TeachingLevels";
import { withTopic } from "../src/components/TopicStudyBooking";
import { apiFetch } from "../src/config/api";

jest.setTimeout(30000);
jest.mock("react-native-vector-icons/MaterialIcons", () => "Icon");
jest.mock("@react-native-community/datetimepicker", () => "DateTimePicker");
jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(() => Promise.resolve("t")), setItem: jest.fn(() => Promise.resolve()),
}));
jest.mock("@react-navigation/native", () => ({
  useFocusEffect: effect => require("react").useEffect(effect, [effect]),
  useNavigation: () => ({ navigate: jest.fn() }),
}));
jest.mock("../src/config/api", () => ({ BASE_URL: "http://test/api", apiFetch: jest.fn() }));
jest.mock("../src/screens/Attendance/api", () => ({
  ...jest.requireActual("../src/screens/Attendance/api"), api: jest.fn(() => Promise.resolve([])),
}));

const act = fn => ReactTestRenderer.act(async () => { await fn?.(); });
const textOf = node => (typeof node === "string" ? node : (node.children || []).map(textOf).join(""));
const allText = tree => tree.root.findAllByType(Text).map(textOf).join("\n");
const reply = (body, status = 200) => ({ ok: status < 400, status, text: async () => JSON.stringify(body) });
const tutor = (id, name) => ({
  tutor_id: id, tutor_name: name, hourly_rate: 1050, common_slots: [{ day: "Mon", time: "9:00-10:00 am", is_available: true, in_my_schedule: true }],
});
const found = (...tutors) => reply({ required_slots_per_week: 1, tutors });
const searches = () => apiFetch.mock.calls.map(c => c[0]).filter(u => u.includes("/Student/search-"));
const params = { courseId: 1, courseName: "Programming Fundamentals", userLat: 33.6, userLng: 73.05 };
const topic = { courseId: 1, topicId: 0, topicName: "Pointers", level: "Beginner", sessions: 3, problem: "" };
const answer = handler => apiFetch.mockImplementation(url =>
  url.includes("/Student/search-") ? handler(url) : Promise.resolve(reply([])));
const open = async (Screen, extra) => {
  const Wrapped = withTopic(Screen);
  let tree;
  await act(() => {
    tree = ReactTestRenderer.create(
      <Wrapped navigation={{ navigate: jest.fn(), goBack: jest.fn() }} route={{ params: { ...params, ...extra } }} />);
  });
  return tree;
};
const press = async (tree, label) => {
  let node = tree.root.findAllByType(Text).find(t => textOf(t) === label);
  while (node && !node.props.onPress) node = node.parent;
  await act(() => node.props.onPress());
};

beforeEach(() => {
  apiFetch.mockReset();
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
  jest.spyOn(console, "log").mockImplementation(() => {});
});

test("the visiting search starts on opening and keeps the plan rule", async () => {
  answer(() => Promise.resolve(found(tutor(1, "Ali Raza"))));
  const tree = await open(Visiting);
  expect(searches()).toHaveLength(1);
  expect(searches()[0]).toContain("courseId=1");
  expect(searches()[0]).not.toContain("sessions=");
  expect(allText(tree)).toContain("Ali Raza");
  expect(allText(tree)).not.toContain("Finding tutors nearby");
  expect(allText(tree)).toContain("per tutor");
  await act(() => tree.unmount());
});

test("sort, level and urgent search each search again", async () => {
  answer(() => Promise.resolve(found(tutor(1, "Ali Raza"))));
  const tree = await open(Visiting);
  const last = () => searches().at(-1);
  await press(tree, "Fee");
  expect(last()).toContain("sortBy=fee");
  await act(() => tree.root.findByType(LevelSelector).props.onChange("Medium"));
  expect(last()).toContain("level=Medium");
  await act(() => tree.root.findAllByType(Switch)[0].props.onValueChange(true));
  expect(last()).toContain("urgentSearch=true");
  expect(searches()).toHaveLength(4);
  await act(() => tree.unmount());
});

test("an older slow answer is ignored", async () => {
  const waiting = [];
  answer(() => new Promise(resolve => waiting.push(resolve)));
  const tree = await open(Visiting);
  await press(tree, "Fee");
  await act(() => waiting[0](found(tutor(1, "Old Answer"))));
  expect(allText(tree)).toContain("Finding tutors nearby");
  await act(() => waiting[1](found(tutor(2, "New Answer"))));
  expect(allText(tree)).toContain("New Answer");
  expect(allText(tree)).not.toContain("Old Answer");
  await act(() => tree.unmount());
});

test("a failed search stops the spinner", async () => {
  answer(() => Promise.reject(new Error("offline")));
  const tree = await open(Visiting);
  expect(allText(tree)).not.toContain("Finding tutors nearby");
  expect(Alert.alert).toHaveBeenCalledWith("Connection Error", expect.any(String));
  await act(() => tree.unmount());
});

test.each([["visiting", Visiting], ["non-visiting", NonVisiting]])(
  "topic help on the %s search matches the sessions", async (_, Screen) => {
    answer(() => Promise.resolve(found(tutor(1, "Ali Raza"))));
    let tree = await open(Screen, { topic });
    expect(searches()[0]).toContain("sessions=3");
    expect(allText(tree)).toContain("Pointers");
    expect(allText(tree)).toContain("Request 3 session(s) on this topic");
    expect(allText(tree)).not.toContain("common free weekly");
    await act(() => tree.unmount());

    answer(() => Promise.resolve(found()));
    tree = await open(Screen, { topic });
    expect(allText(tree)).toContain(
      "No tutor has 3 matching free slot(s) for the Beginner level. Try fewer sessions or another level.");
    await act(() => tree.unmount());
  });

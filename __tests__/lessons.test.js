import React from "react";
import { Alert, AppState, Text, TextInput, TouchableOpacity } from "react-native";
import renderer, { act } from "react-test-renderer";
import AsyncStorage from "@react-native-async-storage/async-storage";
import TutorLessons from "../src/screens/Lessons/TutorLessons";
import LessonPlanForm from "../src/screens/Lessons/LessonPlanForm";
import LessonProgressForm from "../src/screens/Lessons/LessonProgressForm";
import LessonDetail from "../src/screens/Lessons/LessonDetail";
import StudentLessons from "../src/screens/Lessons/StudentLessons";
import { StudentLessonCard, TutorLessonCard } from "../src/components/LessonCards";
import ClassReminderWatcher from "../src/screens/utils/ClassReminderWatcher";

jest.mock("../src/config/api", () => ({ BASE_URL: "http://test/api", apiFetch: (...a) => global.fetch(...a) }));
jest.mock("react-native-vector-icons/MaterialIcons", () => "Icon");
jest.mock("@react-native-community/datetimepicker", () => "DateTimePicker");
jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: jest.fn(), multiGet: jest.fn() }));
jest.mock("@react-navigation/native", () => ({
  useFocusEffect: run => require("react").useEffect(run, [run]),
}));

const objective = (id, text, more) => ({ objectiveId: id, text, status: "Pending", carriedForward: false,
  originalLessonId: 1, originalDate: "2026-12-28", originalTitle: "First", topicName: "Algebra",
  continuedIn: null, completedIn: null, ...more });
const lesson = {
  lessonId: 7, requestId: 70, studyGroupId: null, groupName: null, studentName: "Ali", tutorName: "Hina",
  courseTitle: "Maths", topicId: 3, topicName: "Algebra", title: "Equations", description: null, plannedMinutes: 60,
  actualMinutes: null, fullyCovered: null, remarks: null, classDate: "2026-12-30", startTime: "14:00:00",
  endTime: "15:00:00", status: "Waiting for progress", canEdit: false, canSaveProgress: true, progressUpdatedAt: null,
  objectives: [objective(1, "Old goal", { carriedForward: true }), objective(2, "New goal")],
};
const klass = { requestId: 71, studyGroupId: null, studentName: "Ali", courseTitle: "Maths", classDate: "2027-01-02",
  startTime: "14:00:00", endTime: "15:00:00", canPlan: true, waitingObjectives: 1, lesson: null };
const subject = { key: "e1", courseTitle: "Maths", studentName: "Ali", tutorName: "Hina", totalTopics: 4, coveredTopics: 1,
  percentage: 25, topics: [{ topicId: 3, topicName: "Algebra", objectives: 2, completed: 2, status: "Covered" }] };
const waiting = { objective: objective(1, "Old goal"), courseTitle: "Maths", studentName: "Ali", nextClassDate: null };

let replies;
let calls;
const nav = { navigate: jest.fn(), goBack: jest.fn() };
beforeEach(() => {
  calls = [];
  jest.clearAllMocks();
  AsyncStorage.getItem.mockResolvedValue("token");
  AsyncStorage.multiGet.mockResolvedValue([["token", "t"], ["role", "Tutor"], ["userId", "2"]]);
  jest.spyOn(Alert, "alert").mockImplementation(() => {});
  global.fetch = jest.fn((url, options = {}) => {
    const path = url.replace("http://test/api/", "");
    calls.push([options.method || "GET", path, options.body && JSON.parse(options.body)]);
    const body = replies[path];
    return Promise.resolve({ ok: !!body, status: body ? 200 : 503, headers: { get: () => "application/json" },
      json: () => Promise.resolve(body || { message: "Not set up" }),
      text: () => Promise.resolve(JSON.stringify(body || { message: "Not set up" })) });
  });
});
const open = async element => {
  let tree;
  await act(async () => { tree = renderer.create(element); });
  return tree;
};
const texts = tree => tree.root.findAllByType(Text).map(t => [t.props.children].flat(5).filter(x => x != null && x !== false).join(""));
const button = (tree, label, index = 0) => tree.root.findAllByType(TouchableOpacity)
  .filter(b => b.findAllByType(Text).some(t => t.props.children === label))[index];
const press = (tree, label, index) => act(async () => button(tree, label, index).props.onPress());

test("tutor section shows classes, pending objectives and topic progress", async () => {
  replies = { "lesson-plans/tutor": { today: [], upcoming: [klass], waitingForProgress: [lesson], completed: [],
    partiallyCompleted: [], pending: [waiting], carriedForward: [], subjects: [subject] },
  "lesson-plans/tutor/history": { students: [], groups: [], courses: [], lessons: [lesson] } };
  const tree = await open(<TutorLessons navigation={nav} />);
  await press(tree, "Create lesson plan");
  expect(nav.navigate).toHaveBeenCalledWith("LessonPlanForm", { requestId: 71, studyGroupId: null });
  await press(tree, "Pending");
  expect(texts(tree)).toContain("Old goal");
  await press(tree, "History");
  expect(texts(tree)).toContain("Equations");
  await press(tree, "Progress");
  expect(texts(tree)).toContain("1 of 4 topics covered (25%)");
});

test("a new plan sends only the new objectives; earlier ones are shown", async () => {
  replies = { "lesson-plans/tutor/classes/71": { ...klass, classMinutes: 60, topics: [{ topicId: 3, topicName: "Algebra" }],
    carried: [waiting] }, "lesson-plans/tutor": { message: "Saved" } };
  const tree = await open(<LessonPlanForm navigation={nav} route={{ params: { requestId: 71 } }} />);
  expect(texts(tree)).toContain("Carried forward");
  await press(tree, "Select a topic");
  await press(tree, "Algebra");
  await act(async () => tree.root.findAllByType(TextInput)[0].props.onChangeText("My lesson"));
  await press(tree, "Add objective");
  const inputs = tree.root.findAllByType(TextInput);
  await act(async () => inputs[inputs.length - 1].props.onChangeText("Solve x"));
  await press(tree, "Save lesson plan");
  const [method, , body] = calls[calls.length - 1];
  expect(method).toBe("POST");
  expect(body).toMatchObject({ requestId: 71, topicId: 3, title: "My lesson", plannedMinutes: 60, objectives: [{ text: "Solve x" }] });
  expect(nav.goBack).toHaveBeenCalled();
});

test("progress needs a status for every objective", async () => {
  replies = { "lesson-plans/7": { lesson, progressHistory: [] }, "lesson-plans/tutor/7/progress": { message: "Saved" } };
  const tree = await open(<LessonProgressForm navigation={nav} route={{ params: { lessonId: 7 } }} />);
  expect(texts(tree)).toContain("Visible to the student.");
  await press(tree, "Completed", 0);
  expect(button(tree, "Save progress").props.disabled).toBe(true);
  await press(tree, "Partially Completed", 1);
  await press(tree, "Save progress");
  expect(calls[calls.length - 1]).toEqual(["PUT", "lesson-plans/tutor/7/progress", { actualMinutes: 60, fullyCovered: false,
    remarks: "", objectives: [{ objectiveId: 1, status: "Completed" }, { objectiveId: 2, status: "Partially Completed" }] }]);
});

test("a student sees the lesson without any edit button", async () => {
  const seen = { ...lesson, canSaveProgress: false, remarks: "Good work" };
  replies = { "lesson-plans/7": { lesson: seen, progressHistory: [] },
    "lesson-plans/student": { upcoming: [seen], history: [], pending: [], completed: [], subjects: [subject] } };
  const detail = await open(<LessonDetail navigation={nav} route={{ params: { lessonId: 7 } }} />);
  expect(texts(detail)).toContain("Good work");
  ["Edit lesson plan", "Save lesson progress", "Update progress"].forEach(b => expect(button(detail, b)).toBeUndefined());
  const list = await open(<StudentLessons navigation={nav} />);
  expect(texts(list)).toEqual(expect.arrayContaining(["Equations", "Old goal", "Carried forward"]));
  for (const tab of ["Objectives", "History", "Progress"]) await press(list, tab);
  expect(texts(list)).toContain("Covered");
});

test("home cards show nothing when lessons cannot be loaded", async () => {
  replies = {};
  expect((await open(<TutorLessonCard navigation={nav} />)).toJSON()).toBeNull();
  expect((await open(<StudentLessonCard navigation={nav} />)).toJSON()).toBeNull();
});

describe("reminder popup", () => {
  const reminder = { requestId: 71, courseTitle: "Maths", studentName: "Ali", classDate: "2027-01-02", time: "2:00 PM",
    classStart: new Date(Date.now() + 3600000).toISOString(), sentCount: 1 };
  const root = { isReady: () => true, getRootState: () => ({ index: 0, routes: [{ name: "TutorStack" }] }), navigate: jest.fn() };
  let tree;
  beforeEach(() => { AppState.currentState = "active"; });
  afterEach(() => act(async () => tree.unmount()));

  test("asks for the missing plan and stops after Accept", async () => {
    replies = { "Reminder/pending": { reminders: [] }, "lesson-plans/tutor/reminders": [reminder],
      "lesson-plans/tutor/reminders/71/accept": { message: "ok" } };
    tree = await open(<ClassReminderWatcher navigationRef={root} />);
    expect(texts(tree)).toContain("This class has no lesson plan");
    await press(tree, "Acknowledge reminder");
    expect(calls[calls.length - 1].slice(0, 2)).toEqual(["POST", "lesson-plans/tutor/reminders/71/accept"]);
    expect(tree.toJSON()).toBeNull();
  });

  test("a class reminder comes first", async () => {
    replies = { "Reminder/pending": { reminders: [{ ...reminder, recipientRole: "Tutor" }] }, "lesson-plans/tutor/reminders": [reminder] };
    tree = await open(<ClassReminderWatcher navigationRef={root} />);
    expect(texts(tree)).toContain("Your class is starting soon");
    expect(calls.some(c => c[1].startsWith("lesson-plans"))).toBe(false);
  });
});

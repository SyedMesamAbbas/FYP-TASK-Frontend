import React from "react";
import ReactTestRenderer from "react-test-renderer";
import { Alert, Text, TextInput, TouchableOpacity } from "react-native";
import { api } from "../src/screens/Attendance/api";
import { ClassTiming, FeeChoices, ReportTutor } from "../src/screens/Attendance/Punctuality";
import { StudentAttendanceVerify } from "../src/screens/Attendance/StudentVerification";
import TutorRecord from "../src/screens/Tutor/TutorRecord";
import AdminTutorPerformance, { AdminReports, PerformanceRules } from "../src/screens/Admin/AdminPerformance";

jest.mock("react-native-vector-icons/MaterialIcons", () => "Icon");
jest.mock("@react-native-community/datetimepicker", () => "DateTimePicker");
jest.mock("@react-navigation/native", () => ({
  useFocusEffect: effect => require("react").useEffect(effect, [effect]),
}));
jest.mock("../src/screens/Attendance/api", () => ({
  ...jest.requireActual("../src/screens/Attendance/api"), api: jest.fn(),
}));
jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(() => Promise.resolve("token")), setItem: jest.fn(), removeItem: jest.fn(),
}));

const choice = {
  choiceId: 3, classKind: "individual", attendanceId: 10, studentName: "Zaryab", tutorName: "Ali", classDate: "2026-12-31",
  startTime: "19:00:00", scheduledMinutes: 60, taughtMinutes: 30, missingMinutes: 30, fullAmount: 1050, deduction: 525,
  adjustedAmount: 525, choice: null, settledBy: null, dueBy: "2027-01-03T10:00:00", payableAmount: null,
  timeInQuestion: false, parentPays: false, canChoose: true,
};
const session = {
  startTime: "19:00:00", endTime: "20:00:00", courseTitle: "Maths", students: ["Zaryab"], arrivedAt: null, endedAt: null,
  canArrive: true, canEnd: false,
};
const incident = {
  incidentId: 8, tutorName: "Ali", classDate: "2026-12-30", startTime: "19:00:00", endTime: "20:00:00",
  incidentType: "Late", minutes: 30, status: "Reported", canReply: true, reportedByStudent: true,
};

let answers;
beforeEach(() => {
  answers = {};
  api.mockReset();
  api.mockImplementation((path, method = "GET") =>
    Promise.resolve(method === "GET" ? answers[path] ?? [] : { message: "Saved" }));
  // Confirmation dialogs press their last button.
  jest.spyOn(Alert, "alert").mockImplementation((title, message, buttons) => buttons?.[buttons.length - 1]?.onPress?.());
});

const act = fn => ReactTestRenderer.act(async () => { await fn?.(); });
const textOf = node => (typeof node === "string" ? node : (node.children || []).map(textOf).join(""));
const screenText = tree => tree.root.findAllByType(Text).map(textOf).join("\n");
const press = (tree, label) => act(() => tree.root.findAllByType(TouchableOpacity)
  .find(b => textOf(b).includes(label)).props.onPress());
const render = async element => {
  let tree;
  await act(() => { tree = ReactTestRenderer.create(element); });
  return tree;
};
const navigation = { goBack: jest.fn(), navigate: jest.fn() };

test("a late class shows both fees and saves the confirmed choice", async () => {
  answers["TutorPerformance/fee-choices"] = [choice];
  const tree = await render(<FeeChoices />);
  for (const part of ["Original fee: Rs 1,050", "Adjustment: - Rs 525", "30 missed"]) expect(screenText(tree)).toContain(part);
  await press(tree, "Fee Adjustment Rs 525");
  expect(api).toHaveBeenCalledWith("TutorPerformance/fee-choices/3", "PUT", { choice: "Adjustment" });
});

test("a student whose parent pays gets no buttons", async () => {
  answers["TutorPerformance/fee-choices"] = [{ ...choice, parentPays: true, canChoose: false }];
  const tree = await render(<FeeChoices />);
  expect(screenText(tree)).toContain("Your parent chooses");
  expect(tree.root.findAllByType(TouchableOpacity)).toHaveLength(0);
});

test("a late class cannot be accepted before the satisfaction answer", async () => {
  // This screen calls the server through helpers inside api.js, so the network is stubbed instead.
  const pending = [{
    kind: "individual", attendanceId: 10, courseTitle: "Maths", tutorName: "Ali", classDate: "2026-12-31",
    attendanceStatus: "Present", tutorStatus: "Present", verificationStatus: "Pending", topics: [], missingMinutes: 30,
  }];
  global.fetch = jest.fn((url, options) => Promise.resolve({
    ok: true, status: 200,
    json: () => Promise.resolve(options.method === "GET" ? pending : { message: "Saved" }),
  }));
  const tree = await render(<StudentAttendanceVerify navigation={navigation} route={{}} />);
  const saves = () => global.fetch.mock.calls.filter(c => c[1].method === "PUT");
  await press(tree, "Accept attendance");
  expect(saves()).toHaveLength(0);
  await press(tree, "Only the time actually taught");
  await press(tree, "Accept attendance");
  expect(JSON.parse(saves()[0][1].body)).toEqual({ decision: "Accepted", reason: null, satisfied: false });
});

test("a student reports a tutor who did not come", async () => {
  answers["TutorPerformance/student/reportable"] = [
    { tutorId: 3, tutorName: "Ali", courseTitle: "Maths", classDate: "2026-12-30", startTime: "19:00:00" },
  ];
  const tree = await render(<ReportTutor />);
  await press(tree, "Report a class");
  await press(tree, "Select the class");
  await press(tree, "Maths");
  await press(tree, "Tutor did not come");
  await press(tree, "Send report");
  expect(api).toHaveBeenCalledWith("TutorPerformance/student/reports", "POST",
    { tutorId: 3, classDate: "2026-12-30", startTime: "19:00:00", type: "Absent", minutes: null, note: "" });
});

test("the tutor marks arrival", async () => {
  answers["TutorPerformance/tutor/today"] = [session];
  const tree = await render(<ClassTiming />);
  await press(tree, "I have arrived");
  expect(api).toHaveBeenCalledWith("TutorPerformance/tutor/arrive", "POST", { startTime: "19:00:00" });
});

test("the tutor disputes a report", async () => {
  answers["TutorPerformance/tutor/my-record"] = {
    warnings: [{ warningId: 1, category: "Punctuality", reason: "3 late classes", status: "Open", createdAt: "2026-12-30" }],
    incidents: [incident],
  };
  const tree = await render(<TutorRecord navigation={navigation} />);
  expect(screenText(tree)).toContain("3 late classes");
  await act(() => tree.root.findByType(TextInput).props.onChangeText("I was on time"));
  await press(tree, "Dispute");
  expect(api).toHaveBeenCalledWith("TutorPerformance/tutor/incidents/8/reply", "PUT", { accept: false, note: "I was on time" });
});

test("the Admin confirms a disputed report with a note", async () => {
  answers["Admin/incidents?open=true"] = [{ ...incident, status: "Disputed" }];
  const tree = await render(<AdminReports />);
  await press(tree, "Confirm report");
  expect(api.mock.calls.some(c => c[1] === "PUT")).toBe(false);
  const [minutes, note] = tree.root.findAllByType(TextInput);
  await act(() => minutes.props.onChangeText("20"));
  await act(() => note.props.onChangeText("Checked"));
  await press(tree, "Confirm report");
  expect(api).toHaveBeenCalledWith("Admin/incidents/8", "PUT", { verify: true, note: "Checked", minutes: 20 });
});

test("the Admin sees both categories and saves the rules", async () => {
  answers["Admin/performance/1"] = {
    tutorName: "Ali", accountStatus: "Active", monitoring: null, windowDays: 30, from: "2026-12-01",
    punctuality: { lateArrivals: 4, averageDelayMinutes: 38.8, verifiedAbsences: 1 },
    teaching: { feedbackCount: 0, negativeCount: 0, upheldComplaints: 0, recent: [] }, incidents: [], warnings: [],
  };
  const view = await render(<AdminTutorPerformance navigation={navigation} route={{ params: { tutorId: 1 } }} />);
  for (const part of ["Attendance and punctuality", "Teaching quality", "Late arrivals: 4"]) expect(screenText(view)).toContain(part);

  answers["Admin/performance-settings"] = {
    graceMinutes: 10, windowDays: 30, responseDays: 3, absenceWarning: 2, absenceOfficial: 3, absenceReview: 4,
    lateWarning: 3, lateOfficial: 5, minFeedback: 5, minRating: 2.5, minComplaints: 2, improvementDays: 30,
  };
  const rules = await render(<PerformanceRules />);
  await press(rules, "Save warning rules");
  expect(api).toHaveBeenCalledWith("Admin/performance-settings", "PUT", answers["Admin/performance-settings"]);
});

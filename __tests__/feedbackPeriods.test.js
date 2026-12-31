import React from "react";
import { Text, TouchableOpacity } from "react-native";
import renderer, { act } from "react-test-renderer";
import AsyncStorage from "@react-native-async-storage/async-storage";
import TutorReviews from "../src/screens/utils/TutorReviews";
import { localDateTime, localDay } from "../src/screens/utils/complaintFormat";
import { minutesText } from "../src/services/limits";
import { niceDate } from "../src/screens/Attendance/api";

jest.mock("../src/config/api", () => ({ BASE_URL: "http://test/api", apiFetch: (...a) => global.fetch(...a) }));
jest.mock("react-native-vector-icons/MaterialIcons", () => "Icon");
jest.mock("@react-native-community/datetimepicker", () => "DateTimePicker");
jest.mock("@react-native-async-storage/async-storage", () => ({ getItem: jest.fn(), multiGet: jest.fn() }));
jest.mock("@react-navigation/native", () => ({
  useFocusEffect: run => require("react").useEffect(run, [run]),
}));

test("an item is grouped under the day it shows, even near midnight", () => {
  for (const time of ["2026-12-31T23:30:00", "2026-12-31T00:30:00Z", "2027-01-01T18:59:00"]) {
    expect(localDateTime(time).startsWith(niceDate(localDay(time)))).toBe(true);
  }
  expect(localDay(null)).toBe("");
  expect(localDay("not a date")).toBe("");
});

test("the reply time reads well", () => {
  expect([1, 5].map(minutesText)).toEqual(["1 minute", "5 minutes"]);
});

test("tutor reviews can be shown by month", async () => {
  AsyncStorage.getItem.mockResolvedValue("t");
  const review = (feedbackId, feedbackDate, rating) => ({ feedbackId, feedbackDate, rating, courseName: "OOP", comment: "c" });
  const body = { tutorName: "Tutor", averageRating: 3.5,
    reviews: [review(1, "2027-01-15T10:00:00", 2), review(2, "2026-12-15T10:00:00", 5)] };
  global.fetch = jest.fn(async () => ({
    ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body),
  }));
  let tree;
  await act(async () => {
    tree = renderer.create(<TutorReviews navigation={{}} route={{ params: { tutorId: 1 } }} />);
  });
  const text = () => tree.root.findAllByType(Text).map(t => [t.props.children].flat(9).join("")).join("|");
  expect(text()).not.toContain("Jan 2027 ·");
  const tab = tree.root.findAllByType(TouchableOpacity)
    .find(b => b.findAllByType(Text).some(t => t.props.children === "Monthly"));
  await act(async () => tab.props.onPress());
  expect(text()).toContain("Jan 2027 · 1 reviews · average 2.0/5");
  expect(text()).toContain("Dec 2026 · 1 reviews · average 5.0/5");
});

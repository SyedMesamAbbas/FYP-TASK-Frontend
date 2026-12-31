import React from "react";
import ReactTestRenderer from "react-test-renderer";
import { TouchableOpacity } from "react-native";
import SlotClock, { SLOTS } from "../src/components/SlotClock";

jest.mock("react-native-vector-icons/MaterialIcons", () => "Icon");
jest.mock("@react-native-community/datetimepicker", () => "DateTimePicker");

const EXPECTED = [
  "8:00-9:00 am", "9:00-10:00 am", "10:00-11:00 am", "11:00-12:00 pm", "12:00-1:00 pm",
  "1:00-2:00 pm", "2:00-3:00 pm", "3:00-4:00 pm", "4:00-5:00 pm", "5:00-6:00 pm",
  "6:00-7:00 pm", "7:00-8:00 pm", "8:00-9:00 pm", "9:00-10:00 pm",
];

const offered = tree => tree.root.findAllByType(TouchableOpacity)
  .filter(b => /:00-/.test(b.props.accessibilityLabel || ""));

test("has exactly the 14 class slots", () => {
  expect(SLOTS.map(s => s.label)).toEqual(EXPECTED);
});

test("shows the slots of the chosen half of the day and returns the one tapped", () => {
  const onChange = jest.fn();
  let tree;
  ReactTestRenderer.act(() => { tree = ReactTestRenderer.create(<SlotClock value={null} onChange={onChange} />); });
  expect(offered(tree).map(b => b.props.accessibilityLabel)).toEqual(EXPECTED.slice(0, 4));

  ReactTestRenderer.act(() => { tree.update(<SlotClock value="17:00:00" onChange={onChange} />); });
  expect(offered(tree).map(b => b.props.accessibilityLabel)).toEqual(EXPECTED.slice(4));

  ReactTestRenderer.act(() => { offered(tree)[0].props.onPress(); });
  expect(onChange).toHaveBeenCalledWith("12:00:00");
});

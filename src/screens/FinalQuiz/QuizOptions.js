// The four options of a question. With onChoose they can be selected; otherwise they show
// the chosen answer and, when it is known, the correct one.
import React from "react";
import { Text, View } from "react-native";
import colors from "../utils/colors";
import { CheckRow } from "../Attendance/ui";

export const LETTERS = ["A", "B", "C", "D"];

export default function QuizOptions({ question, selected, correct, onChoose }) {
  return (
    <View>
      {LETTERS.map(l => {
        const text = `${l}. ${question[`option${l}`]}`;
        if (onChoose) return <CheckRow key={l} multi={false} label={text} checked={selected === l} onPress={() => onChoose(l)} />;
        const isCorrect = correct === l;
        const isWrong = selected === l && question.isCorrect === false;
        return (
          <Text key={l} style={{
            paddingVertical: 4,
            color: isCorrect ? colors.success : isWrong ? colors.danger : colors.text,
            fontWeight: isCorrect || selected === l ? "700" : "400",
          }}>
            {text}{isCorrect ? "  (correct)" : ""}{selected === l ? "  (chosen)" : ""}
          </Text>
        );
      })}
    </View>
  );
}

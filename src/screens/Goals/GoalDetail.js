// Student: one goal with its progress. Also opened from goal reminders.
import React, { useState } from "react";
import { Alert } from "react-native";
import { Screen, Card, Title, Sub, Button, Input } from "../Attendance/ui";
import { api, niceDate, useLoad } from "../Attendance/api";
import { confirm, runAction } from "../Assessment/academicApi";
import { ACTIVITIES, GoalCard } from "./goalParts";

const ManualProgress = ({ goal, onSaved }) => {
  const [value, setValue] = useState(String(goal.completed));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (value === "") return Alert.alert("Progress", "Enter the amount completed.");
    setBusy(true);
    const ok = await runAction(() => api(`learning-goals/${goal.goalId}/progress`, "PUT", { value: Number(value) }));
    if (ok) await onSaved();
    setBusy(false);
  };
  return (
    <Card>
      <Title>Update your progress</Title>
      <Input label={`Completed out of ${goal.target}`} value={value} keyboardType="number-pad" maxLength={5}
        onChangeText={v => setValue(v.replace(/[^0-9]/g, ""))} />
      <Button title="Save progress" busy={busy} onPress={save} />
    </Card>
  );
};

export default function GoalDetail({ navigation, route }) {
  const { goalId } = route.params || {};
  const state = useLoad(() => api(`learning-goals/${goalId}`), [goalId]);
  const [busy, setBusy] = useState(false);

  const remove = () => confirm("Delete goal", "Delete this goal? Badges you earned are kept.", async () => {
    setBusy(true);
    const ok = await runAction(() => api(`learning-goals/${goalId}`, "DELETE"));
    setBusy(false);
    if (ok) navigation.goBack();
  });

  return (
    <Screen navigation={navigation} title="Goal Details" state={state}>
      {goal => {
        const activity = ACTIVITIES.find(a => a.value === goal.activity);
        return (
          <>
            <GoalCard goal={goal} />
            <Card>
              {goal.description ? <Sub>{goal.description}</Sub> : null}
              <Sub>Measures: {activity?.label}. {activity?.note}.</Sub>
              <Sub>From {niceDate(goal.startDate)} to {niceDate(goal.endDate)}</Sub>
              <Sub>{goal.daysLeft < 0 ? "The deadline has passed." : goal.daysLeft === 0 ? "Ends today." : `${goal.daysLeft} day(s) left.`}</Sub>
            </Card>
            {goal.canUpdate ? <ManualProgress key={goal.goalId} goal={goal} onSaved={state.reload} /> : null}
            <Button title="Edit goal" outline disabled={busy} onPress={() => navigation.navigate("GoalForm", { goalId })} />
            <Button title="Delete goal" danger outline busy={busy} onPress={remove} />
          </>
        );
      }}
    </Screen>
  );
}

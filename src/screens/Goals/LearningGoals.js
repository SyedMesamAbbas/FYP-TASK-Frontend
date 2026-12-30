// Student: learning goals, weekly and monthly targets, and achievement badges.
import React, { useState } from "react";
import { Screen, Section, Empty, Button, Tabs } from "../Attendance/ui";
import { api, useLoad } from "../Attendance/api";
import { Metrics, PercentBars } from "../Assessment/AssessmentUi";
import { GoalCard, AchievementCard } from "./goalParts";

export default function LearningGoals({ navigation, route }) {
  const [tab, setTab] = useState(route?.params?.tab || "Goals");
  const state = useLoad(() => api("learning-goals"), []);

  const cards = goals => goals.map(goal => (
    <GoalCard key={goal.goalId} goal={goal} onPress={() => navigation.navigate("GoalDetail", { goalId: goal.goalId })} />
  ));

  const renderGoals = data => (
    <>
      <Metrics items={[
        ["Total goals", data.summary.total], ["Completed", data.summary.completed],
        ["In progress", data.summary.inProgress], ["Overdue", data.summary.overdue],
        ["Pending", data.summary.pending], ["Badges earned", data.badgesEarned],
      ]} />
      <Button title="Create a new goal" onPress={() => navigation.navigate("GoalForm")} />
      {!data.goals.length ? <Empty>You have no learning goals yet.</Empty> : cards(data.goals)}
    </>
  );

  const renderPeriod = (data, period, totals) => {
    const current = data.goals.filter(g => g.period === period && g.isCurrent);
    return (
      <>
        <Section>Current {period.toLowerCase()} targets</Section>
        {current.length ? (
          <>
            <PercentBars values={[[`${totals.completed} of ${totals.current} goals complete (average progress)`, totals.percentage]]} />
            {cards(current)}
          </>
        ) : <Empty>No {period.toLowerCase()} target is running now.</Empty>}
        <Button title="Create a new goal" outline onPress={() => navigation.navigate("GoalForm", { period })} />
      </>
    );
  };

  const renderBadges = data => (
    <>
      <Section>Earned ({data.badgesEarned})</Section>
      {!data.badgesEarned ? <Empty>No badges earned yet.</Empty> : null}
      {data.badges.filter(b => b.earned).map(b => <AchievementCard key={b.code} badge={b} />)}
      <Section>Still to earn</Section>
      {data.badges.every(b => b.earned) ? <Empty>You have earned every badge.</Empty> : null}
      {data.badges.filter(b => !b.earned).map(b => <AchievementCard key={b.code} badge={b} />)}
    </>
  );

  return (
    <Screen navigation={navigation} title="My Learning Goals" state={state}>
      {data => (
        <>
          <Tabs options={["Goals", "Weekly", "Monthly", "Badges"]} value={tab} onChange={setTab} />
          {tab === "Goals" ? renderGoals(data) : null}
          {tab === "Weekly" ? renderPeriod(data, "Weekly", data.weekly) : null}
          {tab === "Monthly" ? renderPeriod(data, "Monthly", data.monthly) : null}
          {tab === "Badges" ? renderBadges(data) : null}
        </>
      )}
    </Screen>
  );
}

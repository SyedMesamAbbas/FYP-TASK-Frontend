// All / Weekly / Monthly view of a dated feedback list.
import React, { useState } from "react";
import { Section, Tabs } from "../Attendance/ui";
import { PERIODS, groupByPeriod, periodSummary } from "./periods";

export default function PeriodGroups({ items, dateOf, ratingOf, render, noun, averageLabel }) {
  const [mode, setMode] = useState("All");
  return (
    <>
      <Tabs options={PERIODS} value={mode} onChange={setMode} />
      {mode === "All"
        ? items.map(render)
        : groupByPeriod(items, mode, dateOf, ratingOf).map(group => (
          <React.Fragment key={group.key}>
            <Section>{periodSummary(group, noun, averageLabel)}</Section>
            {group.items.map(render)}
          </React.Fragment>
        ))}
    </>
  );
}

import { groupByPeriod, periodOf } from "../src/screens/utils/periods";
import { planLabel } from "../src/screens/utils/planLabels";

test("a week starts on Monday and a month groups by calendar month", () => {
  // 3 Jan 2027 is a Sunday, so it belongs to the week of Monday 28 Dec.
  expect(periodOf("2027-01-03", "Weekly").key).toBe("2026-12-28");
  expect(periodOf("2027-01-04T10:00:00", "Weekly").key).toBe("2027-01-04");
  expect(periodOf("2027-01-04", "Monthly").label).toBe("Jan 2027");
});

test("newest period first, with a count and the average of rated items", () => {
  const items = [{ d: "2026-12-10", r: 5 }, { d: "2027-01-02", r: 2 }, { d: "2026-12-11" }];
  const groups = groupByPeriod(items, "Monthly", i => i.d, i => i.r);
  expect(groups.map(g => [g.key, g.count, g.average])).toEqual([["2027-01", 1, 2], ["2026-12", 2, 5]]);
});

test("the three plans are named by classes per week", () => {
  expect([1, 2, 4].map(planLabel)).toEqual(["Normal: 16 x 1", "Medium: 8 x 2", "Fast: 4 x 4"]);
});

// Weekly (Monday start) and monthly grouping of dated feedback.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const PERIODS = ["All", "Weekly", "Monthly"];

const short = (d) => `${d.getDate()} ${MONTHS[d.getMonth()]}`;

// Dates arrive as "2026-12-31" or "2026-12-31T10:00:00"; only the day matters.
const parseDay = (value) => {
  const [y, m, d] = String(value || "").slice(0, 10).split("-").map(Number);
  return y && m && d ? new Date(y, m - 1, d) : null;
};

export const periodOf = (value, mode) => {
  const day = parseDay(value);
  if (!day) return { key: "0", label: "No date" };
  if (mode === "Monthly") {
    return {
      key: `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}`,
      label: `${MONTHS[day.getMonth()]} ${day.getFullYear()}`,
    };
  }
  const monday = new Date(day.getFullYear(), day.getMonth(), day.getDate() - ((day.getDay() + 6) % 7));
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  const pad = (n) => String(n).padStart(2, "0");
  return {
    key: `${monday.getFullYear()}-${pad(monday.getMonth() + 1)}-${pad(monday.getDate())}`,
    label: `${short(monday)} - ${short(sunday)} ${sunday.getFullYear()}`,
  };
};

// Newest period first. average is null when no item has a rating.
export const groupByPeriod = (items, mode, dateOf, ratingOf) => {
  const groups = new Map();
  for (const item of items) {
    const period = periodOf(dateOf(item), mode);
    if (!groups.has(period.key)) groups.set(period.key, { ...period, items: [] });
    groups.get(period.key).items.push(item);
  }
  return [...groups.values()]
    .sort((a, b) => b.key.localeCompare(a.key))
    .map((group) => {
      const ratings = group.items.map(ratingOf).map(Number).filter((r) => r > 0);
      return {
        ...group,
        count: group.items.length,
        average: ratings.length ? ratings.reduce((sum, r) => sum + r, 0) / ratings.length : null,
      };
    });
};

export const periodSummary = (group, noun = "feedback", averageLabel = "average") =>
  `${group.label} · ${group.count} ${noun}` +
  (group.average === null ? "" : ` · ${averageLabel} ${group.average.toFixed(1)}/5`);

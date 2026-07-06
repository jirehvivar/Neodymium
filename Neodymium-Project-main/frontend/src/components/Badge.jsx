export default function Badge({ tone = "neutral", children }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

// Badge describing how far a due date is from today (both ISO strings).
export function DueBadge({ dueDate, today }) {
  const days = Math.round((Date.parse(dueDate) - Date.parse(today)) / 86_400_000);
  if (days < 0) {
    const late = -days;
    return <Badge tone="serious">⚠ {late} day{late === 1 ? "" : "s"} overdue</Badge>;
  }
  if (days === 0) return <Badge tone="warning">Due today</Badge>;
  if (days <= 3) return <Badge tone="warning">Due in {days} day{days === 1 ? "" : "s"}</Badge>;
  return <Badge tone="good">Due in {days} days</Badge>;
}

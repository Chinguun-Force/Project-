export type ItineraryDay = { day_number: number; title: string; location: string | null };

/**
 * Which trip day is "today". Uses the room's start date when set; otherwise the first day that
 * still has unfinished activities. Always clamped to 1..dayCount.
 */
export function currentDayNumber(
  startDate: string | null | undefined,
  dayCount: number,
  activities: { day_number: number; status: string }[] = [],
  now = new Date(),
): number {
  const max = Math.max(1, dayCount);
  if (startDate) {
    const start = new Date(`${startDate}T00:00:00`);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diff = Math.round((today.getTime() - start.getTime()) / 86_400_000);
    return Math.min(Math.max(diff + 1, 1), max);
  }
  const open = activities
    .filter((a) => a.status !== "completed" && a.status !== "skipped")
    .map((a) => a.day_number);
  return open.length ? Math.min(Math.max(Math.min(...open), 1), max) : 1;
}

/** Days to show: the trip's days, plus any day an activity was moved to beyond them. */
export function mergeDays(
  days: ItineraryDay[],
  activities: { day_number: number }[],
): ItineraryDay[] {
  const byNumber = new Map(days.map((d) => [d.day_number, d]));
  for (const a of activities) {
    if (!byNumber.has(a.day_number)) {
      byNumber.set(a.day_number, { day_number: a.day_number, title: `Day ${a.day_number}`, location: null });
    }
  }
  if (byNumber.size === 0) byNumber.set(1, { day_number: 1, title: "Day 1", location: null });
  return [...byNumber.values()].sort((a, b) => a.day_number - b.day_number);
}

export function dayLabel(day: ItineraryDay): string {
  const generic = !day.title || day.title === `Day ${day.day_number}`;
  return generic ? `Day ${day.day_number}` : `Day ${day.day_number} · ${day.title}`;
}

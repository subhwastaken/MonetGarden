import { eventDate, type Contribution } from "./garden";
export type TimelineRange = "30d" | "all";
export type TimelineEntry = { pr: Contribution; time: number };
export type TimelinePlan = {
  range: TimelineRange;
  start: number;
  end: number;
  before: TimelineEntry[];
  during: TimelineEntry[];
  recentCount: number;
  total: number;
};
const DAY = 86400000;
export const TIMELAPSE_DURATION = 15000;
export function buildTimeline(
  prs: Contribution[],
  range: TimelineRange,
  now = Date.now(),
): TimelinePlan {
  const items = prs
    .map((pr) => ({ pr, time: eventDate(pr) }))
    .filter((e) => e.time > 0)
    .sort((a, b) => a.time - b.time || a.pr.id - b.pr.id);
  if (range === "30d") {
    const start = now - 30 * DAY;
    const before = items.filter((e) => e.time < start);
    const during = items.filter((e) => e.time >= start && e.time <= now);
    return {
      range,
      start,
      end: now,
      before,
      during,
      recentCount: during.length,
      total: items.length,
    };
  }
  const start = items.length ? items[0].time - DAY / 2 : now - DAY;
  const end = items.length ? Math.max(items[items.length - 1].time, start) + DAY / 2 : now;
  const before: TimelineEntry[] = [];
  const during = items;
  return {
    range,
    start,
    end: Math.min(Math.max(end, now), Math.max(end, start)),
    before,
    during,
    recentCount: during.length,
    total: items.length,
  };
}
export function timelineTimeAt(plan: TimelinePlan, elapsedMs: number, duration = TIMELAPSE_DURATION) {
  const t = Math.min(1, Math.max(0, elapsedMs / duration));
  return plan.start + (plan.end - plan.start) * t;
}
export function latestMerged(prs: Contribution[], now = Date.now()) {
  const merged = prs
    .filter((p) => p.status === "merged" && eventDate(p) <= now)
    .sort((a, b) => eventDate(b) - eventDate(a));
  return merged[0] || null;
}
/** Filter reviews to real humans other than the PR author. */
export function isBotLogin(login: string) {
  return /\[bot\]$/i.test(login) || /-bot$/i.test(login) || login.toLowerCase() === "github-actions";
}
export function filterReviewers(
  reviews: { user?: { login?: string; type?: string } | null; state?: string }[],
  author: string | undefined,
  limit = 5,
) {
  const seen = new Set<string>();
  const out: string[] = [];
  const owner = author?.toLowerCase();
  for (const review of reviews) {
    const login = review.user?.login;
    if (!login || review.user?.type === "Bot" || isBotLogin(login)) continue;
    if (owner && login.toLowerCase() === owner) continue;
    if (seen.has(login)) continue;
    seen.add(login);
    out.push(login);
    if (out.length >= limit) break;
  }
  return out;
}

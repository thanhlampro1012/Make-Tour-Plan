import { type Activity, type Trip, bookingBudget, dayList, duration, minutes, money, summarize, warnings } from "./travel";

export function localClock(timezone: string, now: Date): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const get = (type: string) => parts.find(part => part.type === type)?.value || "";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
export const tripLength = (trip: Pick<Trip, "startDate" | "endDate">) => daysBetween(trip.startDate, trip.endDate) + 1;

export type Phase =
  | { kind: "ahead"; days: number }
  | { kind: "on"; day: number; total: number }
  | { kind: "past"; days: number };
export function tripPhase(trip: Pick<Trip, "startDate" | "endDate" | "timezone">, now: Date): Phase {
  const today = localClock(trip.timezone, now).date;
  if (today < trip.startDate) return { kind: "ahead", days: daysBetween(today, trip.startDate) };
  if (today > trip.endDate) return { kind: "past", days: daysBetween(trip.endDate, today) };
  return { kind: "on", day: daysBetween(trip.startDate, today) + 1, total: tripLength(trip) };
}

export const byTime = (a: Pick<Activity, "startTime">, b: Pick<Activity, "startTime">) => (a.startTime || "99:99").localeCompare(b.startTime || "99:99");
export const stopsOf = (trip: Trip, date: string) => trip.activities.filter(item => item.date === date).sort(byTime);

/** The stop to look at right now: the one under way, else the next one still ahead. */
export function nextStop(trip: Trip, now: Date): { stop: Activity; startsIn: number } | null {
  const here = localClock(trip.timezone, now);
  const stamp = (date: string, time: string) => Date.parse(`${date}T${time}:00Z`) / 60000;
  const current = stamp(here.date, here.time);
  const ahead = trip.activities.filter(item => item.startTime && item.endTime && item.status !== "done")
    .map(stop => ({ stop, start: stamp(stop.date, stop.startTime) }))
    .filter(item => item.start + duration(item.stop) > current).sort((a, b) => a.start - b.start)[0];
  return ahead ? { stop: ahead.stop, startsIn: ahead.start - current } : null;
}

/** Running late: push this stop and everything after it on the same day. */
export function delayFrom(trip: Trip, id: string, by: number): Trip {
  const from = trip.activities.find(item => item.id === id);
  if (!from?.startTime) throw new Error("Điểm này chưa có giờ nên chưa dời được.");
  if (!Number.isInteger(by) || by === 0 || Math.abs(by) > 720) throw new Error("Chỉ dời được trong khoảng 12 tiếng.");
  const clock = (value: number) => `${String(Math.floor(value / 60) % 24).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
  const activities = trip.activities.map(item => {
    if (item.date !== from.date || !item.startTime || item.status === "done" || item.startTime < from.startTime) return item;
    const start = minutes(item.startTime) + by, end = start + duration(item);
    if (start < 0 || start >= 1440) throw new Error(`Dời thêm nữa thì “${item.title}” rơi sang ngày khác. Bớt một điểm hoặc sửa giờ từng điểm nhé.`);
    return { ...item, startTime: clock(start), endTime: clock(end), endNextDay: end >= 1440 };
  });
  return { ...trip, activities };
}

export interface Loose { id: "time" | "booking" | "pack" | "money"; text: string }
/** Only what still needs attention, in plain words. An empty list means nothing is left. */
export function looseEnds(trip: Trip): Loose[] {
  const list: Loose[] = [];
  const clashes = new Set(dayList(trip).flatMap(day => warnings(trip, day)).filter(item => !item.id.startsWith("outside-")).map(item => item.id)).size;
  const waiting = trip.bookings.filter(item => item.status === "pending").length;
  const owed = trip.bookings.reduce((sum, item) => sum + bookingBudget(item).remaining, 0);
  const unpacked = trip.checklist.filter(item => !item.done).length;
  const over = summarize(trip).planned - trip.budget;
  if (clashes) list.push({ id: "time", text: `${clashes} chỗ sát giờ` });
  if (waiting) list.push({ id: "booking", text: `${waiting} vé, phòng chưa chốt` });
  else if (owed > 0) list.push({ id: "booking", text: `còn trả ${money(owed)}` });
  if (unpacked) list.push({ id: "pack", text: `${unpacked} thứ chưa bỏ balo` });
  if (over > 0) list.push({ id: "money", text: `lố ${money(over)}` });
  return list;
}

const MEMORY = /^Nhớ nhất: (.*)(?:\n\n?|$)/;
export const readMemory = (notes: string) => notes.match(MEMORY)?.[1] ?? "";
/** The one line kept after a trip lives at the top of the shared notes, so old backups still open. */
export function writeMemory(notes: string, line: string): string {
  const rest = notes.replace(MEMORY, "");
  const clean = line.replace(/\s+/g, " ").trim().slice(0, 300);
  return (clean ? `Nhớ nhất: ${clean}${rest ? `\n\n${rest}` : ""}` : rest).slice(0, 10_000);
}

/** Turns 1_250_000 into "1,25 triệu" for sentences; exact figures stay in the money screen. */
export function roundMoney(amount: number): string {
  if (amount >= 1_000_000) return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(amount / 1_000_000)} triệu`;
  if (amount >= 1000) return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 }).format(amount / 1000)} nghìn`;
  return amount ? money(amount) : "0 đồng";
}

import { type Category, type Trip, addDays, categoryKeys, createTrip, dayList, tripSchema, uid } from "./travel";

/**
 * A trip that fits inside a link. Only the plan travels: no notes, no booking codes,
 * no phone numbers, no recorded spending and no member names.
 */
type SharedStop = [day: number, start: string, end: string, nextDay: 0 | 1, title: string, category: number, place: string, address: string, travelMinutes: number, transport: string, cost: number, perPerson: 0 | 1, must: 0 | 1];
interface SharedTrip { v: 1; t: string; d: string; s: string; e: number; p: number; b: number; z: string; a: SharedStop[] }

const MAX_PACKED = 60_000, MAX_UNPACKED = 400_000;
const toBase64Url = (bytes: Uint8Array) => { let raw = ""; for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const fromBase64Url = (text: string) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), char => char.charCodeAt(0));

async function pipe(bytes: Uint8Array, through: { readable: ReadableStream; writable: WritableStream }, limit: number): Promise<Uint8Array> {
  const reader = (new Blob([bytes as BlobPart]).stream().pipeThrough(through as ReadableWritablePair<Uint8Array, BufferSource>) as ReadableStream<Uint8Array>).getReader();
  const parts: Uint8Array[] = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) { await reader.cancel(); throw new Error("Link này chứa quá nhiều dữ liệu."); }
    parts.push(value);
  }
  const result = new Uint8Array(size); let at = 0;
  for (const part of parts) { result.set(part, at); at += part.length; }
  return result;
}

export function shareable(trip: Trip): SharedTrip {
  const days = dayList(trip);
  const last = Math.round((Date.parse(trip.endDate) - Date.parse(trip.startDate)) / 86_400_000);
  const stops = trip.activities.filter(item => days.includes(item.date)).sort((a, b) => a.date.localeCompare(b.date) || (a.startTime || "99").localeCompare(b.startTime || "99"));
  return {
    v: 1, t: trip.title, d: trip.destination, s: trip.startDate, e: last, p: trip.people, b: trip.budget, z: trip.timezone,
    a: stops.map(item => [Math.round((Date.parse(item.date) - Date.parse(trip.startDate)) / 86_400_000), item.startTime, item.endTime, item.endNextDay ? 1 : 0, item.title, categoryKeys.indexOf(item.category), item.place, item.address, item.travelMinutes, item.transport, item.bookingId ? 0 : item.cost, item.perPerson ? 1 : 0, item.priority === "must" ? 1 : 0]),
  };
}

export async function packTrip(trip: Trip): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(shareable(trip)));
  if (typeof CompressionStream === "undefined") return `0${toBase64Url(bytes)}`;
  return `1${toBase64Url(await pipe(bytes, new CompressionStream("deflate-raw"), MAX_UNPACKED))}`;
}

export async function openPackedTrip(code: string): Promise<Trip> {
  const broken = "Link rủ đi bị thiếu một khúc. Nhờ người gửi chép lại cả link nhé.";
  try {
    if (!/^[01][A-Za-z0-9_-]+$/.test(code) || code.length > MAX_PACKED) throw new Error(broken);
    const packed = fromBase64Url(code.slice(1));
    const bytes = code[0] === "1" ? await pipe(packed, new DecompressionStream("deflate-raw"), MAX_UNPACKED) : packed;
    const data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as SharedTrip;
    if (data?.v !== 1 || !Array.isArray(data.a)) throw new Error(broken);
    return tripSchema.parse(createTrip({
      title: data.t, destination: data.d, startDate: data.s, endDate: addDays(data.s, data.e), people: data.p, budget: data.b, timezone: data.z,
      activities: data.a.map(([day, startTime, endTime, nextDay, title, category, place, address, travelMinutes, transport, cost, perPerson, must]) => ({
        id: uid(), date: addDays(data.s, day), startTime, endTime, endNextDay: nextDay === 1, title, category: (categoryKeys[category] ?? "other") as Category,
        place, address, travelMinutes, transport, cost, actualCost: null, perPerson: perPerson === 1, status: "planned" as const, notes: "", bookingId: "", url: "",
        priority: must === 1 ? "must" as const : "normal" as const, backup: "",
      })),
    }));
  } catch { throw new Error(broken); }
}

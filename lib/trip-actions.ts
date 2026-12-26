import { type Trip, type Activity, type Booking, activitySchema, bookingCategory, getTravelers, normalizeSearch, settleExpenses, shiftTripDates, transferKey, tripSchema, uid } from "./travel";
import { suggestions, type Suggestion } from "./discovery";

const metadataLabels = {
  title: "tên chuyến đi", destination: "điểm đến", startDate: "ngày khởi hành",
  endDate: "ngày kết thúc", people: "số người", budget: "ngân sách",
  timezone: "múi giờ", notes: "ghi chú chung", travelers: "tên người đi cùng",
} as const;
type MetadataKey = keyof typeof metadataLabels;

function metadataValue(key: MetadataKey, value: unknown): unknown {
  if (key === "travelers") {
    if (value === undefined) return [];
    if (!Array.isArray(value) || !value.every(name => typeof name === "string")) throw new Error("Tên người đi cùng phải là một danh sách tên hợp lệ.");
    return value.map(name => name.trim());
  }
  if ((key === "title" || key === "destination") && typeof value === "string") return value.trim();
  return value;
}

const sameMetadata = (key: MetadataKey, a: unknown, b: unknown) => JSON.stringify(metadataValue(key, a)) === JSON.stringify(metadataValue(key, b));

/**
 * Edit metadata against the latest trip. A form baseline enables a three-way
 * merge: untouched fields retain remote edits, divergent edits conflict.
 * Collections and future model fields always come from the latest trip.
 */
export function prepareTripEdit(previous: Trip | undefined, draft: Record<string, any>, baseline?: Trip): Trip {
  const { shiftAll, travelersText, ...values } = draft;
  if (typeof travelersText === "string") values.travelers = travelersText.split("\n").map(x => x.trim()).filter(Boolean);
  if (baseline && !previous) throw new Error("Chuyến đi này đã bị xóa ở phiên khác. Nội dung đang nhập vẫn được giữ; không thể lưu lại như một chuyến đi mới.");
  if (previous && (values.id !== previous.id || (baseline && baseline.id !== previous.id))) throw new Error("Chuyến đi đang chỉnh sửa không còn khớp. Hãy mở lại đúng chuyến đi trước khi lưu.");
  let next: Trip;
  if (!previous) {
    next = { ...values } as Trip;
  } else {
    const merged: Record<string, any> = { ...previous };
    const conflicts: string[] = [];
    for (const key of Object.keys(metadataLabels) as MetadataKey[]) {
      if (!Object.hasOwn(values, key)) continue;
      const value = metadataValue(key, values[key]);
      if (baseline && sameMetadata(key, value, baseline[key])) continue;
      if (baseline && !sameMetadata(key, previous[key], baseline[key]) && !sameMetadata(key, previous[key], value)) {
        conflicts.push(metadataLabels[key]);
        continue;
      }
      merged[key] = value;
    }
    if (conflicts.length) throw new Error(`Các mục ${conflicts.join(", ")} đã được sửa ở phiên khác. Nội dung bạn đang nhập vẫn được giữ; hãy kiểm tra bản mới trước khi lưu.`);
    next = merged as Trip;
  }
  if (!Number.isInteger(next.people) || next.people < 1 || next.people > 100) throw new Error("Số người phải là số nguyên từ 1 đến 100.");
  if (!previous) return next;
  if (shiftAll && previous.startDate !== next.startDate) {
    const shifted = shiftTripDates(previous, next.startDate, next.endDate);
    next = { ...next, activities: shifted.activities, bookings: shifted.bookings, dayNotes: shifted.dayNotes };
  }
  const before = getTravelers(previous), after = getTravelers(next);
  const beforeKeys = before.map(normalizeSearch), afterKeys = after.map(normalizeSearch);
  const rename = (payer: string | undefined) => {
    const key = normalizeSearch(payer || "");
    // Keeping or reordering a known name never changes who made its payments.
    const retained = afterKeys.indexOf(key);
    if (retained >= 0) return after[retained];
    const index = beforeKeys.indexOf(key);
    // A different existing member in this row means a removal/reorder, not a rename.
    if (index >= 0 && index < after.length && !beforeKeys.includes(afterKeys[index])) return after[index];
    return payer;
  };
  const historical = <T extends { actualCost: number | null; perPerson: boolean; actualPeople?: number; paidBy?: string }>(item: T): T => ({ ...item, paidBy: rename(item.paidBy), ...(item.actualCost !== null && item.perPerson && item.actualPeople === undefined ? { actualPeople: previous.people } : {}) });
  next.activities = next.activities.map(historical);
  next.expenses = next.expenses.map(item => ({ ...historical(item), paidBy: rename(item.paidBy) || "" }));
  next.bookings = next.bookings.map(item => ({ ...item, paidBy: rename(item.paidBy) }));
  if (next.settledTransfers?.length) {
    const remapped = next.settledTransfers.map(entry => {
      const colonIdx = entry.lastIndexOf(":");
      if (colonIdx <= 0) return entry;
      const amount = entry.slice(colonIdx + 1);
      if (!/^\d+$/.test(amount)) return entry;
      const pairPart = entry.slice(0, colonIdx);
      let from = "";
      let to = "";
      // Match against known traveler keys first so names containing "->" or ":" never split wrong.
      for (const bk of beforeKeys) {
        if (bk && pairPart.startsWith(`${bk}->`)) {
          from = bk;
          to = pairPart.slice(bk.length + 2);
          break;
        }
      }
      if (!from) {
        const arrowIdx = pairPart.indexOf("->");
        if (arrowIdx <= 0) return entry;
        from = pairPart.slice(0, arrowIdx);
        to = pairPart.slice(arrowIdx + 2);
      }
      const nextFrom = normalizeSearch(rename(from) || from);
      const nextTo = normalizeSearch(rename(to) || to);
      return `${nextFrom}->${nextTo}:${amount}`;
    });
    const valid = new Set(settleExpenses(next).transfers.map(transferKey));
    const pruned = [...new Set(remapped)].filter(k => valid.has(k));
    if (pruned.length) next.settledTransfers = pruned;
    else delete next.settledTransfers;
  }
  return next;
}

/** Clone a trip with fresh unique IDs, preserving booking links and references. */
export function cloneTrip(trip: Trip, title?: string): Trip {
  const bookingMap = new Map(trip.bookings.map(b => [b.id, uid()]));
  return {
    ...structuredClone(trip),
    id: uid(),
    sample: false,
    title: (title || `${trip.title} (bản sao)`).slice(0, 180),
    bookings: trip.bookings.map(b => ({ ...b, id: bookingMap.get(b.id)! })),
    activities: trip.activities.map(a => ({ ...a, id: uid(), bookingId: bookingMap.get(a.bookingId) || "" })),
    expenses: trip.expenses.map(e => ({ ...e, id: uid() })),
    places: trip.places.map(p => ({ ...p, id: uid() })),
    checklist: trip.checklist.map(c => ({ ...c, id: uid() })),
    ...(trip.references ? { references: trip.references.map(r => ({ ...r, id: uid() })) } : {}),
  };
}

/**
 * Prepare guest browser trips to merge into a signed-in account without losing
 * user edits on shared IDs (such as an edited "sample-dalat-weekend").
 */
export function mergeGuestTrips(existingTrips: readonly Trip[], guestTrips: readonly Trip[]): Trip[] {
  const existingById = new Map(existingTrips.map(trip => [trip.id, trip]));
  const toAdd: Trip[] = [];
  for (const guest of guestTrips) {
    const existing = existingById.get(guest.id);
    if (!existing) {
      toAdd.push(guest);
      continue;
    }
    if (JSON.stringify(existing) === JSON.stringify(guest)) continue;
    const title = existing.title === guest.title ? `${guest.title} (từ máy này)` : guest.title;
    toAdd.push(cloneTrip(guest, title));
  }
  return toAdd;
}

const OUTDOOR_KEYWORDS = /\b(bien|bai bien|bai tam|bai sao|bai dai|bai truong|ho xuan huong|ho tuyen lam|ho tay|ho hoan kiem|nui|doi|vuon|cong vien|pho di bo|quang truong|binh minh|hoang hon|cho dem|thac|ban dao|hang dong|hai dang|cho noi|ben tau|ben du thuyen|mui dien|mui ne|cau rong|cau vang|cau tinh yeu|dao phu quoc|hon mun|san may|ngoai troi)\b/;
const INDOOR_KEYWORDS = /\b(bao tang|trong nha|workshop|ca phe|cafe|nha hang|trung tam thuong mai|mall|photobooth|bowling|dinh doc lap|bach dinh|nha co)\b/;
const GENERIC_BACKUP_PATTERN = /^(neu mua\s*:?\s*)?(chon mot goi y trong nha|doi sang mot khong gian trong nha|ghe quan trong nha|mot quan trong nha)/;

export function isOutdoorActivity(activity: Activity, catalog: readonly Suggestion[] = suggestions): boolean {
  if (activity.status === "done") return false;
  if (activity.title.startsWith("[Trời mưa]")) return false;
  if (activity.category === "stay" || activity.category === "transport") return false;
  const placeKey = normalizeSearch(activity.place || activity.title);
  const titleKey = normalizeSearch(activity.title);
  const matched = catalog.find(s => {
    const nameKey = normalizeSearch(s.name);
    return nameKey === placeKey || nameKey === titleKey;
  });
  if (matched) return !matched.indoor;
  const backupNorm = normalizeSearch(activity.backup);
  if (backupNorm && (activity.category === "visit" || /mua|trong nha|ngoai troi|thoi tiet|indoor/.test(backupNorm))) {
    return true;
  }
  if (activity.category === "visit" || activity.category === "shopping") {
    const combined = normalizeSearch(`${activity.title} ${activity.place}`);
    if (INDOOR_KEYWORDS.test(combined)) return false;
    if (OUTDOOR_KEYWORDS.test(combined)) return true;
  }
  return false;
}

function cleanBackupLabel(backup: string): string {
  return backup
    .trim()
    .replace(/^(?:nếu\s+mưa[^:]*:|phương\s+án\s+dự\s+phòng\s*:?)\s*/i, "")
    .replace(/\.$/, "")
    .trim();
}

export interface RainySwapResult {
  trip: Trip;
  swapped: { id: string; fromTitle: string; toTitle: string }[];
}

/** Swap outdoor activities on a given day into their backup or curated indoor options. */
export function applyRainyDaySwap(trip: Trip, date: string, catalog: readonly Suggestion[] = suggestions): RainySwapResult {
  const destNorm = normalizeSearch(trip.destination);
  const indoorCandidates = catalog.filter(s => {
    if (!s.indoor) return false;
    const cityNorm = normalizeSearch(s.city);
    if (destNorm.includes(cityNorm)) return true;
    return cityNorm === "tp.hcm" && /sai gon|ho chi minh|hcm/.test(destNorm);
  });
  const usedIndoorNames = new Set(
    trip.activities.filter(a => a.date === date).map(a => normalizeSearch(a.place || a.title)),
  );
  const pickIndoor = (): Suggestion | undefined => {
    const pick = indoorCandidates.find(s => !usedIndoorNames.has(normalizeSearch(s.name)));
    if (pick) usedIndoorNames.add(normalizeSearch(pick.name));
    return pick;
  };
  const swapped: RainySwapResult["swapped"] = [];
  const nextActivities = trip.activities.map((a): Activity => {
    if (a.date !== date) return a;
    if (!isOutdoorActivity(a, catalog)) return a;
    if (a.bookingId && !a.backup.trim()) return a;
    const backupTrim = a.backup.trim();
    const backupNorm = normalizeSearch(backupTrim);
    const hasSpecificBackup = Boolean(backupTrim) && !GENERIC_BACKUP_PATTERN.test(backupNorm);
    const indoorSpot = hasSpecificBackup ? undefined : pickIndoor();
    const originalRecord = `Kế hoạch gốc (trời nắng): ${a.title}${a.place ? ` · ${a.place}` : ""}${a.address ? `, ${a.address}` : ""}`;
    if (indoorSpot) {
      const nextTitle = `[Trời mưa] ${indoorSpot.name}`.slice(0, 180);
      const nextNotes = [
        backupTrim ? `Phương án gốc: ${backupTrim}` : "",
        a.bookingId ? "Lưu ý: đã tách liên kết đặt chỗ của hoạt động ngoài trời cũ." : "",
        `Gợi ý trong nhà: ${indoorSpot.description}`,
        a.notes,
      ].filter(Boolean).join("\n").slice(0, 5000);
      swapped.push({ id: a.id, fromTitle: a.title, toTitle: nextTitle });
      return {
        ...a,
        title: nextTitle,
        place: indoorSpot.name,
        address: indoorSpot.address,
        category: indoorSpot.category,
        url: indoorSpot.sourceUrl || a.url,
        bookingId: "",
        notes: nextNotes,
        backup: originalRecord.slice(0, 2000),
      };
    }
    const label = cleanBackupLabel(backupTrim) || `Phương án trong nhà thay cho ${a.title}`;
    const nextTitle = `[Trời mưa] ${label}`.slice(0, 180);
    const nextNotes = [
      a.bookingId ? "Lưu ý: đã tách liên kết đặt chỗ của hoạt động ngoài trời cũ." : "",
      a.notes,
      `Đã chuyển từ hoạt động ngoài trời: ${a.title}`,
    ].filter(Boolean).join("\n").slice(0, 5000);
    swapped.push({ id: a.id, fromTitle: a.title, toTitle: nextTitle });
    return {
      ...a,
      title: nextTitle,
      bookingId: "",
      notes: nextNotes,
      backup: originalRecord.slice(0, 2000),
    };
  });
  if (!swapped.length) return { trip, swapped };
  return { trip: tripSchema.parse({ ...trip, activities: nextActivities }), swapped };
}

/** Duplicate the currently edited draft, keeping its plan but no recorded payments. */
export function duplicateActivity(draft: Activity): Activity {
  const parsed = activitySchema.parse(draft);
  return { ...parsed, id: uid(), title: `${parsed.title} (bản sao)`.slice(0, 180), actualCost: null, actualPeople: undefined, paidBy: "", bookingId: "", status: "planned", previousStatus: undefined };
}

export function activityFromBooking(booking: Booking): Omit<Activity, "id"> {
  const start = booking.time || "09:00";
  const [h, m] = start.split(":").map(Number); const end = h * 60 + m + 60;
  return { title: booking.title, category: bookingCategory(booking.type), date: booking.date, startTime: start, endTime: `${String(Math.floor(end / 60) % 24).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`, endNextDay: end >= 1440, place: booking.provider, address: "", transport: "", travelMinutes: 0, cost: 0, actualCost: null, perPerson: false, paidBy: "", status: booking.status === "confirmed" ? "booked" : "planned", notes: "Thời lượng ban đầu là 1 giờ. Điều chỉnh giờ, địa chỉ và thời lượng theo xác nhận đặt chỗ.", bookingId: booking.id, url: booking.url, priority: "normal", backup: "" };
}

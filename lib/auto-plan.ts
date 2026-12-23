import { type CatalogPlace, catalog, catalogActivity, catalogCities, placeCost } from "./catalog";
import { type Activity, type Trip, addDays, createTrip, dateSchema, defaultChecklist, tripSchema, uid } from "./travel";

export type Pace = "slow" | "normal" | "full";
export interface PlanWish { city: string; start: string; days: number; people: number; budget: number; pace: Pace; easyWalk: boolean }
export interface AutoPlan { wish: PlanWish; trip: Trip; perPerson: number; gaps: string[] }

export const planCities = catalogCities.filter(city => ["visit", "food", "coffee"].every(kind => catalog.some(place => place.city === city && place.category === kind)));

const slots: Record<Pace, { kind: "visit" | "food" | "coffee"; at: number }[]> = {
  slow: [{ kind: "visit", at: 540 }, { kind: "food", at: 750 }, { kind: "coffee", at: 930 }],
  normal: [{ kind: "food", at: 450 }, { kind: "visit", at: 540 }, { kind: "food", at: 720 }, { kind: "coffee", at: 870 }, { kind: "visit", at: 960 }],
  full: [{ kind: "food", at: 420 }, { kind: "visit", at: 495 }, { kind: "food", at: 705 }, { kind: "visit", at: 795 }, { kind: "coffee", at: 930 }, { kind: "visit", at: 1005 }, { kind: "food", at: 1110 }],
};
const round = (value: number) => Math.max(0, Math.floor(value / 1000) * 1000);
const clock = (value: number) => `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;

/**
 * Spreads the named places over the days without ever passing the money entered.
 * Nothing is scheduled twice. A meal without a named place stays in the plan as "chưa chọn quán"
 * with the usual price in that city; a sight that cannot be filled is reported instead.
 */
export function makePlan(wish: PlanWish): AutoPlan {
  const { city, start, days, people, budget, pace, easyWalk } = wish;
  if (!planCities.includes(city)) throw new Error("Chỗ này mình chưa có đủ gợi ý để xếp.");
  if (!dateSchema.safeParse(start).success) throw new Error("Chọn lại ngày đi nhé.");
  if (!Number.isInteger(days) || days < 1 || days > 10) throw new Error("Xếp được từ 1 đến 10 ngày.");
  if (!dateSchema.safeParse(addDays(start, days - 1)).success) throw new Error("Chọn lại ngày đi nhé.");
  if (!Number.isInteger(people) || people < 1 || people > 30) throw new Error("Xếp được cho 1 đến 30 người.");
  if (!Number.isSafeInteger(budget) || budget < 100_000 || budget > 1_000_000_000) throw new Error("Số tiền phải từ 100.000 đ tới 1 tỷ.");

  const each = budget / people, perDay = each / days;
  const bed = days > 1 ? round(Math.min(perDay * .3, 350_000)) : 0;
  const ride = round(Math.min(perDay * .15, 150_000));
  let left = each - bed * (days - 1) - ride * days;
  const used = new Set<string>(), gaps: string[] = [], activities: Activity[] = [];
  const all = catalog.filter(place => place.city === city && !(easyWalk && place.steep) && ["visit", "food", "coffee"].includes(place.category));
  const usual = (kind: "food" | "coffee") => { const costs = all.filter(place => place.category === kind).map(placeCost).sort((a, b) => a - b); return costs[Math.floor(costs.length / 2)] ?? 0; };

  for (let day = 0; day < days; day++) {
    // Whatever earlier days did not spend carries over, but today never eats tomorrow's share.
    let today = left / (days - day), end = 0, area = "", sights = 0;
    const share = (kind: string) => Math.ceil(all.filter(place => place.category === kind && !used.has(place.id)).length / (days - day));
    const quota: Record<string, number> = { visit: share("visit"), food: share("food"), coffee: share("coffee") };
    for (const slot of slots[pace]) {
      const at = Math.max(slot.at, end ? Math.ceil((end + 20) / 5) * 5 : 0), date = addDays(start, day);
      const pick = quota[slot.kind] > 0 ? all.filter(place => place.category === slot.kind && !used.has(place.id) && placeCost(place) <= today && at + place.minutes <= 1290)
        .sort((a, b) => (area && a.area === area ? 0 : 1) - (area && b.area === area ? 0 : 1) || order(a) - order(b))[0] : undefined;
      const travelMinutes = end ? Math.min(20, at - end) : 0;
      if (pick) {
        activities.push({ ...catalogActivity(pick, date, clock(at)), travelMinutes });
        used.add(pick.id); quota[slot.kind]--; today -= placeCost(pick); left -= placeCost(pick); end = at + pick.minutes; area = pick.area; if (slot.kind === "visit") sights++;
      } else if (slot.kind !== "visit") {
        const cost = round(Math.min(usual(slot.kind), today)), title = slot.kind === "coffee" ? "Cà phê, nghỉ chân" : slot.at < 600 ? "Ăn sáng" : slot.at < 960 ? "Ăn trưa" : "Ăn tối";
        activities.push({ id: uid(), date, startTime: clock(at), endTime: clock(at + 60), endNextDay: false, title, category: slot.kind, place: "", address: "", transport: "", travelMinutes, cost, actualCost: null, perPerson: true, status: "planned", notes: "Chưa chọn quán.", bookingId: "", url: "", priority: "normal", backup: "" });
        today -= cost; left -= cost; end = at + 60;
      }
    }
    if (sights < slots[pace].filter(slot => slot.kind === "visit").length) gaps.push(sights ? `ngày ${day + 1} còn trống một buổi` : `ngày ${day + 1} chưa có chỗ chơi`);
  }

  const expense = (title: string, category: "stay" | "transport", cost: number) => ({ id: uid(), title, category, cost, actualCost: null, perPerson: true, paidBy: "", notes: "Khoản dự trù, chưa đặt." });
  const trip = tripSchema.parse(createTrip({
    title: `${city} ${days} ngày`, destination: city, startDate: start, endDate: addDays(start, days - 1), people, budget, activities,
    expenses: [
      ...(bed > 0 ? Array.from({ length: days - 1 }, (_, night) => expense(`Chỗ ngủ đêm ${night + 1}`, "stay", bed)) : []),
      ...(ride > 0 ? [expense(days > 1 ? `Đi lại trong ${days} ngày` : "Đi lại trong ngày", "transport", ride * days)] : []),
    ],
    checklist: defaultChecklist(),
  }));
  const perPerson = activities.reduce((sum, stop) => sum + stop.cost, 0) + trip.expenses.reduce((sum, item) => sum + item.cost, 0);
  return { wish, trip, perPerson, gaps };
}
/** Named sights with a write-up first, then by name so the same wish always gives the same plan. */
function order(place: CatalogPlace): number { return (place.about ? 0 : 1) + (place.review ? 0 : .5) + catalog.indexOf(place) / 1000; }

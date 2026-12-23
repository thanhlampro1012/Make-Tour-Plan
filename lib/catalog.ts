import curated from "./curated-tour-places.json";
import { type Suggestion, suggestions, suggestionActivity, suggestionPlace } from "./discovery";
import { type Activity, type Category, type Place, mapsUrl, normalizeSearch, uid } from "./travel";

export interface Review { date: string; url: string; summary: string; caveat: string }
/** One list for browsing, searching and automatic plans, merged from both reviewed data files. */
export interface CatalogPlace {
  id: string; name: string; city: string; category: Category; address: string; area: string;
  about: string; tips: string; bestTime: string; costMin: number | null; costMax: number | null; minutes: number;
  indoor: boolean; steep: boolean; sourceUrl: string; review: Review | null;
  suggestion?: Suggestion;
}

const key = (name: string, city: string) => {
  const plain = normalizeSearch(name).replace(/ · .*$/, "").replace(/huynh hoa/g, "huynh hoa").replace(/[^a-z0-9]+/g, " ").trim();
  return `${city}|${plain}`;
};
const fromSuggestion = (p: Suggestion): CatalogPlace => ({
  id: p.id, name: p.name, city: p.city, category: p.category, address: p.address, area: "", about: p.description, tips: p.tips, bestTime: p.bestTime,
  costMin: p.budgetMin, costMax: p.budgetMax, minutes: p.visitMinutes, indoor: p.indoor, steep: false, sourceUrl: p.sourceUrl, review: null, suggestion: p,
});

export const catalog: CatalogPlace[] = (() => {
  const list = suggestions.map(fromSuggestion);
  const known = new Map(list.map(place => [key(place.name, place.city), place]));
  for (const p of curated.places) {
    const twin = known.get(key(p.name, p.city));
    const review = p.review as Review | null;
    if (twin) { twin.review ??= review; twin.area ||= p.area; continue; }
    list.push({
      id: p.id, name: p.name, city: p.city, category: p.type as Category, address: p.address, area: p.area, about: "", tips: "", bestTime: "",
      costMin: p.cost, costMax: p.cost, minutes: p.minutes, indoor: false, steep: p.effort === "high", sourceUrl: p.sourceUrl, review,
    });
  }
  return list;
})();
export const catalogCities = [...new Set(catalog.map(place => place.city))].sort((a, b) => a.localeCompare(b, "vi"));

export function cityOf(destination: string): string {
  const plain = normalizeSearch(destination);
  if (/sai gon|ho chi minh|hcm/.test(plain)) return "TP.HCM";
  if (/phan xi pang|fansipan|lao cai/.test(plain)) return "Sa Pa";
  return catalogCities.find(city => plain.includes(normalizeSearch(city))) ?? "";
}
export const placeCost = (place: CatalogPlace) => place.costMin === null || place.costMax === null ? 0 : Math.round((place.costMin + place.costMax) / 2 / 5000) * 5000;

/** Names that start with, or contain, every typed word. Used while typing a stop. */
export function findPlaces(query: string, city: string, limit = 4): CatalogPlace[] {
  const terms = normalizeSearch(query).split(" ").filter(Boolean);
  if (!terms.length) return [];
  return catalog.filter(place => (!city || place.city === city)).map(place => {
    const name = normalizeSearch(place.name);
    if (!terms.every(term => ` ${name}`.includes(` ${term}`))) return null;
    return { place, rank: name.startsWith(terms.join(" ")) ? 0 : 1 };
  }).filter(item => item !== null).sort((a, b) => a.rank - b.rank || a.place.name.localeCompare(b.place.name, "vi")).slice(0, limit).map(item => item.place);
}

const plainNotes = (place: CatalogPlace) => [place.about, place.tips, `Giá và thời lượng là dự trù. Nguồn: ${place.sourceUrl}`].filter(Boolean).join("\n");
export function catalogPlace(place: CatalogPlace): Place {
  if (place.suggestion) return suggestionPlace(place.suggestion);
  return { id: uid(), name: place.name, address: place.address, category: place.category, url: place.sourceUrl, notes: plainNotes(place), visited: false };
}
export function catalogActivity(place: CatalogPlace, date: string, startTime = "09:00"): Activity {
  if (place.suggestion) return suggestionActivity(place.suggestion, date, startTime);
  const [h, m] = startTime.split(":").map(Number), end = h * 60 + m + place.minutes;
  return {
    id: uid(), date, startTime, endTime: `${String(Math.floor(end / 60) % 24).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`, endNextDay: end >= 1440,
    title: place.name, category: place.category, place: place.name, address: place.address, transport: "", travelMinutes: 0, cost: placeCost(place), actualCost: null,
    perPerson: true, status: "planned", notes: plainNotes(place), bookingId: "", url: mapsUrl(place.name, place.address), priority: "normal", backup: "",
  };
}

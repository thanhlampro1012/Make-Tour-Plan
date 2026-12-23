import { type Activity, type Category, normalizeSearch, uid } from "./travel";

/** Reads one typed line such as "7h30 bánh căn Nhà Chung 55k" the way a person would. */
export interface QuickLine {
  title: string;
  category: Category;
  startTime: string;
  endTime: string;
  endNextDay: boolean;
  cost: number;
  perPerson: boolean;
  /** Proper name inside the title, usable for a Maps search. Empty when there is none. */
  place: string;
}

const EDGE = "(?<![\\p{L}\\p{N}])";
const END = "(?![\\p{L}\\p{N}])";
const CLOCK = "(\\d{1,2})\\s*(?:h|g|giờ|:)\\s*(\\d{2}|rưỡi)?";
const PART = "(sáng|trưa|chiều|tối|đêm|khuya)";
const RANGE = new RegExp(`${EDGE}(?:từ\\s+)?(?:${PART}\\s+)?${CLOCK}(?:\\s*${PART})?\\s*(?:-|–|→|đến|tới)\\s*${CLOCK}(?:\\s*${PART})?${END}`, "iu");
const SINGLE = new RegExp(`${EDGE}(?:lúc\\s+)?(?:${PART}\\s+)?${CLOCK}(?:\\s*${PART})?${END}`, "iu");
const MONEY = new RegExp(`${EDGE}(\\d+(?:[.,]\\d+)*)\\s*(k|nghìn|ngàn|tr|triệu|củ|đồng|đ|₫|vnd)(\\d{1,3})?${END}`, "iu");
const PLAIN_MONEY = new RegExp(`${EDGE}(\\d{1,3}(?:[.,]\\d{3})+)${END}`, "u");
const EACH = new RegExp(`(?:\\s*/\\s*(?:người|ng|n)|${EDGE}(?:mỗi|một|1)\\s+người|${EDGE}mỗi\\s+đứa)${END}`, "iu");
const TOGETHER = new RegExp(`${EDGE}(?:cả\\s+(?:nhóm|đám|bọn|hai)|tổng\\s+cộng|tổng)${END}`, "iu");

const words: [Category, string[]][] = [
  ["stay", ["nhan phong", "tra phong", "khach san", "homestay", "nha nghi", "hostel", "resort", "ve phong", "ngu", "nghi trua", "cam trai"]],
  ["transport", ["bay", "san bay", "may bay", "xe khach", "xe giuong nam", "len xe", "ra ben", "ben xe", "tau hoa", "len tau", "xuong tau", "tau ve", "xe ve", "ve nha", "di chuyen", "thue xe", "taxi", "grab", "do xang", "pha", "khoi hanh"]],
  ["coffee", ["uong", "sua dau nanh", "nuoc mia", "nuoc dua", "ca phe", "cafe", "coffee", "tra sua", "tra", "kem", "che", "sinh to", "nuoc ep"]],
  ["food", ["an", "an sang", "an trua", "an toi", "com", "bun", "pho", "mi", "hu tieu", "banh", "lau", "nuong", "oc", "hai san", "nhau", "xoi", "chao", "quan", "nem", "goi", "bo ne", "buffet", "pizza"]],
  ["shopping", ["cho", "mua", "mua qua", "sieu thi", "cho dem", "dac san", "qua"]],
];
const lasting: Record<Category, number> = { food: 60, coffee: 60, visit: 90, transport: 60, stay: 60, shopping: 60, other: 60 };
/** Food names that would otherwise be read as another kind, e.g. "chợ" inside "bánh mì chợ". */
export function guessCategory(text: string): Category {
  const plain = ` ${normalizeSearch(text).replace(/[^a-z0-9]+/g, " ").trim()} `;
  let best: { category: Category; at: number; length: number } | null = null;
  for (const [category, list] of words) for (const word of list) {
    const at = plain.indexOf(` ${word} `);
    if (at < 0) continue;
    if (!best || at < best.at || (at === best.at && word.length > best.length)) best = { category, at, length: word.length };
  }
  return best?.category ?? "visit";
}

function toMinutes(hourText: string, minuteText: string | undefined, part: string | undefined): number | null {
  let hour = Number(hourText);
  const minute = minuteText?.toLowerCase() === "rưỡi" ? 30 : Number(minuteText || 0);
  if (minute > 59) return null;
  const when = part?.toLowerCase();
  if ((when === "chiều" || when === "tối") && hour < 12) hour += 12;
  if (when === "trưa" && hour < 4) hour += 12;
  if (when === "đêm" || when === "khuya") hour = hour === 12 ? 0 : hour >= 7 && hour < 12 ? hour + 12 : hour;
  if (when === "sáng" && hour === 12) hour = 0;
  return hour > 23 ? null : hour * 60 + minute;
}
const clock = (value: number) => `${String(Math.floor(value / 60) % 24).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;

export function readMoney(text: string): { amount: number; match: string } | null {
  const unit = text.match(MONEY);
  if (unit) {
    const [match, digits, rawUnit, tail] = unit;
    const name = rawUnit.toLowerCase();
    const thousands = /^\d{1,3}(?:[.,]\d{3})+$/.test(digits);
    const base = thousands ? Number(digits.replace(/[.,]/g, "")) : Number(digits.replace(",", "."));
    if (!Number.isFinite(base)) return null;
    const scale = name === "k" || name === "nghìn" || name === "ngàn" ? 1000 : name === "tr" || name === "triệu" || name === "củ" ? 1_000_000 : 1;
    // "1tr2" is 1,200,000 and "1tr250" is 1,250,000.
    const extra = tail && scale === 1_000_000 ? Number(tail.padEnd(3, "0")) * 1000 : 0;
    return { amount: Math.round(base * scale + extra), match };
  }
  const plain = text.match(PLAIN_MONEY);
  return plain ? { amount: Number(plain[1].replace(/[.,]/g, "")), match: plain[0] } : null;
}

const tidy = (text: string) => text.replace(/\s+/g, " ").replace(/^[\s,.;:–-]+|[\s,;:–-]+$/g, "").trim();
const LEAD = /^(?:đi|ghé|ăn(?:\s+(?:sáng|trưa|tối|chiều))?|uống|dạo|ngắm|thăm|tham quan|xem|chơi|qua|tới|đến|ra|về)\s+/iu;
function properName(title: string): string {
  let rest = title.replace(/^./u, first => first.toLocaleLowerCase("vi-VN"));
  for (let previous = ""; previous !== rest;) { previous = rest; rest = rest.replace(LEAD, ""); }
  // The first letter was lowered above, so any capital left is one the person typed.
  if (/\p{Lu}/u.test(rest)) return rest.replace(/^./u, first => first.toLocaleUpperCase("vi-VN"));
  const typed = title.replace(/^./u, "");
  return /\p{Lu}/u.test(typed) ? title : "";
}

export function readQuickLine(input: string, defaults: { startTime?: string } = {}): QuickLine | null {
  let rest = ` ${input.normalize("NFC")} `;
  let start: number | null = null, end: number | null = null;
  const range = rest.match(RANGE);
  if (range) {
    const startPart = range[1] ?? range[4], endPart = range[7] ?? startPart;
    start = toMinutes(range[2], range[3], startPart);
    end = toMinutes(range[5], range[6], endPart);
    // "2h-4h chiều" means both; "10h-2h chiều" starts in the morning.
    if (!startPart && endPart) { const shared = toMinutes(range[2], range[3], endPart); if (shared !== null && end !== null && shared < end) start = shared; }
    if (start !== null && end !== null) rest = rest.replace(range[0], " ");
    else start = end = null;
  }
  if (start === null) {
    const single = rest.match(SINGLE);
    if (single) {
      start = toMinutes(single[2], single[3], single[1] ?? single[4]);
      if (start !== null) rest = rest.replace(single[0], " ");
    }
  }
  const each = EACH.test(rest); if (each) rest = rest.replace(EACH, " ");
  const paid = readMoney(rest); if (paid) rest = rest.replace(paid.match, " ");
  const together = Boolean(paid) && TOGETHER.test(rest); if (together) rest = rest.replace(TOGETHER, " ");
  const typed = tidy(rest);
  if (!typed) return null;
  const title = typed.replace(/^./u, first => first.toLocaleUpperCase("vi-VN")).slice(0, 180);
  const category = guessCategory(title);
  const place = properName(title).slice(0, 240);
  if (start === null && defaults.startTime) { const [h, m] = defaults.startTime.split(":").map(Number); start = h * 60 + m; }
  if (start !== null && end === null) end = start + lasting[category];
  if (start !== null && end !== null && end <= start) end += 1440;
  return {
    title, category, place,
    startTime: start === null ? "" : clock(start),
    endTime: start === null || end === null ? "" : clock(end),
    endNextDay: end !== null && end >= 1440,
    cost: Math.min(paid?.amount ?? 0, 1_000_000_000_000),
    perPerson: Boolean(paid) && !together && (each || category === "food" || category === "coffee" || category === "visit"),
  };
}

export function quickActivity(line: QuickLine, date: string, destination: string, address = ""): Activity {
  return {
    id: uid(), date, startTime: line.startTime, endTime: line.endTime, endNextDay: line.endNextDay, title: line.title, category: line.category,
    place: line.place, address: address || (line.place ? destination.slice(0, 600) : ""), transport: "", travelMinutes: 0, cost: line.cost, actualCost: null,
    perPerson: line.perPerson, status: "planned", notes: "", bookingId: "", url: "", priority: "normal", backup: "",
  };
}

/** "cà phê 90k Lan trả" typed while travelling: money already spent, by a known member. */
export function readSpending(input: string, travelers: string[]): { title: string; category: Category; amount: number; paidBy: string } | null {
  let rest = ` ${input.normalize("NFC")} `;
  let paidBy = "";
  for (const name of [...travelers].sort((a, b) => b.length - a.length)) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const said = new RegExp(`${EDGE}${escaped}\\s+(?:trả|chi|bao|ứng)${END}`, "iu");
    if (said.test(rest)) { paidBy = name; rest = rest.replace(said, " "); break; }
  }
  const paid = readMoney(rest);
  if (!paid || paid.amount <= 0) return null;
  const title = tidy(rest.replace(paid.match, " "));
  return { title: (title || "Khoản lặt vặt").replace(/^./u, first => first.toLocaleUpperCase("vi-VN")).slice(0, 180), category: title ? moneyCategory(title) : "other", amount: Math.min(paid.amount, 1_000_000_000_000), paidBy };
}
function moneyCategory(title: string): Category {
  const guess = guessCategory(title);
  return guess === "visit" && !/\b(?:ve|tham quan|bao tang|cong)\b/.test(normalizeSearch(title)) ? "other" : guess;
}

/** Reads "1tr2", "55k", "1.200.000" or a plain number. Empty stays empty. */
export function amountOf(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return value;
  const text = String(value).trim().replace(/\s*(?:đồng|đ|₫|vnd)$/i, "");
  if (/^\d+$/.test(text)) return Number(text);
  const read = readMoney(text);
  if (!read || text.replace(read.match, "").trim()) throw new Error(`Mình chưa đọc được số tiền “${text}”. Thử ghi như 55k, 1tr2 hoặc 1.200.000.`);
  return read.amount;
}

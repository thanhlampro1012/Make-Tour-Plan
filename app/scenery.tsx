"use client";
import { useId } from "react";
import type { Category } from "../lib/travel";
import { normalizeSearch } from "../lib/travel";

export type Land = "pine" | "sea" | "river" | "karst" | "old" | "city" | "hill";
export type Light = "dawn" | "day" | "dusk" | "night";

const lands: [Land, RegExp][] = [
  ["karst", /ninh binh|trang an|tam coc|ha long|cat ba|phong nha|quang binh|cao bang|guilin|que lam/],
  ["old", /hoi an|\bhue\b|pho co|ha noi|kyoto|luang prabang/],
  ["sea", /nha trang|vung tau|da nang|phu quoc|quy nhon|phu yen|tuy hoa|mui ne|phan thiet|con dao|ly son|sam son|cam ranh|ninh chu|phan rang|ho tram|long hai|co to|cua lo|bien|dao |bali|phuket|pattaya|maldives|boracay|jeju/],
  ["river", /can tho|mien tay|an giang|ben tre|ca mau|dong thap|chau doc|vinh long|tien giang|soc trang|bac lieu|hau giang|tra vinh|my tho|sa dec|kien giang/],
  ["pine", /da lat|mang den|sa ?pa|ha giang|ta xua|moc chau|tam dao|ba vi|bao loc|pleiku|buon ma thuot|dak lak|gia lai|kon tum|lam dong|lang biang|langbiang|yen bai|mu cang chai|dien bien|lai chau|son la|fansipan|chiang mai/],
  ["city", /tp\.? ?hcm|ho chi minh|sai gon|bangkok|singapore|tokyo|seoul|osaka|hong kong|kuala lumpur|dai bac|taipei|thuong hai|paris|london|new york|sydney/],
];
export function landOf(destination: string): Land {
  const plain = `${normalizeSearch(destination)} `;
  return lands.find(([, test]) => test.test(plain))?.[0] ?? "hill";
}
export function lightAt(time: string): Light {
  const hour = Number(time.slice(0, 2)) || 0;
  return hour < 5 || hour >= 19 ? "night" : hour < 8 ? "dawn" : hour < 17 ? "day" : "dusk";
}

interface Tones { top: string; low: string; far: string; mid: string; near: string; ground: string; water: string; glow: string; line: string; wall: string; roof: string; mist: string }
const tones: Record<Light, Tones> = {
  dawn: { top: "#f4bd8c", low: "#fdebcf", far: "#c3a9b0", mid: "#86969a", near: "#4d6f63", ground: "#6f8b4d", water: "#d9b7a6", glow: "#fff4d8", line: "#fff6e4", wall: "#e9b04b", roof: "#8d4a35", mist: "#fff3e2" },
  day: { top: "#7cc0e6", low: "#e2f2ee", far: "#a3c6cf", mid: "#6fa590", near: "#3f7650", ground: "#7fa648", water: "#4fa3bd", glow: "#fff9e0", line: "#ffffff", wall: "#f0b93f", roof: "#a8513a", mist: "#f6fbf8" },
  dusk: { top: "#33508a", low: "#f59a63", far: "#8a6790", mid: "#56577c", near: "#2f4654", ground: "#4b5f45", water: "#b06a73", glow: "#ffd9a0", line: "#ffe9cf", wall: "#c98a3b", roof: "#63352f", mist: "#f3b38a" },
  night: { top: "#0b1828", low: "#24415d", far: "#294660", mid: "#1c3447", near: "#122631", ground: "#1d3230", water: "#1b3a52", glow: "#f4efd6", line: "#e9e4cf", wall: "#7d6230", roof: "#33201f", mist: "#3a5a74" },
};

function dice(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function ridge(seed: number, base: number, rise: number, count: number, sharp = false): string {
  const roll = dice(seed), step = 1240 / count;
  const points = Array.from({ length: count + 1 }, (_, i) => [i * step - 20, base - rise * (.25 + .75 * roll()) * (i % 2 ? 1 : .45)] as const);
  let d = `M-20 540V${points[0][1].toFixed(0)}`;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i], mid = (x0 + x1) / 2;
    d += sharp ? `L${x1.toFixed(0)} ${y1.toFixed(0)}` : `C${mid.toFixed(0)} ${y0.toFixed(0)} ${mid.toFixed(0)} ${y1.toFixed(0)} ${x1.toFixed(0)} ${y1.toFixed(0)}`;
  }
  return `${d}V540Z`;
}
function pine(x: number, y: number, h: number): string {
  const w = h * .34; let d = `M${x - h * .025} ${y}V${y - h * .2}`;
  for (let i = 0; i < 4; i++) {
    const low = y - h * (.06 + i * .21), wide = w * (1 - i * .22);
    d += `M${x} ${y - h * (.42 + i * .195)}L${(x + wide).toFixed(1)} ${low.toFixed(1)}L${(x + wide * .3).toFixed(1)} ${(low - h * .035).toFixed(1)}L${x} ${(low + h * .015).toFixed(1)}L${(x - wide * .35).toFixed(1)} ${(low - h * .03).toFixed(1)}L${(x - wide).toFixed(1)} ${(low + h * .008).toFixed(1)}Z`;
  }
  return `${d}M${x - h * .03} ${y}h${h * .06}v${-h * .2}h${-h * .06}Z`;
}
const pines = (seed: number, from: number, to: number, count: number, y: (x: number) => number, size: [number, number]) => {
  const roll = dice(seed);
  return Array.from({ length: count }, () => { const x = from + roll() * (to - from); return pine(Number(x.toFixed(1)), y(x), size[0] + roll() * (size[1] - size[0])); }).join("");
};
function palm(x: number, y: number, h: number, lean: number): { trunk: string; leaves: string } {
  const tx = x + lean, ty = y - h;
  const leaf = (dx: number, dy: number, bend: number) => `M${tx} ${ty}Q${tx + dx * .5} ${ty + dy * .5 - bend} ${tx + dx} ${ty + dy}Q${tx + dx * .45} ${ty + dy * .5 - bend * .35} ${tx} ${ty}Z`;
  const s = h / 150;
  return {
    trunk: `M${x - 6 * s} ${y}Q${x + lean * .2} ${y - h * .5} ${tx - 2.5 * s} ${ty}h${5 * s}Q${x + lean * .3 + 7 * s} ${y - h * .5} ${x + 7 * s} ${y}Z`,
    leaves: [leaf(66 * s, 6 * s, 30 * s), leaf(48 * s, 46 * s, 26 * s), leaf(-62 * s, 12 * s, 32 * s), leaf(-44 * s, 50 * s, 24 * s), leaf(34 * s, -34 * s, 14 * s), leaf(-34 * s, -30 * s, 16 * s)].join(""),
  };
}
const tower = (x: number, base: number, w: number, h: number) => `M${x} ${base}C${x + w * .02} ${base - h * .55} ${x + w * .16} ${base - h * .94} ${x + w * .42} ${base - h}C${x + w * .66} ${base - h * 1.02} ${x + w * .8} ${base - h * .7} ${x + w * .86} ${base - h * .42}C${x + w * .9} ${base - h * .2} ${x + w} ${base - h * .12} ${x + w} ${base}Z`;

function Boat({ x, y, s = 1, tone }: { x: number; y: number; s?: number; tone: string }) {
  // A sampan rowed by someone in a conical hat.
  return <g transform={`translate(${x} ${y}) scale(${s})`} fill={tone}><path d="M-46 0C-30 9 30 9 50-3L42 8C22 15-26 15-40 9Z"/><path d="M4-4C3-14 6-20 11-20S18-14 17-3Z"/><path d="M0-19 11-29 23-19Z"/><path d="M14-13 34 14" stroke={tone} strokeWidth="2.4"/></g>;
}

function Middle({ land, c, light, mist }: { land: Land; c: Tones; light: Light; mist: string }) {
  const night = light === "night";
  if (land === "sea") {
    const a = palm(1010, 452, 210, -46), b = palm(1096, 470, 160, 34);
    return <>
      <path d={ridge(12, 306, 70, 7)} fill={c.far}/>
      <rect y="300" width="1200" height="240" fill={c.water}/>
      <g stroke={c.line} strokeWidth="3" strokeLinecap="round" opacity=".5">{[[90, 322, 70], [260, 338, 110], [520, 326, 60], [430, 356, 130], [140, 366, 90], [760, 334, 90], [900, 352, 60]].map(([x, y, w]) => <path key={x} d={`M${x} ${y}h${w}`}/>)}</g>
      {/* thuyền thúng */}
      <g transform="translate(330 352)"><path d="M-34-4a34 9 0 0 0 68 0c-2 18-16 26-34 26s-32-8-34-26Z" fill={c.roof}/><ellipse cy="-4" rx="34" ry="8" fill={c.near}/><path d="M-6-6c0-14 4-18 9-18s8 5 8 17Z" fill={c.wall}/><path d="M-9-23 3-33 16-23Z" fill={c.line}/></g>
      <path d="M-20 400C260 366 520 398 760 382S1100 372 1240 392V540H-20Z" fill={night ? "#3b4848" : light === "dusk" ? "#b98a68" : "#f1dba4"}/>
      <path d="M-20 398C260 364 520 396 760 380S1100 370 1240 390" fill="none" stroke={c.line} strokeWidth="6" opacity=".8"/>
      <path d="M-20 452C300 420 700 470 1240 428V540H-20Z" fill={c.ground}/>
      <path d={a.trunk + b.trunk} fill={c.roof}/><path d={a.leaves + b.leaves} fill={c.near}/>
    </>;
  }
  if (land === "river") {
    const roll = dice(8);
    const frond = (x: number, y: number, h: number) => { const d = roll() * 40 - 20; return `M${x} ${y}Q${x + d * .3} ${y - h * .7} ${x + d} ${y - h}Q${x + d * .2 + 9} ${y - h * .6} ${x + 7} ${y}Z`; };
    return <>
      <path d={ridge(31, 312, 34, 22)} fill={c.mid}/>
      <rect y="306" width="1200" height="240" fill={c.water}/>
      <g stroke={c.line} strokeWidth="3" strokeLinecap="round" opacity=".42">{[[60, 330, 150], [330, 344, 90], [560, 328, 120], [240, 372, 170], [820, 340, 150], [1010, 326, 80]].map(([x, y, w]) => <path key={x} d={`M${x} ${y}h${w}`}/>)}</g>
      <Boat x={420} y={352} s={1.25} tone={c.near}/><Boat x={210} y={326} s={.7} tone={c.near}/>
      <path d="M-20 430C240 396 560 436 1240 404V540H-20Z" fill={c.ground}/>
      <path d={Array.from({ length: 26 }, (_, i) => frond(860 + i * 15, 430 + (i % 3) * 7, 86 + roll() * 60)).join("") + Array.from({ length: 9 }, (_, i) => frond(-10 + i * 13, 440, 60 + roll() * 50)).join("")} fill={c.near}/>
    </>;
  }
  if (land === "karst") return <>
    <path d={[tower(40, 330, 180, 132), tower(320, 330, 150, 104), tower(930, 330, 210, 158), tower(620, 330, 120, 82)].join("")} fill={c.far}/>
    <path d={[tower(-60, 330, 210, 176), tower(150, 330, 130, 110), tower(840, 330, 150, 150), tower(985, 330, 260, 226)].join("")} fill={c.mid}/>
    <rect y="326" width="1200" height="220" fill={c.water}/>
    <path d={[tower(-60, 330, 210, 60), tower(985, 330, 260, 80)].join("")} fill={c.mid} opacity=".35" transform="matrix(1 0 0 -1 0 658)"/>
    <Boat x={430} y={360} s={1.15} tone={c.near}/>
    <path d="M-20 418C260 392 640 430 1240 398V540H-20Z" fill={c.ground}/>
    <g stroke={c.near} strokeWidth="3" opacity=".35">{[418, 440, 464, 492].map((y, i) => <path key={y} d={`M-20 ${y + 14}C300 ${y - 8} 640 ${y + 22} 1240 ${y - 4}`} fill="none" strokeDasharray={`${8 + i * 4} ${7 + i * 3}`}/>)}</g>
  </>;
  if (land === "old") {
    const houses: [number, number, number][] = [[-20, 150, 118], [120, 118, 96], [228, 160, 132], [820, 140, 124], [950, 116, 100], [1056, 170, 138]];
    return <>
      <path d={ridge(5, 310, 60, 8)} fill={c.far}/>
      {houses.map(([x, w, h]) => <g key={x}><rect x={x} y={352 - h} width={w} height={h} fill={c.wall}/><path d={`M${x - 14} ${354 - h}Q${x + w * .5} ${336 - h} ${x + w + 14} ${354 - h}L${x + w - 12} ${318 - h}H${x + 12}Z`} fill={c.roof}/>{[.2, .62].map(at => <rect key={at} x={x + w * at} y={366 - h} width={w * .18} height={h * .26} rx="3" fill={night ? "#ffd27a" : c.near}/>)}<path d={`M${x + w * .38} 352v${-h * .44}h${w * .24}v${h * .44}Z`} fill={c.near}/></g>)}
      <rect y="352" width="1200" height="60" fill={c.water}/><Boat x={560} y={378} s={1} tone={c.near}/>
      <path d="M-20 300Q230 366 470 318M760 316Q960 360 1230 298" fill="none" stroke={c.near} strokeWidth="2.5"/>
      {[[70, 322], [170, 338], [280, 342], [390, 332], [830, 330], [930, 340], [1040, 336], [1140, 318]].map(([x, y], i) => <g key={x}>{night && <circle cx={x} cy={y + 14} r="26" fill="#ffcf70" opacity=".22"/>}<path d={`M${x - 11} ${y + 13}c0-16 22-16 22 0s-22 16-22 0Z`} fill={["#d3342e", "#e9a22b", "#d3342e", "#2d7b6d"][i % 4]}/><path d={`M${x} ${y + 24}v9`} stroke={c.wall} strokeWidth="2.5"/></g>)}
      <path d="M-20 414C320 400 700 430 1240 408V540H-20Z" fill={c.ground}/>
    </>;
  }
  if (land === "city") {
    const roll = dice(44);
    const blocks = Array.from({ length: 30 }, (_, i) => ({ x: -20 + i * 42, w: 30 + roll() * 26, h: 60 + roll() * 120 }));
    return <>
      <path d={blocks.map(b => `M${b.x.toFixed(0)} 360v${(-b.h - 26).toFixed(0)}h${b.w.toFixed(0)}v${(b.h + 26).toFixed(0)}Z`).join("")} fill={c.far}/>
      {/* Bitexco and Landmark 81 outlines */}
      <path d="M318 360V170C330 128 350 112 360 104C372 120 384 150 386 190V360Z" fill={c.mid}/><path d="M380 196h26a16 6 0 0 1 0 10h-26Z" fill={c.mid}/>
      <path d="M884 360V206h12v-44h11v-46h10V74h5V34h4v40h5v42h10v46h11v44h12v154Z" fill={c.mid}/>
      <path d={blocks.map((b, i) => `M${(b.x + 18).toFixed(0)} 372v${(-b.h * .55 - 20).toFixed(0)}h${(b.w + (i % 3) * 6).toFixed(0)}v${(b.h * .55 + 20).toFixed(0)}Z`).join("")} fill={c.near}/>
      {(night || light === "dusk") && <g fill="#ffd98a" opacity=".85">{Array.from({ length: 90 }, (_, i) => <rect key={i} x={(roll() * 1190).toFixed(0)} y={(286 + roll() * 76).toFixed(0)} width="4" height="6"/>)}</g>}
      <path d="M-20 366C300 352 760 380 1240 358V540H-20Z" fill={c.ground}/>
    </>;
  }
  const tall = land === "pine";
  return <>
    <path d={ridge(tall ? 21 : 77, 300, tall ? 150 : 96, tall ? 8 : 6)} fill={c.far}/>
    <rect x="-20" y="236" width="1240" height="92" fill={`url(#${mist})`}/>
    <path d={ridge(tall ? 9 : 19, 352, tall ? 96 : 60, 7)} fill={c.mid}/>
    {tall && <path d={pines(3, -10, 1210, 46, x => 352 - 22 * Math.sin(x / 120), [34, 62])} fill={c.mid}/>}
    <rect x="-20" y="318" width="1240" height="72" fill={`url(#${mist})`}/>
    <path d="M-20 410C160 344 330 372 520 398S900 352 1240 372V540H-20Z" fill={c.near}/>
    <path d="M-20 470C240 420 520 446 700 440S1040 412 1240 430V540H-20Z" fill={c.ground}/>
    {tall ? <path d={pines(17, 780, 1200, 15, x => 440 - (x - 780) * .02, [110, 210]) + pines(26, -10, 200, 7, () => 458, [90, 170])} fill={c.near}/>
      : <g stroke={c.near} strokeWidth="5" fill="none"><path d="M900 436V286M868 304h64M876 322h48"/><path d="M1110 430V320M1086 334h48"/><path d="M-20 262Q440 340 868 304M932 304Q1020 340 1086 334M1134 334Q1190 340 1240 330" strokeWidth="2"/></g>}
  </>;
}

/** A roadside view of the destination, lit for the hour it is there. Decorative only. */
export function Scene({ land, light, middle, view = "0 0 1200 520", className = "" }: { land: Land; light: Light; middle?: boolean; view?: string; className?: string }) {
  const id = useId().replace(/:/g, ""), c = tones[light];
  const roll = dice(5);
  return <svg className={`scene ${className}`} viewBox={view} preserveAspectRatio={middle ? "xMidYMid slice" : "xMidYMax slice"} aria-hidden="true" focusable="false">
    <defs><linearGradient id={`${id}s`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={c.top}/><stop offset=".72" stopColor={c.low}/></linearGradient>
      <linearGradient id={`${id}m`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={c.mist} stopOpacity="0"/><stop offset=".55" stopColor={c.mist} stopOpacity=".62"/><stop offset="1" stopColor={c.mist} stopOpacity="0"/></linearGradient>
      <linearGradient id={`${id}h`} x1="0" x2="1" y1="1" y2="0"><stop offset="0" stopColor="#ffe9a8" stopOpacity=".62"/><stop offset="1" stopColor="#ffe9a8" stopOpacity="0"/></linearGradient></defs>
    <rect width="1200" height="540" fill={`url(#${id}s)`}/>
    {light === "night" ? <g fill={c.glow}>{Array.from({ length: 54 }, (_, i) => <circle key={i} cx={(roll() * 1200).toFixed(0)} cy={(roll() * 230).toFixed(0)} r={(.8 + roll() * 1.5).toFixed(1)} opacity={(.4 + roll() * .6).toFixed(2)}/>)}<path d="M770 74a34 34 0 1 0 34 46a28 28 0 0 1-34-46Z"/></g>
      : <circle cx={light === "day" ? 800 : light === "dawn" ? 560 : 640} cy={light === "day" ? 88 : 254} r={light === "day" ? 34 : 46} fill={c.glow} opacity=".95"/>}
    {light === "day" && <g fill="#fff" opacity=".8"><path d="M150 118c4-22 34-26 44-10 14-14 44-6 42 12 18 0 20 18 4 18h-94c-16 0-14-20 4-20Z"/><path d="M930 74c3-16 26-20 34-8 10-10 32-4 31 9 14 0 15 14 3 14h-70c-12 0-11-15 2-15Z" opacity=".8"/></g>}
    <Middle land={land} c={c} light={light} mist={`${id}m`}/>
    <path d="M430 540C560 462 742 446 700 414C672 392 640 390 668 372L686 372C668 390 716 392 760 416C846 462 800 500 838 540Z" fill={light === "night" ? "#20262b" : light === "dusk" ? "#3a3f4b" : "#50575c"}/>
    <path d="M634 540C680 484 776 448 730 415C700 396 660 388 677 372" fill="none" stroke={c.line} strokeWidth="5" strokeDasharray="26 20" opacity=".9"/>
    {light === "night" && <path d="M560 520 706 402 742 414 716 520Z" fill={`url(#${id}h)`}/>}
  </svg>;
}

const caps = { red: "#cf2027", blue: "#0d56a6", brown: "#8a4b22" } as const;
export type Cap = keyof typeof caps;
export const capOf = (id: string): Cap => (["red", "blue", "brown"] as const)[[...id].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7) % 3];
export const shortPlace = (destination: string) => destination.split(/[,(–-]/)[0].trim() || destination.trim();

function lines(name: string): string[] {
  const upper = name.toLocaleUpperCase("vi-VN");
  if (upper.length <= 9) return [upper];
  const words = upper.split(/\s+/); let best = [upper], score = upper.length;
  for (let i = 1; i < words.length; i++) { const pair = [words.slice(0, i).join(" "), words.slice(i).join(" ")], longest = Math.max(...pair.map(x => x.length)); if (longest < score) { best = pair; score = longest; } }
  return best.map(line => line.length > 16 ? `${line.slice(0, 15)}…` : line);
}
/** A kilometre stone: where to, and how far away it still is. */
export function Stone({ name, top, big, small, cap = "red", className = "" }: { name: string; top: string; big: string; small?: string; cap?: Cap; className?: string }) {
  const id = useId().replace(/:/g, ""), rows = lines(shortPlace(name)), longest = Math.max(...rows.map(x => x.length));
  const size = Math.min(rows.length > 1 ? 27 : 38, 152 / (longest * .64)), bigSize = Math.min(rows.length > 1 ? 50 : 58, 150 / (Math.max(1, big.length) * .58));
  const label = [shortPlace(name), top, big, small].filter(Boolean).join(", ");
  return <svg className={`stone ${className}`} viewBox="0 0 216 268" role="img" aria-label={label}>
    <defs><clipPath id={id}><path d="M14 262V104A86 92 0 0 1 186 104V262Z"/></clipPath></defs>
    <ellipse cx="112" cy="260" rx="102" ry="8" fill="#000" opacity=".22"/>
    <path d="M100 12A86 92 0 0 1 202 100V256L186 262V104A86 92 0 0 0 100 12Z" fill="#b9bcb4"/><path d="M100 12A86 92 0 0 1 202 100V104L186 108V104A86 92 0 0 0 100 12Z" fill={caps[cap]} style={{ filter: "brightness(.72)" }}/>
    <g clipPath={`url(#${id})`}><rect width="200" height="270" fill="#f7f6ef"/><rect width="200" height="94" fill={caps[cap]}/><path d="M22 100V262" stroke="#fff" strokeWidth="10" opacity=".6"/><path d="M150 180l9 14-6 10 12 20M40 236l10 8-3 12" fill="none" stroke="#c9c8bc" strokeWidth="1.6"/></g>
    <text x="100" y="74" textAnchor="middle" fill="#fff" fontSize={Math.min(31, 118 / (top.length * .56))} fontWeight="800">{top}</text>
    {rows.map((row, i) => <text key={row} x="100" y={(rows.length > 1 ? 124 : 134) + i * (size * .98)} textAnchor="middle" fill="#1b1e20" fontSize={size} fontWeight="800">{row}</text>)}
    <text x="100" y={rows.length > 1 ? 203 : 196} textAnchor="middle" fill="#1b1e20" fontSize={bigSize} fontWeight="900">{big}</text>
    {small && <text x="100" y={rows.length > 1 ? 231 : 226} textAnchor="middle" fill="#1b1e20" fontSize="23" fontWeight="700">{small}</text>}
    <path d="M4 264c4-12 6-16 8-22 2 8 3 12 6 20 2-8 5-12 8-16 0 8 1 12 3 18ZM168 266c3-10 5-14 9-19 0 7 2 11 4 17 3-8 7-13 12-17-1 8-1 13 1 19Z" fill="#5d8c3f"/>
  </svg>;
}

const marks: Record<Category, React.ReactNode> = {
  food: <path d="M9 6v7a3 3 0 0 0 2 2.8V26h2.4V15.800A3 3 0 0 0 15.4 13V6h-1.700v6h-1V6h-1.500v6h-1V6ZM22.5 6c-3 1-4.3 5-4.3 9.5 0 1.5 1 2 2 2.100V26h2.300Z"/>,
  coffee: <><path d="M7 13h14v6a6 6 0 0 1-6 6h-2a6 6 0 0 1-6-6Z"/><path d="M21 14.500h1.500a3 3 0 0 1 0 6H21" fill="none" stroke="#fff" strokeWidth="2"/><path d="M11 10c-1.5-1.5 1.5-2.5 0-4.500M16 10c-1.5-1.5 1.5-2.5 0-4.5" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round"/></>,
  visit: <path d="M16 5.5 18 8c3 1.7 6 2 9 1.8-1 2.5-3 4-5 4.400V16c2 .8 4 1 6 .8-1 2.4-3 3.6-5 4V25h2v1.800H7V25h2v-4.200c-2-.4-4-1.6-5-4 2 .2 4 0 6-.8v-1.800c-2-.4-4-1.9-5-4.4 3 .2 6-.1 9-1.800ZM13 25h6v-4.500h-6Z" fillRule="evenodd"/>,
  transport: <path d="M8 7.500A2.5 2.5 0 0 1 10.5 5h11A2.5 2.5 0 0 1 24 7.500V22a2 2 0 0 1-1.5 1.900V26h-3v-2h-7v2h-3v-2.100A2 2 0 0 1 8 22Zm2.5 1V15h11V8.500ZM11.5 21a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm9 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" fillRule="evenodd"/>,
  stay: <path d="M5 8h2.500v8H26v-1.500A3.5 3.5 0 0 0 22.5 11H15v3.700H5ZM11 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM5 16h22v8h-2.500v-3h-17v3H5Z"/>,
  shopping: <path d="M8 12h16l1.5 14h-19ZM12 12v-2a4 4 0 0 1 8 0v2" fillRule="evenodd" stroke="#fff" strokeWidth="1.9" fill="none"/>,
  other: <path d="M9.5 5.500h2V7l11.5-.5-3.5 5 3.5 5-11.5-.5v10h-2Z"/>,
};
/** Blue service sign, as used along national roads. */
export function RoadSign({ kind, size = 40 }: { kind: Category; size?: number }) {
  return <svg className="road-sign" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="4.5" fill="var(--sign)"/><rect x="1.7" y="1.7" width="28.6" height="28.6" rx="3" fill="none" stroke="#fff" strokeWidth="1.1"/><g fill="#fff" transform="translate(2.2 2.2) scale(.862)">{marks[kind]}</g></svg>;
}

/** Two wheels, one rider, one backpack. */
export function Bike({ className = "" }: { className?: string }) {
  return <svg className={`bike ${className}`} viewBox="0 0 66 50" aria-hidden="true"><g fill="none" stroke="#20262a" strokeWidth="4"><circle cx="13" cy="40" r="7.5"/><circle cx="52" cy="40" r="7.5"/></g><circle cx="13" cy="40" r="2.5" fill="#d8dcdd"/><circle cx="52" cy="40" r="2.5" fill="#d8dcdd"/>
    <path d="M44 17 52 40" stroke="#c9ced0" strokeWidth="3.5" strokeLinecap="round"/><path d="M8 32c1-6 8-8 16-7h13l5 8c-2 4-6 5-9 5H22c-1-6-8-8-14-6Z" fill="#d3232b"/><path d="M37 34c-1-6 1-14 5-18l4 1c1 8 3 13 2 19-3 3-8 2-11-2Z" fill="#f4f1e6"/>
    <path d="M17 24c3-2 14-2 18 0v3H18Z" fill="#20262a"/><path d="M42 15.5 47 12" stroke="#20262a" strokeWidth="3" strokeLinecap="round"/><circle cx="48" cy="20" r="3" fill="#ffd860"/>
    <path d="M12 9c-3 1-4 11-2 14 2 2 8 2 10 0V9Z" fill="#e2a52b"/><path d="M11.5 15h8" stroke="#a87311" strokeWidth="1.5"/>
    <path d="M19 9c5-3 10 0 11 5l1 8c-1 3-9 3-11 1Z" fill="#17649f"/><path d="M27 12c3 4 8 5 15 4" stroke="#17649f" strokeWidth="4.5" fill="none" strokeLinecap="round"/><path d="M24 24c6-1 10 0 12 3l1 8" stroke="#2f3a46" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
    <circle cx="28" cy="5.5" r="4.5" fill="#e8b48c"/><path d="M22.5 5.500C22-.5 33-1.5 33.5 4.500L33 6H26l-1 3c-1.5-.5-2.4-2-2.5-3.500Z" fill="#fff" stroke="#c4cacc" strokeWidth=".8"/>
  </svg>;
}

/** Fills up as the packing list gets done. */
export function Backpack({ part }: { part: number }) {
  const id = useId().replace(/:/g, ""), level = 148 - 104 * Math.max(0, Math.min(1, part));
  return <svg className="backpack" viewBox="0 0 150 170" aria-hidden="true"><defs><clipPath id={id}><path d="M30 60c0-22 18-32 45-32s45 10 45 32v78c0 10-6 14-16 14H46c-10 0-16-4-16-14Z"/></clipPath></defs>
    <path d="M58 32c-2-22 36-22 34 0" fill="none" stroke="var(--pack-dark)" strokeWidth="7"/><path d="M30 74c-16 4-18 14-18 28v22c0 6 8 8 18 8M120 74c16 4 18 14 18 28v22c0 6-8 8-18 8" fill="var(--pack-dark)"/>
    <g clipPath={`url(#${id})`}><rect width="150" height="170" fill="var(--pack-empty)"/><rect className="pack-level" width="150" height="130" style={{ transform: `translateY(${level}px)` }} fill="var(--pack)"/></g>
    <path d="M30 60c0-22 18-32 45-32s45 10 45 32v78c0 10-6 14-16 14H46c-10 0-16-4-16-14Z" fill="none" stroke="var(--pack-dark)" strokeWidth="4"/>
    <path d="M42 98h66v40H42Z" fill="none" stroke="var(--pack-dark)" strokeWidth="3.5" strokeLinejoin="round"/><path d="M42 110h66M75 110v9M31 66c20 12 68 12 88 0" fill="none" stroke="var(--pack-dark)" strokeWidth="3.5"/></svg>;
}

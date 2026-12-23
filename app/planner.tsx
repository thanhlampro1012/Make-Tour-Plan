"use client";
import { useEffect, useRef, useState } from "react";
import { Dices } from "lucide-react";
import { type AutoPlan, type Pace, type PlanWish, makePlan, planCities } from "../lib/auto-plan";
import { roundMoney, stopsOf } from "../lib/journey";
import { amountOf } from "../lib/quick-add";
import { type Trip, dayList, money, upcomingFriday } from "../lib/travel";
import { Button, capital, dm, weekday } from "./parts";
import { RoadSign } from "./scenery";

/** One sentence to fill in, one plan back. Nothing is saved until the person says so. */
export function Planner({ city: initial, trip, spin = false, onNew, onMerge }: { city?: string; trip?: Trip; spin?: boolean; onNew: (trip: Trip) => void; onMerge?: (trip: Trip) => void }) {
  const [wish, setWish] = useState<PlanWish>(() => ({ city: initial && planCities.includes(initial) ? initial : planCities[0], start: upcomingFriday(), days: trip ? Math.min(10, dayList(trip).length) : 3, people: Math.min(30, trip?.people ?? 2), budget: Math.max(100_000, Math.min(1_000_000_000, trip?.budget ?? 4_000_000)), pace: "normal", easyWalk: false, ...(trip ? { start: trip.startDate } : {}) }));
  const [cash, setCash] = useState(() => new Intl.NumberFormat("vi-VN").format(wish.budget));
  const [plan, setPlan] = useState<AutoPlan | null>(null), [error, setError] = useState(""), [rolling, setRolling] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined), result = useRef<HTMLDivElement>(null);
  const set = <K extends keyof PlanWish>(key: K, value: PlanWish[K]) => { setWish(old => ({ ...old, [key]: value })); setPlan(null); setError(""); };
  const build = (next: PlanWish) => { try { const budget = amountOf(cash) ?? 0; setPlan(makePlan({ ...next, budget })); setCash(new Intl.NumberFormat("vi-VN").format(budget)); setError(""); } catch (reason) { setPlan(null); setError(reason instanceof Error ? reason.message : "Chưa xếp được."); } };
  const roll = () => {
    clearTimeout(timer.current); setPlan(null); setError("");
    const quiet = matchMedia("(prefers-reduced-motion: reduce)").matches, other = planCities.filter(item => item !== wish.city), last = other[Math.floor(Math.random() * other.length)];
    let left = quiet ? 0 : 13; setRolling(!quiet);
    const tick = () => { const name = left > 0 ? planCities[Math.floor(Math.random() * planCities.length)] : last; const next = { ...wish, city: name }; setWish(next); if (left-- > 0) timer.current = setTimeout(tick, 60 + (13 - left) * 14); else { setRolling(false); build(next); } };
    tick();
  };
  // Runs once, when opened from the dice button.
  useEffect(() => { const start = spin ? setTimeout(roll) : undefined; return () => { clearTimeout(start); clearTimeout(timer.current); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (plan) result.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [plan]);
  const canMerge = onMerge && trip && trip.destination.toLocaleLowerCase("vi").includes(wish.city.toLocaleLowerCase("vi"));
  return <div className="planner">
    <form onSubmit={event => { event.preventDefault(); build(wish); }}>
      <p className="wish">Đi <select className={rolling ? "rolling" : ""} aria-label="Nơi đến" value={wish.city} onChange={event => set("city", event.target.value)}>{planCities.map(name => <option key={name}>{name}</option>)}</select>
        {" "}<select aria-label="Số ngày" value={wish.days} onChange={event => set("days", Number(event.target.value))}>{Array.from({ length: 10 }, (_, i) => <option key={i} value={i + 1}>{i + 1} ngày</option>)}</select>, từ <input type="date" aria-label="Ngày đi" value={wish.start} required onChange={event => set("start", event.target.value)}/>.
        {" "}Có <select aria-label="Số người" value={wish.people} onChange={event => set("people", Number(event.target.value))}>{Array.from({ length: 30 }, (_, i) => <option key={i} value={i + 1}>{i + 1} người</option>)}</select>, cả nhóm mang <input className="cash" type="text" autoComplete="off" aria-label="Số tiền cả nhóm" maxLength={20} value={cash} required onChange={event => { setCash(event.target.value); setPlan(null); setError(""); }}/> đồng.
        {" "}Muốn đi <select aria-label="Nhịp đi" value={wish.pace} onChange={event => set("pace", event.target.value as Pace)}><option value="slow">thong thả</option><option value="normal">vừa vừa</option><option value="full">nhiều chỗ</option></select>.</p>
      <label className="check"><input type="checkbox" checked={wish.easyWalk} onChange={event => set("easyWalk", event.target.checked)}/>Tránh chỗ nhiều dốc, nhiều bậc thang</label>
      <div className="row"><Button kind="go" type="submit" disabled={rolling}>Xếp thử</Button><Button onClick={roll} disabled={rolling}><Dices size={19} aria-hidden="true"/>{rolling ? "Đang bốc…" : "Bốc đại một nơi"}</Button></div>
      {error && <p className="clash" role="alert">{error}</p>}
    </form>
    {plan && <div className="plan-out" ref={result} aria-live="polite">
      <h3>{plan.wish.city}, {plan.wish.days} ngày</h3>
      <p>Chừng {roundMoney(plan.perPerson)} mỗi người, cả nhóm {money(plan.perPerson * plan.wish.people)}. {plan.trip.budget > plan.perPerson * plan.wish.people && <>Còn dư {roundMoney(plan.trip.budget - plan.perPerson * plan.wish.people)}.</>}</p>
      <div className="plan-days">{dayList(plan.trip).map((day, index) => <section key={day}><h4>Ngày {index + 1}, {weekday(day)} {dm(day)}</h4><ul>{stopsOf(plan.trip, day).map(stop => <li key={stop.id}><time>{stop.startTime}</time><RoadSign kind={stop.category} size={24}/><span>{stop.title}</span></li>)}</ul></section>)}</div>
      {plan.gaps.length > 0 && <p className="faint">{capital(plan.gaps.join(", "))}. Chỗ mình biết ở {plan.wish.city} chỉ có vậy, bạn tự thêm nhé.</p>}
      <p className="faint">Giá là ước chừng, chưa tính vé xe hay vé máy bay tới nơi. Giờ mở cửa thì xem lại trên Maps.</p>
      <div className="row"><Button kind="go" onClick={() => onNew(plan.trip)}>Lấy chuyến này</Button>{canMerge && <Button onClick={() => onMerge(plan.trip)}>Cho vào chuyến đang mở</Button>}</div>
    </div>}
  </div>;
}

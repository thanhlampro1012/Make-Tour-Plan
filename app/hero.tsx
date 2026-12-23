"use client";
import { useRef, useState } from "react";
import { ArrowDown, ArrowRight, ImageDown, Pencil, Send } from "lucide-react";
import { type Loose, localClock, looseEnds, readMemory, roundMoney, tripPhase, writeMemory } from "../lib/journey";
import { type Trip, summarize } from "../lib/travel";
import { drawKeepsake } from "./keepsake";
import { Button, crowd, saveFile } from "./parts";
import { Scene, Stone, capOf, landOf, lightAt } from "./scenery";
import { stoneFor, tripDates } from "./trips-home";

export function Hero({ trip, now, slim, onLoose, onEdit, onShare }: { trip: Trip; now: Date; slim: boolean; onLoose: (id: Loose["id"]) => void; onEdit: () => void; onShare: () => void }) {
  const phase = tripPhase(trip, now), left = phase.kind === "past" ? [] : looseEnds(trip).filter(item => phase.kind === "ahead" || item.id !== "pack");
  const light = lightAt(localClock(trip.timezone, now).time);
  return <section className={`hero ${slim ? "slim" : ""}`} aria-label={trip.title}>
    <Scene land={landOf(trip.destination)} light={light} middle={slim}/>
    <div className="hero-in"><Stone name={trip.destination} cap={capOf(trip.id)} {...stoneFor(trip, now)}/>
      <div className="gantry"><div className="board"><h1>{trip.title}</h1><p>{tripDates(trip)}, {crowd(trip.people)}</p>
        {!slim && left.length > 0 && <ul>{left.map(item => <li key={item.id}><button type="button" onClick={() => onLoose(item.id)}><span>{item.text}</span>{item.id === "time" ? <ArrowDown size={22} aria-hidden="true"/> : <ArrowRight size={22} aria-hidden="true"/>}</button></li>)}</ul>}
        {!slim && !left.length && phase.kind === "ahead" && <p className="clear">Xong xuôi, chỉ chờ tới ngày.</p>}</div>
        {!slim && <div className="hero-do"><Button onClick={onEdit}><Pencil size={17} aria-hidden="true"/>Sửa chuyến</Button><Button onClick={onShare}><Send size={17} aria-hidden="true"/>Gửi, in, cất</Button></div>}</div>
    </div>
  </section>;
}

/** After the last day the plan turns into something to look back at. */
export function Recap({ trip, now, onTrip, notify }: { trip: Trip; now: Date; onTrip: (next: Trip, label: string) => boolean; notify: (text: string) => void }) {
  const memory = readMemory(trip.notes), [text, setText] = useState(memory), [busy, setBusy] = useState(false), box = useRef<HTMLElement>(null);
  const seen = trip.activities.filter(item => item.status === "done").length, spent = summarize(trip).spent;
  const keep = () => { if (text.trim() !== memory) onTrip({ ...trip, notes: writeMemory(trip.notes, text) }, "Đã ghi lại"); };
  const draw = async () => {
    setBusy(true); keep();
    try {
      const scene = box.current?.querySelector<SVGSVGElement>("svg.scene"), stone = box.current?.querySelector<SVGSVGElement>("svg.stone");
      if (!scene || !stone) throw new Error("Chưa vẽ được ảnh.");
      saveFile(await drawKeepsake({ trip, dates: tripDates(trip), memory: text.trim(), scene, stone }), `${trip.title.replace(/[\\/:*?"<>|]+/g, " ").trim() || "chuyen-di"}.png`, "image/png");
      notify("Đã tải ảnh về máy");
    } catch (error) { notify(error instanceof Error ? error.message : "Chưa vẽ được ảnh."); } finally { setBusy(false); }
  };
  return <section className="recap" ref={box}><div><h2>Về nhà rồi</h2><p>{!trip.activities.length ? "Lịch chuyến này không ghi chỗ nào" : seen > 0 ? `Đã đi ${seen} trong ${trip.activities.length} chỗ` : "Chưa đánh dấu chỗ nào đã đi"}{spent > 0 ? `, hết ${roundMoney(spent)}${trip.people > 1 ? `, mỗi người chừng ${roundMoney(Math.round(spent / trip.people / 1000) * 1000)}` : ""}` : ""}.</p>
      <label htmlFor="memory">Nhớ nhất là gì?</label><textarea id="memory" className="scrawl" rows={2} maxLength={300} value={text} placeholder="Đêm mưa trú trong quán sữa đậu nành" onChange={event => setText(event.target.value)} onBlur={keep}/>
      <div className="row"><Button kind="go" onClick={() => void draw()} disabled={busy}><ImageDown size={18} aria-hidden="true"/>{busy ? "Đang vẽ…" : "Tải tấm ảnh này"}</Button></div></div>
    <figure aria-hidden="true"><div className="photo"><Scene land={landOf(trip.destination)} light="dusk" view="440 0 604 520"/><Stone name={trip.destination} cap={capOf(trip.id)} {...stoneFor(trip, now)}/></div><figcaption><b>{trip.title}</b><span>{tripDates(trip)}</span>{text.trim() && <span className="scrawl">{text}</span>}</figcaption></figure>
  </section>;
}

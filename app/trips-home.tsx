"use client";
import { useState } from "react";
import { Copy, Dices, FolderInput, Trash2 } from "lucide-react";
import { catalogCities } from "../lib/catalog";
import { localClock, readMemory, roundMoney, stopsOf, tripLength, tripPhase } from "../lib/journey";
import { type Trip, dayList, summarize } from "../lib/travel";
import { Button, IconButton, crowd, dm, dmy, weekday } from "./parts";
import { RoadSign, Scene, Stone, capOf, landOf, lightAt } from "./scenery";

export function stoneFor(trip: Trip, now: Date) {
  const phase = tripPhase(trip, now), total = tripLength(trip);
  if (phase.kind === "on") return { top: "ĐANG ĐI", big: `${phase.day}/${phase.total}`, small: "ngày" };
  if (phase.kind === "past") return { top: dm(trip.startDate), big: `${total}`, small: "ngày đã đi" };
  return phase.days === 1 ? { top: dm(trip.startDate), big: "MAI", small: "là đi" } : { top: dm(trip.startDate), big: `${phase.days}`, small: "ngày nữa" };
}
export const tripDates = (trip: Trip) => trip.startDate === trip.endDate ? `${weekday(trip.startDate)} ${dmy(trip.startDate)}` : trip.startDate.slice(0, 7) === trip.endDate.slice(0, 7) ? `${Number(trip.startDate.slice(8))} tới ${dmy(trip.endDate)}` : `${trip.startDate.slice(0, 4) === trip.endDate.slice(0, 4) ? dm(trip.startDate) : dmy(trip.startDate)} tới ${dmy(trip.endDate)}`;
/** Under way first, then the nearest one ahead, then the ones already done, newest first. */
export function roadOrder(trips: Trip[], now: Date): Trip[] {
  const rank = { on: 0, ahead: 1, past: 2 } as const;
  return [...trips].sort((a, b) => { const x = tripPhase(a, now), y = tripPhase(b, now); return rank[x.kind] - rank[y.kind] || (x.kind === "past" ? b.startDate.localeCompare(a.startDate) : a.startDate.localeCompare(b.startDate)); });
}

export default function TripsHome({ trips, now, onOpen, onNew, onRandom, onCopy, onRemove, onImport, onSample }: { trips: Trip[]; now: Date; onOpen: (id: string) => void; onNew: (destination: string) => void; onRandom: () => void; onCopy: (trip: Trip) => void; onRemove: (trip: Trip) => void; onImport: () => void; onSample?: () => void }) {
  const [text, setText] = useState("");
  return <div className="home">
    <form className="where" onSubmit={event => { event.preventDefault(); onNew(text.trim()); setText(""); }}>
      <h1><label htmlFor="where-to">{trips.length ? "Đi đâu nữa?" : "Đi đâu đây?"}</label></h1>
      <div><input id="where-to" list="known-cities" value={text} maxLength={180} autoComplete="off" placeholder="Mộc Châu" onChange={event => setText(event.target.value)}/><datalist id="known-cities">{catalogCities.map(name => <option key={name} value={name}/>)}</datalist><Button kind="go" type="submit">Lên chuyến mới</Button></div>
      <p><button type="button" className="link" onClick={onRandom}><Dices size={18} aria-hidden="true"/>Không biết đi đâu, bốc đại giùm</button></p>
    </form>
    {trips.length > 0 && <ul className="trips">{roadOrder(trips, now).map((trip, index) => {
      const phase = tripPhase(trip, now), memory = readMemory(trip.notes), spent = summarize(trip).spent;
      return <li key={trip.id} className={`${phase.kind} ${index === 0 && phase.kind !== "past" ? "first" : ""}`}>
        <button type="button" className="trip-open" onClick={() => onOpen(trip.id)}><span className="trip-view"><Scene land={landOf(trip.destination)} light={phase.kind === "past" ? "dusk" : lightAt(localClock(trip.timezone, now).time)}/><Stone name={trip.destination} cap={capOf(trip.id)} {...stoneFor(trip, now)}/></span>
          <span className="trip-name">{trip.title}</span></button>
        <div className="trip-foot"><p>{tripDates(trip)}, {crowd(trip.people)}{phase.kind === "past" && spent > 0 ? `, hết ${roundMoney(spent)}` : ""}.{trip.sample && " Chuyến này là ví dụ, sửa hay xoá tuỳ bạn."}</p>
          <IconButton icon={Copy} label={`Chép thành chuyến khác: ${trip.title}`} onClick={() => onCopy(trip)}/><IconButton icon={Trash2} label={`Xoá ${trip.title}`} onClick={() => onRemove(trip)}/></div>
        {memory && <p className="scrawl">{memory}</p>}
      </li>; })}</ul>}
    <p className="home-tools">{onSample && <button type="button" className="link" onClick={onSample}>Mở chuyến ví dụ</button>}<button type="button" className="link" onClick={onImport}><FolderInput size={17} aria-hidden="true"/>Lấy lịch từ tệp đã cất</button></p>
  </div>;
}

/** What a friend sees after opening an invite link. Nothing is stored until they take it. */
export function Invite({ trip, now, taken, onTake, onSkip }: { trip: Trip; now: Date; taken: boolean; onTake: () => void; onSkip: () => void }) {
  return <div className="invite"><div className="invite-view"><Scene land={landOf(trip.destination)} light={lightAt(localClock(trip.timezone, now).time)}/><Stone name={trip.destination} cap={capOf(trip.title)} {...stoneFor(trip, now)}/></div>
    <div className="invite-text"><h1>Có người rủ bạn đi {trip.destination}</h1><p>{trip.title}. {tripDates(trip)}, {crowd(trip.people)}{trip.budget > 0 && <>, tính mang chừng {roundMoney(trip.budget)} cho cả nhóm</>}.</p>
      <div className="row"><Button kind="go" onClick={onTake} disabled={taken}>{taken ? "Đang mở…" : "Lấy lịch này về máy"}</Button><Button onClick={onSkip}>Để sau</Button></div>
      <p className="faint">Lấy về là một bản riêng của bạn. Sửa gì thì người gửi không thấy.</p></div>
    <div className="plan-days">{dayList(trip).map((day, index) => <section key={day}><h2>Ngày {index + 1}, {weekday(day)} {dm(day)}</h2><ul>{stopsOf(trip, day).map(stop => <li key={stop.id}><time>{stop.startTime}</time><RoadSign kind={stop.category} size={24}/><span>{stop.title}</span></li>)}</ul></section>)}</div>
  </div>;
}

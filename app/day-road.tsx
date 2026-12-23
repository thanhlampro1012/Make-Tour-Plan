"use client";
import { type CSSProperties, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, CornerDownLeft, MapPin, Pencil, PencilLine, Plus, Search, X } from "lucide-react";
import { catalogActivity, cityOf, findPlaces, type CatalogPlace } from "../lib/catalog";
import { delayFrom, nextStop, roundMoney, stopsOf, tripPhase } from "../lib/journey";
import { quickActivity, readQuickLine } from "../lib/quick-add";
import { type Activity, type RouteMode, type Trip, bookingBudget, dayList, duration, mapsUrl, money, normalizeSearch, plannedAmount, routeSegments, toggleActivityDone, warnings } from "../lib/travel";
import { travelModes } from "../lib/research";
import { Button, IconButton, capital, dm, span, weekShort, weekday } from "./parts";
import { Bike, RoadSign } from "./scenery";

const bends = [50, 26, 66, 34, 74, 30, 60];
const bendAt = (index: number) => bends[index % bends.length];
const linked = (trip: Trip, stop: Activity) => trip.bookings.find(item => item.id === stop.bookingId);
const hasPlace = (stop: Activity) => Boolean(stop.place || stop.address);

function Bend({ from, to, end }: { from: number; to: number; end?: boolean }) {
  const d = `M${from} 0C${from} 50 ${to} 50 ${to} 100`;
  return <svg className={`bend ${end ? "end" : ""}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{["verge", "tar", "dash"].map(name => <path key={name} className={name} d={d} vectorEffect="non-scaling-stroke"/>)}</svg>;
}

/** What each clash means for this stop, in one short sentence. */
function clashText(trip: Trip, stop: Activity, list: { id: string; message: string }[]): string {
  const hit = list.find(item => item.id.startsWith("overlap-") ? item.id.endsWith(`-${stop.id}`) : item.id.startsWith("travel-") && item.id.endsWith(`-${stop.id}`));
  if (!hit) return "";
  const other = trip.activities.find(item => item.id !== stop.id && hit.id.includes(`-${item.id}-`));
  if (hit.id.startsWith("overlap-")) return `Trùng giờ với “${other?.title ?? "điểm trước"}”.`;
  const gap = hit.message.match(/Chỉ có (\d+) phút/)?.[1] ?? "0";
  return `Từ chỗ trước qua đây mất ${stop.travelMinutes} phút mà chỉ còn ${gap} phút.`;
}

function QuickAdd({ trip, date, onAdd, onForm }: { trip: Trip; date: string; onAdd: (stop: Activity) => boolean; onForm: (draft?: Partial<Activity>) => void }) {
  const [text, setText] = useState(""), [each, setEach] = useState<boolean | null>(null), [pick, setPick] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const line = useMemo(() => readQuickLine(text), [text]);
  const city = useMemo(() => cityOf(trip.destination), [trip.destination]);
  const found = useMemo(() => line && line.title.length > 1 ? findPlaces(line.place || line.title, city) : [], [line, city]);
  const perPerson = line ? each ?? line.perPerson : false;
  const type = (next: string) => { setText(next); setPick(-1); };
  const clear = () => { type(""); setEach(null); input.current?.focus(); };
  const choose = (place: CatalogPlace) => {
    const stop = catalogActivity(place, date, line?.startTime || "09:00");
    const ready: Activity = { ...stop, ...(line?.startTime ? {} : { startTime: "", endTime: "", endNextDay: false }), ...(line?.cost ? { cost: line.cost, perPerson } : {}) };
    if (onAdd(ready)) clear();
  };
  const submit = () => { if (pick >= 0 && found[pick]) return choose(found[pick]); if (line && onAdd(quickActivity({ ...line, perPerson }, date, trip.destination))) clear(); };
  return <div className="quick">
    <label htmlFor="quick-line">Gõ thêm một điểm dừng</label>
    <div className="quick-box">
      <input id="quick-line" ref={input} value={text} maxLength={300} autoComplete="off" enterKeyHint="done" placeholder="7h30 bánh căn Nhà Chung 55k" role="combobox" aria-expanded={found.length > 0} aria-controls="quick-found" aria-activedescendant={pick >= 0 ? `quick-${pick}` : undefined}
        onChange={event => type(event.target.value)} onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Enter") { event.preventDefault(); submit(); }
          if (event.key === "ArrowDown" && found.length) { event.preventDefault(); setPick(value => (value + 1) % found.length); }
          if (event.key === "ArrowUp" && found.length) { event.preventDefault(); setPick(value => value <= 0 ? -1 : value - 1); }
          if (event.key === "Escape") { type(""); setEach(null); }
        }}/>
      {line ? <Button kind="go" onClick={submit}><CornerDownLeft size={18} aria-hidden="true"/>Thêm</Button> : <Button kind="quiet" onClick={() => onForm()}>Điền đủ</Button>}
    </div>
    {line && <div className="quick-read" aria-live="polite"><RoadSign kind={line.category} size={34}/><p><b>{line.title}</b><span>{line.startTime ? `${line.startTime} đến ${line.endTime}` : "chưa có giờ"}{line.cost > 0 && <>, {money(line.cost)} <button type="button" onClick={() => setEach(!perPerson)}>{perPerson ? "mỗi người" : "cả nhóm"}</button></>}</span></p>
      <button type="button" className="link" onClick={() => { onForm({ ...quickActivity({ ...line, perPerson }, date, trip.destination) }); clear(); }}>Điền thêm</button></div>}
    {found.length > 0 && <ul id="quick-found" className="quick-found" role="listbox" aria-label="Chỗ có sẵn thông tin">{found.map((place, index) => <li key={place.id} id={`quick-${index}`} role="option" aria-selected={pick === index}><button type="button" tabIndex={-1} onClick={() => choose(place)}><MapPin size={16} aria-hidden="true"/><span>{place.name}<small>{place.address}</small></span></button></li>)}</ul>}
  </div>;
}

function Stop({ trip, stop, index, next, open, clash, today, onToggle, onDone, onEdit, onDelay }: { trip: Trip; stop: Activity; index: number; next?: Activity; open: boolean; clash: string; today: boolean; onToggle: () => void; onDone: () => void; onEdit: () => void; onDelay: (minutes: number) => void }) {
  const booking = linked(trip, stop), done = stop.status === "done", at = bendAt(index);
  const cost = booking ? "tính theo vé" : stop.cost ? `${money(stop.cost)}${stop.perPerson && trip.people > 1 ? " mỗi người" : ""}` : "";
  const where = stop.place && normalizeSearch(stop.title).includes(normalizeSearch(stop.place)) ? (normalizeSearch(stop.address) === normalizeSearch(trip.destination) ? "" : stop.address) : stop.place || (stop.address === trip.destination ? "" : stop.address);
  const under = [where, cost, stop.priority === "must" ? "phải ghé" : ""].filter(Boolean).join(", ");
  return <li className={`stop ${done ? "done" : ""} ${open ? "open" : ""}`} data-stop={stop.id} style={{ "--at-n": at / 100 } as CSSProperties}>
    <Bend from={at} to={bendAt(index + 1)}/><span className="post" aria-hidden="true">{done && <Check size={15} strokeWidth={3.4}/>}</span>
    <div className="stop-when">{stop.startTime ? <><b>{stop.startTime}</b><small>{span(duration(stop))}{stop.endNextDay ? ", qua đêm" : ""}</small></> : <b className="loose">lúc nào<br/>cũng được</b>}</div>
    <div className="stop-body">
      <div className="stop-head"><RoadSign kind={stop.category}/><button type="button" className="stop-name" aria-expanded={open} onClick={onToggle}><strong>{stop.title}</strong>{under && <span>{under}</span>}</button>
        <button type="button" className="tick" aria-pressed={done} aria-label={`${done ? "Bỏ đánh dấu" : "Đánh dấu đã đi"}: ${stop.title}`} onClick={onDone}><Check size={18} aria-hidden="true"/><span>{done ? "Đã đi" : "Đi rồi"}</span></button></div>
      {clash && <p className="clash">{clash}</p>}
      {stop.notes && !open && <p className="scrawl short">{stop.notes.split("\n")[0]}</p>}
      {open && <div className="stop-more">
        {stop.notes && <p className="scrawl">{stop.notes}</p>}
        {stop.backup && <p><b>Nếu không được:</b> {stop.backup}</p>}
        {booking && <p><b>{booking.title}</b>{booking.reference ? `, mã ${booking.reference}` : ""}. {bookingBudget(booking).remaining > 0 ? `Còn phải trả ${money(bookingBudget(booking).remaining)}.` : "Đã trả đủ."}</p>}
        {stop.actualCost !== null && !booking && <p>Đã tiêu {money(stop.actualCost)}{stop.perPerson ? " mỗi người" : ""}{stop.paidBy ? `, ${stop.paidBy} trả` : ""}.</p>}
        <div className="row">
          {hasPlace(stop) && <a className="btn go" href={mapsUrl(stop.place || stop.title, stop.address)} target="_blank" rel="noreferrer"><MapPin size={18} aria-hidden="true"/>Chỉ đường</a>}
          <Button onClick={onEdit}><Pencil size={17} aria-hidden="true"/>Sửa</Button>
          {stop.url && !/google\.com\/maps/.test(stop.url) && <a className="btn quiet" href={stop.url} target="_blank" rel="noreferrer">Xem trang nguồn</a>}
        </div>
        {stop.startTime && !done && <div className="late"><span>{today ? "Trễ rồi? Lùi từ đây" : "Lùi từ đây tới cuối ngày"}</span>{[15, 30, 60].map(minutes => <button type="button" key={minutes} onClick={() => onDelay(minutes)}>{minutes === 60 ? "1 tiếng" : `${minutes} phút`}</button>)}<button type="button" onClick={() => onDelay(-15)}>sớm 15 phút</button></div>}
      </div>}
      {next && next.travelMinutes > 0 && <p className="leg">Chừng {next.travelMinutes} phút{next.transport && !/tham khảo|tự chọn|khác/i.test(next.transport) ? ` ${next.transport.toLocaleLowerCase("vi")}` : ""} tới chỗ kế</p>}
    </div>
  </li>;
}

/** The bike waits at the first stop not visited yet and rides down the bends when one is ticked. */
function useBike(key: string, target: number, count: number) {
  const road = useRef<HTMLOListElement>(null), bike = useRef<HTMLLIElement>(null), last = useRef<{ key: string; at: number } | null>(null);
  useLayoutEffect(() => {
    const list = road.current, rider = bike.current; if (!list || !rider || !count) return;
    const place = () => {
      const rows = [...list.querySelectorAll<HTMLElement>("[data-stop]")], lane = list.querySelector<SVGElement>(".bend")?.getBoundingClientRect(); if (!rows.length || !lane) return null;
      const spot = (index: number) => { const row = rows[Math.min(index, rows.length - 1)]; return { x: lane.width * bendAt(index) / 100, y: index < rows.length ? row.offsetTop : row.offsetTop + row.offsetHeight - 12 }; };
      return { left: lane.left - list.getBoundingClientRect().left, spot };
    };
    const put = () => { const map = place(); if (!map) return; const { x, y } = map.spot(target); rider.style.transform = `translate(${map.left + x}px, ${y}px)`; };
    const map = place(), from = last.current?.key === key ? last.current.at : target;
    put();
    if (map && from !== target && Math.abs(from - target) < 4 && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const frames: Keyframe[] = [], step = from < target ? 1 : -1;
      for (let i = from; i !== target; i += step) { const a = map.spot(i), b = map.spot(i + step); for (let n = 0; n <= 10; n++) { const t = n / 10, ease = 3 * t * t - 2 * t * t * t; frames.push({ transform: `translate(${map.left + a.x + (b.x - a.x) * ease}px, ${a.y + (b.y - a.y) * (1.5 * t * (1 - t) + t * t * t)}px)` }); } }
      rider.animate(frames, { duration: 900 * Math.abs(target - from), easing: "cubic-bezier(.45,.05,.3,1)" });
    }
    last.current = { key, at: target };
    const watch = new ResizeObserver(put); watch.observe(list); return () => watch.disconnect();
  }, [key, target, count]);
  return { road, bike };
}

export default function DayRoad({ trip, date, now, onDate, onTrip, onForm, onCopyDay, onDayNote }: { trip: Trip; date: string; now: Date; onDate: (date: string) => void; onTrip: (next: Trip, label: string) => boolean; onForm: (data?: Partial<Activity>, date?: string) => void; onCopyDay: (date: string) => void; onDayNote: (date: string) => void }) {
  const days = dayList(trip), at = days.indexOf(date), stops = stopsOf(trip, date), list = warnings(trip, date);
  const [open, setOpen] = useState<string>(""), [find, setFind] = useState<string | null>(null), [mode, setMode] = useState<RouteMode>("two-wheeler");
  const phase = tripPhase(trip, now), upcoming = phase.kind === "on" ? nextStop(trip, now) : null;
  const waiting = stops.findIndex(item => item.status !== "done"), target = waiting < 0 ? stops.length : waiting;
  const { road, bike } = useBike(`${trip.id}-${date}`, target, stops.length);
  const cost = stops.reduce((sum, item) => sum + (linked(trip, item) ? 0 : plannedAmount(item, trip.people)), 0), done = stops.filter(item => item.status === "done").length;
  const segments = routeSegments(stops.filter(hasPlace), mode);
  const outside = date < trip.startDate || date > trip.endDate;
  const patch = (next: Trip, label: string) => { try { onTrip(next, label); } catch { /* the shell reports the reason */ } };
  const delay = (stop: Activity, minutes: number) => { try { onTrip(delayFrom(trip, stop.id, minutes), minutes > 0 ? `Đã lùi ${minutes} phút từ ${stop.startTime}` : "Đã dời sớm 15 phút"); } catch (error) { alert(error instanceof Error ? error.message : "Chưa dời được."); } };
  const results = find ? trip.activities.filter(item => normalizeSearch(`${item.title} ${item.place} ${item.address} ${item.notes}`).includes(normalizeSearch(find))).sort((a, b) => a.date.localeCompare(b.date) || (a.startTime || "99").localeCompare(b.startTime || "99")).slice(0, 30) : [];
  return <div className="itinerary">
    {upcoming && <section className="now" aria-label="Điểm kế tiếp"><RoadSign kind={upcoming.stop.category} size={52}/><div><span>{upcoming.startsIn <= 0 ? "Đang ở" : upcoming.startsIn < 60 ? `${upcoming.startsIn} phút nữa` : upcoming.stop.date === date || upcoming.startsIn < 1000 ? `Lúc ${upcoming.stop.startTime}` : `${capital(weekday(upcoming.stop.date))}, ${upcoming.stop.startTime}`}</span><strong>{upcoming.stop.title}</strong></div>
      <div className="row">{hasPlace(upcoming.stop) && <a className="btn go" href={mapsUrl(upcoming.stop.place || upcoming.stop.title, upcoming.stop.address)} target="_blank" rel="noreferrer"><MapPin size={18} aria-hidden="true"/>Chỉ đường</a>}{upcoming.stop.date !== date ? <Button onClick={() => onDate(upcoming.stop.date)}>Mở ngày đó</Button> : <Button onClick={() => { setOpen(upcoming.stop.id); document.querySelector(`[data-stop="${upcoming.stop.id}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }); }}>Xem</Button>}</div></section>}
    <div className="day-bar"><div className="day-tabs" role="tablist" aria-label="Các ngày">{days.map((day, index) => <button key={day} type="button" role="tab" id={`tab-${day}`} aria-selected={day === date} aria-controls="day-panel" tabIndex={day === date ? 0 : -1} onClick={() => { onDate(day); setFind(null); }}
      onKeyDown={event => { const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0; const goal = days[index + step]; if (step && goal) { event.preventDefault(); onDate(goal); requestAnimationFrame(() => document.getElementById(`tab-${goal}`)?.focus()); } }}><b>{index + 1}</b><span>{weekShort(day)} {dm(day)}</span></button>)}</div>
      <IconButton icon={find === null ? Search : X} label={find === null ? "Tìm trong lịch" : "Đóng tìm kiếm"} onClick={() => setFind(find === null ? "" : null)}/></div>
    {find !== null ? <section className="find"><input autoFocus aria-label="Tìm trong lịch" placeholder="Tên chỗ, ghi chú…" value={find} maxLength={200} onChange={event => setFind(event.target.value)}/>{find && (results.length ? <ul>{results.map(item => <li key={item.id}><button type="button" onClick={() => { onDate(item.date); setOpen(item.id); setFind(null); }}><RoadSign kind={item.category} size={30}/><span><b>{item.title}</b><small>{weekShort(item.date)} {dm(item.date)}{item.startTime ? `, ${item.startTime}` : ""}</small></span></button></li>)}</ul> : <p>Không thấy chỗ nào có chữ này.</p>)}</section>
      : <div className="day" id="day-panel" role="tabpanel" aria-labelledby={`tab-${date}`}>
        <section className="day-main">
          <header className="day-head"><h2>{at === 0 && days.length > 1 ? "Ngày đầu" : at === days.length - 1 && days.length > 1 ? "Ngày cuối" : `Ngày ${at + 1}`}, {weekday(date)}</h2><p>{stops.length ? <>{stops.length} chỗ{cost > 0 && <>, chừng {roundMoney(cost)}</>}{done > 0 && <>. Đã đi {done}</>}.</> : "Chưa có gì."}</p></header>
          {outside && <p className="clash">Ngày này nằm ngoài chuyến đi. Sửa ngày của chuyến hoặc dời các điểm vào trong nhé.</p>}
          <QuickAdd key={date} trip={trip} date={date} onAdd={stop => onTrip({ ...trip, activities: [...trip.activities, stop] }, `Đã thêm ${stop.title}`)} onForm={draft => onForm(draft, date)}/>
          {stops.length > 0 ? <ol className="road" ref={road}>
            <li className="rider" ref={bike} role="presentation" aria-hidden="true"><Bike/></li>
            {stops.map((stop, index) => <Stop key={stop.id} trip={trip} stop={stop} index={index} next={stops[index + 1]} open={open === stop.id} clash={clashText(trip, stop, list)} today={phase.kind === "on" && phase.day === at + 1} onToggle={() => setOpen(open === stop.id ? "" : stop.id)}
              onDone={() => patch({ ...trip, activities: trip.activities.map(item => item.id === stop.id ? toggleActivityDone(item) : item) }, stop.status === "done" ? "Đã bỏ dấu" : `Đã đi ${stop.title}`)} onEdit={() => onForm(stop)} onDelay={minutes => delay(stop, minutes)}/>)}
            <li className="road-end"><Bend from={bendAt(stops.length)} to={50} end/>{days[at + 1] ? <button type="button" onClick={() => { onDate(days[at + 1]); document.querySelector(".day-bar")?.scrollIntoView({ block: "start" }); }}>Qua ngày {at + 2}, {weekday(days[at + 1])}</button> : <span>Hết đường. Về nhà thôi.</span>}</li>
          </ol> : <div className="blank-road"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{["verge", "tar", "dash"].map(name => <path key={name} className={name} d="M50 100C50 50 50 50 50 0" vectorEffect="non-scaling-stroke"/>)}</svg><Bike/><p>Đường còn trống. Gõ điểm đầu tiên ở trên, hoặc sang <a href="#di-dau">Đi đâu</a> chọn vài chỗ.</p></div>}
        </section>
        <aside className="day-side">
          <section className="note-paper"><h3>Dặn nhau</h3>{trip.dayNotes[date] ? <p>{trip.dayNotes[date]}</p> : <p className="faint">Hôm đó cần nhớ gì thì ghi vào đây.</p>}<button type="button" className="link" onClick={() => onDayNote(date)}><PencilLine size={16} aria-hidden="true"/>{trip.dayNotes[date] ? "Sửa" : "Viết"}</button></section>
          {segments.length > 0 && <section className="route"><h3>Mở cả ngày trên Google Maps</h3><label>Đi bằng <select value={mode} onChange={event => setMode(event.target.value as RouteMode)}>{travelModes.map(item => <option key={item.value} value={item.value}>{item.label.toLowerCase()}</option>)}</select></label>
            {segments.map((part, index) => <a key={index} className="btn plain" href={part.url} target="_blank" rel="noreferrer"><MapPin size={18} aria-hidden="true"/>{segments.length > 1 ? `Chặng ${index + 1}, ${part.stops.length} điểm` : `Đường qua ${part.stops.length} điểm`}</a>)}
            {segments.length > 1 && <p className="faint">Maps chỉ nhận vài điểm một lần nên phải chia chặng.</p>}</section>}
          <div className="day-tools"><button type="button" className="link" onClick={() => onForm(undefined, date)}><Plus size={17} aria-hidden="true"/>Thêm bằng mẫu đầy đủ</button>{stops.length > 0 && <button type="button" className="link" onClick={() => onCopyDay(date)}><Copy size={16} aria-hidden="true"/>Chép cả ngày này</button>}</div>
        </aside>
      </div>}
  </div>;
}

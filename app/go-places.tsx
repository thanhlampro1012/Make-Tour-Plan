"use client";
import { useMemo, useState } from "react";
import { Bookmark, BookmarkCheck, Check, ChevronDown, MapPin, Pencil, Plus } from "lucide-react";
import { type CatalogPlace, catalog, catalogActivity, catalogCities, catalogPlace, cityOf, placeCost } from "../lib/catalog";
import { buildDayIdea, dayIdeas } from "../lib/discovery";
import { communityLinks, referenceFromUrl, sourceIdentity, sourcePlatform } from "../lib/research";
import { type Activity, type Place, type SourceReference, type Trip, dayList, mapsUrl, money, normalizeSearch, uid } from "../lib/travel";
import communityData from "../lib/community-data.json";
import { Button, Empty, IconButton, dm, dmy, span, weekShort } from "./parts";
import { Planner } from "./planner";
import { RoadSign } from "./scenery";

export type PlacesView = "saved" | "ideas" | "plan" | "reads";
const views: [PlacesView, string][] = [["saved", "Muốn ghé"], ["ideas", "Gợi ý"], ["plan", "Xếp giúp"], ["reads", "Bài đã đọc"]];
const sameName = (a: { name: string; address: string }, b: { name: string; address: string }) => normalizeSearch(`${a.name} ${a.address}`) === normalizeSearch(`${b.name} ${b.address}`);

function DayPicker({ trip, label, onPick }: { trip: Trip; label: string; onPick: (date: string) => void }) {
  return <label className="day-pick"><Plus size={17} aria-hidden="true"/><span>Cho vào ngày</span><select aria-label={label} value="" onChange={event => { if (event.target.value) onPick(event.target.value); }}><option value="">chọn ngày</option>{dayList(trip).map((day, index) => <option key={day} value={day}>{index + 1}, {weekShort(day)} {dm(day)}</option>)}</select></label>;
}
export function AskAround({ name, city }: { name: string; city: string }) {
  const links = communityLinks(name, city).filter(item => item.platform !== "maps");
  const names: Record<string, string> = { reddit: "Reddit", threads: "Threads", facebook: "Facebook", youtube: "YouTube", web: "Google" };
  return <p className="ask">Xem người ta nói gì: {links.map(item => <a key={item.platform} href={item.url} target="_blank" rel="noreferrer">{names[item.platform]}</a>)}<a href={`https://www.tiktok.com/search?${new URLSearchParams({ q: `${name} ${city} review` })}`} target="_blank" rel="noreferrer">TikTok</a></p>;
}

function Idea({ place, trip, saved, onSave, onDay }: { place: CatalogPlace; trip: Trip; saved: boolean; onSave: () => void; onDay: (date: string) => void }) {
  const [open, setOpen] = useState(false);
  const cost = place.costMin === null || place.costMax === null ? "giá tuỳ" : place.costMax === 0 ? "không tốn tiền" : place.costMin === place.costMax ? `chừng ${money(place.costMax)}` : place.costMin === 0 ? `tới ${money(place.costMax)}` : `${money(place.costMin)} tới ${money(place.costMax)}`;
  return <article className="idea"><RoadSign kind={place.category} size={44}/><div>
    <h3>{place.name}</h3><p className="idea-facts">{[place.area && place.area !== place.city ? place.area : "", cost, span(place.minutes)].filter(Boolean).join(", ")}</p>
    {place.about && <p>{place.about}</p>}{place.steep && <p>Phải leo dốc hoặc bậc thang.</p>}
    {open && <div className="idea-more"><p>{place.address}{place.bestTime ? `. Nên đi: ${place.bestTime.toLocaleLowerCase("vi")}.` : ""}</p>{place.tips && <p>{place.tips}</p>}
      {place.review && <blockquote><p>{place.review.summary}</p><footer>{place.review.caveat} <a href={place.review.url} target="_blank" rel="noreferrer">Đọc bài gốc</a></footer></blockquote>}
      <AskAround name={place.name} city={place.city}/><p className="faint">Giá là ước chừng cho một người. <a href={place.sourceUrl} target="_blank" rel="noreferrer">Trang nguồn</a></p></div>}
    <div className="idea-do"><DayPicker trip={trip} label={`Cho ${place.name} vào ngày`} onPick={onDay}/><a className="link" href={mapsUrl(place.name, place.address)} target="_blank" rel="noreferrer"><MapPin size={16} aria-hidden="true"/>Maps</a><button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Thu lại" : "Xem kỹ"}<ChevronDown size={16} className={open ? "flip" : ""} aria-hidden="true"/></button></div>
  </div><IconButton className={saved ? "on" : ""} icon={saved ? BookmarkCheck : Bookmark} label={saved ? `${place.name} đã để dành` : `Để dành ${place.name}`} aria-pressed={saved} onClick={onSave}/></article>;
}

function Ideas({ trip, onTrip, onStops, notify }: { trip: Trip; onTrip: (next: Trip, label: string) => boolean; onStops: (stops: Activity[], text: string) => void; notify: (text: string) => void }) {
  const [city, setCity] = useState(() => cityOf(trip.destination) || "all"), [kind, setKind] = useState("all"), [cap, setCap] = useState("0"), [roof, setRoof] = useState(false), [query, setQuery] = useState(""), [shown, setShown] = useState(24);
  const [idea, setIdea] = useState<string | null>(null), [day, setDay] = useState(trip.startDate), [time, setTime] = useState("14:00");
  const list = useMemo(() => { const text = normalizeSearch(query); return catalog.filter(place => (city === "all" || place.city === city) && (kind === "all" || (kind === "play" ? ["visit", "other", "shopping"].includes(place.category) : place.category === kind)) && (!roof || place.indoor) && (cap === "0" || placeCost(place) <= Number(cap)) && (!text || normalizeSearch(`${place.name} ${place.city} ${place.area} ${place.address} ${place.about}`).includes(text))); }, [city, kind, cap, roof, query]);
  const reset = () => { setKind("all"); setCap("0"); setRoof(false); setQuery(""); };
  const sets = dayIdeas.filter(item => city === "all" || item.city === city), chosen = sets.find(item => item.id === idea);
  let stops: Activity[] = []; if (chosen) try { stops = buildDayIdea(chosen.ids, day, time); } catch { stops = []; }
  return <>
    <p className="wish">Tìm ở <select aria-label="Thành phố" value={city} onChange={event => { setCity(event.target.value); setShown(24); }}><option value="all">mọi nơi</option>{catalogCities.map(name => <option key={name}>{name}</option>)}</select>, <select aria-label="Loại" value={kind} onChange={event => { setKind(event.target.value); setShown(24); }}><option value="all">gì cũng được</option><option value="food">chỗ ăn</option><option value="coffee">chỗ uống</option><option value="play">chỗ chơi</option></select>, <select aria-label="Mức tiền" value={cap} onChange={event => setCap(event.target.value)}><option value="0">giá nào cũng được</option><option value="50000">dưới 50 nghìn</option><option value="100000">dưới 100 nghìn</option><option value="250000">dưới 250 nghìn</option></select>.</p>
    <div className="filters"><input type="search" aria-label="Tìm theo tên" placeholder="Tên chỗ, tên đường" maxLength={200} value={query} onChange={event => { setQuery(event.target.value); setShown(24); }}/><label className="check"><input type="checkbox" checked={roof} onChange={event => setRoof(event.target.checked)}/>Trời mưa vẫn đi được</label><span role="status">{list.length} chỗ</span></div>
    <div className="ideas">{list.slice(0, shown).map(place => { const saved = trip.places.some(item => sameName(item, place)); return <Idea key={place.id} place={place} trip={trip} saved={saved} onSave={() => { if (saved) { onTrip({ ...trip, places: trip.places.filter(item => !sameName(item, place)) }, `Đã bỏ ${place.name}`); return; } if (onTrip({ ...trip, places: [...trip.places, catalogPlace(place)] }, `Đã để dành ${place.name}`)) notify(`Đã để dành ${place.name}`); }} onDay={date => { const stop = catalogActivity(place, date); onStops([{ ...stop, startTime: "", endTime: "", endNextDay: false }], `Đã cho ${place.name} vào ${dm(date)}. Chưa có giờ.`); }}/>; })}</div>
    {list.length > shown && <Button onClick={() => setShown(shown + 24)}>Xem thêm {Math.min(24, list.length - shown)} chỗ</Button>}
    {!list.length && <Empty title="Không có chỗ nào hợp" action={<Button onClick={reset}>Bỏ bớt điều kiện</Button>}>Danh sách này chỉ có 12 thành phố. Chỗ khác thì tự thêm ở mục Muốn ghé.</Empty>}
    {sets.length > 0 && <section className="sets"><h2>Buổi đi chơi ghép sẵn</h2><div>{sets.map(item => <button type="button" key={item.id} aria-expanded={idea === item.id} onClick={() => { setIdea(idea === item.id ? null : item.id); setTime(item.startTime); }}><b>{item.title}</b><span>{item.city}, {item.ids.length} chỗ. {item.description}</span></button>)}</div>
      {chosen && <div className="set-open"><p className="wish">Đi ngày <select aria-label="Ngày đi" value={day} onChange={event => setDay(event.target.value)}>{dayList(trip).map((value, index) => <option key={value} value={value}>{index + 1}, {weekShort(value)} {dm(value)}</option>)}</select> lúc <input type="time" aria-label="Giờ bắt đầu" value={time} onChange={event => setTime(event.target.value)}/>.</p><ol>{stops.map(stop => <li key={stop.id}><time>{stop.startTime}</time><RoadSign kind={stop.category} size={24}/><span>{stop.title}</span></li>)}</ol><p className="faint">Giữa hai chỗ chừa sẵn 25 phút đi đường.</p><Button kind="go" disabled={!stops.length} onClick={() => { onStops(stops, `Đã thêm ${stops.length} chỗ vào ${dm(day)}`); setIdea(null); }}>Thêm {stops.length} chỗ này</Button></div>}</section>}
  </>;
}

function Saved({ trip, onTrip, onEdit, onStops, onView }: { trip: Trip; onTrip: (next: Trip, label: string) => boolean; onEdit: (place?: Place) => void; onStops: (stops: Activity[], text: string) => void; onView: (view: PlacesView) => void }) {
  const [name, setName] = useState("");
  const planned = (place: Place) => trip.activities.find(item => normalizeSearch(item.place || item.title) === normalizeSearch(place.name));
  const list = [...trip.places].sort((a, b) => Number(a.visited) - Number(b.visited));
  const add = () => { const text = name.trim(); if (!text) return; if (onTrip({ ...trip, places: [...trip.places, { id: uid(), name: text.slice(0, 180), address: trip.destination.slice(0, 600), category: "visit", url: "", notes: "", visited: false }] }, `Đã thêm ${text}`)) setName(""); };
  return <><form className="one-line" onSubmit={event => { event.preventDefault(); add(); }}><label htmlFor="new-place">Nghe ai kể chỗ nào hay thì ghi vào đây</label><div><input id="new-place" value={name} maxLength={180} placeholder="Quán bánh bèo hẻm 20" onChange={event => setName(event.target.value)}/><Button kind="go" type="submit" disabled={!name.trim()}>Ghi lại</Button></div></form>
    {list.length ? <ul className="wants">{list.map(place => { const stop = planned(place); return <li key={place.id} className={place.visited ? "done" : ""}><RoadSign kind={place.category} size={44}/><div><h3>{place.name}</h3>{place.address && place.address !== trip.destination && <p>{place.address}</p>}{place.notes && <p className="scrawl">{place.notes.split("\nNguồn:")[0].split("\nGiá và thời lượng")[0].split("\n\nGợi ý xếp lịch")[0]}</p>}{stop && <p className="faint">Đã có trong lịch ngày {dm(stop.date)}.</p>}
      <div className="idea-do">{!stop && !place.visited && <DayPicker trip={trip} label={`Cho ${place.name} vào ngày`} onPick={date => onStops([{ id: uid(), date, startTime: "", endTime: "", endNextDay: false, title: place.name.slice(0, 180), category: place.category, place: place.name.slice(0, 240), address: place.address, transport: "", travelMinutes: 0, cost: 0, actualCost: null, perPerson: false, status: "planned", notes: place.notes, bookingId: "", url: place.url, priority: "normal", backup: "" }], `Đã cho ${place.name} vào ${dm(date)}. Chưa có giờ.`)}/>}<a className="link" href={mapsUrl(place.name, place.address)} target="_blank" rel="noreferrer"><MapPin size={16} aria-hidden="true"/>Maps</a><button type="button" className="link" aria-pressed={place.visited} onClick={() => onTrip({ ...trip, places: trip.places.map(item => item.id === place.id ? { ...item, visited: !item.visited } : item) }, place.visited ? "Đã bỏ dấu" : `Đã ghé ${place.name}`)}><Check size={16} aria-hidden="true"/>{place.visited ? "Đã ghé" : "Ghé rồi"}</button></div></div><IconButton icon={Pencil} label={`Sửa ${place.name}`} onClick={() => onEdit(place)}/></li>; })}</ul>
      : <Empty title="Chưa để dành chỗ nào" action={<Button onClick={() => onView("ideas")}>Xem gợi ý</Button>}>Ghi tên ở trên, hoặc sang Gợi ý bấm hình dấu trang.</Empty>}</>;
}

function Reads({ trip, onTrip, onEdit }: { trip: Trip; onTrip: (next: Trip, label: string) => boolean; onEdit: (item?: SourceReference) => void }) {
  const list = trip.references ?? [], saved = new Set(list.map(item => sourceIdentity(item.url))), city = cityOf(trip.destination);
  const talk = communityData.filter(item => !saved.has(sourceIdentity(item.url))).sort((a, b) => Number(b.city === city) - Number(a.city === city));
  return <><div className="section-row"><p>Dán link bài viết, video hay chỗ trên Maps để đọc lại sau.</p><Button kind="go" onClick={() => onEdit()}><Plus size={18} aria-hidden="true"/>Lưu một link</Button></div>
    {list.length > 0 && <ul className="reads">{list.map(item => <li key={item.id} className={item.read ? "done" : ""}><div><h3><a href={item.url} target="_blank" rel="noreferrer">{item.title}</a></h3><p className="faint">{sourcePlatform(item.url)}{item.place ? `, ${item.place}` : ""}. Lưu ngày {dmy(item.addedOn)}.</p>{item.notes && <details><summary>Ghi chú</summary><p className="pre">{item.notes}</p></details>}</div><button type="button" className="link" aria-pressed={item.read} onClick={() => onTrip({ ...trip, references: list.map(other => other.id === item.id ? { ...other, read: !other.read } : other) }, item.read ? "Đã đánh dấu chưa đọc" : "Đã đánh dấu đọc rồi")}><Check size={16} aria-hidden="true"/>{item.read ? "Đọc rồi" : "Chưa đọc"}</button><IconButton icon={Pencil} label={`Sửa ${item.title}`} onClick={() => onEdit(item)}/></li>)}</ul>}
    {talk.length > 0 && <section className="talk"><h2>Vài cuộc bàn tán trên Reddit</h2><p className="faint">Ý kiến riêng của từng người, không phải điểm đánh giá.</p>{talk.map(item => <article key={item.id}><h3><a href={item.url} target="_blank" rel="noreferrer">{item.title}</a></h3><p>{item.summary}</p><p className="faint">{item.city}, đăng {dmy(item.publishedAt)}. {item.limitation}</p><button type="button" className="link" onClick={() => onTrip({ ...trip, references: [...list, referenceFromUrl(item.title, item.url, item.place, `Đăng ngày ${dmy(item.publishedAt)}.\n${item.summary}\nLưu ý: ${item.limitation}`)] }, "Đã lưu bài")}><Bookmark size={16} aria-hidden="true"/>Lưu để đọc</button></article>)}</section>}</>;
}

export default function GoPlaces({ trip, view, onView, onTrip, onStops, onEditPlace, onEditRead, onNewTrip, onMerge, notify }: { trip: Trip; view: PlacesView; onView: (view: PlacesView) => void; onTrip: (next: Trip, label: string) => boolean; onStops: (stops: Activity[], text: string) => void; onEditPlace: (place?: Place) => void; onEditRead: (item?: SourceReference) => void; onNewTrip: (trip: Trip) => void; onMerge: (trip: Trip) => void; notify: (text: string) => void }) {
  return <section className="panel"><div className="sub-tabs" role="group" aria-label="Đi đâu">{views.map(([id, label]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => onView(id)}>{label}{id === "saved" && trip.places.length > 0 ? ` (${trip.places.length})` : ""}</button>)}</div>
    {view === "saved" ? <Saved trip={trip} onTrip={onTrip} onEdit={onEditPlace} onStops={onStops} onView={onView}/> : view === "ideas" ? <Ideas trip={trip} onTrip={onTrip} onStops={onStops} notify={notify}/> : view === "plan" ? <><h2>Lười nghĩ thì để máy xếp</h2><p>Điền vào câu dưới, mình ghép từ {catalog.length} chỗ có sẵn, không vượt số tiền bạn ghi.</p><Planner trip={trip} city={cityOf(trip.destination)} onNew={onNewTrip} onMerge={onMerge}/></> : <Reads trip={trip} onTrip={onTrip} onEdit={onEditRead}/>}</section>;
}

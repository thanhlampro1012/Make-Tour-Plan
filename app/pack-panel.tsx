"use client";
import { useState } from "react";
import { CalendarPlus, Check, Copy, ExternalLink, Pencil, Phone, Plus } from "lucide-react";
import { type Booking, type CheckItem, type Trip, bookingBudget, bookingCategory, defaultChecklist, money, normalizeSearch, uid } from "../lib/travel";
import { Button, Empty, IconButton, bookingStates, capital, dm, weekday } from "./parts";
import { Backpack, RoadSign } from "./scenery";

export type PackView = "bag" | "tickets" | "notes";
const views: [PackView, string][] = [["bag", "Đồ mang"], ["tickets", "Vé và phòng"], ["notes", "Sổ tay"]];

function Bag({ trip, onTrip, onEdit }: { trip: Trip; onTrip: (next: Trip, label: string) => boolean; onEdit: (item: CheckItem) => void }) {
  const [text, setText] = useState(""), [hide, setHide] = useState(false);
  const done = trip.checklist.filter(item => item.done).length, left = trip.checklist.length - done, groups = [...new Set(trip.checklist.map(item => item.group))];
  const [group, setGroup] = useState("");
  const add = () => { const name = text.trim(); if (!name) return; if (onTrip({ ...trip, checklist: [...trip.checklist, { id: uid(), text: name.slice(0, 500), group: group || groups[0] || "Đồ dùng", done: false, assignee: "" }] }, `Đã thêm ${name}`)) setText(""); };
  const fill = () => { const have = new Set(trip.checklist.map(item => normalizeSearch(item.text))), fresh = defaultChecklist().filter(item => !have.has(normalizeSearch(item.text))); onTrip({ ...trip, checklist: [...trip.checklist, ...fresh] }, `Đã thêm ${fresh.length} món thường mang`); };
  return <div className="bag"><div className="bag-top"><Backpack part={trip.checklist.length ? done / trip.checklist.length : 0}/><div><h2>{!trip.checklist.length ? "Balo rỗng" : left === 0 ? "Xong, khoá balo lại" : left <= 3 ? `Còn ${left} thứ nữa thôi` : `Còn ${left} thứ`}</h2><p>{trip.checklist.length ? `Đã xong ${done} trên ${trip.checklist.length}.` : "Lấy danh sách có sẵn rồi bớt đi cho nhanh."}</p>{!trip.checklist.length && <Button kind="go" onClick={fill}>Lấy danh sách có sẵn</Button>}</div></div>
    <form className="one-line" onSubmit={event => { event.preventDefault(); add(); }}><label htmlFor="pack-line">Nhớ ra gì thì ghi liền</label><div><input id="pack-line" value={text} maxLength={500} autoComplete="off" placeholder="Kính bơi" onChange={event => setText(event.target.value)}/>{groups.length > 0 && <select aria-label="Ghi vào nhóm" value={group || groups[0]} onChange={event => setGroup(event.target.value)}>{groups.map(name => <option key={name}>{name}</option>)}</select>}<Button kind="go" type="submit" disabled={!text.trim()}>Thêm</Button></div></form>
    {done > 0 && left > 0 && <label className="check"><input type="checkbox" checked={hide} onChange={event => setHide(event.target.checked)}/>Giấu mấy thứ đã xong</label>}
    <div className="bag-lists">{groups.map(name => { const items = trip.checklist.filter(item => item.group === name && (!hide || !item.done)); return items.length > 0 && <section key={name}><h3>{name}</h3><ul>{items.map(item => <li key={item.id} className={item.done ? "done" : ""}><label><input type="checkbox" checked={item.done} onChange={() => onTrip({ ...trip, checklist: trip.checklist.map(other => other.id === item.id ? { ...other, done: !other.done } : other) }, item.done ? "Đã lấy ra" : `Đã bỏ vào: ${item.text}`)}/><span>{item.text}{item.assignee && <small>{item.assignee} lo</small>}</span></label><IconButton icon={Pencil} size={16} label={`Sửa ${item.text}`} onClick={() => onEdit(item)}/></li>)}</ul></section>; })}</div>
  </div>;
}

function Tickets({ trip, onEdit, onSchedule, notify }: { trip: Trip; onEdit: (item?: Booking) => void; onSchedule: (item: Booking) => void; notify: (text: string) => void }) {
  const list = [...trip.bookings].sort((a, b) => Number(a.status === "cancelled") - Number(b.status === "cancelled") || `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)), owed = list.reduce((sum, item) => sum + bookingBudget(item).remaining, 0);
  return <div className="tickets"><div className="section-row"><p>{list.length ? owed > 0 ? <>Còn phải trả <b>{money(owed)}</b>.</> : "Trả đủ hết rồi." : ""}</p><Button kind="go" onClick={() => onEdit()}><Plus size={18} aria-hidden="true"/>Thêm vé, phòng</Button></div>
    {list.map(item => { const cost = bookingBudget(item), inPlan = trip.activities.some(stop => stop.bookingId === item.id); return <article key={item.id} className={`ticket ${item.status}`}><div className="ticket-main"><div className="ticket-top"><RoadSign kind={bookingCategory(item.type)} size={36}/><h3>{item.title}</h3><IconButton icon={Pencil} label={`Sửa ${item.title}`} onClick={() => onEdit(item)}/></div>
      <dl><div><dt>Ngày</dt><dd>{capital(weekday(item.date))} {dm(item.date)}</dd></div>{item.time && <div><dt>Giờ</dt><dd>{item.time}</dd></div>}{item.provider && <div><dt>Bên bán</dt><dd>{item.provider}</dd></div>}</dl>
      {item.notes && <p className="scrawl">{item.notes}</p>}
      <div className="idea-do">{item.phone && <a className="link" href={`tel:${item.phone.replace(/[^\d+]/g, "")}`}><Phone size={16} aria-hidden="true"/>{item.phone}</a>}{item.url && <a className="link" href={item.url} target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden="true"/>Mở trang đặt</a>}{!inPlan && item.status !== "cancelled" && <button type="button" className="link" onClick={() => onSchedule(item)}><CalendarPlus size={16} aria-hidden="true"/>Cho vào lịch</button>}</div></div>
      <div className="ticket-stub"><span className="ticket-state">{bookingStates[item.status]}</span>{item.reference ? <button type="button" className="code" aria-label={`Chép mã ${item.reference}`} onClick={() => void navigator.clipboard.writeText(item.reference).then(() => notify("Đã chép mã"), () => notify("Trình duyệt không cho chép, bạn chép tay giúp nhé."))}>{item.reference}<Copy size={15} aria-hidden="true"/></button> : <span className="code none">chưa có mã</span>}<b>{money(item.total)}</b><small>{item.status === "cancelled" ? (cost.spent > 0 ? `chưa được hoàn ${money(cost.spent)}` : "đã hoàn đủ") : cost.remaining > 0 ? `còn trả ${money(cost.remaining)}` : "đã trả đủ"}</small></div></article>; })}
    {!list.length && <Empty title="Chưa có vé nào">Đặt xe, đặt phòng xong thì chép mã vào đây, lúc cần khỏi lục tin nhắn.</Empty>}
  </div>;
}

export default function PackPanel({ trip, view, onView, onTrip, onEditCheck, onEditBooking, onSchedule, onNotes, notify }: { trip: Trip; view: PackView; onView: (view: PackView) => void; onTrip: (next: Trip, label: string) => boolean; onEditCheck: (item: CheckItem) => void; onEditBooking: (item?: Booking) => void; onSchedule: (item: Booking) => void; onNotes: () => void; notify: (text: string) => void }) {
  return <section className="panel"><div className="sub-tabs" role="group" aria-label="Chuẩn bị">{views.map(([id, label]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => onView(id)}>{label}</button>)}</div>
    {view === "bag" ? <Bag trip={trip} onTrip={onTrip} onEdit={onEditCheck}/> : view === "tickets" ? <Tickets trip={trip} onEdit={onEditBooking} onSchedule={onSchedule} notify={notify}/>
      : <div className="notebook"><div className="page"><p>{trip.notes || "Trang này để trống cho bạn.\nWifi homestay, số bác tài, món phải mang về cho mẹ…"}</p></div><Button kind="go" onClick={onNotes}>{trip.notes ? <><Pencil size={17} aria-hidden="true"/>Viết tiếp</> : <><Check size={17} aria-hidden="true"/>Viết vào sổ</>}</Button></div>}
  </section>;
}

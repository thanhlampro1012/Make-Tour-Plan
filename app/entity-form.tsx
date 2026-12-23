"use client";
import { type FormEvent, type ReactNode, useRef, useState } from "react";
import { Check, Copy, MapPin, Trash2 } from "lucide-react";
import { referenceFromUrl } from "../lib/research";
import { amountOf } from "../lib/quick-add";
import { type Activity, type Trip, activitySchema, addDays, bookingBudget, createTrip, getTravelers, mapsUrl, money, uid, upcomingFriday } from "../lib/travel";
import { Button, IconButton, Sheet, bookingStates, dm, kindKeys, kindNames, weekday } from "./parts";

export type FormKind = "trip" | "activity" | "expense" | "booking" | "place" | "check" | "day" | "reference" | "notes";
/** One record while it is being typed: every field is loose until the schema checks it on save. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Draft = Record<string, any>;
export type FormState = { kind: FormKind; data?: Draft; date?: string; tripId?: string };
type Choice = { value: string; label: string };
interface Options { required?: boolean; wide?: boolean; help?: ReactNode; min?: number; max?: number; maxLength?: number; placeholder?: string; disabled?: boolean; choices?: Choice[]; rows?: number }

const zones: Record<string, string> = { "Asia/Ho_Chi_Minh": "Việt Nam", "Asia/Bangkok": "Thái Lan", "Asia/Singapore": "Singapore, Malaysia", "Asia/Tokyo": "Nhật Bản", "Asia/Seoul": "Hàn Quốc", "Europe/Paris": "Pháp, Đức, Ý", "Europe/London": "Anh", "America/New_York": "Mỹ, bờ Đông", "America/Los_Angeles": "Mỹ, bờ Tây", "Australia/Sydney": "Úc, Sydney" };
const rides = ["Đi bộ", "Xe máy", "Ô tô / taxi", "Xe buýt", "Xe khách", "Máy bay", "Tàu hỏa", "Tàu / phà", "Khác"];
const services: Choice[] = [{ value: "stay", label: "Chỗ ngủ" }, { value: "transport", label: "Vé xe, vé máy bay" }, { value: "food", label: "Bàn ăn" }, { value: "visit", label: "Vé vào cửa" }, { value: "other", label: "Thứ khác" }];

const showAmount = (value: unknown) => { try { const amount = amountOf(value); return amount === null ? "" : money(amount); } catch { return ""; } };
const moneyKeys = ["budget", "cost", "actualCost", "total", "paid", "refunded"];

export default function EntityForm({ form, trip, date, onClose, onSave, onDelete, onDuplicate }: { form: FormState; trip?: Trip; date: string; onClose: () => void; onSave: (data: Draft) => void; onDelete: (id: string) => void; onDuplicate: (stop: Activity) => void }) {
  const edit = Boolean(form.data?.id), kind = form.kind;
  const [data, setData] = useState<Draft>(() => {
    const day = form.date || date || upcomingFriday(), start = upcomingFriday();
    const blank: Record<FormKind, Draft> = {
      trip: { ...createTrip({ startDate: start }), title: "", destination: "", people: 2, budget: 4_000_000 },
      activity: { id: uid(), date: day, startTime: "09:00", endTime: "10:00", endNextDay: false, title: "", category: "visit", place: "", address: "", transport: "Xe máy", travelMinutes: 0, cost: 0, actualCost: null, perPerson: false, status: "planned", notes: "", bookingId: "", url: "", priority: "normal", backup: "" },
      expense: { id: uid(), title: "", category: "other", cost: 0, actualCost: null, perPerson: false, paidBy: "", notes: "" },
      booking: { id: uid(), title: "", type: "stay", date: day, time: "", reference: "", provider: "", url: "", phone: "", total: 0, paid: 0, status: "pending", notes: "" },
      place: { id: uid(), name: "", address: "", category: "visit", url: "", notes: "", visited: false },
      check: { id: uid(), text: "", group: "Đồ dùng", done: false, assignee: "" },
      day: { notes: "" }, notes: { notes: "" }, reference: referenceFromUrl("", ""),
    };
    const merged = { ...blank[kind], ...structuredClone(form.data || {}) };
    if (kind === "trip") { merged.travelersText = (merged.travelers || []).join("\n"); merged.shiftAll = false; }
    for (const key of moneyKeys) if (typeof merged[key] === "number") merged[key] = merged[key] === 0 && !(key === "actualCost" && edit) ? "" : new Intl.NumberFormat("vi-VN").format(merged[key]);
    return merged;
  });
  const initial = useRef(JSON.stringify(data)), body = useRef<HTMLFormElement>(null);
  const [error, setError] = useState(""), [more, setMore] = useState(false);
  const set = (key: string, value: unknown) => { setData(old => ({ ...old, [key]: value })); setError(""); };
  const close = () => { if (JSON.stringify(data) !== initial.current && !confirm("Bạn chưa lưu. Đóng luôn à?")) return; onClose(); };
  const linked = trip?.bookings.find(item => item.id === data.bookingId);

  const field = (key: string, label: string, type = "text", options: Options = {}) => <div key={key} className={`field ${options.wide ? "wide" : ""}`}><label htmlFor={`field-${key}`}>{label}</label>
    {options.choices ? <select id={`field-${key}`} value={data[key] ?? ""} disabled={options.disabled} onChange={event => set(key, event.target.value)}>{options.choices.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
      : type === "textarea" ? <textarea id={`field-${key}`} value={data[key] ?? ""} rows={options.rows || 3} maxLength={options.maxLength || 5000} placeholder={options.placeholder} onChange={event => set(key, event.target.value)}/>
      : <input id={`field-${key}`} type={type} value={data[key] ?? ""} required={options.required} min={options.min} max={options.max} step={type === "number" ? 1 : undefined} inputMode={type === "number" ? "numeric" : undefined} maxLength={options.maxLength || 180} placeholder={options.placeholder} disabled={options.disabled} autoComplete="off" onChange={event => set(key, event.target.value)}/>}
    {options.help && <small>{options.help}</small>}</div>;
  const choose = (key: string, label: string, choices: Choice[], wide = false) => field(key, label, "text", { choices, wide });
  const cash = (key: string, label: string, help?: string, disabled = false) => field(key, label, "text", { disabled, maxLength: 24, placeholder: "55k", help: showAmount(data[key]) && !/^\d{1,3}(\.\d{3})*$/.test(String(data[key])) ? showAmount(data[key]) : help });
  const tick = (key: string, label: string) => <label className="check" key={key}><input type="checkbox" checked={Boolean(data[key])} onChange={event => set(key, event.target.checked)}/>{label}</label>;
  const kinds = kindKeys.map(key => ({ value: key, label: kindNames[key] }));
  const names = trip ? getTravelers(trip) : [], payers = [{ value: "", label: "Chưa ghi" }, ...names.map(name => ({ value: name, label: name })), ...(data.paidBy && !names.includes(data.paidBy) ? [{ value: data.paidBy, label: `${data.paidBy} (không còn trong nhóm)` }] : [])];
  const spent = data.actualCost !== null && data.actualCost !== "", each = data.perPerson && (trip?.people ?? 1) > 1 ? " mỗi người" : " cả nhóm";
  const mapLink = (name: string, address: string) => (name || address) && <a className="link" href={mapsUrl(name || data.title, address)} target="_blank" rel="noreferrer"><MapPin size={17} aria-hidden="true"/>Xem trên Maps có đúng chỗ không</a>;
  const extra = (children: ReactNode) => <details className="more" open={more} onToggle={event => setMore((event.target as HTMLDetailsElement).open)}><summary>Thêm chi tiết</summary><div className="fields">{children}</div></details>;

  function ready() {
    const next = { ...data };
    for (const key of moneyKeys) if (key in next) { const amount = amountOf(next[key]); next[key] = key === "actualCost" ? amount : amount ?? 0; }
    if (kind === "trip") {
      next.people = Number(next.people);
      if (!edit && !next.title.trim()) next.title = `${next.destination.trim()} ${Math.round((Date.parse(next.endDate) - Date.parse(next.startDate)) / 86_400_000) + 1} ngày`.slice(0, 180);
    }
    if (kind === "activity" || kind === "expense") { if (next.actualCost !== null && next.perPerson) next.actualPeople = Number(next.actualPeople || trip?.people || 1); else delete next.actualPeople; }
    if (kind === "activity") {
      next.travelMinutes = Number(next.travelMinutes || 0);
      if (next.status === "done" && form.data?.status !== "done") next.previousStatus = form.data?.status === "booked" ? "booked" : "planned";
      if (next.status !== "done") delete next.previousStatus;
      if (next.startTime && !next.endTime) { const [h, m] = next.startTime.split(":").map(Number), end = h * 60 + m + 60; next.endTime = `${String(Math.floor(end / 60) % 24).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`; next.endNextDay = end >= 1440; }
      if (!next.startTime) { next.endTime = ""; next.endNextDay = false; }
    }
    return next;
  }
  const run = (work: () => void) => { setError(""); try { work(); } catch (reason) { setError(reason instanceof Error ? reason.message : "Có ô chưa đúng, bạn xem lại giúp."); requestAnimationFrame(() => body.current?.querySelector(".form-error")?.scrollIntoView({ block: "nearest" })); } };
  const submit = (event: FormEvent) => { event.preventDefault(); run(() => onSave(ready())); };
  const moveEnd = (value: string) => { if (!value) return set("startDate", value); const length = Math.round((Date.parse(data.endDate) - Date.parse(data.startDate)) / 86_400_000); setData(old => ({ ...old, startDate: value, endDate: Number.isFinite(length) && length >= 0 ? addDays(value, length) : value })); setError(""); };

  const titles: Record<FormKind, string> = { trip: edit ? "Sửa chuyến đi" : "Chuyến mới", activity: edit ? "Sửa điểm này" : "Thêm điểm dừng", expense: edit ? "Sửa khoản chi" : "Ghi khoản chi", booking: edit ? "Sửa vé, phòng" : "Thêm vé, phòng", place: edit ? "Sửa chỗ này" : "Thêm chỗ muốn ghé", check: "Sửa món này", day: `Dặn nhau, ${weekday(form.date || date || upcomingFriday())} ${dm(form.date || date || upcomingFriday())}`, notes: "Sổ tay", reference: edit ? "Sửa bài đã lưu" : "Lưu một link" };
  return <Sheet title={titles[kind]} onClose={close} wide={["activity", "booking"].includes(kind)}>
    <form ref={body} className="form" onSubmit={submit} onInvalidCapture={() => setMore(true)}>
      {kind === "trip" && <><div className="fields">
        {field("destination", "Đi đâu", "text", { required: true, wide: true, placeholder: "Đà Lạt" })}
        <div className="field"><label htmlFor="field-startDate">Từ ngày</label><input id="field-startDate" type="date" required value={data.startDate} onChange={event => edit ? set("startDate", event.target.value) : moveEnd(event.target.value)}/></div>{field("endDate", "Tới ngày", "date", { required: true })}
        {field("people", "Mấy người", "number", { required: true, min: 1, max: 100 })}{cash("budget", "Cả nhóm mang theo", "Ghi 4tr hay 4.000.000 đều được.")}
        {edit && field("title", "Tên chuyến", "text", { required: true, wide: true })}
        {edit && field("travelersText", "Tên từng người", "textarea", { wide: true, maxLength: 12200, rows: Math.min(6, Math.max(2, Number(data.people) || 2)), placeholder: "Lan\nMinh", help: "Mỗi người một dòng. Có tên thì mới chia tiền được." })}
      </div>
      {edit && data.startDate !== form.data?.startDate && <><p>Đổi ngày đi rồi, dời luôn các điểm trong lịch chứ?</p>{tick("shiftAll", "Dời hết lịch, vé và lời dặn theo ngày mới")}</>}
      {extra(<>{!edit && field("title", "Tên chuyến", "text", { wide: true, placeholder: "Để trống mình tự đặt" })}{!edit && field("travelersText", "Tên từng người", "textarea", { wide: true, maxLength: 12200, placeholder: "Lan\nMinh", help: "Mỗi người một dòng. Có tên thì mới chia tiền được." })}{choose("timezone", "Giờ ở nơi đến", [...new Set([data.timezone, ...Object.keys(zones)])].map(value => ({ value, label: zones[value] ?? value })), true)}{field("notes", "Sổ tay", "textarea", { wide: true, maxLength: 10000 })}</>)}</>}

      {kind === "activity" && <><div className="fields">
        {field("title", "Làm gì, ở đâu", "text", { required: true, wide: true, placeholder: "Ăn bánh căn" })}
        {choose("category", "Loại", kinds)}{field("date", "Ngày", "date", { required: true })}
        {field("startTime", "Từ", "time")}{field("endTime", "Tới", "time")}
        <div className="wide row">{data.startTime && tick("endNextDay", "Qua tới hôm sau")}{data.startTime && <button type="button" className="link" onClick={() => setData(old => ({ ...old, startTime: "", endTime: "", endNextDay: false }))}>Bỏ giờ, lúc nào đi cũng được</button>}</div>
        {field("place", "Tên quán, tên chỗ", "text", { maxLength: 240 })}{field("address", "Địa chỉ", "text", { maxLength: 600, help: mapLink(data.place, data.address) })}
        {linked ? <p className="wide">Tiền tính theo “{linked.title}”: đã trả {money(bookingBudget(linked).spent)}, còn {money(bookingBudget(linked).remaining)}.</p> : <>{cash("cost", `Chừng bao nhiêu,${each}`)}{cash("actualCost", `Đã tiêu,${each}`, "Chưa tiêu thì để trống. Miễn phí thì ghi 0.")}
          {(trip?.people ?? 1) > 1 && tick("perPerson", "Tính theo đầu người")}{spent && choose("paidBy", "Ai trả", payers)}</>}
        {field("notes", "Ghi chú", "textarea", { wide: true, placeholder: "Gọi món gì, mang theo gì, hỏi ai…" })}
      </div>{extra(<>
        {choose("status", "Tình trạng", [{ value: "planned", label: "Mới tính" }, { value: "booked", label: "Đã đặt" }, { value: "done", label: "Đã đi" }])}{choose("priority", "Có bắt buộc không", [{ value: "normal", label: "Được thì đi" }, { value: "must", label: "Phải ghé cho bằng được" }])}
        {choose("transport", "Tới đây bằng", [...new Set([data.transport, ...rides])].map(value => ({ value, label: value || "Chưa chọn" })))}{field("travelMinutes", "Đi mất mấy phút", "number", { min: 0, max: 1440, help: "Tính từ chỗ trước." })}
        {!linked && data.perPerson && spent && field("actualPeople", "Mấy người đã trả", "number", { min: 1, max: 100, help: `Để trống là ${trip?.people || 1} người.` })}
        {(trip?.bookings.length ?? 0) > 0 && choose("bookingId", "Thuộc vé, phòng nào", [{ value: "", label: "Không thuộc vé nào" }, ...trip!.bookings.map(item => ({ value: item.id, label: `${item.title}${item.status === "cancelled" ? " (đã huỷ)" : ""}` }))], true)}
        {field("backup", "Nếu không được thì sao", "textarea", { wide: true, maxLength: 2000, rows: 2, placeholder: "Mưa thì qua quán bên cạnh" })}{field("url", "Link", "url", { wide: true, maxLength: 2048, placeholder: "https://" })}</>)}</>}

      {kind === "expense" && <><div className="fields">
        {field("title", "Khoản gì", "text", { required: true, wide: true, placeholder: "Thuê xe máy" })}{choose("category", "Loại", kinds)}{choose("paidBy", "Ai trả", payers)}
        {cash("cost", `Chừng bao nhiêu,${each}`)}{cash("actualCost", `Đã tiêu,${each}`, "Chưa tiêu thì để trống.")}
        {(trip?.people ?? 1) > 1 && tick("perPerson", "Tính theo đầu người")}{data.perPerson && spent && field("actualPeople", "Mấy người đã trả", "number", { min: 1, max: 100, help: `Để trống là ${trip?.people || 1} người.` })}
        {field("notes", "Ghi chú", "textarea", { wide: true, rows: 2 })}</div></>}

      {kind === "booking" && <><div className="fields">
        {field("title", "Vé gì, phòng nào", "text", { required: true, wide: true, placeholder: "Homestay Trại Mát, 2 đêm" })}
        {choose("type", "Loại", [...services, ...(services.some(item => item.value === data.type) ? [] : [{ value: data.type, label: data.type }])])}{choose("status", "Chốt chưa", Object.entries(bookingStates).map(([value, label]) => ({ value, label })))}
        {field("date", "Ngày", "date", { required: true })}{field("time", "Giờ", "time")}
        {field("reference", "Mã đặt", "text", { maxLength: 160 })}{field("phone", "Số gọi", "tel", { maxLength: 80 })}
        {cash("total", "Tổng tiền cả nhóm")}{cash("paid", "Đã trả, đã cọc")}
        {data.status === "cancelled" && cash("refunded", "Đã được hoàn lại", "Phần chưa hoàn vẫn tính là đã tiêu.")}{choose("paidBy", "Ai trả", payers)}
        {field("notes", "Ghi chú", "textarea", { wide: true, placeholder: "Nhận phòng từ 14h, huỷ trước 3 ngày…" })}
      </div>{extra(<>{field("provider", "Bên bán", "text", { maxLength: 240 })}{data.status !== "cancelled" && cash("refunded", "Đã được hoàn lại")}{field("url", "Link", "url", { wide: true, maxLength: 2048, placeholder: "https://" })}</>)}<p className="faint">Chỗ này chỉ để ghi lại, không đặt giùm bạn.</p></>}

      {kind === "place" && <div className="fields">{field("name", "Tên chỗ", "text", { required: true, wide: true })}{choose("category", "Loại", kinds)}{field("address", "Địa chỉ", "text", { maxLength: 600, help: mapLink(data.name, data.address) })}{field("notes", "Vì sao muốn ghé", "textarea", { wide: true })}{field("url", "Link", "url", { wide: true, maxLength: 2048, placeholder: "https://" })}{tick("visited", "Ghé rồi")}</div>}
      {kind === "reference" && <div className="fields">{field("url", "Link", "url", { required: true, wide: true, maxLength: 2048, placeholder: "https://" })}{field("title", "Tên cho dễ nhớ", "text", { required: true, wide: true })}{field("place", "Nói về chỗ nào", "text", { wide: true, maxLength: 240 })}{field("notes", "Ghi lại", "textarea", { wide: true })}{tick("read", "Đọc rồi")}</div>}
      {kind === "check" && <div className="fields">{field("text", "Món gì, việc gì", "text", { required: true, wide: true, maxLength: 500 })}{choose("group", "Nhóm", [...new Set([data.group, ...(trip?.checklist.map(item => item.group) ?? []), "Giấy tờ", "Quần áo", "Đồ điện", "Đồ dùng", "Trước khi khoá cửa"])].map(value => ({ value, label: value })))}{field("assignee", "Ai lo", "text", { maxLength: 120 })}</div>}
      {kind === "notes" && <div className="fields">{field("notes", "Ghi gì cũng được", "textarea", { wide: true, maxLength: 10000, rows: 12 })}</div>}
      {kind === "day" && <div className="fields">{field("notes", "Hôm đó cần nhớ gì", "textarea", { wide: true, rows: 5, placeholder: "Dậy 4h30. Mang áo ấm." })}</div>}

      {error && <p className="form-error" role="alert">{error}</p>}
      <footer className="form-foot">{edit && kind !== "trip" && <IconButton icon={Trash2} label="Xoá" onClick={() => onDelete(data.id)}/>}{edit && kind === "activity" && <IconButton icon={Copy} label="Chép thêm một điểm giống vậy" onClick={() => run(() => onDuplicate(activitySchema.parse(ready())))}/>}<span/><Button onClick={close}>Thôi</Button><Button kind="go" type="submit"><Check size={18} aria-hidden="true"/>{kind === "trip" && !edit ? "Lên chuyến" : "Lưu"}</Button></footer>
    </form>
  </Sheet>;
}

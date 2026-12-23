"use client";
import { useEffect, useState } from "react";
import { CalendarPlus, Copy, Download, FileText, FolderInput, Link2, Printer, Share2, Trash2, WifiOff } from "lucide-react";
import { packTrip } from "../lib/share-link";
import { exportOfflineHTML, exportTripText } from "../lib/trip-exports";
import { type Trip, addDays, exportICS } from "../lib/travel";
import { Button, Sheet, dmy, saveFile, weekday } from "./parts";
import type { Theme } from "./theme";

const fileName = (trip: Trip) => trip.title.replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 80) || "chuyen-di";

export function ShareSheet({ trip, onClose, notify }: { trip: Trip; onClose: () => void; notify: (text: string) => void }) {
  const [link, setLink] = useState(""), [text, setText] = useState<string | null>(null);
  useEffect(() => { let live = true; packTrip(trip).then(code => { if (live) setLink(`${location.origin}${location.pathname}#di=${code}`); }, () => { if (live) setLink("!"); }); return () => { live = false; }; }, [trip]);
  const copy = (value: string, done: string) => void navigator.clipboard.writeText(value).then(() => notify(done), () => notify("Trình duyệt không cho chép. Bạn bấm giữ để chép tay nhé."));
  const native = typeof navigator !== "undefined" && Boolean(navigator.share);
  const send = () => void navigator.share({ title: trip.title, text: `Đi ${trip.destination} không? ${dmy(trip.startDate)} tới ${dmy(trip.endDate)}.`, url: link }).catch(error => { if ((error as Error).name !== "AbortError") notify("Chưa gửi được. Bạn chép link nhé."); });
  return <Sheet title="Gửi, in, cất" onClose={onClose}>
    <section className="send"><h3>Rủ bạn bằng link</h3><p>Ai mở link cũng thấy lịch đi, giá dự tính và chỗ ghé. Ghi chú, mã đặt, số điện thoại, tiền đã tiêu và tên từng người ở lại máy bạn.</p>
      {link === "!" ? <p className="clash">Chưa tạo được link. Bạn gửi bản chữ bên dưới nhé.</p> : <><input readOnly aria-label="Link rủ đi" value={link || "Đang gói lịch…"} onFocus={event => event.target.select()}/><div className="row"><Button kind="go" disabled={!link} onClick={() => copy(link, "Đã chép link")}><Link2 size={18} aria-hidden="true"/>Chép link</Button>{native && <Button disabled={!link} onClick={send}><Share2 size={18} aria-hidden="true"/>Gửi qua app khác</Button>}</div></>}</section>
    <ul className="ways">
      <li><button type="button" onClick={() => setText(text === null ? exportTripText(trip) : null)} aria-expanded={text !== null}><Copy size={20} aria-hidden="true"/><span><b>Bản chữ để dán vào nhóm chat</b><small>Giờ, tên chỗ, địa chỉ</small></span></button>
        {text !== null && <div><textarea aria-label="Bản chữ" rows={9} value={text} onChange={event => setText(event.target.value)}/><div className="row"><Button kind="go" onClick={() => copy(text, "Đã chép")}>Chép</Button><Button onClick={() => saveFile(text, `${fileName(trip)}.txt`, "text/plain;charset=utf-8")}><FileText size={17} aria-hidden="true"/>Tải tệp chữ</Button></div></div>}</li>
      <li><button type="button" onClick={() => { saveFile(exportOfflineHTML(trip), `${fileName(trip)}.html`, "text/html;charset=utf-8"); notify("Đã tải. Mở tệp đó lúc mất mạng cũng xem được."); }}><WifiOff size={20} aria-hidden="true"/><span><b>Bản xem khi mất mạng</b><small>Có cả mã đặt và ghi chú, đừng gửi lung tung</small></span></button></li>
      <li><button type="button" onClick={() => { try { saveFile(exportICS(trip), `${fileName(trip)}.ics`, "text/calendar;charset=utf-8"); notify("Đã tải. Mở tệp để thêm vào lịch."); } catch (error) { notify(error instanceof Error ? error.message : "Chưa xuất được."); } }}><CalendarPlus size={20} aria-hidden="true"/><span><b>Thêm vào lịch điện thoại</b><small>Tệp .ics, mở bằng Google Calendar hay lịch iPhone</small></span></button></li>
      <li><button type="button" onClick={() => { onClose(); setTimeout(() => window.print(), 150); }}><Printer size={20} aria-hidden="true"/><span><b>In ra giấy</b><small>Hoặc chọn lưu thành PDF</small></span></button></li>
    </ul>
  </Sheet>;
}

export function CopyDaySheet({ from, onClose, onCopy }: { from: string; onClose: () => void; onCopy: (to: string) => void }) {
  const [to, setTo] = useState(addDays(from, 1));
  return <Sheet title={`Chép ngày ${dmy(from)}`} lead="Giữ giờ, chỗ và giá dự tính. Tiền đã tiêu và vé thì không chép theo." onClose={onClose}><form className="form" onSubmit={event => { event.preventDefault(); onCopy(to); }}><div className="fields"><div className="field wide"><label htmlFor="copy-to">Sang ngày</label><input id="copy-to" type="date" required value={to} onChange={event => setTo(event.target.value)}/>{to && <small>{weekday(to)}</small>}</div></div><footer className="form-foot"><span/><Button onClick={onClose}>Thôi</Button><Button kind="go" type="submit" disabled={!to || to === from}>Chép</Button></footer></form></Sheet>;
}

export function ImportSheet({ trips, onClose, onAdd, onReplace }: { trips: Trip[]; onClose: () => void; onAdd: () => void; onReplace: () => void }) {
  return <Sheet title="Lấy lịch từ tệp" lead={`Trong tệp có ${trips.length} chuyến.`} onClose={onClose}><ul className="plain-list">{trips.map(trip => <li key={trip.id}><b>{trip.title}</b>, {trip.activities.length} chỗ</li>)}</ul><div className="stack"><Button kind="go" onClick={onAdd}>Thêm vào, giữ các chuyến đang có</Button><Button kind="danger" onClick={onReplace}>Bỏ hết chuyến đang có, dùng tệp này</Button></div></Sheet>;
}

export function DraftsSheet({ drafts, onClose, onDiscard }: { drafts: { id: string; trips: Trip[]; updatedAt: string | number }[]; onClose: () => void; onDiscard: (id: string) => void }) {
  return <Sheet title="Bản nháp còn sót" lead="Mấy bản này chưa kịp lưu ở lần mở trước. Tải về rồi lấy lại từ tệp nếu cần." onClose={onClose}><ul className="drafts">{drafts.map(draft => <li key={draft.id}><p><b>{draft.trips.length} chuyến</b>, {new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(draft.updatedAt))}<small>{draft.trips.map(trip => trip.title).join(", ")}</small></p><div className="row"><Button onClick={() => saveFile(JSON.stringify({ version: 1, trips: draft.trips }), `len-duong-ban-nhap-${draft.id.slice(-8)}.json`, "application/json;charset=utf-8")}><Download size={17} aria-hidden="true"/>Tải về</Button><Button kind="danger" onClick={() => { if (confirm("Bỏ bản nháp này? Bỏ rồi thì không lấy lại được.")) onDiscard(draft.id); }}><Trash2 size={17} aria-hidden="true"/>Bỏ</Button></div></li>)}</ul></Sheet>;
}

export function SettingsSheet({ theme, onTheme, where, account, legacy, onExport, onImport, onClose }: { theme: Theme; onTheme: (theme: Theme) => void; where: string; account?: { signedIn: boolean; label: string; busy: boolean; canSwitch: boolean; canPull: boolean; message: string; toggle: () => void; pull: () => void }; legacy?: string; onExport: () => void; onImport: () => void; onClose: () => void }) {
  return <Sheet title="Cài đặt" onClose={onClose}>
    <fieldset className="pick wide"><legend>Màu</legend>{([["auto", "Theo máy"], ["light", "Sáng"], ["dark", "Tối"]] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={theme === id} onClick={() => onTheme(id)}>{label}</button>)}</fieldset>
    {account && <section><h3>Mở lịch trên máy khác</h3><p>{account.message || (account.signedIn ? `Đang lưu vào ${account.label}.` : "Đăng nhập Google thì lịch tự lưu theo tài khoản, mở điện thoại hay máy tính đều thấy.")}</p><div className="row"><Button kind={account.signedIn ? "plain" : "go"} disabled={account.busy || !account.canSwitch} onClick={account.toggle}>{account.signedIn ? "Đăng xuất" : "Đăng nhập Google"}</Button>{account.signedIn && <Button disabled={!account.canPull} onClick={account.pull}>Chép lịch trên máy này vào</Button>}</div></section>}
    <section><h3>Cất một bản</h3><p>{where}</p><div className="row"><Button onClick={onExport}><Download size={18} aria-hidden="true"/>Tải tất cả về máy</Button><Button onClick={onImport}><FolderInput size={18} aria-hidden="true"/>Lấy lại từ tệp</Button></div></section>
    <section><h3>Mẹo nhỏ</h3><ul className="tips"><li>Gõ “7h30 bánh căn 55k” là có luôn giờ, tên và giá.</li><li>Gõ “cà phê 90k Lan trả” ở trang Tiền để cuối chuyến chia cho đều.</li><li>Trễ giờ thì mở điểm đang đi, bấm số phút, các điểm sau tự lùi theo.</li><li>Giá và giờ mở cửa chỉ là ước chừng. Xem lại trên Maps trước khi đi.</li></ul></section>
    {legacy && <p className="faint"><a href={legacy}>Mở bản đồng bộ cũ qua GitHub Gist</a></p>}
  </Sheet>;
}

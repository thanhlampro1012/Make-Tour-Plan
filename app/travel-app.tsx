"use client";
import { type MouseEvent, useEffect, useRef, useState } from "react";
import { Backpack as PackIcon, MapPin, Route, Settings, Undo2, Wallet, X } from "lucide-react";
import { assertUnchangedRecord, canUndoTrips } from "../lib/editor-safety";
import { type Loose, localClock, tripPhase } from "../lib/journey";
import { sourceIdentity } from "../lib/research";
import { openPackedTrip } from "../lib/share-link";
import { type Activity, type Trip, MAX_BACKUP_BYTES, backupSchema, copyDay, dayList, sampleTrip, shiftTripDates, uid, upcomingFriday } from "../lib/travel";
import { activityFromBooking, duplicateActivity, prepareTripEdit } from "../lib/trip-actions";
import { type TravelStoreEnvironment, useTravelStore } from "../lib/use-travel-store";
import DayRoad from "./day-road";
import EntityForm, { type FormState, type Draft } from "./entity-form";
import GoPlaces, { type PlacesView } from "./go-places";
import { Hero, Recap } from "./hero";
import MoneyPanel from "./money-panel";
import PackPanel, { type PackView } from "./pack-panel";
import { Button, IconButton, Sheet, dm, saveFile } from "./parts";
import { Planner } from "./planner";
import PrintView from "./print-view";
import { CopyDaySheet, DraftsSheet, ImportSheet, SettingsSheet, ShareSheet } from "./sheets";
import { type Theme, readTheme, saveTheme, watchTheme } from "./theme";
import TripsHome, { Invite, roadOrder } from "./trips-home";

const pages = [["lich", "Lịch trình", Route], ["di-dau", "Đi đâu", MapPin], ["tien", "Tiền", Wallet], ["chuan-bi", "Chuẩn bị", PackIcon]] as const;
type Page = typeof pages[number][0] | "cac-chuyen";
const lists = { activity: "activities", expense: "expenses", booking: "bookings", place: "places", check: "checklist", reference: "references" } as const;
const pageOf = (hash: string): Page | null => { const name = hash.replace(/^#/, ""); return name === "cac-chuyen" || pages.some(([id]) => id === name) ? name as Page : null; };

function copyTrip(trip: Trip, title?: string): Trip {
  const tickets = new Map(trip.bookings.map(item => [item.id, uid()]));
  return { ...structuredClone(trip), id: uid(), sample: false, title: (title || `${trip.title} (bản sao)`).slice(0, 180), bookings: trip.bookings.map(item => ({ ...item, id: tickets.get(item.id)! })), activities: trip.activities.map(item => ({ ...item, id: uid(), bookingId: tickets.get(item.bookingId) || "" })), expenses: trip.expenses.map(item => ({ ...item, id: uid() })), places: trip.places.map(item => ({ ...item, id: uid() })), checklist: trip.checklist.map(item => ({ ...item, id: uid() })), ...(trip.references ? { references: trip.references.map(item => ({ ...item, id: uid() })) } : {}) };
}
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const update = () => setNow(new Date()), timer = setInterval(update, 30_000); document.addEventListener("visibilitychange", update); return () => { clearInterval(timer); document.removeEventListener("visibilitychange", update); }; }, []);
  return now;
}

interface Props { user: { id: string; name: string } | null; mode?: "site" | "standalone"; assetBase?: string; sharedSession?: { username: string; storage: Storage }; googleAccount?: { remote?: Pick<TravelStoreEnvironment, "fetcher" | "watchRevision">; label: string; busy: boolean; message: string; toggle: () => Promise<void> } }

export default function TravelApp({ user, mode = "site", assetBase = "/", sharedSession, googleAccount }: Props) {
  const standalone = mode === "standalone", signedIn = Boolean(googleAccount?.remote);
  const scope = signedIn ? "make-tour-plan:firebase" : sharedSession ? "make-tour-plan:shared" : standalone ? "make-tour-plan:pages" : undefined;
  const store = useTravelStore(user, scope, sharedSession?.storage, googleAccount?.remote);
  const activeKey = `len-duong:active:${(signedIn ? `${scope}:${user?.id}` : scope) ?? user?.id ?? "preview"}`;
  const now = useNow();
  const [page, setPage] = useState<Page>("lich"), [activeId, setActiveId] = useState(""), [pickedDate, setPickedDate] = useState("");
  const [placesView, setPlacesView] = useState<PlacesView>("saved"), [packView, setPackView] = useState<PackView>("bag");
  const [form, setForm] = useState<FormState | null>(null), [sheet, setSheet] = useState<"share" | "settings" | "drafts" | "random" | null>(null);
  const [copyFrom, setCopyFrom] = useState<{ date: string; tripId: string } | null>(null), [incoming, setIncoming] = useState<Trip[] | null>(null);
  const [invite, setInvite] = useState<Trip | null>(null), [theme, setTheme] = useState<Theme>("auto");
  const [toast, setToast] = useState<{ text: string } | null>(null), [undo, setUndo] = useState<{ trips: Trip[]; after: string } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null), main = useRef<HTMLElement>(null), toastPlace = useRef<HTMLDivElement>(null);

  // Without a choice, open the trip under way or the nearest one ahead.
  const trip = store.trips.find(item => item.id === activeId) ?? roadOrder(store.trips, now)[0];
  const days = trip ? dayList(trip) : [];
  const today = trip && tripPhase(trip, now).kind === "on" ? localClock(trip.timezone, now).date : "";
  const date = days.includes(pickedDate) ? pickedDate : days.includes(today) ? today : days[0] || "";
  const shown: Page = trip ? page : "cac-chuyen";

  const notify = (text: string) => { setToast({ text }); setUndo(null); };
  const go = (next: Page) => { if (location.hash !== `#${next}`) history.pushState(null, "", `#${next}`); setPage(next); window.scrollTo({ top: 0 }); };
  const follow = (event: MouseEvent, next: Page) => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.button) return; event.preventDefault(); go(next); main.current?.focus({ preventScroll: true }); };

  useEffect(() => { setTheme(readTheme()); return watchTheme(); }, []);
  useEffect(() => {
    const read = () => {
      const code = location.hash.match(/^#di=(.+)$/)?.[1];
      if (code) openPackedTrip(code).then(setInvite, error => { setToast({ text: (error as Error).message }); history.replaceState(null, "", "#cac-chuyen"); setPage("cac-chuyen"); });
      else { setInvite(null); setPage(pageOf(location.hash) ?? "lich"); }
    };
    read(); addEventListener("hashchange", read); addEventListener("popstate", read);
    return () => { removeEventListener("hashchange", read); removeEventListener("popstate", read); };
  }, []);
  useEffect(() => { try { const saved = (sharedSession?.storage ?? localStorage).getItem(activeKey); if (saved) setActiveId(saved); } catch { /* storage blocked */ } }, [activeKey, sharedSession]);
  useEffect(() => { if (activeId) try { (sharedSession?.storage ?? localStorage).setItem(activeKey, activeId); } catch { /* storage blocked */ } }, [activeId, activeKey, sharedSession]);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => { setToast(null); setUndo(null); }, 6000); return () => clearTimeout(timer); }, [toast]);
  // A popover sits above an open sheet, so messages from inside one stay readable.
  useEffect(() => { const place = toastPlace.current; if (!place?.showPopover) return; if (place.matches(":popover-open")) place.hidePopover(); if (toast) place.showPopover(); }, [toast]);
  useEffect(() => { if (undo && !canUndoTrips(store.trips, undo.after)) setUndo(null); }, [store.trips, undo]);
  useEffect(() => { document.title = trip && shown !== "cac-chuyen" ? `${trip.title} · Lên đường` : "Lên đường, xếp lịch đi chơi"; }, [trip?.title, shown]); // eslint-disable-line react-hooks/exhaustive-deps

  function change(next: Trip[], label: string, strict = false): boolean {
    try { const clean = backupSchema.parse({ version: 1, trips: next }).trips; store.change(clean, store.trips); notify(label); setUndo({ trips: store.trips, after: JSON.stringify(clean) }); return true; }
    catch (error) { if (strict) throw error; notify(error instanceof Error ? error.message : "Chưa lưu được. Có thể lịch đã quá dài."); return false; }
  }
  const update = (next: Trip, label: string, strict = false) => change(store.trips.map(item => item.id === next.id ? next : item), label, strict);
  const open = (id: string) => { setActiveId(id); setPickedDate(""); go("lich"); };
  const addTrip = (next: Trip, label: string) => { if (change([...store.trips, next], label)) { setSheet(null); open(next.id); return true; } return false; };
  const edit = (next: FormState) => setForm({ ...next, tripId: next.kind === "trip" ? next.data?.id : trip?.id });
  const jump = (id: Loose["id"]) => { if (id === "time") { const late = document.querySelector(".stop .clash"); (late ?? document.querySelector(".day-bar"))?.scrollIntoView({ block: "center", behavior: "smooth" }); } else if (id === "money") go("tien"); else { setPackView(id === "pack" ? "bag" : "tickets"); go("chuan-bi"); } };

  function remove(kind: keyof typeof lists, id: string) {
    const target = store.trips.find(item => item.id === form?.tripId), key = lists[kind];
    if (!target || !key) { notify("Chuyến này không còn nữa."); return; }
    try { assertUnchangedRecord(form?.data, ((target[key] ?? []) as { id: string }[]).find(item => item.id === id)); } catch (error) { notify((error as Error).message); return; }
    const next: Trip = { ...target, [key]: ((target[key] ?? []) as { id: string }[]).filter(item => item.id !== id) };
    if (kind === "booking") next.activities = target.activities.map(item => item.bookingId === id ? { ...item, bookingId: "" } : item);
    if (update(next, "Đã xoá")) setForm(null);
  }
  function save(data: Draft) {
    if (!form) return;
    if (form.kind === "trip") {
      const before = store.trips.find(item => item.id === data.id), next = prepareTripEdit(before, data, form.data?.id ? form.data as Trip : undefined);
      if (before) { update(next, "Đã lưu", true); if (data.shiftAll) setPickedDate(next.startDate); } else { change([...store.trips, next], `Đã có chuyến ${next.destination}`, true); open(next.id); }
    } else {
      const target = store.trips.find(item => item.id === form.tripId);
      if (!target) throw new Error("Chuyến này vừa bị xoá ở nơi khác. Đóng lại để xem lịch mới nhất.");
      if (form.kind === "notes") {
        if (target.notes !== form.data?.notes) throw new Error("Sổ tay vừa được sửa ở nơi khác. Chép phần bạn viết ra, đóng lại rồi mở bản mới.");
        update({ ...target, notes: data.notes }, "Đã lưu", true);
      } else if (form.kind === "day") {
        const day = form.date || date;
        if ((target.dayNotes[day] || "") !== (form.data?.notes || "")) throw new Error("Lời dặn này vừa được sửa ở nơi khác. Chép phần bạn viết ra, đóng lại rồi mở bản mới.");
        update({ ...target, dayNotes: { ...target.dayNotes, [day]: data.notes } }, "Đã lưu", true);
      } else {
        const key = lists[form.kind], list = (target[key] ?? []) as (Draft & { id: string })[], current = list.find(item => item.id === data.id);
        if (form.data?.id) assertUnchangedRecord(form.data, current);
        if (form.kind === "reference" && list.some(item => item.id !== data.id && sourceIdentity(item.url) === sourceIdentity(data.url.trim()))) throw new Error("Link này bạn lưu rồi.");
        update({ ...target, [key]: current ? list.map(item => item.id === data.id ? data : item) : [...list, data] }, "Đã lưu", true);
        if (form.kind === "activity") setPickedDate(data.date);
      }
    }
    setForm(null);
  }
  const exportAll = () => { saveFile(JSON.stringify({ version: 1, trips: store.trips }), "len-duong-sao-luu.json", "application/json;charset=utf-8"); notify("Đã tải tất cả chuyến về máy"); };
  async function readFile(file?: File) {
    if (!file) return;
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new Error("Tệp lớn hơn 4 MB nên mình không đọc.");
      const parsed = backupSchema.safeParse(JSON.parse(await file.text()));
      if (!parsed.success) throw new Error("Tệp này không phải bản cất của Lên đường, hoặc đã bị hỏng.");
      setSheet(null); setIncoming(parsed.data.trips);
    } catch (error) { notify(error instanceof SyntaxError ? "Tệp này không đọc được." : (error as Error).message); }
    finally { if (fileInput.current) fileInput.current.value = ""; }
  }
  function finishImport(replace: boolean) {
    if (!incoming || (replace && !confirm("Bỏ hết các chuyến đang có?"))) return;
    const next = replace ? incoming : incoming.map(item => copyTrip(item, item.title));
    if (!change(replace ? next : [...store.trips, ...next], `Đã lấy ${next.length} chuyến`)) return;
    setIncoming(null); if (next[0]) open(next[0].id);
  }
  function pullGuestTrips() {
    try {
      const record = JSON.parse(localStorage.getItem("make-tour-plan:pages:v1:preview:clean") || "null");
      const guest = record ? backupSchema.parse({ version: 1, trips: record.trips }).trips : [];
      const fresh = guest.filter(item => !store.trips.some(other => other.id === item.id));
      if (!fresh.length) { notify(guest.length ? "Lịch trên máy đã có đủ trong tài khoản." : "Máy này chưa có lịch nào."); return; }
      if (!confirm(`Chép ${fresh.length} chuyến vào ${googleAccount?.label}?\n${fresh.map(item => item.title).join("\n")}`)) return;
      if (change([...store.trips, ...fresh], `Đã chép ${fresh.length} chuyến`)) { setSheet(null); open(fresh[0].id); }
    } catch { notify("Chưa đọc được lịch trên máy này."); }
  }
  /** Lay an automatic plan over the open trip: same dates, new stops only. */
  function merge(plan: Trip) {
    if (!trip) return;
    const moved = shiftTripDates(plan, trip.startDate, trip.endDate), inside = moved.activities.filter(item => days.includes(item.date));
    const notes = { ...trip.dayNotes }; for (const [day, text] of Object.entries(moved.dayNotes)) if (days.includes(day) && !notes[day]) notes[day] = text;
    if (update({ ...trip, activities: [...trip.activities, ...inside], dayNotes: notes }, `Đã thêm ${inside.length} chỗ vào lịch`)) go("lich");
  }
  const addStops = (stops: Activity[], text: string) => { if (trip && update({ ...trip, activities: [...trip.activities, ...stops] }, text)) setPickedDate(stops[0].date); };
  const closeInvite = (next: Page) => { setInvite(null); history.replaceState(null, "", `#${next}`); setPage(next); };

  const troubled = store.status === "error" || store.status === "conflict";
  const state = { loading: "Đang mở", saving: "Đang lưu", saved: "Đã lưu", local: store.storageWarning ? "Chưa lưu được" : "Đã lưu", error: "Chưa lưu được", conflict: "Có hai bản" }[store.status];
  const where = signedIn ? "Lịch đang lưu theo tài khoản Google. Thỉnh thoảng tải một bản về cho chắc." : sharedSession ? `Đang mở lịch của @${sharedSession.username}. Đồng bộ xong hãy đóng tab.` : standalone || !user ? "Lịch nằm trong trình duyệt này. Xoá dữ liệu trình duyệt là mất, nên tải một bản về cho chắc." : "Lịch lưu theo tài khoản của bạn.";
  const nav = (place: "top" | "bottom") => <nav className={`nav-${place}`} aria-label="Các trang">{pages.map(([id, label, Icon]) => <a key={id} href={`#${id}`} aria-current={!invite && shown === id ? "page" : undefined} onClick={event => follow(event, id)}><Icon size={22} aria-hidden="true"/><span>{label}</span></a>)}</nav>;

  return <>
    <div className="app">
      <a className="skip" href="#noi-dung" onClick={event => { event.preventDefault(); main.current?.focus(); }}>Tới phần chính</a>
      <header className="top"><a className="logo" href="#cac-chuyen" aria-label="Lên đường, xem các chuyến" aria-current={!invite && shown === "cac-chuyen" ? "page" : undefined} onClick={event => follow(event, "cac-chuyen")}><img src={`${assetBase.endsWith("/") ? assetBase : `${assetBase}/`}favicon.svg`} alt="" width="30" height="36"/><span>Lên đường</span></a>
        {trip && !invite && nav("top")}
        <p className={`state ${troubled || store.storageWarning ? "bad" : ""}`} role="status">{state}</p><a className="all" href="#cac-chuyen" onClick={event => follow(event, "cac-chuyen")}>Các chuyến</a><IconButton icon={Settings} label="Cài đặt" onClick={() => setSheet("settings")}/></header>
      {store.message && <div className="banner" role="alert"><p>{store.message}</p><div className="row"><Button onClick={exportAll}>Tải bản đang có</Button>{store.status === "error" && <Button onClick={() => void store.retry()}>Lưu lại</Button>}<Button onClick={() => { if (confirm("Mở lại bản đã lưu? Những gì chưa lưu ở đây sẽ mất.")) store.reloadServer(); }}>Mở bản đã lưu</Button></div></div>}
      {store.storageWarning && <div className="banner" role="alert"><p>{store.storageWarning}</p><Button onClick={exportAll}>Tải về máy</Button></div>}
      {store.recoverableDrafts.length > 0 && <div className="banner mild"><p>Có {store.recoverableDrafts.length} bản nháp chưa kịp lưu lần trước.</p><Button onClick={() => setSheet("drafts")}>Xem</Button></div>}
      <main id="noi-dung" ref={main} tabIndex={-1}>
        {invite ? <Invite trip={invite} now={now} taken={!store.ready} onSkip={() => closeInvite("lich")} onTake={() => { const mine = { ...invite, id: uid() }; if (change([...store.trips, mine], "Đã lấy lịch về")) { setActiveId(mine.id); setPickedDate(""); closeInvite("lich"); } }}/>
          : !store.ready ? <p className="loading" role="status">Đang mở lịch…</p>
          : shown === "cac-chuyen" || !trip ? <TripsHome trips={store.trips} now={now} onOpen={open} onNew={destination => edit({ kind: "trip", data: destination ? { destination } : undefined })} onRandom={() => setSheet("random")} onCopy={item => { const next = copyTrip(item); change([...store.trips, next], `Đã chép ${item.title}`); }} onRemove={item => { if (confirm(`Xoá chuyến “${item.title}”?`)) change(store.trips.filter(other => other.id !== item.id), `Đã xoá ${item.title}`); }} onImport={() => fileInput.current?.click()} onSample={store.trips.some(item => item.sample) ? undefined : () => { const next = sampleTrip(upcomingFriday()); addTrip({ ...next, id: uid() }, "Đây là chuyến ví dụ"); }}/>
          : <><Hero trip={trip} now={now} slim={shown !== "lich"} onLoose={jump} onEdit={() => edit({ kind: "trip", data: trip })} onShare={() => setSheet("share")}/>
            {shown === "lich" ? <>{trip.sample && <p className="sample">Đây là chuyến ví dụ, cứ bấm thử thoải mái. Xong thì <a href="#cac-chuyen" onClick={event => follow(event, "cac-chuyen")}>lên chuyến của bạn</a>.</p>}{tripPhase(trip, now).kind === "past" && <Recap key={trip.id} trip={trip} now={now} onTrip={update} notify={notify}/>}<DayRoad trip={trip} date={date} now={now} onDate={setPickedDate} onTrip={update} onForm={(data, day) => edit({ kind: "activity", data, date: day ?? date })} onCopyDay={day => setCopyFrom({ date: day, tripId: trip.id })} onDayNote={day => edit({ kind: "day", date: day, data: { notes: trip.dayNotes[day] || "" } })}/></>
              : shown === "di-dau" ? <GoPlaces key={trip.id} trip={trip} view={placesView} onView={setPlacesView} onTrip={update} onStops={addStops} onEditPlace={data => edit({ kind: "place", data })} onEditRead={data => edit({ kind: "reference", data })} onNewTrip={next => addTrip(next, `Đã có chuyến ${next.destination}`)} onMerge={merge} notify={notify}/>
              : shown === "tien" ? <MoneyPanel key={trip.id} trip={trip} onTrip={update} onEdit={(kind, data) => edit({ kind, data })} onEditTrip={() => edit({ kind: "trip", data: trip })}/>
              : <PackPanel key={trip.id} trip={trip} view={packView} onView={setPackView} onTrip={update} onEditCheck={data => edit({ kind: "check", data })} onEditBooking={data => edit({ kind: "booking", data })} onSchedule={item => edit({ kind: "activity", date: item.date, data: activityFromBooking(item) })} onNotes={() => edit({ kind: "notes", data: { notes: trip.notes } })} notify={notify}/>}</>}
      </main>
      {trip && !invite && nav("bottom")}
    </div>
    <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={event => void readFile(event.target.files?.[0])}/>
    {form && <EntityForm key={`${form.kind}-${form.data?.id || "new"}-${form.date || ""}`} form={form} trip={store.trips.find(item => item.id === form.tripId)} date={date} onClose={() => setForm(null)} onSave={save} onDelete={id => remove(form.kind as keyof typeof lists, id)} onDuplicate={stop => { const target = store.trips.find(item => item.id === form.tripId); if (!target) throw new Error("Chuyến này vừa bị xoá ở nơi khác."); const copied = duplicateActivity(stop); update({ ...target, activities: [...target.activities, copied] }, "Đã chép thêm một điểm", true); setForm({ kind: "activity", data: copied, tripId: target.id }); }}/>}
    {copyFrom && <CopyDaySheet from={copyFrom.date} onClose={() => setCopyFrom(null)} onCopy={to => { const target = store.trips.find(item => item.id === copyFrom.tripId); if (!target) { notify("Chuyến này không còn nữa."); return; } try { if (update(copyDay(target, copyFrom.date, to), `Đã chép sang ${dm(to)}`)) { setPickedDate(to); setCopyFrom(null); } } catch (error) { notify(error instanceof Error ? error.message : "Chưa chép được."); } }}/>}
    {sheet === "share" && trip && <ShareSheet trip={trip} onClose={() => setSheet(null)} notify={notify}/>}
    {sheet === "random" && <Sheet title="Bốc đại một nơi" onClose={() => setSheet(null)} wide><Planner spin onNew={next => addTrip(next, `Đi ${next.destination} thôi`)}/></Sheet>}
    {sheet === "drafts" && store.recoverableDrafts.length > 0 && <DraftsSheet drafts={store.recoverableDrafts} onClose={() => setSheet(null)} onDiscard={id => { if (store.discardDraft(id)) notify("Đã bỏ bản nháp"); }}/>}
    {sheet === "settings" && <SettingsSheet theme={theme} onTheme={next => { setTheme(next); saveTheme(next); }} where={where} onExport={exportAll} onImport={() => fileInput.current?.click()} onClose={() => setSheet(null)} legacy={googleAccount && !user ? "?gist=1" : undefined}
      account={googleAccount && { signedIn: Boolean(user), label: googleAccount.label, busy: googleAccount.busy, canSwitch: !(user && store.status === "saving"), canPull: store.status === "saved", message: googleAccount.message, toggle: () => void googleAccount.toggle(), pull: pullGuestTrips }}/>}
    {incoming && <ImportSheet trips={incoming} onClose={() => setIncoming(null)} onAdd={() => finishImport(false)} onReplace={() => finishImport(true)}/>}
    <div className="toast-place" ref={toastPlace} popover="manual" role="status" aria-live="polite">{toast && <div className="toast"><span>{toast.text}</span>{undo && <button type="button" onClick={() => { try { if (!canUndoTrips(store.trips, undo.after)) throw new Error("Lịch vừa đổi ở nơi khác nên không quay lại được."); store.change(undo.trips, store.trips); notify("Đã quay lại như cũ"); } catch (error) { notify(error instanceof Error ? error.message : "Chưa quay lại được."); } }}><Undo2 size={17} aria-hidden="true"/>Quay lại</button>}<button type="button" className="shut" aria-label="Ẩn" onClick={() => { setToast(null); setUndo(null); }}><X size={17} aria-hidden="true"/></button></div>}</div>
    {trip && <PrintView trip={trip}/>}
  </>;
}

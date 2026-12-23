"use client";
import { type CSSProperties, useMemo, useState } from "react";
import { ChevronRight, Users } from "lucide-react";
import { roundMoney } from "../lib/journey";
import { readSpending } from "../lib/quick-add";
import { type Activity, type Booking, type Category, type Expense, type Trip, actualAmount, bookingBudget, bookingCategory, getTravelers, money, plannedAmount, settleExpenses, summarize, uid } from "../lib/travel";
import { Button, Empty, dm, kindKeys, kindNames } from "./parts";
import { RoadSign } from "./scenery";

type Row = { id: string; title: string; category: Category; planned: number; spent: number | null; who: string; when: string; owed?: number; kind: "activity" | "expense" | "booking"; data: Activity | Expense | Booking };

export default function MoneyPanel({ trip, onTrip, onEdit, onEditTrip }: { trip: Trip; onTrip: (next: Trip, label: string) => boolean; onEdit: (kind: Row["kind"], data?: Row["data"]) => void; onEditTrip: () => void }) {
  const [text, setText] = useState(""), [show, setShow] = useState<"all" | "spent" | "ahead">("all"), [long, setLong] = useState(false);
  const crew = useMemo(() => getTravelers(trip), [trip]), named = Boolean(trip.travelers?.length);
  const line = useMemo(() => readSpending(text, crew), [text, crew]);
  const sum = summarize(trip), share = settleExpenses(trip), base = Math.max(trip.budget, sum.planned, sum.spent, 1);
  const rows: Row[] = useMemo(() => {
    const linked = new Set(trip.bookings.map(item => item.id));
    return [
      ...trip.activities.filter(item => !linked.has(item.bookingId) && (item.cost > 0 || item.actualCost !== null)).map(item => ({ id: item.id, title: item.title, category: item.category, planned: plannedAmount(item, trip.people), spent: item.actualCost === null ? null : actualAmount(item, trip.people), who: item.paidBy || "", when: dm(item.date), kind: "activity" as const, data: item })),
      ...trip.expenses.map(item => ({ id: item.id, title: item.title, category: item.category, planned: plannedAmount(item, trip.people), spent: item.actualCost === null ? null : actualAmount(item, trip.people), who: item.paidBy || "", when: "", kind: "expense" as const, data: item })),
      ...trip.bookings.map(item => { const cost = bookingBudget(item); return { id: item.id, title: item.title, category: bookingCategory(item.type), planned: cost.planned, spent: cost.spent || null, who: item.paidBy || "", when: item.status === "cancelled" ? "đã huỷ" : dm(item.date), owed: cost.remaining, kind: "booking" as const, data: item }; }),
    ];
  }, [trip]);
  const visible = rows.filter(row => show === "all" || (show === "spent" ? row.spent !== null : row.spent === null)).reverse();
  const add = () => { if (!line) return; if (onTrip({ ...trip, expenses: [...trip.expenses, { id: uid(), title: line.title, category: line.category, cost: line.amount, actualCost: line.amount, perPerson: false, paidBy: line.paidBy, notes: "" }] }, `Đã ghi ${line.title}, ${money(line.amount)}`)) setText(""); };
  const kinds = kindKeys.map(kind => ({ kind, value: rows.filter(row => row.category === kind).reduce((total, row) => total + Math.max(row.planned, row.spent ?? 0), 0) })).filter(item => item.value > 0).sort((a, b) => b.value - a.value);
  return <section className="panel money">
    <div className="purse"><p>{sum.spent > 0 ? (sum.remaining >= 0 ? "Trong ví còn" : "Tiêu lố mất") : "Cả nhóm mang theo"}</p><strong>{money(Math.abs(sum.spent > 0 ? sum.remaining : trip.budget))}</strong>
      <div className="fuel" style={{ "--spent": `${sum.spent / base * 100}%`, "--planned": `${sum.planned / base * 100}%`, "--budget": `${trip.budget / base * 100}%` } as CSSProperties} role="img" aria-label={`Đã tiêu ${money(sum.spent)}, dự tính ${money(sum.planned)}, mang theo ${money(trip.budget)}`}><i className="planned"/><i className="spent"/><i className="mark"/></div>
      <p className="purse-line">Đã tiêu <b>{money(sum.spent)}</b>. Dự tính cả chuyến <b>{money(sum.planned)}</b>{sum.planned > trip.budget ? <>, <b className="bad">lố {money(sum.planned - trip.budget)}</b></> : trip.budget > 0 ? <>, dư {roundMoney(trip.budget - sum.planned)}</> : null}. <button type="button" className="link" onClick={onEditTrip}>Đổi số tiền mang theo</button></p></div>
    <form className="one-line" onSubmit={event => { event.preventDefault(); add(); }}><label htmlFor="spend-line">Vừa tiêu gì?</label><div><input id="spend-line" value={text} maxLength={200} autoComplete="off" placeholder={named ? `cà phê 90k ${crew[0]} trả` : "cà phê 90k"} onChange={event => setText(event.target.value)}/><Button kind="go" type="submit" disabled={!line}>Ghi sổ</Button></div>
      <p className="hint" aria-live="polite">{line ? <>{line.title}, <b>{money(line.amount)}</b>, {line.paidBy ? `${line.paidBy} trả` : "chưa ghi ai trả"}</> : text.trim() ? "Thêm số tiền nữa, ví dụ 90k." : "Số tiền tính cho cả nhóm. Khoản dự tính trong lịch thì bấm vào dòng đó bên dưới để ghi đã tiêu."}</p></form>
    <div className="ledger-head"><h2>Sổ chi</h2><div className="pick" role="group" aria-label="Lọc sổ chi">{([["all", "Tất cả"], ["spent", "Đã tiêu"], ["ahead", "Chưa tiêu"]] as const).map(([id, label]) => <button key={id} type="button" aria-pressed={show === id} onClick={() => setShow(id)}>{label}</button>)}</div></div>
    {visible.length ? <ul className="ledger">{visible.slice(0, long ? undefined : 8).map(row => <li key={`${row.kind}-${row.id}`}><button type="button" onClick={() => onEdit(row.kind, row.data)}><RoadSign kind={row.category} size={32}/><span className="what">{row.title}<small>{[row.when, row.who && `${row.who} trả`].filter(Boolean).join(", ")}</small></span><span className={`sum ${row.spent === null ? "ahead" : ""}`}>{money(row.spent ?? row.planned)}<small>{row.spent === null ? "dự tính" : row.owed ? `còn trả ${money(row.owed)}` : row.planned && row.planned !== row.spent ? `dự tính ${money(row.planned)}` : "đã tiêu"}</small></span><ChevronRight size={18} aria-hidden="true"/></button></li>)}</ul> : <Empty title={show === "spent" ? "Chưa tiêu đồng nào" : "Sổ còn trắng"}>Gõ khoản đầu tiên ở trên.</Empty>}
    <div className="row under">{visible.length > 8 && <Button onClick={() => setLong(!long)}>{long ? "Thu lại" : `Xem hết ${visible.length} khoản`}</Button>}<button type="button" className="link" onClick={() => onEdit("expense")}>Ghi khoản dự tính</button></div>
    <div className="money-foot">{kinds.length > 1 && <section><h2>Tiền đi đâu</h2><ul className="kinds">{kinds.map(item => <li key={item.kind}><span>{kindNames[item.kind]}</span><i style={{ "--part": `${item.value / kinds[0].value * 100}%` } as CSSProperties}/><b>{money(item.value)}</b></li>)}</ul></section>}
      {trip.people > 1 && <section className="split"><h2>Chia tiền</h2>{!named ? <><p>Ghi tên từng người thì mới biết ai đang nợ ai.</p><Button onClick={onEditTrip}><Users size={18} aria-hidden="true"/>Ghi tên mọi người</Button></> : share.totalAssigned === 0 ? <p>Khi ghi khoản chi, thêm “{crew[0]} trả” để cuối chuyến chia cho đều.</p> : <><p>Cả nhóm góp {money(share.totalAssigned)}, mỗi người {money(Math.round(share.perPerson))}.</p>{share.transfers.length ? <ul className="owe">{share.transfers.map((item, index) => <li key={index}><b>{item.from}</b> đưa <b>{item.to}</b><strong>{money(item.amount)}</strong></li>)}</ul> : <p><b>Huề, không ai nợ ai.</b></p>}</>}{named && share.unassigned > 0 && <p className="clash">Còn {money(share.unassigned)} chưa ghi ai trả nên chưa chia vào đây.</p>}</section>}</div>
  </section>;
}

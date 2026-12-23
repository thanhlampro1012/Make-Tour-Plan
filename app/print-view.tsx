import { type Trip, actualAmount, bookingBudget, dayList, money, plannedAmount, summarize } from "../lib/travel";
import { stopsOf } from "../lib/journey";
import { bookingStates, crowd, dmy, kindNames, weekday } from "./parts";

/** Paper copy. Hidden on screen. */
export default function PrintView({ trip }: { trip: Trip }) {
  const sum = summarize(trip);
  return <div className="print-only"><header><h1>{trip.title}</h1><p>{trip.destination}, {dmy(trip.startDate)} tới {dmy(trip.endDate)}, {crowd(trip.people)}.</p><p>Mang theo {money(trip.budget)}, dự tính {money(sum.planned)}, đã tiêu {money(sum.spent)}. Giờ theo {trip.timezone}.</p>{trip.sample && <p>Đây là chuyến ví dụ. Giá và giờ chỉ để minh hoạ.</p>}</header>
    {dayList(trip).map((day, index) => <section key={day}><h2>Ngày {index + 1}, {weekday(day)} {dmy(day)}</h2>{trip.dayNotes[day] && <p>{trip.dayNotes[day]}</p>}{stopsOf(trip, day).map(stop => { const booking = trip.bookings.find(item => item.id === stop.bookingId); return <article key={stop.id}><h3>{stop.startTime ? `${stop.startTime} tới ${stop.endTime}${stop.endNextDay ? " hôm sau" : ""}` : "Lúc nào cũng được"}. {stop.title}</h3><p>{kindNames[stop.category]}{stop.place ? `. ${stop.place}` : ""}{stop.address ? `, ${stop.address}` : ""}</p>{stop.travelMinutes > 0 && <p>Tới đây: {stop.transport}, chừng {stop.travelMinutes} phút</p>}<p>{booking ? `Tiền tính theo ${booking.title}` : `Dự tính ${money(plannedAmount(stop, trip.people))}${stop.actualCost === null ? "" : `, đã tiêu ${money(actualAmount(stop, trip.people))}`}`}</p>{stop.notes && <p className="pre">{stop.notes}</p>}{stop.backup && <p>Nếu không được: {stop.backup}</p>}{stop.url && <p>{stop.url}</p>}</article>; })}</section>)}
    {trip.bookings.length > 0 && <section><h2>Vé và phòng</h2>{trip.bookings.map(item => <article key={item.id}><h3>{item.title}. {bookingStates[item.status]}</h3><p>{dmy(item.date)} {item.time} {item.provider}. Mã: {item.reference || "chưa có"}</p><p>Tổng {money(item.total)}, đã trả {money(item.paid)}, được hoàn {money(item.refunded || 0)}, còn phải trả {money(bookingBudget(item).remaining)}</p><p>{item.phone} {item.url}</p><p className="pre">{item.notes}</p></article>)}</section>}
    {trip.expenses.length > 0 && <section><h2>Khoản chi khác</h2>{trip.expenses.map(item => <p key={item.id}>{item.title}: dự tính {money(plannedAmount(item, trip.people))}{item.actualCost === null ? "" : `, đã tiêu ${money(actualAmount(item, trip.people))}`}{item.paidBy ? `, ${item.paidBy} trả` : ""}</p>)}</section>}
    <section><h2>Đồ mang</h2>{trip.checklist.map(item => <p key={item.id}>{item.done ? "☑" : "☐"} {item.text}{item.assignee ? ` (${item.assignee})` : ""}</p>)}</section>
    {Boolean(trip.references?.length) && <section><h2>Bài đã lưu</h2>{trip.references!.map(item => <article key={item.id}><h3>{item.title}</h3><p>{item.url}</p>{item.notes && <p className="pre">{item.notes}</p>}</article>)}</section>}
    {trip.notes && <section><h2>Sổ tay</h2><p className="pre">{trip.notes}</p></section>}
  </div>;
}

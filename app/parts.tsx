"use client";
import { type ReactNode, useLayoutEffect, useRef } from "react";
import { type LucideIcon, X } from "lucide-react";
import { type Category, money } from "../lib/travel";

export const kindNames: Record<Category, string> = { food: "Ăn", coffee: "Cà phê, nước", visit: "Đi chơi", transport: "Đi lại", stay: "Chỗ ngủ", shopping: "Mua sắm", other: "Việc khác" };
export const kindKeys = Object.keys(kindNames) as Category[];
export const bookingStates: Record<string, string> = { pending: "Chưa chốt", confirmed: "Đã chốt", cancelled: "Đã huỷ" };
export const dmy = (date: string) => { const [y, m, d] = date.split("-").map(Number); return `${d}/${m}/${y}`; };
export const dm = (date: string) => { const [, m, d] = date.split("-").map(Number); return `${d}/${m}`; };
const week = ["Chủ nhật", "thứ Hai", "thứ Ba", "thứ Tư", "thứ Năm", "thứ Sáu", "thứ Bảy"];
export const weekday = (date: string) => week[new Date(`${date}T00:00:00Z`).getUTCDay()];
export const weekShort = (date: string) => ["CN", "T2", "T3", "T4", "T5", "T6", "T7"][new Date(`${date}T00:00:00Z`).getUTCDay()];
export const capital = (text: string) => text.charAt(0).toLocaleUpperCase("vi-VN") + text.slice(1);
export const crowd = (people: number) => ["", "đi một mình", "hai người", "ba người", "bốn người", "năm người"][people] ?? `${people} người`;
export const span = (minutes: number) => { const h = Math.floor(minutes / 60), m = minutes % 60; return h ? `${h} tiếng${m === 30 ? " rưỡi" : m ? ` ${m} phút` : ""}` : `${m} phút`; };

export function Button({ children, kind = "plain", className = "", ...rest }: { children: ReactNode; kind?: "plain" | "go" | "quiet" | "danger"; className?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={`btn ${kind} ${className}`} {...rest}>{children}</button>;
}
export function IconButton({ icon: Icon, label, size = 20, className = "", ...rest }: { icon: LucideIcon; label: string; size?: number; className?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={`icon-btn ${className}`} aria-label={label} title={label} {...rest}><Icon size={size} aria-hidden="true"/></button>;
}
export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="empty"><h3>{title}</h3>{children && <p>{children}</p>}{action}</div>;
}
export function Money({ value, each }: { value: number; each?: boolean }) { return <>{value ? money(value) : "không tốn tiền"}{each && value ? " mỗi người" : ""}</>; }

export function Sheet({ title, lead, children, onClose, wide = false }: { title: string; lead?: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  // Closing before the element leaves the page lets the button that opened it take the focus back.
  useLayoutEffect(() => { const dialog = ref.current, opener = document.activeElement as HTMLElement | null; if (dialog && !dialog.open) dialog.showModal(); return () => { dialog?.close(); if (opener?.isConnected) opener.focus({ preventScroll: true }); }; }, []);
  return <dialog ref={ref} className={`sheet ${wide ? "wide" : ""}`} aria-labelledby="sheet-title" onCancel={event => { event.preventDefault(); onClose(); }}
    onPointerDown={event => { if (event.target !== event.currentTarget) return; const box = event.currentTarget.getBoundingClientRect(); if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) onClose(); }}>
    <header className="sheet-head"><div><h2 id="sheet-title">{title}</h2>{lead && <p>{lead}</p>}</div><IconButton icon={X} label="Đóng" onClick={onClose}/></header>
    <div className="sheet-body">{children}</div>
  </dialog>;
}
export function saveFile(content: BlobPart, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type })), link = document.createElement("a");
  link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

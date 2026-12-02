import { createContext, useContext, useState, type ReactNode } from "react";
import type { Booking, Site, Status } from "../lib/types";
import { STATUS } from "../lib/util";
import { Checkbox } from "../ui/Checkbox";
import { NumberInput } from "../ui/NumberInput";
import { Select } from "../ui/Select";

export type Preset = Partial<Pick<Booking, "room" | "date" | "start" | "status">>;
export type AdminCtx = {
  site: Site;
  draft: Site;
  dirty: boolean;
  ver: number;
  update: (fn: (d: Site) => void, structural?: boolean) => void;
  save: () => Promise<void>;
  discard: () => void;
  bookings: Booking[];
  reload: () => Promise<void>;
  toast: (msg: string, bad?: boolean) => void;
  openBooking: (b: Booking | null, preset?: Preset) => void;
  roomName: (id: string) => string;
};

export const Ctx = createContext<AdminCtx | null>(null);
export const useAdmin = () => useContext(Ctx)!;

export const StatusBadge = ({ s }: { s: Status }) => <span className={"st s-" + s}>{STATUS[s]}</span>;

/* ===== Поля формы, привязанные к черновику по пути "rooms.0.name" ===== */
const getPath = (o: any, p: string) => p.split(".").reduce((a, k) => (a == null ? a : a[k]), o);
function setPath(o: any, p: string, v: unknown) { const ks = p.split("."), last = ks.pop()!; ks.reduce((a, k) => a[k], o)[last] = v; }

type Kind = "text" | "num" | "list" | "numlist";
const toText = (v: any, kind: Kind) => (kind === "list" || kind === "numlist" ? (v || []).join(", ") : v ?? "");
function parse(t: string, kind: Kind) {
  if (kind === "num") return t === "" ? 0 : Number(t);
  if (kind === "list") return t.split(",").map(s => s.trim()).filter(Boolean);
  if (kind === "numlist") return t.split(",").map(s => parseInt(s, 10)).filter(n => n > 0 && n <= 24);
  return t;
}

export function Field({ label, path, kind = "text", type, rows, hint, placeholder, options, decimal, max }: {
  label: string; path: string; kind?: Kind; type?: string; rows?: number; hint?: string; placeholder?: string;
  options?: [string | number, string][]; decimal?: boolean; max?: number;
}) {
  const { draft, update } = useAdmin();
  const [text, setText] = useState(() => String(toText(getPath(draft, path), kind)));
  const change = (t: string) => { setText(t); update(d => setPath(d, path, parse(t, kind))); };
  let input: ReactNode;
  if (rows) input = <textarea rows={rows} value={text} placeholder={placeholder} onChange={e => change(e.target.value)} />;
  else if (options) input = <Select value={text} options={options.map(([v, t]) => ({ value: String(v), label: t }))} onChange={change} />;
  else if (kind === "num") input = <NumberInput value={text} onChange={change} decimal={decimal} step={decimal ? 0.1 : 1} max={max} label={label} />;
  else input = <input type={type || "text"} value={text} placeholder={placeholder} onChange={e => change(e.target.value)} />;
  // Числовое поле не оборачиваем в <label>: клик по подписи нажимал бы кнопку «−»
  if (kind === "num" && !options) return <div className="f"><span>{label}</span>{input}{hint && <small>{hint}</small>}</div>;
  return <label className="f"><span>{label}</span>{input}{hint && <small>{hint}</small>}</label>;
}

export function Check({ label, path }: { label: string; path: string }) {
  const { draft, update } = useAdmin();
  return (
    <Checkbox className="chk" checked={!!getPath(draft, path)} onChange={v => update(d => setPath(d, path, v))}>{label}</Checkbox>
  );
}

import type { Booking, Busy, Site, Status } from "./types";

export const pad = (n: number) => String(n).padStart(2, "0");
export const dkey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseDate = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const today = () => dkey(new Date());
export const addDays = (s: string, n: number) => { const d = parseDate(s); d.setDate(d.getDate() + n); return dkey(d); };

// Номер дня от эпохи: позволяет считать брони, переходящие через полночь
export const dayNum = (s: string) => { const [y, m, d] = s.split("-").map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
export const absStart = (b: Busy) => dayNum(b.date) * 24 + Number(b.start);
export const nowAbs = () => dayNum(today()) * 24 + new Date().getHours();

export const money = (n: number) => (Math.round(n) || 0).toLocaleString("ru-RU") + " ₸";
export const dmy = (s: string) => { const [y, m, d] = s.split("-"); return `${d}.${m}.${y}`; };
export const timeRange = (start: number, dur: number) =>
  `${pad(start)}:00–${pad((start + dur) % 24)}:00` + (start + dur > 24 ? " (след. день)" : "");

export const WD = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
export const WDF = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
export const MON = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
export const MONF = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
export const dateLong = (k: string) => { const d = parseDate(k); return `${d.getDate()} ${MONF[d.getMonth()]}, ${WDF[d.getDay()]}`; };

export function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10, m100 = n % 100;
  return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? few : many;
}
export const hoursWord = (n: number) => plural(n, "час", "часа", "часов");

export function normPhone(v: string) {
  let d = String(v || "").replace(/\D/g, "");
  if (d.length === 11 && d[0] === "8") d = "7" + d.slice(1);
  if (d.length === 10) d = "7" + d;
  return d;
}
export const fmtPhone = (d: string) =>
  d && d.length === 11 ? `+7 ${d.slice(1, 4)} ${d.slice(4, 7)} ${d.slice(7, 9)} ${d.slice(9, 11)}` : d ? "+" + d : "";
// Маска ввода: +7 701 234 56 78
export function maskPhone(v: string) {
  const d = normPhone(v).slice(0, 11);
  if (d.length < 2) return v.replace(/[^\d+\s]/g, "");
  const p = d.slice(1);
  return "+7 " + [p.slice(0, 3), p.slice(3, 6), p.slice(6, 8), p.slice(8, 10)].filter(Boolean).join(" ");
}
export const waLink = (num: string, text: string) => `https://wa.me/${normPhone(num)}?text=${encodeURIComponent(text)}`;

export const STATUS: Record<Status, string> = {
  new: "Новая", confirmed: "Подтверждена", done: "Завершена", cancelled: "Отменена", blocked: "Время закрыто"
};
export const ACTIVE: Status[] = ["new", "confirmed", "blocked"];

export function busyHours(busy: Busy[], room: string) {
  const s = new Set<number>();
  busy.filter(b => b.room === room).forEach(b => { const a = absStart(b); for (let k = 0; k < b.dur; k++) s.add(a + k); });
  return s;
}
export function rangeFree(set: Set<number>, date: string, start: number, dur: number) {
  const base = dayNum(date) * 24, now = nowAbs();
  for (let k = 0; k < dur; k++) { const a = base + start + k; if (a <= now || set.has(a)) return false; }
  return true;
}

export function bookingMessage(site: Site, b: Pick<Booking, "id" | "room" | "date" | "start" | "dur" | "guests" | "extras" | "total" | "name" | "phone" | "comment">) {
  const r = site.rooms.find(x => x.id === b.room);
  const ex = site.extras.filter(e => b.extras.includes(e.id)).map(e => e.name).join(", ") || "—";
  return `*Новая бронь — ${site.brand.name}*\n` +
    `Сауна: ${r ? r.name : b.room}\nДата: ${dmy(b.date)}\nВремя: ${timeRange(b.start, b.dur)} (${b.dur} ч)\n` +
    `Гостей: ${b.guests}\nДоп.: ${ex}\nСумма: ${money(b.total)}\n\n` +
    `Имя: ${b.name}\nТелефон: ${fmtPhone(b.phone)}\n` + (b.comment ? `Комментарий: ${b.comment}\n` : "") + `№ ${b.id}`;
}

// Сжимает фото перед загрузкой
export function resizeImage(file: File, max = 1600, q = 0.82): Promise<Blob> {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob(b => (b ? res(b) : rej(new Error("Не удалось обработать фото"))), "image/jpeg", q);
    };
    img.onerror = () => rej(new Error("Не удалось прочитать файл изображения"));
    img.src = url;
  });
}

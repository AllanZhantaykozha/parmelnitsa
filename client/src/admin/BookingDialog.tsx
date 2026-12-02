import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError, api } from "../lib/api";
import type { Booking, Status } from "../lib/types";
import { fmtPhone, maskPhone, money, normPhone, pad, today } from "../lib/util";
import { useAdmin, type Preset } from "./context";
import { Checkbox } from "../ui/Checkbox";
import { DatePicker } from "../ui/DatePicker";
import { NumberInput } from "../ui/NumberInput";
import { Select } from "../ui/Select";
import { statusOptions } from "./BookingTable";

export default function BookingDialog({ booking, preset, onClose, onError }: {
  booking: Booking | null; preset?: Preset; onClose: () => void; onError: (e: unknown) => void;
}) {
  const { site, reload, toast } = useAdmin();
  const isNew = !booking;
  const ref = useRef<HTMLDialogElement>(null);
  // Автоматический расчёт суммы, пока админ не ввёл её вручную
  const auto = (room: string, dur: number, extras: string[]) => {
    const r = site.rooms.find(x => x.id === room);
    return (r ? r.price : 0) * dur + site.extras.filter(e => extras.includes(e.id)).reduce((a, e) => a + e.price, 0);
  };
  const [f, setF] = useState(() => {
    if (booking) return { ...booking, phone: fmtPhone(booking.phone) };
    const n = { room: site.rooms[0].id, date: today(), start: 18, dur: 2, guests: 2, extras: [] as string[], total: 0,
      name: "", phone: "", comment: "", status: "confirmed" as Status, source: "admin", ...preset };
    return { ...n, total: auto(n.room, n.dur, n.extras) };
  });
  const [manualTotal, setManualTotal] = useState(!isNew);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const blocked = f.status === "blocked";

  useEffect(() => { if (ref.current && !ref.current.open) ref.current.showModal(); }, []);

  const set = (patch: Partial<typeof f>) => setF(prev => {
    const n = { ...prev, ...patch };
    if (!manualTotal && ("room" in patch || "dur" in patch || "extras" in patch)) n.total = auto(n.room, n.dur, n.extras);
    return n;
  });

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr("");
    const phone = blocked ? "" : normPhone(f.phone);
    if (!f.date) return setErr("Укажите дату.");
    if (!(f.dur >= 1 && f.dur <= 24)) return setErr("Длительность — от 1 до 24 часов.");
    if (!blocked && f.name.trim().length < 2) return setErr("Укажите имя клиента.");
    if (!blocked && phone && phone.length !== 11) return setErr("Телефон должен содержать 11 цифр.");
    const rec = {
      room: f.room, date: f.date, start: Number(f.start), dur: Number(f.dur), status: f.status,
      guests: blocked ? 0 : Number(f.guests) || 1, total: blocked ? 0 : Number(f.total) || 0, extras: blocked ? [] : f.extras,
      name: blocked ? "" : f.name.trim(), phone, comment: f.comment.trim(), source: f.source || "admin"
    };
    setBusy(true);
    try {
      if (isNew) await api.createBooking(rec); else await api.updateBooking(booking!.id, rec);
      await reload();
      toast(isNew ? (blocked ? "Время закрыто" : "Бронь создана") : "Бронь сохранена");
      onClose();
    } catch (x) {
      if (x instanceof ApiError && x.slotTaken) setErr("Это время пересекается с другой бронью в этой сауне.");
      else if (x instanceof ApiError && x.status === 401) onError(x);
      else setErr((x as Error).message);
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!confirm("Удалить бронь безвозвратно? Обычно лучше поставить статус «Отменена».")) return;
    try { await api.deleteBooking(booking!.id); await reload(); toast("Бронь удалена"); onClose(); }
    catch (x) { setErr((x as Error).message); }
  };

  return (
    <dialog ref={ref} className="dlg" onClose={onClose}>
      <form onSubmit={submit}>
        <h3>{isNew ? "Новая бронь" : "Бронь № " + booking!.id}</h3>
        <div className="grid2">
          <label className="f"><span>Сауна</span>
            <Select value={f.room} onChange={v => set({ room: v })} options={site.rooms.map(r => ({ value: r.id, label: r.name, hint: `${money(r.price)}/час` }))} />
          </label>
          <label className="f"><span>Статус</span>
            <Select value={f.status} onChange={v => set({ status: v })} options={statusOptions} />
          </label>
        </div>
        <div className="grid3">
          <label className="f"><span>Дата</span><DatePicker value={f.date} onChange={v => set({ date: v })} label="Дата" /></label>
          <label className="f"><span>Начало</span>
            <Select value={f.start} onChange={v => set({ start: v })} options={Array.from({ length: 24 }, (_, h) => ({ value: h, label: `${pad(h)}:00` }))} />
          </label>
          <div className="f"><span>Часов</span><NumberInput label="Часов" min={1} max={24} value={f.dur} onChange={v => set({ dur: Number(v) || 1 })} /></div>
        </div>
        {!blocked && (
          <>
            <div className="grid2">
              <label className="f"><span>Имя клиента</span><input value={f.name} onChange={e => set({ name: e.target.value })} /></label>
              <label className="f"><span>Телефон</span><input type="tel" placeholder="+7 7__ ___ __ __" value={f.phone} onChange={e => set({ phone: maskPhone(e.target.value) })} /></label>
            </div>
            <div className="grid2">
              <div className="f"><span>Гостей</span><NumberInput label="Гостей" min={1} max={50} value={f.guests} onChange={v => set({ guests: Number(v) || 1 })} /></div>
              <div className="f"><span>Сумма, ₸</span>
                <NumberInput label="Сумма" min={0} step={500} value={f.total} onChange={v => { setManualTotal(true); set({ total: Number(v) || 0 }); }} />
                <small>Считается автоматически, можно изменить</small>
              </div>
            </div>
            <div className="ex-list">
              {site.extras.map(e => (
                <Checkbox key={e.id} className="chk" checked={f.extras.includes(e.id)}
                  onChange={() => set({ extras: f.extras.includes(e.id) ? f.extras.filter(x => x !== e.id) : [...f.extras, e.id] })}>
                  {e.name} ({money(e.price)})
                </Checkbox>
              ))}
            </div>
          </>
        )}
        <label className="f"><span>{blocked ? "Причина (видно только в админке)" : "Комментарий"}</span>
          <textarea rows={2} value={f.comment} onChange={e => set({ comment: e.target.value })} />
        </label>
        <p className="err" role="alert">{err}</p>
        <div className="foot">
          {!isNew && <button className="btn btn-danger" type="button" onClick={remove}>Удалить</button>}
          <button className="btn btn-ghost" type="button" onClick={onClose}>Отмена</button>
          <button className="btn btn-main" type="submit" disabled={busy}>{isNew ? (blocked ? "Закрыть время" : "Создать бронь") : "Сохранить"}</button>
        </div>
      </form>
    </dialog>
  );
}

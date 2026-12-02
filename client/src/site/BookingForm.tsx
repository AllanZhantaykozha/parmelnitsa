import { useEffect, useRef, useState } from "react";
import { ApiError, api } from "../lib/api";
import type { Busy, Room, Site } from "../lib/types";
import {
  MON, MONF, WD, addDays, bookingMessage, busyHours, dayNum, dmy, hoursWord, maskPhone, money,
  normPhone, nowAbs, pad, parseDate, rangeFree, timeRange, today, waLink
} from "../lib/util";
import { Icon } from "./icons";

export type Sel = { room: string; date: string; dur: number; start: number | null; guests: number; extras: string[] };
type Done = { id: string; total: number; wa: string; room: string; date: string; start: number; dur: number; guests: number };

const CONTACT_KEY = "pm_contact";

export default function BookingForm({ site, rooms, busy, sel, setSel, notice, setNotice, onBooked }: {
  site: Site; rooms: Room[]; busy: Busy[]; sel: Sel; setSel: (s: Sel) => void;
  notice: string; setNotice: (s: string) => void; onBooked: () => void;
}) {
  const saved = (() => { try { return JSON.parse(localStorage.getItem(CONTACT_KEY) || "null"); } catch { return null; } })();
  const [name, setName] = useState<string>(saved?.name || "");
  const [phone, setPhone] = useState<string>(saved?.phone ? maskPhone(saved.phone) : "");
  const [comment, setComment] = useState("");
  const [remember, setRemember] = useState(true);
  const [formErr, setFormErr] = useState("");
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const nameRef = useRef<HTMLInputElement>(null), phoneRef = useRef<HTMLInputElement>(null), closeRef = useRef<HTMLButtonElement>(null);

  const room = rooms.find(r => r.id === sel.room) || rooms[0];
  const extras = site.extras.filter(e => e.active);
  const set = busyHours(busy, room?.id || "");
  const total = room ? room.price * sel.dur + extras.filter(e => sel.extras.includes(e.id)).reduce((a, e) => a + Number(e.price), 0) : 0;
  const ready = sel.start !== null;

  useEffect(() => {
    if (!done) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setDone(null); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [done]);

  if (!room) return <section className="block book" id="book"><div className="container"><h2 className="h2">Бронирование</h2><p className="muted">Сейчас нет саун, доступных для бронирования. Позвоните нам: {site.brand.phone}</p></div></section>;

  const pickDur = (h: number) => {
    if (sel.start !== null && !rangeFree(set, sel.date, sel.start, h)) {
      setSel({ ...sel, dur: h, start: null }); setNotice(`Выбранное время не вмещает ${h} ${hoursWord(h)} — выберите другое начало.`);
    } else setSel({ ...sel, dur: h });
  };
  const pickStart = (h: number) => {
    if (rangeFree(set, sel.date, h, sel.dur)) { setSel({ ...sel, start: h }); setNotice(""); }
    else { setSel({ ...sel, start: null }); setNotice(`С ${pad(h)}:00 нет ${sel.dur} свободных часов подряд. Выберите другое время или меньше часов.`); }
  };
  const toggleExtra = (id: string) => setSel({ ...sel, extras: sel.extras.includes(id) ? sel.extras.filter(x => x !== id) : [...sel.extras, id] });

  const submit = async () => {
    const digits = normPhone(phone);
    setFormErr("");
    if (name.trim().length < 2) { setFormErr("Укажите имя."); nameRef.current?.focus(); return; }
    if (digits.length !== 11) { setFormErr("Проверьте номер телефона: нужно 11 цифр, например +7 701 234 56 78."); phoneRef.current?.focus(); return; }
    if (sel.start === null || !rangeFree(set, sel.date, sel.start, sel.dur)) { setNotice("Это время уже занято, выберите другое."); return; }
    try { remember ? localStorage.setItem(CONTACT_KEY, JSON.stringify({ name: name.trim(), phone: digits })) : localStorage.removeItem(CONTACT_KEY); } catch { /* приватный режим */ }

    setSending(true);
    const input = { room: room.id, date: sel.date, start: sel.start, dur: sel.dur, guests: sel.guests, extras: sel.extras, name: name.trim(), phone: digits, comment: comment.trim() };
    try {
      const r = await api.createBooking(input);
      const wa = waLink(site.brand.whatsapp, bookingMessage(site, { ...input, id: r.id, total: r.total }));
      if (site.booking.whatsappOnSubmit) window.open(wa, "_blank");
      setDone({ id: r.id, total: r.total, wa, room: room.name, date: sel.date, start: sel.start, dur: sel.dur, guests: sel.guests });
      setSel({ ...sel, start: null }); setComment("");
      onBooked();
    } catch (e) {
      if (e instanceof ApiError && e.slotTaken) {
        setSel({ ...sel, start: null }); onBooked();
        setNotice("Это время только что заняли. Выберите другое.");
        document.getElementById("slotPick")?.scrollIntoView({ block: "center" });
      } else setFormErr((e as Error).message + " Можно позвонить нам: " + site.brand.phone);
    } finally { setSending(false); }
  };

  const d = parseDate(sel.date), base = dayNum(sel.date) * 24, now = nowAbs();
  const exNames = extras.filter(e => sel.extras.includes(e.id)).map(e => e.name).join(", ");

  return (
    <section className="block book" id="book">
      <div className="container">
        <h2 className="h2">Бронирование</h2>
        <div className="book-grid">
          <form className="steps" noValidate onSubmit={e => { e.preventDefault(); submit(); }}>
            <fieldset>
              <legend><span className="n">1</span>Сауна</legend>
              <div className="seg">
                {rooms.map(x => (
                  <button key={x.id} type="button" className={"opt" + (x.id === room.id ? " sel" : "")} aria-pressed={x.id === room.id}
                    onClick={() => { const ok = sel.start !== null && rangeFree(busyHours(busy, x.id), sel.date, sel.start, sel.dur); setSel({ ...sel, room: x.id, start: ok ? sel.start : null, guests: Math.min(sel.guests, x.max) }); }}>
                    {x.name}<small>{money(x.price)}/час · до {x.max} гостей</small>
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend><span className="n">2</span>Дата</legend>
              <div className="dates">
                {Array.from({ length: site.booking.daysAhead }, (_, i) => {
                  const k = addDays(today(), i), dd = parseDate(k);
                  return (
                    <button key={k} type="button" className={"opt" + (k === sel.date ? " sel" : "")} aria-pressed={k === sel.date}
                      onClick={() => { setSel({ ...sel, date: k, start: null }); setNotice(""); }}>
                      <small>{i === 0 ? "Сегодня" : i === 1 ? "Завтра" : WD[dd.getDay()]}</small><b>{dd.getDate()}</b><small>{MON[dd.getMonth()]}</small>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <fieldset>
              <legend><span className="n">3</span>Сколько часов</legend>
              <div className="seg">
                {site.booking.durations.map(h => (
                  <button key={h} type="button" className={"opt" + (h === sel.dur ? " sel" : "")} aria-pressed={h === sel.dur} onClick={() => pickDur(h)}>
                    {h} {hoursWord(h)}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend><span className="n">4</span>Время начала</legend>
              <div className="slots" id="slotPick">
                {Array.from({ length: 24 }, (_, h) => {
                  const a = base + h, off = a <= now || set.has(a);
                  const cls = h === sel.start ? " sel" : sel.start !== null && h > sel.start && h < sel.start + sel.dur ? " range" : "";
                  return <button key={h} type="button" className={"slot" + cls} disabled={off} onClick={() => pickStart(h)}>{pad(h)}:00</button>;
                })}
              </div>
              <p className="err" role="alert">{notice}</p>
            </fieldset>

            <fieldset>
              <legend><span className="n">5</span>Гости и дополнительно</legend>
              <div className="counter">
                <span>Гостей</span>
                <div className="counter-c">
                  <button type="button" aria-label="Меньше гостей" onClick={() => sel.guests > 1 && setSel({ ...sel, guests: sel.guests - 1 })}>−</button>
                  <output aria-live="polite">{sel.guests}</output>
                  <button type="button" aria-label="Больше гостей" onClick={() => sel.guests < room.max && setSel({ ...sel, guests: sel.guests + 1 })}>+</button>
                </div>
                <small>максимум {room.max}</small>
              </div>
              <div className="extras">
                {extras.map(e => (
                  <label className="extra" key={e.id}>
                    <input type="checkbox" checked={sel.extras.includes(e.id)} onChange={() => toggleExtra(e.id)} />
                    <span>{e.name} · <b>{money(e.price)}</b><small>{e.note}</small></span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend><span className="n">6</span>Контакты</legend>
              <div className="two">
                <label className="f"><span>Имя</span><input ref={nameRef} value={name} onChange={e => setName(e.target.value)} autoComplete="name" placeholder="Как к вам обращаться" /></label>
                <label className="f"><span>Телефон</span><input ref={phoneRef} value={phone} onChange={e => setPhone(maskPhone(e.target.value))} type="tel" autoComplete="tel" placeholder="+7 7__ ___ __ __" /></label>
              </div>
              <label className="f"><span>Комментарий</span><textarea rows={2} value={comment} onChange={e => setComment(e.target.value)} placeholder="Необязательно" /></label>
              <label className="check"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} /> Запомнить имя и телефон на этом устройстве</label>
              <p className="err" role="alert">{formErr}</p>
            </fieldset>
          </form>

          <aside className="summary" id="summary" aria-live="polite">
            <h3>Ваша бронь</h3>
            <dl>
              <dt>Сауна</dt><dd>{room.name}</dd>
              <dt>Дата</dt><dd>{d.getDate()} {MONF[d.getMonth()]}, {WD[d.getDay()].toLowerCase()}</dd>
              <dt>Время</dt><dd>{ready ? timeRange(sel.start!, sel.dur) : "не выбрано"}</dd>
              <dt>Часов</dt><dd>{sel.dur} × {money(room.price)}</dd>
              <dt>Гостей</dt><dd>{sel.guests}</dd>
              {exNames && <><dt>Доп.</dt><dd>{exNames}</dd></>}
            </dl>
            <div className="total"><span>Итого</span><b>{ready ? money(total) : "—"}</b></div>
            <button className="btn btn-main" type="button" disabled={!ready || sending} onClick={submit}>{sending ? "Отправляем…" : "Отправить заявку"}</button>
            <p className="note">Оплата на месте. Администратор подтвердит бронь в WhatsApp.</p>
          </aside>
        </div>
      </div>

      <div className="mbar">
        <div><small>{ready ? `${room.name}, ${timeRange(sel.start!, sel.dur)}` : "Выберите время"}</small><b>{ready ? money(total) : "—"}</b></div>
        <a className="btn btn-main" href={ready ? "#summary" : "#book"}>{ready ? "Оформить" : "Забронировать"}</a>
      </div>

      {done && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="mTitle" onClick={e => e.target === e.currentTarget && setDone(null)}>
          <div className="box">
            <div className="ok"><Icon name="check" /></div>
            <h3 id="mTitle">Заявка отправлена</h3>
            <p className="muted">Администратор подтвердит бронь в WhatsApp. Если сообщение не открылось автоматически, нажмите «Отправить в WhatsApp».</p>
            <dl>
              <dt>Сауна</dt><dd>{done.room}</dd><dt>Дата</dt><dd>{dmy(done.date)}</dd>
              <dt>Время</dt><dd>{timeRange(done.start, done.dur)}</dd><dt>Гостей</dt><dd>{done.guests}</dd>
              <dt>Сумма</dt><dd><b>{money(done.total)}</b></dd><dt>Номер</dt><dd>{done.id}</dd>
            </dl>
            <div className="m-btns">
              <button ref={closeRef} className="btn btn-ghost" type="button" onClick={() => setDone(null)}>Готово</button>
              <a className="btn btn-main" href={done.wa} target="_blank" rel="noopener">Отправить в WhatsApp</a>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

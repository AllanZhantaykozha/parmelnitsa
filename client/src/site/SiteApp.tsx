import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../lib/api";
import type { Busy, Site } from "../lib/types";
import { addDays, busyHours, normPhone, rangeFree, today } from "../lib/util";
import { About, Contacts, Hero, Reviews, Rooms } from "./Sections";
import BookingForm, { type Sel } from "./BookingForm";

export default function SiteApp() {
  const [site, setSite] = useState<Site | null>(null);
  const [busy, setBusy] = useState<Busy[]>([]);
  const [error, setError] = useState("");
  const [sel, setSel] = useState<Sel>({ room: "", date: today(), dur: 2, start: null, guests: 2, extras: [] });
  const [notice, setNotice] = useState("");

  const loadBusy = useCallback(async (s: Site) => {
    const t = today();
    try { setBusy(await api.busy(addDays(t, -1), addDays(t, s.booking.daysAhead + 1))); }
    catch { /* расписание обновится при следующей попытке */ }
  }, []);

  useEffect(() => {
    api.site().then(s => {
      setSite(s);
      document.title = `${s.brand.name} — сауны в Кокшетау, онлайн-бронирование`;
      const first = s.rooms.find(r => r.active);
      setSel(v => ({ ...v, room: first ? first.id : "", dur: s.booking.durations[0] || 2 }));
      loadBusy(s);
    }).catch(e => setError(e.message));
  }, [loadBusy]);

  // Обновляем занятость раз в минуту
  useEffect(() => {
    if (!site) return;
    const t = setInterval(() => loadBusy(site), 60000);
    return () => clearInterval(t);
  }, [site, loadBusy]);

  const rooms = useMemo(() => (site ? site.rooms.filter(r => r.active) : []), [site]);

  // На телефоне сразу показываем сетку времени, на компьютере — начало формы (итог виден сбоку)
  const goBook = (toSlots = false) => {
    const id = toSlots && matchMedia("(max-width: 720px)").matches ? "slotPick" : "book";
    document.getElementById(id)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: id === "slotPick" ? "center" : "start" });
  };

  // Клик по свободному часу в живом расписании
  const pickHour = (room: string, hour: number) => {
    if (!site) return;
    const set = busyHours(busy, room), date = today();
    let dur = sel.dur;
    if (!rangeFree(set, date, hour, dur)) {
      const fit = site.booking.durations.filter(d => rangeFree(set, date, hour, d));
      if (fit.length) dur = Math.max(...fit);
    }
    const ok = rangeFree(set, date, hour, dur);
    const max = rooms.find(r => r.id === room)?.max ?? sel.guests;
    setSel({ ...sel, room, date, dur, start: ok ? hour : null, guests: Math.min(sel.guests, max) });
    setNotice(ok ? "" : `С ${String(hour).padStart(2, "0")}:00 нет ${dur} свободных часов подряд.`);
    goBook(true);
  };
  const pickRoom = (room: string) => {
    const max = rooms.find(r => r.id === room)?.max ?? sel.guests;
    const ok = sel.start !== null && rangeFree(busyHours(busy, room), sel.date, sel.start, sel.dur);
    setSel({ ...sel, room, start: ok ? sel.start : null, guests: Math.min(sel.guests, max) });
    goBook();
  };

  if (error) return <div className="state"><h1>Сайт временно недоступен</h1><p>{error}</p><button className="btn btn-main" onClick={() => location.reload()}>Обновить страницу</button></div>;
  if (!site) return <div className="state" aria-busy="true"><p>Загружаем расписание…</p></div>;

  const b = site.brand;
  return (
    <>
      <header className="nav">
        <div className="container nav-in">
          <a className="logo" href="#top">{b.name}</a>
          <nav className="links" aria-label="Разделы">
            <a href="#rooms">Сауны</a>
            <a href="#about">О нас</a>
            {site.reviews.length > 0 && <a href="#reviews">Отзывы</a>}
            <a href="#contacts">Контакты</a>
          </nav>
          <a className="nav-phone" href={"tel:+" + normPhone(b.phone)}>{b.phone}</a>
          <a className="btn btn-light" href="#book">Забронировать</a>
          <a className="nav-call" href={"tel:+" + normPhone(b.phone)} aria-label={"Позвонить: " + b.phone}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 3.5h2.6l1.4 4-2 1.3a12 12 0 006.6 6.6l1.3-2 4 1.4v2.6a2 2 0 01-2.1 2A17 17 0 014.5 5.6a2 2 0 012.1-2.1z" /></svg>
          </a>
        </div>
      </header>
      <main id="top">
        <Hero site={site} rooms={rooms} busy={busy} onPick={pickHour} />
        <Rooms rooms={rooms} onBook={pickRoom} />
        <About site={site} />
        <BookingForm site={site} rooms={rooms} busy={busy} sel={sel} setSel={setSel}
          notice={notice} setNotice={setNotice} onBooked={() => loadBusy(site)} />
        <Reviews site={site} />
        <Contacts site={site} />
      </main>
      <footer className="foot">
        <div className="container foot-in">
          <span>{b.name}</span>
          <span>{b.city}, {b.address} · {b.phone}</span>
          <span className="foot-hours">{b.hours}</span>
        </div>
      </footer>
    </>
  );
}

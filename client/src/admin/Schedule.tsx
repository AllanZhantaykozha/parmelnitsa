import { useEffect, useRef, useState } from "react";
import type { Status } from "../lib/types";
import { absStart, addDays, dateLong, dayNum, nowAbs, pad, timeRange, today } from "../lib/util";
import { StatusBadge, useAdmin } from "./context";
import { PageHead } from "./PageHead";
import BookingTable from "./BookingTable";
import { DatePicker } from "../ui/DatePicker";

export default function Schedule() {
  const { site, bookings, openBooking } = useAdmin();
  const [k, setK] = useState(today());
  const schedRef = useRef<HTMLDivElement>(null);

  // На узком экране сетка прокручивается — сразу показываем текущий час (для сегодняшнего дня)
  useEffect(() => {
    const el = schedRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    const hour = k === today() ? new Date().getHours() : 10;
    el.scrollLeft = Math.max(0, (el.scrollWidth - 92) * hour / 24 - 40);
  }, [k]);
  const base = dayNum(k) * 24, now = nowAbs();
  const dayList = bookings
    .filter(b => b.status !== "cancelled" && absStart(b) < base + 24 && absStart(b) + b.dur > base)
    .sort((a, b) => absStart(a) - absStart(b));

  return (
    <>
      <PageHead title="Расписание">
        <div className="daynav">
          <button className="icon-btn" type="button" aria-label="Предыдущий день" onClick={() => setK(addDays(k, -1))}>‹</button>
          <DatePicker label="Дата" value={k} onChange={setK} />
          <button className="icon-btn" type="button" aria-label="Следующий день" onClick={() => setK(addDays(k, 1))}>›</button>
          <button className="btn btn-ghost" type="button" onClick={() => setK(today())}>Сегодня</button>
        </div>
      </PageHead>
      <div className="view">
        <div className="sched">
          <h2 style={{ fontSize: 16, fontWeight: 600, marginBottom: 14 }}>{dateLong(k)}</h2>
          <div className="sched-scroll" ref={schedRef}>
          {site.rooms.map(r => (
            <div className="srow" key={r.id}>
              <b>{r.name}</b>
              <div className="sgrid">
                {Array.from({ length: 24 }, (_, h) => (
                  <button key={h} type="button" className={"h" + (base + h <= now ? " past" : "")} style={{ gridColumn: h + 1 }}
                    title={`${pad(h)}:00`} aria-label={`${r.name}, ${pad(h)}:00 — добавить бронь`}
                    onClick={() => openBooking(null, { room: r.id, date: k, start: h })} />
                ))}
                {dayList.filter(b => b.room === r.id).map(b => {
                  const s = Math.max(0, absStart(b) - base), e = Math.min(24, absStart(b) + b.dur - base);
                  return (
                    <button key={b.id} type="button" className={"blk s-" + b.status} style={{ gridColumn: `${s + 1} / ${e + 1}` }}
                      title={`${timeRange(b.start, b.dur)} ${b.name || b.comment}`} onClick={() => openBooking(b)}>
                      {b.status === "blocked" ? "Закрыто" : b.name}<small>{timeRange(b.start, b.dur)}</small>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <div className="saxis"><span /><div>{Array.from({ length: 24 }, (_, h) => <span key={h}>{h % 3 === 0 ? pad(h) : ""}</span>)}</div></div>
          </div>
          <div className="legend">
            {(["new", "confirmed", "done", "blocked"] as Status[]).map(s => <StatusBadge key={s} s={s} />)}
            <span className="muted">Нажмите на пустой час, чтобы добавить бронь или закрыть время</span>
          </div>
        </div>
        <div className="panel" style={{ marginTop: 16 }}>
          <h2>Брони на этот день</h2>
          {dayList.length ? <BookingTable list={dayList} compact /> : <div className="empty">На этот день броней нет.</div>}
        </div>
      </div>
    </>
  );
}

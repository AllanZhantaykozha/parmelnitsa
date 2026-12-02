import { useState } from "react";
import { Link } from "react-router-dom";
import { absStart, addDays, dkey, dmy, money, nowAbs, pad, plural, today } from "../lib/util";
import { useAdmin } from "./context";
import { PageHead } from "./PageHead";
import BookingTable from "./BookingTable";

export default function Overview() {
  const { site, bookings } = useAdmin();
  const [N, setN] = useState(30);
  const to = today(), from = addDays(to, -(N - 1));

  // Статистика считается по дню поступления заявки — новая заявка сразу видна в цифрах
  const createdDay = (iso?: string) => (iso ? dkey(new Date(iso)) : "");
  const inP = bookings.filter(b => b.status !== "blocked" && createdDay(b.created_at) >= from && createdDay(b.created_at) <= to);
  const live = inP.filter(b => b.status !== "cancelled");
  const paid = inP.filter(b => b.status === "confirmed" || b.status === "done");
  const revenue = paid.reduce((a, b) => a + b.total, 0);
  const roomsN = site.rooms.filter(r => r.active).length || 1;
  const cancelled = inP.length - live.length;
  const newOnes = bookings.filter(b => b.status === "new" && b.date >= to);

  // Загрузка на ближайшие 7 дней: занятые часы от текущего часа
  const now = nowAbs(), horizon = now + 7 * 24;
  const hours = bookings.filter(b => b.status === "new" || b.status === "confirmed" || b.status === "blocked").reduce((a, b) => {
    const s = Math.max(absStart(b), now), e = Math.min(absStart(b) + b.dur, horizon);
    return a + Math.max(0, e - s);
  }, 0);
  const capacity = roomsN * 7 * 24;

  const days = Array.from({ length: N }, (_, i) => {
    const k = addDays(from, i), l = live.filter(b => createdDay(b.created_at) === k);
    return { k, n: l.length, sum: l.reduce((a, b) => a + b.total, 0) };
  });
  const maxD = Math.max(1, ...days.map(d => d.n));
  const hrs = Array(24).fill(0) as number[];
  live.forEach(b => hrs[b.start]++);
  const maxH = Math.max(1, ...hrs);
  const byRoom = site.rooms.map(r => ({ name: r.name, sum: paid.filter(b => b.room === r.id).reduce((a, b) => a + b.total, 0) }));
  const maxR = Math.max(1, ...byRoom.map(r => r.sum));
  const byEx = site.extras.map(e => ({ name: e.name, n: paid.filter(b => b.extras.includes(e.id)).length }));
  const maxE = Math.max(1, ...byEx.map(e => e.n));
  const upcoming = bookings.filter(b => b.date >= to && (b.status === "new" || b.status === "confirmed"))
    .sort((a, b) => absStart(a) - absStart(b)).slice(0, 8);

  return (
    <>
      <PageHead title="Обзор">
        <div className="seg" role="group" aria-label="Период">
          {[[7, "7 дней"], [30, "30 дней"], [90, "90 дней"]].map(([v, t]) => (
            <button key={v} type="button" className={v === N ? "on" : ""} onClick={() => setN(v as number)}>{t}</button>
          ))}
        </div>
      </PageHead>
      <div className="view">
        {newOnes.length > 0 && (
          <div className="alert">
            <span><b>{newOnes.length} {plural(newOnes.length, "новая заявка ждёт", "новые заявки ждут", "новых заявок ждут")} подтверждения</b></span>
            <Link className="btn btn-main" to="/bookings?status=new">Посмотреть</Link>
          </div>
        )}
        <div className="kpis">
          <div className="kpi"><span>Заявок</span><b>{inP.length}</b><small>поступило за {N} дн.</small></div>
          <div className="kpi"><span>Выручка</span><b>{money(revenue)}</b><small>подтверждённые и завершённые</small></div>
          <div className="kpi"><span>Средний чек</span><b>{money(paid.length ? revenue / paid.length : 0)}</b><small>{paid.length} оплачиваемых броней</small></div>
          <div className="kpi"><span>Загрузка саун</span><b>{Math.round(hours / capacity * 100)}%</b><small>ближайшие 7 дней: {hours} ч из {capacity}</small></div>
          <div className="kpi"><span>Отмены</span><b>{inP.length ? Math.round(cancelled / inP.length * 100) : 0}%</b><small>{cancelled} из {inP.length}</small></div>
        </div>
        {bookings.length === 0 ? (
          <div className="panel"><div className="empty">Броней пока нет. Как только гости начнут бронировать на сайте, здесь появится статистика.</div></div>
        ) : (
          <>
            <div className="panel">
              <h2>Заявки по дням <small>когда поступили, без отменённых</small></h2>
              <div className="bars">{days.map(d => <div key={d.k} className={"bar" + (d.k === to ? " alt" : "")} style={{ height: `${d.n / maxD * 100}%` }} title={`${dmy(d.k)}: ${d.n} брон., ${money(d.sum)}`} />)}</div>
              <div className="bars-x"><span>{dmy(from)}</span><span>{dmy(to)}</span></div>
            </div>
            <div className="grid2">
              <div className="panel">
                <h2>Популярное время начала</h2>
                <div className="bars" style={{ height: 140 }}>{hrs.map((n, h) => <div key={h} className="bar" style={{ height: `${n / maxH * 100}%` }} title={`${pad(h)}:00 — ${n} брон.`} />)}</div>
                <div className="bars-x"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>23:00</span></div>
              </div>
              <div className="panel">
                <h2>Выручка по саунам</h2>
                {byRoom.map(r => <div className="hbar" key={r.name}><span>{r.name}</span><div className="track"><div className="fill" style={{ width: `${r.sum / maxR * 100}%` }} /></div><span className="v">{money(r.sum)}</span></div>)}
                <h2 style={{ marginTop: 22 }}>Доп. услуги <small>сколько раз заказали</small></h2>
                {byEx.map(e => <div className="hbar" key={e.name}><span>{e.name}</span><div className="track"><div className="fill" style={{ width: `${e.n / maxE * 100}%`, background: "var(--linden)" }} /></div><span className="v">{e.n}</span></div>)}
              </div>
            </div>
          </>
        )}
        <div className="panel">
          <h2>Ближайшие брони</h2>
          {upcoming.length ? <BookingTable list={upcoming} compact /> : <div className="empty">Ближайших броней нет.</div>}
        </div>
      </div>
    </>
  );
}

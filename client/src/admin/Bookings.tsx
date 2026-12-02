import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { Status } from "../lib/types";
import { STATUS, absStart, dmy, pad, today } from "../lib/util";
import { useAdmin } from "./context";
import { PageHead } from "./PageHead";
import BookingTable from "./BookingTable";

type When = "upcoming" | "today" | "past" | "all";

export default function Bookings() {
  const { site, bookings, openBooking, roomName } = useAdmin();
  const [params] = useSearchParams();
  const [q, setQ] = useState("");
  const [when, setWhen] = useState<When>("upcoming");
  const [status, setStatus] = useState(params.get("status") || "");
  const [room, setRoom] = useState("");

  const t = today(), query = q.toLowerCase().replace(/^\+/, "").trim();
  const list = bookings.filter(b =>
    (!status || b.status === status) && (!room || b.room === room) &&
    (when === "all" || (when === "upcoming" && b.date >= t) || (when === "today" && b.date === t) || (when === "past" && b.date < t)) &&
    (!query || [b.name, b.phone, b.id, b.comment].some(x => String(x || "").toLowerCase().includes(query))))
    .sort((a, b) => (when === "past" || when === "all" ? absStart(b) - absStart(a) : absStart(a) - absStart(b)));

  const exportCsv = () => {
    const head = ["Номер", "Дата", "Начало", "Часов", "Сауна", "Имя", "Телефон", "Гостей", "Доп. услуги", "Сумма", "Статус", "Комментарий", "Создана"];
    const rows = [...bookings].sort((a, b) => absStart(a) - absStart(b)).map(b => [
      b.id, dmy(b.date), pad(b.start) + ":00", b.dur, roomName(b.room), b.name, b.phone ? "+" + b.phone : "", b.guests,
      site.extras.filter(e => b.extras.includes(e.id)).map(e => e.name).join(", "), b.total, STATUS[b.status], b.comment,
      b.created_at ? new Date(b.created_at).toLocaleString("ru-RU") : ""]);
    const csv = [head, ...rows].map(r => r.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = `broni-${t}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <>
      <PageHead title="Брони">
        <button className="btn btn-ghost" type="button" onClick={exportCsv}>Скачать CSV</button>
        <button className="btn btn-main" type="button" onClick={() => openBooking(null, { date: t })}>Добавить бронь</button>
      </PageHead>
      <div className="view">
        <div className="filters">
          <input type="search" placeholder="Имя, телефон или номер брони" aria-label="Поиск" value={q} onChange={e => setQ(e.target.value)} />
          <select aria-label="Период" value={when} onChange={e => setWhen(e.target.value as When)}>
            <option value="upcoming">Предстоящие</option><option value="today">Сегодня</option>
            <option value="past">Прошедшие</option><option value="all">Все даты</option>
          </select>
          <select aria-label="Статус" value={status} onChange={e => setStatus(e.target.value)}>
            <option value="">Все статусы</option>
            {(Object.keys(STATUS) as Status[]).map(k => <option key={k} value={k}>{STATUS[k]}</option>)}
          </select>
          <select aria-label="Сауна" value={room} onChange={e => setRoom(e.target.value)}>
            <option value="">Все сауны</option>
            {site.rooms.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
          <span className="muted">Найдено: {list.length}</span>
        </div>
        {list.length
          ? <BookingTable list={list.slice(0, 300)} />
          : <div className="tbl-wrap"><div className="empty">Броней с такими условиями нет. Измените фильтры или добавьте бронь вручную.</div></div>}
      </div>
    </>
  );
}

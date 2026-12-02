import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { absStart, today } from "../lib/util";
import { exportBookingsXlsx } from "./exportXlsx";
import { useAdmin } from "./context";
import { PageHead } from "./PageHead";
import BookingTable, { statusOptions } from "./BookingTable";
import { Select } from "../ui/Select";

type When = "upcoming" | "today" | "past" | "all";

export default function Bookings() {
  const { site, bookings, openBooking, toast } = useAdmin();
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

  const [exporting, setExporting] = useState(false);
  const exportXlsx = async () => {
    setExporting(true);
    try { await exportBookingsXlsx(list, site, `broni-${t}.xlsx`); }
    catch (e) { toast("Не удалось сформировать файл: " + (e as Error).message, true); }
    setExporting(false);
  };

  return (
    <>
      <PageHead title="Брони">
        <button className="btn btn-ghost" type="button" onClick={exportXlsx} disabled={exporting || !list.length} title="Выгружаются брони, показанные по текущим фильтрам">{exporting ? "Готовим файл…" : "Скачать Excel"}</button>
        <button className="btn btn-main" type="button" onClick={() => openBooking(null, { date: t })}>Добавить бронь</button>
      </PageHead>
      <div className="view">
        <div className="filters">
          <input type="search" placeholder="Имя, телефон или номер брони" aria-label="Поиск" value={q} onChange={e => setQ(e.target.value)} />
          <Select<When> label="Период" value={when} onChange={setWhen} options={[
            { value: "upcoming", label: "Предстоящие" }, { value: "today", label: "Сегодня" },
            { value: "past", label: "Прошедшие" }, { value: "all", label: "Все даты" }]} />
          <Select<string> label="Статус" value={status} onChange={setStatus} options={[{ value: "", label: "Все статусы" }, ...statusOptions]} />
          <Select<string> label="Сауна" value={room} onChange={setRoom} options={[{ value: "", label: "Все сауны" }, ...site.rooms.map(r => ({ value: r.id, label: r.name }))]} />
          <span className="muted">Найдено: {list.length}</span>
        </div>
        {list.length
          ? <BookingTable list={list.slice(0, 300)} />
          : <div className="tbl-wrap"><div className="empty">Броней с такими условиями нет. Измените фильтры или добавьте бронь вручную.</div></div>}
      </div>
    </>
  );
}

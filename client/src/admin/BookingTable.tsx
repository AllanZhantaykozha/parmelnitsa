import { ApiError, api } from "../lib/api";
import type { Booking, Status } from "../lib/types";
import { STATUS, dmy, fmtPhone, money, timeRange, waLink } from "../lib/util";
import { useAdmin } from "./context";
import { Select } from "../ui/Select";

export const STATUS_COLORS: Record<Status, string> = { new: "#C9862B", confirmed: "#2F7D4F", done: "#7C8A85", cancelled: "#B3261E", blocked: "#3A3F3D" };
export const statusOptions = (Object.keys(STATUS) as Status[]).map(k => ({ value: k, label: STATUS[k], dot: STATUS_COLORS[k] }));

export default function BookingTable({ list, compact }: { list: Booking[]; compact?: boolean }) {
  const { site, reload, toast, openBooking, roomName } = useAdmin();

  const setStatus = async (b: Booking, s: Status) => {
    try { await api.updateBooking(b.id, { status: s }); await reload(); toast("Статус: " + STATUS[s]); }
    catch (e) { toast(e instanceof ApiError && e.slotTaken ? "Нельзя: это время уже занято другой бронью" : (e as Error).message, true); }
  };
  const message = (b: Booking) => b.status === "cancelled"
    ? `Здравствуйте, ${b.name}! К сожалению, бронь в «${site.brand.name}» на ${dmy(b.date)} ${timeRange(b.start, b.dur)} отменена. Можем предложить другое время.`
    : `Здравствуйте, ${b.name}! Ваша бронь в «${site.brand.name}» подтверждена: ${roomName(b.room)}, ${dmy(b.date)}, ${timeRange(b.start, b.dur)}. Сумма ${money(b.total)}. Ждём вас по адресу: ${site.brand.city}, ${site.brand.address}.`;

  return (
    <div className="tbl-wrap">
      <table className="bt">
        <thead>
          <tr>
            <th>Дата и время</th><th>Сауна</th><th>Клиент</th>
            {!compact && <><th>Гостей</th><th>Доп.</th></>}
            <th style={{ textAlign: "right" }}>Сумма</th><th>Статус</th><th />
          </tr>
        </thead>
        <tbody>
          {list.map(b => {
            const blocked = b.status === "blocked";
            const ex = site.extras.filter(e => b.extras.includes(e.id)).map(e => e.name).join(", ");
            return (
              <tr key={b.id}>
                <td className="bt-when"><b>{dmy(b.date)}</b><span className="sub">{timeRange(b.start, b.dur)} · {b.dur} ч</span></td>
                <td className="bt-room">{roomName(b.room)}</td>
                <td className="bt-client">{blocked ? <span className="muted">{b.comment || "Закрыто админом"}</span>
                  : <>{b.name}<span className="sub">{fmtPhone(b.phone)}</span>{b.comment && <span className="sub">«{b.comment}»</span>}</>}</td>
                {!compact && <><td className="bt-guests" data-label="Гостей">{blocked ? "" : b.guests}</td><td className="bt-extras" data-label="Доп.">{ex || <span className="muted">—</span>}</td></>}
                <td className="num bt-total">{blocked ? "" : money(b.total)}</td>
                <td className="bt-status">
                  <Select size="sm" value={b.status} label={`Статус брони ${b.id}`} options={statusOptions} onChange={v => setStatus(b, v)} />
                </td>
                <td className="bt-acts">
                  <div className="acts">
                    {!blocked && b.phone && <a className="btn btn-ghost btn-sm" href={waLink(b.phone, message(b))} target="_blank" rel="noopener" title="Написать клиенту в WhatsApp">WhatsApp</a>}
                    <button className="btn btn-ghost btn-sm" type="button" onClick={() => openBooking(b)}>Изменить</button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

import type { Booking, Site } from "../lib/types";
import { STATUS, absStart, fmtPhone } from "../lib/util";

// Excel хранит время без часового пояса, а exceljs пишет Date в UTC.
// Сдвигаем, чтобы в файле были ровно те дата и время, что видит администратор.
const excelDate = (k: string) => { const [y, m, d] = k.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const excelDateTime = (iso: string) => { const t = new Date(iso); return new Date(t.getTime() - t.getTimezoneOffset() * 60000); };

const STATUS_FILL: Record<string, string> = {
  new: "FFF6E7D2", confirmed: "FFE3F1E8", done: "FFEDEFEE", cancelled: "FFF8E1DF", blocked: "FFE4E6E5"
};

// Выгрузка броней в Excel. Библиотека подгружается только при нажатии на кнопку.
export async function exportBookingsXlsx(list: Booking[], site: Site, fileName: string) {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = site.brand.name;
  wb.created = new Date();
  const ws = wb.addWorksheet("Брони", { views: [{ state: "frozen", ySplit: 1 }] });

  const room = (id: string) => site.rooms.find(r => r.id === id)?.name || "Удалённая сауна";
  ws.columns = [
    { header: "Номер", key: "id", width: 12 },
    { header: "Дата", key: "date", width: 12, style: { numFmt: "dd.mm.yyyy" } },
    { header: "Начало", key: "start", width: 9 },
    { header: "Конец", key: "end", width: 9 },
    { header: "Часов", key: "dur", width: 8 },
    { header: "Сауна", key: "room", width: 14 },
    { header: "Имя", key: "name", width: 20 },
    { header: "Телефон", key: "phone", width: 18 },
    { header: "Гостей", key: "guests", width: 8 },
    { header: "Доп. услуги", key: "extras", width: 26 },
    { header: "Сумма, ₸", key: "total", width: 12, style: { numFmt: "#,##0" } },
    { header: "Статус", key: "status", width: 15 },
    { header: "Комментарий", key: "comment", width: 30 },
    { header: "Создана", key: "created", width: 17, style: { numFmt: "dd.mm.yyyy hh:mm" } }
  ];

  const sorted = [...list].sort((a, b) => absStart(a) - absStart(b));
  const hh = (h: number) => `${String(h % 24).padStart(2, "0")}:00`;
  for (const b of sorted) {
    const blocked = b.status === "blocked";
    const row = ws.addRow({
      id: b.id,
      date: excelDate(b.date),
      start: hh(b.start),
      end: hh(b.start + b.dur) + (b.start + b.dur > 24 ? " (+1)" : ""),
      dur: b.dur,
      room: room(b.room),
      name: blocked ? "Время закрыто" : b.name,
      phone: fmtPhone(b.phone),
      guests: blocked ? null : b.guests,
      extras: site.extras.filter(e => b.extras.includes(e.id)).map(e => e.name).join(", "),
      total: blocked ? null : b.total,
      status: STATUS[b.status],
      comment: b.comment,
      created: b.created_at ? excelDateTime(b.created_at) : null
    });
    row.getCell("status").fill = { type: "pattern", pattern: "solid", fgColor: { argb: STATUS_FILL[b.status] } };
    if (b.status === "cancelled") row.font = { color: { argb: "FF8A8F8C" } };
  }

  // Шапка
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F3B33" } };
  head.alignment = { vertical: "middle" };
  head.height = 22;
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columns.length } };

  // Итог без отменённых и закрытого времени
  const paid = sorted.filter(b => b.status !== "cancelled" && b.status !== "blocked");
  if (sorted.length) {
    ws.addRow([]);
    const total = ws.addRow({ name: `Итого броней: ${paid.length}`, dur: paid.reduce((a, b) => a + b.dur, 0), total: paid.reduce((a, b) => a + b.total, 0) });
    total.font = { bold: true };
    total.getCell("extras").value = "без отменённых";
    total.getCell("extras").font = { italic: true, color: { argb: "FF5B6964" } };
  }

  ws.eachRow(r => { r.alignment = { ...r.alignment, vertical: "top", wrapText: true }; });

  const buf = await wb.xlsx.writeBuffer();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

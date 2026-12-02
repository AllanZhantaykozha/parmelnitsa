import { useEffect, useState, type KeyboardEvent } from "react";
import { addDays, dkey, parseDate, today } from "../lib/util";
import { usePopover } from "./usePopover";

const MONTHS = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
const MONF = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const WEEK = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const fmt = (k: string) => { const d = parseDate(k); return `${d.getDate()} ${MONF[d.getMonth()]} ${d.getFullYear()}`; };
const monthKey = (k: string) => k.slice(0, 7) + "-01";
const shiftMonth = (k: string, n: number) => { const d = parseDate(k); d.setDate(1); d.setMonth(d.getMonth() + n); return dkey(d); };

export function DatePicker({ value, onChange, label }: { value: string; onChange: (v: string) => void; label?: string }) {
  const { anchor, pop, open, style, show, hide } = usePopover<HTMLButtonElement, HTMLDivElement>(380, 296);
  const [focus, setFocus] = useState(value || today());
  const [month, setMonth] = useState(monthKey(value || today()));

  const openCal = () => { const v = value || today(); setFocus(v); setMonth(monthKey(v)); show(); };
  useEffect(() => { if (open) (pop.current?.querySelector(`[data-day="${focus}"]`) as HTMLElement | null)?.focus(); }, [open, focus, month, pop]);

  const moveFocus = (k: string) => { setFocus(k); if (monthKey(k) !== month) setMonth(monthKey(k)); };
  const pick = (k: string) => { onChange(k); hide(true); };

  const onKey = (e: KeyboardEvent) => {
    const map: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (map[e.key] !== undefined) { e.preventDefault(); moveFocus(addDays(focus, map[e.key])); }
    else if (e.key === "PageUp" || e.key === "PageDown") { e.preventDefault(); moveFocus(shiftMonth(focus, e.key === "PageUp" ? -1 : 1)); }
    else if (e.key === "Escape") { e.preventDefault(); hide(true); }
  };

  // Сетка 6×7 начиная с понедельника
  const first = parseDate(month), offset = (first.getDay() + 6) % 7;
  const start = addDays(month, -offset);
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const t = today();

  return (
    <div className="ui-date">
      <button ref={anchor} type="button" className="ui-control ui-trigger" aria-haspopup="dialog" aria-expanded={open} aria-label={label ? `${label}: ${value ? fmt(value) : "не выбрана"}` : undefined}
        onClick={() => (open ? hide() : openCal())}
        onKeyDown={e => { if (e.key === "ArrowDown") { e.preventDefault(); openCal(); } }}>
        <span className="ui-value">{value ? fmt(value) : <span className="ui-ph">Выберите дату</span>}</span>
        <svg className="ui-cal-ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
      </button>
      {open && (
        <div ref={pop} className="ui-pop ui-cal" role="dialog" aria-label="Выбор даты" style={style} onKeyDown={onKey}>
          <div className="ui-cal-head">
            <button type="button" className="ui-cal-nav" aria-label="Предыдущий месяц" onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
            <b aria-live="polite">{MONTHS[first.getMonth()]} {first.getFullYear()}</b>
            <button type="button" className="ui-cal-nav" aria-label="Следующий месяц" onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
          </div>
          <div className="ui-cal-grid" role="grid">
            {WEEK.map(w => <span key={w} className="ui-cal-wd" role="columnheader">{w}</span>)}
            {days.map(k => {
              const d = parseDate(k), other = monthKey(k) !== month;
              return (
                <button key={k} type="button" data-day={k} tabIndex={k === focus ? 0 : -1}
                  className={"ui-cal-day" + (other ? " is-other" : "") + (k === t ? " is-today" : "") + (k === value ? " is-selected" : "")}
                  aria-label={fmt(k)} aria-pressed={k === value} onClick={() => pick(k)}>
                  {d.getDate()}
                </button>
              );
            })}
          </div>
          <div className="ui-cal-foot">
            <button type="button" className="ui-cal-link" onClick={() => pick(t)}>Сегодня</button>
            <button type="button" className="ui-cal-link" onClick={() => pick(addDays(t, 1))}>Завтра</button>
          </div>
        </div>
      )}
    </div>
  );
}

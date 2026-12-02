import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { dayNum, hoursWord, nowAbs, pad } from "../lib/util";

const PERIODS: Record<number, string> = { 0: "Ночь", 6: "Утро", 12: "День", 18: "Вечер" };
const periodOf = (h: number) => (h < 6 ? 0 : h < 12 ? 6 : h < 18 ? 12 : 18);

type Props = {
  date: string;
  dur: number;
  start: number | null;
  busy: Set<number>;           // занятые часы в абсолютной шкале (день × 24 + час)
  onPick: (h: number) => void;
};

/* Горизонтальная лента часов: видно, какие часы свободны, занято и где не хватает времени на выбранную длительность */
export default function TimeStrip({ date, dur, start, busy, onPick }: Props) {
  const base = dayNum(date) * 24, now = nowAbs();
  const scroller = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const free = (a: number) => a > now && !busy.has(a);
  const fits = (h: number) => { for (let k = 0; k < dur; k++) if (!free(base + h + k)) return false; return true; };
  const hours = Array.from({ length: 24 }, (_, h) => h).filter(h => base + h > now);
  // Часы следующего дня показываем, только если выбранная бронь переходит через полночь
  const overflow = start !== null ? Math.max(0, start + dur - 24) : 0;

  // Непрерывные свободные окна, куда помещается выбранная длительность
  const windows: { from: number; to: number }[] = [];
  for (const h of hours) {
    if (!free(base + h) || (h > 0 && free(base + h - 1) && hours.includes(h - 1))) continue;
    let e = base + h;
    while (free(e) && e < base + 36) e++;
    if (e - (base + h) >= dur) windows.push({ from: h, to: e - base });
  }
  // Окно, уходящее за полночь, подписываем «с 13:00» — время после него свободно до ночи
  const winLabel = (w: { from: number; to: number }) =>
    w.to > 24 ? (w.from === hours[0] ? "Свободно весь день" : `С ${pad(w.from)}:00 и позже`) : `${pad(w.from)}:00–${pad(w.to)}:00`;

  const updateEdges = () => {
    const el = scroller.current;
    if (!el) return;
    setEdges({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  };
  const scrollToHour = (h: number, smooth = true) => {
    const el = scroller.current, chip = el?.querySelector<HTMLElement>(`[data-h="${h}"]`);
    if (!el || !chip) return;
    // Положение карточки внутри ленты (offsetLeft считался бы от ячейки и всегда давал 0)
    const left = el.scrollLeft + chip.getBoundingClientRect().left - el.getBoundingClientRect().left - parseFloat(getComputedStyle(el).paddingLeft);
    el.scrollTo({ left, behavior: smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto" });
  };

  // При смене даты, длительности или выбора — показываем выбранный час или первый подходящий
  const firstFit = hours.find(fits);
  useEffect(() => {
    const target = start ?? firstFit;
    if (target !== undefined) scrollToHour(target, start !== null);
    else scroller.current?.scrollTo({ left: 0 });
    updateEdges();
  }, [date, dur, start]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    window.addEventListener("resize", updateEdges);
    return () => window.removeEventListener("resize", updateEdges);
  }, []);

  // Стрелки влево/вправо переходят между доступными часами
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const btns = Array.from(scroller.current?.querySelectorAll<HTMLButtonElement>(".ts-chip:not(:disabled)") || []);
    const i = btns.indexOf(document.activeElement as HTMLButtonElement);
    const next = btns[i + (e.key === "ArrowRight" ? 1 : -1)];
    if (next) { e.preventDefault(); next.focus(); next.scrollIntoView({ block: "nearest", inline: "nearest" }); }
  };

  if (!hours.length) return <p className="muted ts-empty">На этот день свободного времени не осталось — выберите другую дату.</p>;

  const inRange = (h: number) => start !== null && h >= start && h < start + dur;
  return (
    <div className={"ts" + (edges.left ? " can-left" : "") + (edges.right ? " can-right" : "")}>
      <div className="ts-frame">
        <button type="button" className="ts-arrow ts-prev" aria-label="Раньше" tabIndex={-1} disabled={!edges.left}
          onClick={() => scroller.current?.scrollBy({ left: -scroller.current.clientWidth * 0.8, behavior: "smooth" })}>‹</button>
        <div className="ts-scroll" ref={scroller} onScroll={updateEdges} onKeyDown={onKey} role="group" aria-label="Время начала">
          {hours.map((h, i) => {
            const taken = busy.has(base + h), ok = !taken && fits(h);
            const state = taken ? "busy" : ok ? "ok" : "short";
            const label = (i === 0 || PERIODS[h] !== undefined) ? PERIODS[periodOf(h)] : null;
            const cls = "ts-chip " + state + (h === start ? " is-start" : inRange(h) ? " is-range" : "");
            const note = h === start ? "начало" : inRange(h) ? "выбрано" : taken ? "занято" : ok ? "свободно" : `< ${dur} ${hoursWord(dur)}`;
            return (
              <div className="ts-cell" key={h}>
                {label && <span className="ts-period">{label}</span>}
                <button type="button" data-h={h} className={cls} disabled={!ok} aria-pressed={h === start}
                  aria-label={`${pad(h)}:00 — ${note}`} onClick={() => onPick(h)}>
                  <b>{pad(h)}:00</b><small>{note}</small>
                </button>
              </div>
            );
          })}
          {Array.from({ length: overflow }, (_, k) => (
            <div className="ts-cell" key={"n" + k}>
              {k === 0 && <span className="ts-period">Следующий день</span>}
              <div className="ts-chip next is-range" aria-hidden="true"><b>{pad(k)}:00</b><small>выбрано</small></div>
            </div>
          ))}
        </div>
        <button type="button" className="ts-arrow ts-next" aria-label="Позже" tabIndex={-1} disabled={!edges.right}
          onClick={() => scroller.current?.scrollBy({ left: scroller.current.clientWidth * 0.8, behavior: "smooth" })}>›</button>
      </div>

      {windows.length > 0 ? (
        <div className="ts-wins">
          <span className="muted">Подходящее время:</span>
          {windows.slice(0, 5).map(w => (
            <button key={w.from} type="button" className={"ts-win" + (start === w.from ? " on" : "")} onClick={() => onPick(w.from)}>{winLabel(w)}</button>
          ))}
        </div>
      ) : (
        <p className="muted ts-empty">На {dur} {hoursWord(dur)} подряд в этот день мест нет — выберите меньше часов или другую дату.</p>
      )}
    </div>
  );
}

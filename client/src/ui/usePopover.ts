import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";

/* Позиционирует всплывающее окно у кнопки (position: fixed — не обрезается таблицами и диалогами),
   открывается вниз или вверх, если снизу мало места; закрывается по клику снаружи, прокрутке и Esc. */
export function usePopover<A extends HTMLElement, P extends HTMLElement>(height: number, minWidth = 0) {
  const anchor = useRef<A>(null);
  const pop = useRef<P>(null);
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState<CSSProperties>({});

  const place = useCallback(() => {
    const r = anchor.current?.getBoundingClientRect();
    if (!r) return;
    const h = Math.min(height, window.innerHeight - 16);
    const up = r.bottom + h + 8 > window.innerHeight && r.top > window.innerHeight - r.bottom;
    const width = Math.max(r.width, minWidth);
    const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
    setStyle({ position: "fixed", left, width, maxHeight: up ? Math.min(h, r.top - 12) : Math.min(h, window.innerHeight - r.bottom - 12),
      ...(up ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }) });
  }, [height, minWidth]);

  const show = useCallback(() => { place(); setOpen(true); }, [place]);
  const hide = useCallback((focusAnchor = false) => { setOpen(false); if (focusAnchor) anchor.current?.focus(); }, []);

  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      const t = e.target as Node;
      if (!anchor.current?.contains(t) && !pop.current?.contains(t)) setOpen(false);
    };
    const scroll = (e: Event) => { if (!pop.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", place);
    };
  }, [open, place]);

  return { anchor, pop, open, style, show, hide };
}

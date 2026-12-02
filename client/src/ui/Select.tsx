import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { usePopover } from "./usePopover";

export type Option<T> = { value: T; label: string; hint?: string; dot?: string };

type Props<T> = {
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
  label?: string;          // доступное имя, если нет видимой подписи
  size?: "md" | "sm";
  className?: string;
  placeholder?: string;
  renderValue?: (o: Option<T> | undefined) => ReactNode;
};

const Chevron = () => <svg className="ui-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5" /></svg>;
const Tick = () => <svg className="ui-tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;

export function Select<T extends string | number>({ value, options, onChange, label, size = "md", className = "", placeholder = "Выберите", renderValue }: Props<T>) {
  const id = useId();
  const { anchor, pop, open, style, show, hide } = usePopover<HTMLButtonElement, HTMLUListElement>(300, 180);
  const cur = options.findIndex(o => o.value === value);
  const [active, setActive] = useState(Math.max(0, cur));
  const typed = useRef({ text: "", at: 0 });

  const openMenu = () => { setActive(Math.max(0, cur)); show(); };
  useEffect(() => { if (open) pop.current?.focus(); }, [open, pop]);
  useEffect(() => {
    if (open) (pop.current?.children[active] as HTMLElement | undefined)?.scrollIntoView({ block: "nearest" });
  }, [open, active, pop]);

  const choose = (i: number) => { const o = options[i]; if (o) onChange(o.value); hide(true); };

  const onButtonKey = (e: KeyboardEvent) => {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); openMenu(); }
  };
  const onListKey = (e: KeyboardEvent) => {
    const last = options.length - 1;
    const move = (i: number) => { e.preventDefault(); setActive(Math.max(0, Math.min(last, i))); };
    switch (e.key) {
      case "ArrowDown": return move(active + 1);
      case "ArrowUp": return move(active - 1);
      case "Home": return move(0);
      case "End": return move(last);
      case "PageDown": return move(active + 6);
      case "PageUp": return move(active - 6);
      case "Enter": case " ": e.preventDefault(); return choose(active);
      case "Escape": e.preventDefault(); return hide(true);
      case "Tab": return hide();
    }
    // Поиск по первым буквам
    if (e.key.length === 1) {
      const now = Date.now(), t = typed.current;
      t.text = (now - t.at < 700 ? t.text : "") + e.key.toLowerCase(); t.at = now;
      const i = options.findIndex(o => o.label.toLowerCase().startsWith(t.text));
      if (i >= 0) setActive(i);
    }
  };

  const selected = options[cur];
  return (
    <div className={`ui-select ui-${size} ${open ? "is-open" : ""} ${className}`}>
      <button ref={anchor} type="button" className="ui-control ui-trigger" aria-haspopup="listbox" aria-expanded={open}
        aria-controls={id} aria-label={label} onClick={() => (open ? hide() : openMenu())} onKeyDown={onButtonKey}>
        <span className="ui-value">
          {renderValue ? renderValue(selected) : selected ? <>{selected.dot && <i className="ui-dot" style={{ background: selected.dot }} />}{selected.label}</> : <span className="ui-ph">{placeholder}</span>}
        </span>
        <Chevron />
      </button>
      {open && (
        <ul ref={pop} id={id} role="listbox" tabIndex={-1} className="ui-pop ui-list" style={style}
          aria-activedescendant={`${id}-${active}`} aria-label={label} onKeyDown={onListKey}
          onClick={e => e.preventDefault() /* не даём <label> переоткрыть список */}>
          {options.map((o, i) => (
            <li key={String(o.value)} id={`${id}-${i}`} role="option" aria-selected={i === cur}
              className={(i === active ? "is-active " : "") + (i === cur ? "is-selected" : "")}
              onPointerEnter={() => setActive(i)} onClick={e => { e.preventDefault(); choose(i); }}>
              {o.dot && <i className="ui-dot" style={{ background: o.dot }} />}
              <span className="ui-opt-text">{o.label}{o.hint && <small>{o.hint}</small>}</span>
              {i === cur && <Tick />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

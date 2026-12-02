import type { ReactNode } from "react";

/* Настоящий input скрыт визуально, но остаётся для клавиатуры и экранных дикторов */
export function Checkbox({ checked, onChange, children, className = "", disabled }: {
  checked: boolean; onChange: (v: boolean) => void; children?: ReactNode; className?: string; disabled?: boolean;
}) {
  return (
    <label className={`ui-check ${checked ? "is-on" : ""} ${disabled ? "is-disabled" : ""} ${className}`}>
      <input type="checkbox" className="ui-sr" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} />
      <span className="ui-box" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
      {children && <span className="ui-check-label">{children}</span>}
    </label>
  );
}

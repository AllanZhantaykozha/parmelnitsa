/* Числовое поле со своими кнопками − / + вместо системных стрелок */
export function NumberInput({ value, onChange, min = 0, max = 1e9, step = 1, label, decimal, suffix }: {
  value: string | number; onChange: (v: string) => void; min?: number; max?: number; step?: number;
  label?: string; decimal?: boolean; suffix?: string;
}) {
  const n = Number(value) || 0;
  const round = (x: number) => (decimal ? Math.round(x * 10) / 10 : Math.round(x));
  const set = (x: number) => onChange(String(round(Math.max(min, Math.min(max, x)))));
  return (
    <div className="ui-control ui-number">
      <button type="button" tabIndex={-1} aria-label="Уменьшить" disabled={n <= min} onClick={() => set(n - step)}>−</button>
      <input inputMode={decimal ? "decimal" : "numeric"} value={value} aria-label={label}
        onChange={e => onChange(e.target.value.replace(",", ".").replace(decimal ? /[^\d.]/g : /\D/g, ""))}
        onBlur={() => value !== "" && set(n)}
        onKeyDown={e => {
          if (e.key === "ArrowUp") { e.preventDefault(); set(n + step); }
          if (e.key === "ArrowDown") { e.preventDefault(); set(n - step); }
        }} />
      {suffix && <span className="ui-suffix">{suffix}</span>}
      <button type="button" tabIndex={-1} aria-label="Увеличить" disabled={n >= max} onClick={() => set(n + step)}>+</button>
    </div>
  );
}

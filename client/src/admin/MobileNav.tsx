import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";

const MORE = [
  { to: "/rooms", label: "Сауны и цены" },
  { to: "/extras", label: "Доп. услуги" },
  { to: "/reviews", label: "Отзывы" },
  { to: "/settings", label: "Тексты и контакты" }
];

const ic = {
  overview: <path d="M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z" />,
  bookings: <><rect x="4" y="5" width="16" height="15" rx="2.5" /><path d="M4 10h16M9 3v4M15 3v4M8 14h3M8 17h6" /></>,
  schedule: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  more: <path d="M5 7h14M5 12h14M5 17h14" />
};
const Ic = ({ name }: { name: keyof typeof ic }) => <svg viewBox="0 0 24 24" aria-hidden="true">{ic[name]}</svg>;

/* Нижняя панель вкладок для телефона */
export default function MobileNav({ newCount, user, onLogout }: { newCount: number; user: string; onLogout: () => void }) {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const inMore = MORE.some(m => loc.pathname.startsWith(m.to));

  useEffect(() => { setOpen(false); }, [loc.pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <nav className="tabbar" aria-label="Разделы панели">
        <NavLink to="/" end><Ic name="overview" /><span>Обзор</span></NavLink>
        <NavLink to="/bookings"><Ic name="bookings" /><span>Брони</span>{newCount > 0 && <b className="tab-badge">{newCount}</b>}</NavLink>
        <NavLink to="/schedule"><Ic name="schedule" /><span>Расписание</span></NavLink>
        <button type="button" className={inMore || open ? "active" : ""} aria-expanded={open} onClick={() => setOpen(!open)}>
          <Ic name="more" /><span>Ещё</span>
        </button>
      </nav>
      {open && (
        <div className="sheet-wrap" onClick={e => e.target === e.currentTarget && setOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="Другие разделы">
            <div className="sheet-handle" aria-hidden="true" />
            <nav className="sheet-nav">
              {MORE.map(m => <NavLink key={m.to} to={m.to}>{m.label}</NavLink>)}
            </nav>
            <div className="sheet-foot">
              <span className="muted">{user}</span>
              <a href="/" target="_blank" rel="noopener">Открыть сайт</a>
              <button type="button" onClick={onLogout}>Выйти</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

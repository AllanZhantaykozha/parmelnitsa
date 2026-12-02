import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { NavLink, Navigate, Route, Routes } from "react-router-dom";
import { ApiError, api } from "../lib/api";
import type { Booking, Site } from "../lib/types";
import { today } from "../lib/util";
import { Ctx, type AdminCtx, type Preset } from "./context";
import Overview from "./Overview";
import Bookings from "./Bookings";
import Schedule from "./Schedule";
import BookingDialog from "./BookingDialog";
import { Extras, Reviews, Rooms, Settings } from "./Content";
import MobileNav from "./MobileNav";

export default function AdminApp() {
  const [user, setUser] = useState<string | null | undefined>(undefined);
  useEffect(() => { api.me().then(r => setUser(r.email)).catch(() => setUser(null)); }, []);
  if (user === undefined) return <div className="login"><p style={{ color: "#fff" }}>Загрузка…</p></div>;
  if (!user) return <Login onIn={setUser} />;
  return <Panel user={user} onOut={() => setUser(null)} />;
}

function Login({ onIn }: { onIn: (email: string) => void }) {
  const [email, setEmail] = useState(""), [pass, setPass] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(""); setBusy(true);
    try { onIn((await api.login(email.trim(), pass)).email); }
    catch (x) { setErr((x as Error).message); setBusy(false); }
  };
  return (
    <div className="login">
      <form className="login-box" onSubmit={submit}>
        <h1>Пармельница</h1>
        <p className="muted">Вход в панель управления</p>
        <label className="f"><span>Почта</span><input type="email" autoComplete="username" required autoFocus value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label className="f"><span>Пароль</span><input type="password" autoComplete="current-password" required value={pass} onChange={e => setPass(e.target.value)} /></label>
        <p className="err" role="alert">{err}</p>
        <button className="btn btn-main" type="submit" disabled={busy}>{busy ? "Входим…" : "Войти"}</button>
        <a href="/" className="back">Вернуться на сайт</a>
      </form>
    </div>
  );
}

function Panel({ user, onOut }: { user: string; onOut: () => void }) {
  const [site, setSite] = useState<Site | null>(null);
  const [draft, setDraft] = useState<Site | null>(null);
  const [dirty, setDirty] = useState(false);
  const [ver, setVer] = useState(0);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loadErr, setLoadErr] = useState("");
  const [toastMsg, setToastMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [dialog, setDialog] = useState<{ b: Booking | null; preset?: Preset; key: number } | null>(null);
  const toastTimer = useRef<number>(0);

  const toast = useCallback((text: string, bad?: boolean) => {
    setToastMsg({ text, bad }); clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastMsg(null), 2800);
  }, []);
  const handle = useCallback((e: unknown) => {
    if (e instanceof ApiError && e.status === 401) { onOut(); return; }
    toast((e as Error).message, true);
  }, [onOut, toast]);

  const reload = useCallback(async () => { try { setBookings(await api.bookings()); } catch (e) { handle(e); } }, [handle]);

  useEffect(() => {
    Promise.all([api.site(), api.bookings()])
      .then(([s, b]) => { setSite(s); setDraft(structuredClone(s)); setBookings(b); })
      .catch(e => (e instanceof ApiError && e.status === 401 ? onOut() : setLoadErr(e.message)));
  }, [onOut]);

  // Подтягиваем новые заявки каждые 30 секунд и при возвращении на вкладку
  const known = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!site) return;
    const tick = async () => {
      try {
        const list = await api.bookings();
        const fresh = known.current ? list.filter(b => !known.current!.has(b.id) && b.source === "site") : [];
        known.current = new Set(list.map(b => b.id));
        setBookings(list);
        if (fresh.length) toast(fresh.length === 1 ? `Новая заявка: ${fresh[0].name}` : `Новых заявок: ${fresh.length}`);
      } catch (e) { if (e instanceof ApiError && e.status === 401) onOut(); }
    };
    tick();
    const t = setInterval(tick, 30000);
    const onFocus = () => { if (document.visibilityState === "visible") tick(); };
    document.addEventListener("visibilitychange", onFocus);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onFocus); };
  }, [site !== null, toast, onOut]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (loadErr) return <div className="login"><div className="login-box"><h1>Не удалось загрузить данные</h1><p className="err">{loadErr}</p><button className="btn btn-main" onClick={() => location.reload()}>Повторить</button></div></div>;
  if (!site || !draft) return <div className="login"><p style={{ color: "#fff" }}>Загрузка…</p></div>;

  const ctx: AdminCtx = {
    site, draft, dirty, ver, bookings, reload, toast,
    update: (fn, structural) => {
      setDraft(d => { const n = structuredClone(d!); fn(n); return n; });
      setDirty(true);
      if (structural) setVer(v => v + 1);
    },
    save: async () => {
      if (draft.rooms.some(r => !r.name.trim())) return toast("У каждой сауны должно быть название", true);
      if (!draft.rooms.length) return toast("Должна быть хотя бы одна сауна", true);
      if (!draft.booking.durations.length) return toast("Укажите хотя бы один вариант длительности", true);
      try { await api.saveSite(draft); setSite(structuredClone(draft)); setDirty(false); toast("Изменения сохранены и уже видны на сайте"); }
      catch (e) { handle(e); }
    },
    discard: () => { setDraft(structuredClone(site)); setDirty(false); setVer(v => v + 1); toast("Изменения отменены"); },
    openBooking: (b, preset) => setDialog({ b, preset, key: Date.now() }),
    roomName: id => site.rooms.find(r => r.id === id)?.name || "Удалённая сауна"
  };

  const newCount = bookings.filter(b => b.status === "new" && b.date >= today()).length;
  const logout = async () => {
    if (dirty && !confirm("Есть несохранённые изменения. Выйти без сохранения?")) return;
    await api.logout().catch(() => {}); onOut();
  };

  return (
    <Ctx.Provider value={ctx}>
      <div className="app">
        <aside className="side">
          <div className="side-brand">{site.brand.name}</div>
          <nav className="side-nav" aria-label="Разделы панели">
            <NavLink to="/" end>Обзор</NavLink>
            <NavLink to="/bookings">Брони {newCount > 0 && <span className="pill">{newCount}</span>}</NavLink>
            <NavLink to="/schedule">Расписание</NavLink>
            <hr />
            <NavLink to="/rooms">Сауны и цены</NavLink>
            <NavLink to="/extras">Доп. услуги</NavLink>
            <NavLink to="/reviews">Отзывы</NavLink>
            <NavLink to="/settings">Тексты и контакты</NavLink>
          </nav>
          <div className="side-foot">
            <span className="mode">{user}</span>
            <a href="/" target="_blank" rel="noopener">Открыть сайт</a>
            <button type="button" onClick={logout}>Выйти</button>
          </div>
        </aside>
        <main className="main">
          <Routes>
            <Route path="/" element={<Overview />} />
            <Route path="/bookings" element={<Bookings />} />
            <Route path="/schedule" element={<Schedule />} />
            <Route path="/rooms" element={<Rooms key={ver} />} />
            <Route path="/extras" element={<Extras key={ver} />} />
            <Route path="/reviews" element={<Reviews key={ver} />} />
            <Route path="/settings" element={<Settings key={ver} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
      <MobileNav newCount={newCount} user={user} onLogout={logout} />
      {dialog && <BookingDialog key={dialog.key} booking={dialog.b} preset={dialog.preset} onClose={() => setDialog(null)} onError={handle} />}
      <div className={"toast" + (toastMsg ? " show" : "") + (toastMsg?.bad ? " bad" : "")} role="status" aria-live="polite">{toastMsg?.text}</div>
    </Ctx.Provider>
  );
}

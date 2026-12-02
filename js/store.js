/* Общие утилиты и слой данных.
   Два режима: демо (localStorage) и Supabase (если заданы ключи в config.js). */
(function () {
  const C = window.PM_CONFIG || {};

  /* ===== Утилиты ===== */
  const pad = n => String(n).padStart(2, "0");
  const dkey = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const parse = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const util = {
    pad, dkey, parse,
    today: () => dkey(new Date()),
    addDays: (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return dkey(d); },
    // Номер дня от эпохи: позволяет считать брони, переходящие через полночь
    dayNum: s => { const [y, m, d] = s.split("-").map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); },
    absStart: b => util.dayNum(b.date) * 24 + Number(b.start),
    overlaps: (a, b) => util.absStart(a) < util.absStart(b) + Number(b.dur) && util.absStart(b) < util.absStart(a) + Number(a.dur),
    nowAbs: () => util.dayNum(util.today()) * 24 + new Date().getHours(),
    fmt: n => (Math.round(n) || 0).toLocaleString("ru-RU") + " ₸",
    esc: s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])),
    dmy: s => { const [y, m, d] = s.split("-"); return `${d}.${m}.${y}`; },
    timeRange: (start, dur) => `${pad(start)}:00–${pad((start + dur) % 24)}:00` + (start + dur > 24 ? " (след. день)" : ""),
    shortId: () => (Date.now() % 1e9).toString(36).toUpperCase() + Math.floor(Math.random() * 1296).toString(36).toUpperCase().padStart(2, "0"),
    clone: o => JSON.parse(JSON.stringify(o)),
    normPhone: v => {
      let d = String(v || "").replace(/\D/g, "");
      if (d.length === 11 && d[0] === "8") d = "7" + d.slice(1);
      if (d.length === 10) d = "7" + d;
      return d;
    },
    fmtPhone: d => d && d.length === 11 ? `+7 ${d.slice(1, 4)} ${d.slice(4, 7)} ${d.slice(7, 9)} ${d.slice(9, 11)}` : (d ? "+" + d : ""),
    waLink: (num, text) => `https://wa.me/${util.normPhone(num)}?text=${encodeURIComponent(text)}`,
    STATUS: { new: "Новая", confirmed: "Подтверждена", done: "Завершена", cancelled: "Отменена", blocked: "Время закрыто" },
    ACTIVE: ["new", "confirmed", "blocked"],
    message(site, b) {
      const r = site.rooms.find(x => x.id === b.room) || { name: b.room };
      const ex = site.extras.filter(e => (b.extras || []).includes(e.id)).map(e => e.name).join(", ") || "—";
      return `*Новая бронь — ${site.brand.name}*\n` +
        `Сауна: ${r.name}\nДата: ${util.dmy(b.date)}\nВремя: ${util.timeRange(b.start, b.dur)} (${b.dur} ч)\n` +
        `Гостей: ${b.guests}\nДоп.: ${ex}\nСумма: ${util.fmt(b.total)}\n\n` +
        `Имя: ${b.name}\nТелефон: ${util.fmtPhone(b.phone)}\n` + (b.comment ? `Комментарий: ${b.comment}\n` : "") + `№ ${b.id}`;
    },
    // Сжимает фото перед сохранением
    resizeImage(file, max = 1400, q = 0.8) {
      return new Promise((res, rej) => {
        const img = new Image(), url = URL.createObjectURL(file);
        img.onload = () => {
          const k = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement("canvas");
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          URL.revokeObjectURL(url);
          c.toBlob(b => b ? res(b) : rej(new Error("resize")), "image/jpeg", q);
        };
        img.onerror = () => rej(new Error("Не удалось прочитать файл изображения"));
        img.src = url;
      });
    }
  };

  // Дополняет сохранённые данные полями из defaults (на случай новых настроек)
  function withDefaults(data) {
    const d = util.clone(window.PM_DEFAULTS);
    if (!data) return d;
    for (const k of Object.keys(d)) {
      if (data[k] === undefined) continue;
      d[k] = (Array.isArray(d[k]) || typeof d[k] !== "object") ? data[k] : { ...d[k], ...data[k] };
    }
    return d;
  }
  const slotTaken = () => { const e = new Error("slot_taken"); e.code = "slot_taken"; return e; };

  /* ===== Демо-режим: localStorage ===== */
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
  };

  function seedBookings() {
    const names = ["Айгерим", "Ерлан", "Дмитрий", "Асель", "Нурлан", "Ольга", "Бауыржан", "Сергей", "Динара", "Арман", "Жанна", "Максим"];
    const t = util.today(), out = [];
    const slots = [[11, 4], [16, 3], [20, 4]];
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = -30; i <= 6; i++) {
      const date = util.addDays(t, i);
      for (const room of ["s1", "s2"]) {
        for (const [start, maxDur] of slots) {
          if (rnd() > (start === 20 ? 0.75 : 0.45)) continue;
          const dur = 2 + Math.floor(rnd() * (maxDur - 1));
          let status = i < 0 ? (rnd() < 0.85 ? "done" : "cancelled") : (i === 0 ? "confirmed" : (rnd() < 0.5 ? "confirmed" : "new"));
          if (i === 0 && start <= new Date().getHours()) status = "done";
          const extras = ["broom", "karaoke", "kit"].filter(() => rnd() < 0.3);
          const price = room === "s1" ? 8000 : 10000;
          const total = price * dur + extras.reduce((a, e) => a + ({ broom: 2000, karaoke: 3000, kit: 1500 }[e]), 0);
          out.push({
            id: util.shortId() + out.length, room, date, start, dur, guests: 2 + Math.floor(rnd() * 6), extras, total,
            name: names[Math.floor(rnd() * names.length)], phone: "7701" + String(1000000 + Math.floor(rnd() * 8999999)),
            comment: "", status, source: "site", created_at: new Date(util.parse(date).getTime() - 864e5 * 2).toISOString()
          });
        }
      }
    }
    return out;
  }

  const local = {
    mode: "demo",
    async getSite() { return withDefaults(LS.get("pm_site", null)); },
    async saveSite(site) {
      try { LS.set("pm_site", site); }
      catch (e) { throw new Error("Браузер не может сохранить столько данных. Удалите часть фото или подключите Supabase."); }
    },
    bookings() {
      if (!LS.get("pm_seeded", false)) { LS.set("pm_bookings", seedBookings()); LS.set("pm_seeded", true); }
      return LS.get("pm_bookings", []);
    },
    async getBusy(from, to) {
      return this.bookings().filter(b => util.ACTIVE.includes(b.status) && b.date >= from && b.date <= to)
        .map(({ room, date, start, dur }) => ({ room, date, start, dur }));
    },
    conflict(b, all) {
      return util.ACTIVE.includes(b.status) &&
        all.some(x => x.id !== b.id && x.room === b.room && util.ACTIVE.includes(x.status) && util.overlaps(x, b));
    },
    async createBooking(b) {
      const all = this.bookings();
      if (this.conflict(b, all)) throw slotTaken();
      all.push({ ...b, created_at: new Date().toISOString() });
      LS.set("pm_bookings", all);
    },
    async listBookings() { return this.bookings().slice(); },
    async updateBooking(id, patch) {
      const all = this.bookings(), i = all.findIndex(b => b.id === id);
      if (i < 0) return;
      const next = { ...all[i], ...patch };
      if (this.conflict(next, all)) throw slotTaken();
      all[i] = next; LS.set("pm_bookings", all);
    },
    async deleteBooking(id) { LS.set("pm_bookings", this.bookings().filter(b => b.id !== id)); },
    async uploadImage(file) {
      const blob = await util.resizeImage(file, 1000, 0.72);
      return await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
    },
    session() { return sessionStorage.getItem("pm_admin") === "1"; },
    async login(email, password) {
      if (password !== (C.DEMO_ADMIN_PASSWORD || "admin")) throw new Error("Неверный пароль");
      sessionStorage.setItem("pm_admin", "1");
    },
    logout() { sessionStorage.removeItem("pm_admin"); },
    async resetDemo() { localStorage.removeItem("pm_site"); localStorage.removeItem("pm_bookings"); localStorage.removeItem("pm_seeded"); }
  };

  /* ===== Боевой режим: Supabase (REST, без SDK) ===== */
  const URL_ = (C.SUPABASE_URL || "").replace(/\/$/, ""), KEY = C.SUPABASE_ANON_KEY;
  const sess = () => LS.get("pm_sb_session", null);

  async function refresh() {
    const s = sess();
    if (!s || !s.refresh_token) return false;
    const r = await fetch(`${URL_}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: s.refresh_token })
    });
    if (!r.ok) { localStorage.removeItem("pm_sb_session"); return false; }
    const j = await r.json();
    LS.set("pm_sb_session", { access_token: j.access_token, refresh_token: j.refresh_token, email: j.user && j.user.email });
    return true;
  }
  async function api(path, opt = {}, retry = true) {
    const s = sess();
    const headers = { apikey: KEY, Authorization: "Bearer " + (s ? s.access_token : KEY), "Content-Type": "application/json", ...(opt.headers || {}) };
    const r = await fetch(URL_ + path, { ...opt, headers });
    if (r.status === 401 && retry && s) {
      if (!(await refresh())) localStorage.removeItem("pm_sb_session");
      return api(path, opt, false);
    }
    const text = await r.text();
    if (!r.ok) {
      if (text.includes("slot_taken")) throw slotTaken();
      const e = new Error("Ошибка сервера (" + r.status + "): " + text.slice(0, 200)); e.status = r.status; throw e;
    }
    return text ? JSON.parse(text) : null;
  }

  const remote = {
    mode: "supabase",
    async getSite() {
      const rows = await api("/rest/v1/site?id=eq.1&select=data");
      return withDefaults(rows && rows[0] ? rows[0].data : null);
    },
    async saveSite(site) {
      await api("/rest/v1/site", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ id: 1, data: site }) });
    },
    async getBusy(from, to) { return (await api("/rest/v1/rpc/busy_slots", { method: "POST", body: JSON.stringify({ d_from: from, d_to: to }) })) || []; },
    async createBooking(b) {
      await api("/rest/v1/bookings", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(b) });
    },
    async listBookings() { return (await api("/rest/v1/bookings?select=*&order=date.desc,start.desc&limit=5000")) || []; },
    async updateBooking(id, patch) {
      await api("/rest/v1/bookings?id=eq." + encodeURIComponent(id), { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify(patch) });
    },
    async deleteBooking(id) { await api("/rest/v1/bookings?id=eq." + encodeURIComponent(id), { method: "DELETE" }); },
    async uploadImage(file) {
      const blob = await util.resizeImage(file);
      const name = Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + ".jpg";
      const s = sess();
      const r = await fetch(`${URL_}/storage/v1/object/photos/${name}`, {
        method: "POST", headers: { apikey: KEY, Authorization: "Bearer " + (s ? s.access_token : KEY), "Content-Type": "image/jpeg", "x-upsert": "true" }, body: blob
      });
      if (!r.ok) throw new Error("Фото не загрузилось: " + (await r.text()).slice(0, 150));
      return `${URL_}/storage/v1/object/public/photos/${name}`;
    },
    session() { return !!sess(); },
    async login(email, password) {
      const r = await fetch(`${URL_}/auth/v1/token?grant_type=password`, {
        method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify({ email, password })
      });
      if (!r.ok) throw new Error("Неверная почта или пароль");
      const j = await r.json();
      LS.set("pm_sb_session", { access_token: j.access_token, refresh_token: j.refresh_token, email });
    },
    logout() { localStorage.removeItem("pm_sb_session"); }
  };

  window.PM = { util, store: URL_ && KEY ? remote : local };
})();

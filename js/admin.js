(async function () {
  const { util: U, store: S } = window.PM;
  const $ = id => document.getElementById(id);
  const esc = U.esc;
  const MONF = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  const WDF = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
  const TITLES = { overview: "Обзор", bookings: "Брони", schedule: "Расписание", rooms: "Сауны и цены", extras: "Доп. услуги", reviews: "Отзывы", settings: "Тексты и контакты" };
  const CONTENT_VIEWS = ["rooms", "extras", "reviews", "settings"];

  let site, draft, bookings = [], dirty = false, view = "overview";
  const ui = { period: 30, bStatus: "", bRoom: "", bWhen: "upcoming", bSearch: "", schedDate: U.today() };

  /* ===== Общие помощники ===== */
  function toast(msg, bad) {
    const t = $("toast"); t.textContent = msg; t.className = "toast show" + (bad ? " bad" : "");
    clearTimeout(t._h); t._h = setTimeout(() => t.className = "toast", 2600);
  }
  const getPath = (o, p) => p.split(".").reduce((a, k) => a == null ? a : a[k], o);
  function setPath(o, p, v) { const ks = p.split("."), last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; }
  const roomName = id => (site.rooms.find(r => r.id === id) || { name: "Удалённая сауна" }).name;
  const stBadge = s => `<span class="st s-${s}">${U.STATUS[s] || s}</span>`;
  const dLong = k => { const d = U.parse(k); return `${d.getDate()} ${MONF[d.getMonth()]}, ${WDF[d.getDay()]}`; };

  function markDirty() { dirty = true; $("saveZone").hidden = false; }
  function clearDirty() { dirty = false; $("saveZone").hidden = !CONTENT_VIEWS.includes(view); $("dirtyNote").hidden = true; }
  function showSaveZone() { $("saveZone").hidden = !CONTENT_VIEWS.includes(view) && !dirty; $("dirtyNote").hidden = !dirty; }

  // Поле формы, привязанное к draft по пути
  function fld(label, path, o = {}) {
    const attrs = `data-path="${path}" ${o.kind ? `data-kind="${o.kind}"` : ""} ${o.placeholder ? `placeholder="${esc(o.placeholder)}"` : ""}`;
    let input;
    if (o.rows) input = `<textarea rows="${o.rows}" ${attrs}></textarea>`;
    else if (o.options) input = `<select ${attrs}>${o.options.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join("")}</select>`;
    else input = `<input type="${o.type || "text"}" ${o.type === "number" ? 'min="0"' : ""} ${attrs}>`;
    return `<label class="f"><span>${esc(label)}</span>${input}${o.hint ? `<small>${esc(o.hint)}</small>` : ""}</label>`;
  }
  const chk = (label, path) => `<label class="chk"><input type="checkbox" data-path="${path}"> ${esc(label)}</label>`;

  function bind(root) {
    root.querySelectorAll("[data-path]").forEach(el => {
      const p = el.dataset.path, k = el.dataset.kind, v = getPath(draft, p);
      if (el.type === "checkbox") el.checked = !!v;
      else el.value = (k === "list" || k === "numlist") ? (v || []).join(", ") : (v ?? "");
      el.addEventListener(el.type === "checkbox" || el.tagName === "SELECT" ? "change" : "input", () => {
        let val = el.type === "checkbox" ? el.checked : el.value;
        if (k === "num") val = val === "" ? 0 : Number(val);
        if (k === "list") val = val.split(",").map(s => s.trim()).filter(Boolean);
        if (k === "numlist") val = val.split(",").map(s => parseInt(s, 10)).filter(n => n > 0 && n <= 24);
        setPath(draft, p, val); markDirty(); showSaveZone();
      });
    });
  }

  /* ===== Вход ===== */
  async function boot() {
    if (!S.session()) return showLogin();
    try {
      site = await S.getSite();
      draft = U.clone(site);
      bookings = await S.listBookings();
    } catch (e) {
      if (e.status === 401 || e.status === 403) { S.logout(); return showLogin("Сессия истекла, войдите снова."); }
      toast("Не удалось загрузить данные: " + e.message, true);
      site = site || U.clone(window.PM_DEFAULTS); draft = U.clone(site);
    }
    $("login").hidden = true; $("app").hidden = false;
    $("sideBrand").textContent = site.brand.name;
    $("modeBadge").textContent = S.mode === "demo"
      ? "Демо-режим: данные хранятся только в этом браузере"
      : "Подключено к базе PostgreSQL";
    route();
  }
  function showLogin(msg) {
    $("app").hidden = true; $("login").hidden = false;
    $("emailWrap").hidden = S.mode === "demo";
    $("lHint").textContent = S.mode === "demo" ? "Демо-режим. Пароль по умолчанию: admin (меняется в js/config.js)." : "";
    $("lErr").textContent = msg || "";
    (S.mode === "demo" ? $("lPass") : $("lEmail")).focus();
  }
  $("loginForm").onsubmit = async e => {
    e.preventDefault();
    $("lErr").textContent = "";
    try { await S.login($("lEmail").value.trim(), $("lPass").value); $("lPass").value = ""; boot(); }
    catch (err) { $("lErr").textContent = err.message; }
  };
  $("logout").onclick = () => {
    if (dirty && !confirm("Есть несохранённые изменения. Выйти без сохранения?")) return;
    S.logout(); dirty = false; showLogin();
  };

  /* ===== Навигация ===== */
  function route() {
    const v = location.hash.slice(1).split("?")[0];
    view = TITLES[v] ? v : "overview";
    document.querySelectorAll(".side-nav a").forEach(a => a.classList.toggle("on", a.dataset.v === view));
    $("title").textContent = TITLES[view];
    $("topAct").innerHTML = "";
    const n = bookings.filter(b => b.status === "new" && b.date >= U.addDays(U.today(), -1)).length;
    $("newCount").hidden = !n; $("newCount").textContent = n;
    showSaveZone();
    ({ overview, bookings: bookingsView, schedule, rooms, extras, reviews, settings })[view]();
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", () => { if (!$("app").hidden) route(); });
  window.addEventListener("beforeunload", e => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

  $("save").onclick = async () => {
    const ids = draft.rooms.map(r => r.id);
    if (draft.rooms.some(r => !r.name.trim())) return toast("У каждой сауны должно быть название", true);
    if (new Set(ids).size !== ids.length) return toast("Повторяются идентификаторы саун", true);
    if (!draft.booking.durations.length) return toast("Укажите хотя бы один вариант длительности", true);
    $("save").disabled = true;
    try { await S.saveSite(draft); site = U.clone(draft); clearDirty(); showSaveZone(); toast("Изменения сохранены и уже видны на сайте"); $("sideBrand").textContent = site.brand.name; }
    catch (e) { toast(e.message, true); }
    $("save").disabled = false;
  };
  $("discard").onclick = () => { draft = U.clone(site); clearDirty(); route(); toast("Изменения отменены"); };

  async function reloadBookings() { try { bookings = await S.listBookings(); } catch (e) { toast(e.message, true); } }

  /* ===== Обзор ===== */
  function overview() {
    const N = ui.period, to = U.today(), from = U.addDays(to, -(N - 1));
    const inP = bookings.filter(b => b.date >= from && b.date <= to && b.status !== "blocked");
    const paid = inP.filter(b => b.status === "confirmed" || b.status === "done");
    const revenue = paid.reduce((a, b) => a + Number(b.total || 0), 0);
    const hours = inP.filter(b => b.status !== "cancelled").reduce((a, b) => a + Number(b.dur), 0);
    const activeRooms = site.rooms.filter(r => r.active !== false).length || 1;
    const load = hours / (activeRooms * 24 * N) * 100;
    const cancelled = inP.filter(b => b.status === "cancelled").length;
    const newOnes = bookings.filter(b => b.status === "new" && b.date >= U.today());

    // По дням
    const days = [];
    for (let i = 0; i < N; i++) {
      const k = U.addDays(from, i), list = inP.filter(b => b.date === k && b.status !== "cancelled");
      days.push({ k, n: list.length, sum: list.reduce((a, b) => a + Number(b.total || 0), 0) });
    }
    const maxD = Math.max(1, ...days.map(d => d.n));
    // По часу начала
    const hrs = Array(24).fill(0);
    inP.filter(b => b.status !== "cancelled").forEach(b => hrs[b.start]++);
    const maxH = Math.max(1, ...hrs);
    // По саунам
    const byRoom = site.rooms.map(r => {
      const l = paid.filter(b => b.room === r.id);
      return { name: r.name, n: l.length, sum: l.reduce((a, b) => a + Number(b.total || 0), 0) };
    });
    const maxR = Math.max(1, ...byRoom.map(r => r.sum));
    // Доп. услуги
    const byEx = site.extras.map(e => ({ name: e.name, n: paid.filter(b => (b.extras || []).includes(e.id)).length }));
    const maxE = Math.max(1, ...byEx.map(e => e.n));
    const upcoming = bookings.filter(b => b.date >= U.today() && (b.status === "new" || b.status === "confirmed"))
      .sort((a, b) => U.absStart(a) - U.absStart(b)).slice(0, 8);

    $("topAct").innerHTML = `<div class="seg" role="group" aria-label="Период">${[[7, "7 дней"], [30, "30 дней"], [90, "90 дней"]].map(([v, t]) => `<button type="button" data-p="${v}" class="${v === N ? "on" : ""}">${t}</button>`).join("")}</div>`;
    $("topAct").querySelectorAll("[data-p]").forEach(b => b.onclick = () => { ui.period = +b.dataset.p; route(); });

    $("view").innerHTML = `
      ${newOnes.length ? `<div class="alert"><span><b>${newOnes.length} ${plural(newOnes.length, "новая заявка ждёт", "новые заявки ждут", "новых заявок ждут")} подтверждения</b></span><a class="btn btn-main" href="#bookings" id="toNew">Посмотреть</a></div>` : ""}
      <div class="kpis">
        <div class="kpi"><span>Заявок</span><b>${inP.length}</b><small>за ${N} дн.</small></div>
        <div class="kpi"><span>Выручка</span><b>${U.fmt(revenue)}</b><small>подтверждённые и завершённые</small></div>
        <div class="kpi"><span>Средний чек</span><b>${U.fmt(paid.length ? revenue / paid.length : 0)}</b><small>${paid.length} оплачиваемых броней</small></div>
        <div class="kpi"><span>Загрузка саун</span><b>${load.toFixed(0)}%</b><small>${hours} ч из ${activeRooms * 24 * N}</small></div>
        <div class="kpi"><span>Отмены</span><b>${inP.length ? Math.round(cancelled / inP.length * 100) : 0}%</b><small>${cancelled} из ${inP.length}</small></div>
      </div>
      <div class="panel">
        <h2>Брони по дням <small>без отменённых</small></h2>
        <div class="bars">${days.map(d => `<div class="bar ${d.k === to ? "alt" : ""}" style="height:${d.n / maxD * 100}%" title="${U.dmy(d.k)}: ${d.n} брон., ${U.fmt(d.sum)}"></div>`).join("")}</div>
        <div class="bars-x"><span>${U.dmy(from)}</span><span>${U.dmy(to)}</span></div>
      </div>
      <div class="grid2">
        <div class="panel">
          <h2>Популярное время начала</h2>
          <div class="bars" style="height:140px">${hrs.map((n, h) => `<div class="bar" style="height:${n / maxH * 100}%" title="${U.pad(h)}:00 — ${n} брон."></div>`).join("")}</div>
          <div class="bars-x"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>23:00</span></div>
        </div>
        <div class="panel">
          <h2>Выручка по саунам</h2>
          ${byRoom.map(r => `<div class="hbar"><span>${esc(r.name)}</span><div class="track"><div class="fill" style="width:${r.sum / maxR * 100}%"></div></div><span class="v">${U.fmt(r.sum)}</span></div>`).join("")}
          <h2 style="margin-top:22px">Доп. услуги <small>сколько раз заказали</small></h2>
          ${byEx.map(e => `<div class="hbar"><span>${esc(e.name)}</span><div class="track"><div class="fill" style="width:${e.n / maxE * 100}%;background:var(--linden)"></div></div><span class="v">${e.n}</span></div>`).join("")}
        </div>
      </div>
      <div class="panel">
        <h2>Ближайшие брони</h2>
        ${upcoming.length ? bookingTable(upcoming, true) : `<div class="empty">Ближайших броней нет.</div>`}
      </div>`;
    const tn = $("toNew"); if (tn) tn.onclick = () => { ui.bStatus = "new"; ui.bWhen = "upcoming"; };
    wireTable();
  }
  function plural(n, one, few, many) { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? few : many; }

  /* ===== Таблица броней ===== */
  function bookingTable(list, compact) {
    return `<div class="tbl-wrap"><table>
      <thead><tr><th>Дата и время</th><th>Сауна</th><th>Клиент</th>${compact ? "" : "<th>Гостей</th><th>Доп.</th>"}<th style="text-align:right">Сумма</th><th>Статус</th><th></th></tr></thead>
      <tbody>${list.map(b => {
        const ex = site.extras.filter(e => (b.extras || []).includes(e.id)).map(e => e.name).join(", ");
        return `<tr data-id="${esc(b.id)}">
          <td><b>${U.dmy(b.date)}</b><span class="sub">${esc(U.timeRange(b.start, b.dur))} · ${b.dur} ч</span></td>
          <td>${esc(roomName(b.room))}</td>
          <td>${b.status === "blocked" ? `<span class="muted">${esc(b.comment || "Закрыто админом")}</span>` : `${esc(b.name)}<span class="sub">${esc(U.fmtPhone(b.phone))}</span>${b.comment ? `<span class="sub">«${esc(b.comment)}»</span>` : ""}`}</td>
          ${compact ? "" : `<td>${b.status === "blocked" ? "" : esc(b.guests)}</td><td>${esc(ex) || '<span class="muted">—</span>'}</td>`}
          <td class="num">${b.status === "blocked" ? "" : U.fmt(b.total)}</td>
          <td><select class="st-sel" data-act="status" aria-label="Статус брони ${esc(b.id)}">${Object.entries(U.STATUS).map(([k, t]) => `<option value="${k}" ${k === b.status ? "selected" : ""}>${t}</option>`).join("")}</select></td>
          <td><div class="acts">
            ${b.status !== "blocked" && b.phone ? `<a class="btn btn-ghost btn-sm" data-act="wa" href="#" title="Написать клиенту в WhatsApp">WhatsApp</a>` : ""}
            <button class="btn btn-ghost btn-sm" data-act="edit" type="button">Изменить</button>
          </div></td></tr>`;
      }).join("")}</tbody></table></div>`;
  }
  function wireTable() {
    $("view").querySelectorAll("tr[data-id]").forEach(tr => {
      const b = bookings.find(x => x.id === tr.dataset.id);
      tr.querySelector("[data-act=status]").onchange = async e => {
        const s = e.target.value;
        try { await S.updateBooking(b.id, { status: s }); b.status = s; toast("Статус: " + U.STATUS[s]); route(); }
        catch (err) { e.target.value = b.status; toast(err.code === "slot_taken" ? "Нельзя: это время уже занято другой бронью" : err.message, true); }
      };
      const wa = tr.querySelector("[data-act=wa]");
      if (wa) wa.onclick = e => {
        e.preventDefault();
        const text = b.status === "cancelled"
          ? `Здравствуйте, ${b.name}! К сожалению, бронь в «${site.brand.name}» на ${U.dmy(b.date)} ${U.timeRange(b.start, b.dur)} отменена. Можем предложить другое время.`
          : `Здравствуйте, ${b.name}! Ваша бронь в «${site.brand.name}» подтверждена: ${roomName(b.room)}, ${U.dmy(b.date)}, ${U.timeRange(b.start, b.dur)}. Сумма ${U.fmt(b.total)}. Ждём вас по адресу: ${site.brand.city}, ${site.brand.address}.`;
        window.open(U.waLink(b.phone, text), "_blank");
      };
      tr.querySelector("[data-act=edit]").onclick = () => bookingDialog(b);
    });
  }

  /* ===== Брони ===== */
  function bookingsView() {
    $("topAct").innerHTML = `<button class="btn btn-ghost" id="csv" type="button">Скачать CSV</button><button class="btn btn-main" id="addB" type="button">Добавить бронь</button>`;
    $("addB").onclick = () => bookingDialog(null, { date: U.today() });
    $("csv").onclick = exportCsv;
    $("view").innerHTML = `
      <div class="filters">
        <input type="search" id="fSearch" placeholder="Имя, телефон или номер брони" value="${esc(ui.bSearch)}" aria-label="Поиск">
        <select id="fWhen" aria-label="Период">${[["upcoming", "Предстоящие"], ["today", "Сегодня"], ["past", "Прошедшие"], ["all", "Все даты"]].map(([v, t]) => `<option value="${v}" ${v === ui.bWhen ? "selected" : ""}>${t}</option>`).join("")}</select>
        <select id="fStatus" aria-label="Статус"><option value="">Все статусы</option>${Object.entries(U.STATUS).map(([k, t]) => `<option value="${k}" ${k === ui.bStatus ? "selected" : ""}>${t}</option>`).join("")}</select>
        <select id="fRoom" aria-label="Сауна"><option value="">Все сауны</option>${site.rooms.map(r => `<option value="${esc(r.id)}" ${r.id === ui.bRoom ? "selected" : ""}>${esc(r.name)}</option>`).join("")}</select>
        <span class="muted" id="fCount"></span>
      </div>
      <div id="bTable"></div>`;
    const draw = () => {
      const q = ui.bSearch.toLowerCase(), t = U.today();
      let list = bookings.filter(b =>
        (!ui.bStatus || b.status === ui.bStatus) && (!ui.bRoom || b.room === ui.bRoom) &&
        (ui.bWhen === "all" || (ui.bWhen === "upcoming" && b.date >= t) || (ui.bWhen === "today" && b.date === t) || (ui.bWhen === "past" && b.date < t)) &&
        (!q || [b.name, b.phone, b.id, b.comment].some(x => String(x || "").toLowerCase().includes(q.replace(/^\+/, "")))));
      list.sort((a, b) => ui.bWhen === "past" || ui.bWhen === "all" ? U.absStart(b) - U.absStart(a) : U.absStart(a) - U.absStart(b));
      $("fCount").textContent = `Найдено: ${list.length}`;
      $("bTable").innerHTML = list.length ? bookingTable(list.slice(0, 300)) : `<div class="tbl-wrap"><div class="empty">Броней с такими условиями нет. Измените фильтры или добавьте бронь вручную.</div></div>`;
      wireTable();
    };
    $("fSearch").oninput = e => { ui.bSearch = e.target.value; draw(); };
    $("fWhen").onchange = e => { ui.bWhen = e.target.value; draw(); };
    $("fStatus").onchange = e => { ui.bStatus = e.target.value; draw(); };
    $("fRoom").onchange = e => { ui.bRoom = e.target.value; draw(); };
    draw();
  }
  function exportCsv() {
    const head = ["Номер", "Дата", "Начало", "Часов", "Сауна", "Имя", "Телефон", "Гостей", "Доп. услуги", "Сумма", "Статус", "Комментарий", "Создана"];
    const rows = bookings.slice().sort((a, b) => U.absStart(a) - U.absStart(b)).map(b => [
      b.id, U.dmy(b.date), U.pad(b.start) + ":00", b.dur, roomName(b.room), b.name, b.phone ? "+" + b.phone : "", b.guests,
      site.extras.filter(e => (b.extras || []).includes(e.id)).map(e => e.name).join(", "), b.total, U.STATUS[b.status] || b.status, b.comment, b.created_at || ""]);
    const csv = [head, ...rows].map(r => r.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");
    download("broni-" + U.today() + ".csv", "﻿" + csv, "text/csv");
  }
  function download(name, text, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: type + ";charset=utf-8" }));
    a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /* ===== Диалог брони ===== */
  function bookingDialog(b, preset = {}) {
    const isNew = !b;
    const d = b ? { ...b, extras: [...(b.extras || [])] } : {
      id: U.shortId(), room: site.rooms[0].id, date: U.today(), start: 18, dur: 2, guests: 2, extras: [], total: 0,
      name: "", phone: "", comment: "", status: "confirmed", source: "admin", ...preset
    };
    let manualTotal = !isNew;
    const dlg = $("dlg");
    dlg.innerHTML = `<form method="dialog" id="bForm">
      <h3>${isNew ? "Новая бронь" : "Бронь № " + esc(d.id)}</h3>
      <div class="grid2">
        <label class="f"><span>Сауна</span><select id="dRoom">${site.rooms.map(r => `<option value="${esc(r.id)}">${esc(r.name)}</option>`).join("")}</select></label>
        <label class="f"><span>Статус</span><select id="dStatus">${Object.entries(U.STATUS).map(([k, t]) => `<option value="${k}">${t}</option>`).join("")}</select></label>
      </div>
      <div class="grid3">
        <label class="f"><span>Дата</span><input type="date" id="dDate" required></label>
        <label class="f"><span>Начало</span><select id="dStart">${Array.from({ length: 24 }, (_, h) => `<option value="${h}">${U.pad(h)}:00</option>`).join("")}</select></label>
        <label class="f"><span>Часов</span><input type="number" id="dDur" min="1" max="24" required></label>
      </div>
      <div id="clientFields">
        <div class="grid2">
          <label class="f"><span>Имя клиента</span><input id="dName"></label>
          <label class="f"><span>Телефон</span><input id="dPhone" type="tel" placeholder="+7 7__ ___ __ __"></label>
        </div>
        <div class="grid2">
          <label class="f"><span>Гостей</span><input type="number" id="dGuests" min="1" max="50"></label>
          <label class="f"><span>Сумма, ₸</span><input type="number" id="dTotal" min="0"><small>Считается автоматически, можно изменить</small></label>
        </div>
        <div class="ex-list">${site.extras.map(e => `<label class="chk"><input type="checkbox" value="${esc(e.id)}" class="dEx"> ${esc(e.name)} (${U.fmt(e.price)})</label>`).join("")}</div>
      </div>
      <label class="f"><span id="dCommentLbl">Комментарий</span><textarea id="dComment" rows="2"></textarea></label>
      <p class="err" id="dErr" role="alert"></p>
      <div class="foot">
        ${isNew ? "" : `<button class="btn btn-danger" type="button" id="dDel">Удалить</button>`}
        <button class="btn btn-ghost" type="button" id="dCancel">Отмена</button>
        <button class="btn btn-main" type="submit" id="dSave">${isNew ? "Создать бронь" : "Сохранить"}</button>
      </div></form>`;
    const f = id => dlg.querySelector("#" + id);
    f("dRoom").value = d.room; f("dStatus").value = d.status; f("dDate").value = d.date; f("dStart").value = d.start;
    f("dDur").value = d.dur; f("dName").value = d.name || ""; f("dPhone").value = d.phone ? U.fmtPhone(d.phone) : "";
    f("dGuests").value = d.guests || 2; f("dTotal").value = d.total || 0; f("dComment").value = d.comment || "";
    dlg.querySelectorAll(".dEx").forEach(c => c.checked = d.extras.includes(c.value));
    const calc = () => {
      if (manualTotal) return;
      const r = site.rooms.find(x => x.id === f("dRoom").value);
      const ex = [...dlg.querySelectorAll(".dEx:checked")].map(c => c.value);
      f("dTotal").value = (r ? r.price : 0) * (+f("dDur").value || 0) + site.extras.filter(e => ex.includes(e.id)).reduce((a, e) => a + Number(e.price), 0);
    };
    const toggleClient = () => {
      const blocked = f("dStatus").value === "blocked";
      f("clientFields").hidden = blocked;
      f("dCommentLbl").textContent = blocked ? "Причина (видно только в админке)" : "Комментарий";
    };
    ["dRoom", "dDur"].forEach(id => f(id).addEventListener("input", calc));
    dlg.querySelectorAll(".dEx").forEach(c => c.addEventListener("change", calc));
    f("dTotal").addEventListener("input", () => manualTotal = true);
    f("dStatus").addEventListener("change", toggleClient);
    f("dPhone").addEventListener("input", e => {
      const p = U.normPhone(e.target.value).slice(0, 11);
      if (p.length >= 2) e.target.value = U.fmtPhone(p.padEnd(11, " ")).trim().replace(/\s+$/, "");
    });
    if (isNew) calc();
    toggleClient();
    f("dCancel").onclick = () => dlg.close();
    if (!isNew) f("dDel").onclick = async () => {
      if (!confirm("Удалить бронь безвозвратно? Обычно лучше поставить статус «Отменена».")) return;
      try { await S.deleteBooking(d.id); bookings = bookings.filter(x => x.id !== d.id); dlg.close(); toast("Бронь удалена"); route(); }
      catch (e) { f("dErr").textContent = e.message; }
    };
    f("bForm").onsubmit = async e => {
      e.preventDefault();
      const status = f("dStatus").value, blocked = status === "blocked";
      const rec = {
        id: d.id, room: f("dRoom").value, date: f("dDate").value, start: +f("dStart").value, dur: +f("dDur").value, status,
        guests: blocked ? 0 : +f("dGuests").value || 1, total: blocked ? 0 : +f("dTotal").value || 0,
        extras: blocked ? [] : [...dlg.querySelectorAll(".dEx:checked")].map(c => c.value),
        name: blocked ? "" : f("dName").value.trim(), phone: blocked ? "" : U.normPhone(f("dPhone").value),
        comment: f("dComment").value.trim(), source: d.source || "admin"
      };
      if (!rec.date) return f("dErr").textContent = "Укажите дату.";
      if (!(rec.dur >= 1 && rec.dur <= 24)) return f("dErr").textContent = "Длительность — от 1 до 24 часов.";
      if (!blocked && rec.name.length < 2) return f("dErr").textContent = "Укажите имя клиента.";
      if (!blocked && rec.phone && rec.phone.length !== 11) return f("dErr").textContent = "Телефон должен содержать 11 цифр.";
      f("dSave").disabled = true;
      try {
        if (isNew) await S.createBooking(rec);
        else { const { id, ...patch } = rec; await S.updateBooking(id, patch); }
        await reloadBookings();
        dlg.close(); toast(isNew ? (blocked ? "Время закрыто" : "Бронь создана") : "Бронь сохранена"); route();
      } catch (err) {
        f("dErr").textContent = err.code === "slot_taken" ? "Это время пересекается с другой бронью в этой сауне." : err.message;
        f("dSave").disabled = false;
      }
    };
    dlg.showModal();
  }

  /* ===== Расписание ===== */
  function schedule() {
    const k = ui.schedDate;
    $("topAct").innerHTML = `<div class="daynav">
      <button class="icon-btn" id="dPrev" type="button" aria-label="Предыдущий день">‹</button>
      <input type="date" id="dPick" value="${k}" aria-label="Дата">
      <button class="icon-btn" id="dNext" type="button" aria-label="Следующий день">›</button>
      <button class="btn btn-ghost" id="dToday" type="button">Сегодня</button></div>`;
    $("dPrev").onclick = () => { ui.schedDate = U.addDays(k, -1); route(); };
    $("dNext").onclick = () => { ui.schedDate = U.addDays(k, 1); route(); };
    $("dToday").onclick = () => { ui.schedDate = U.today(); route(); };
    $("dPick").onchange = e => { if (e.target.value) { ui.schedDate = e.target.value; route(); } };

    const base = U.dayNum(k) * 24, now = U.nowAbs();
    const dayList = bookings.filter(b => b.status !== "cancelled" && U.absStart(b) < base + 24 && U.absStart(b) + Number(b.dur) > base);
    $("view").innerHTML = `
      <div class="sched">
        <h2 style="font-size:16px;font-weight:600;margin-bottom:14px">${dLong(k)}</h2>
        ${site.rooms.map(r => {
          let cells = "";
          for (let h = 0; h < 24; h++) cells += `<button type="button" class="h ${base + h <= now ? "past" : ""}" style="grid-column:${h + 1}" data-room="${esc(r.id)}" data-h="${h}" aria-label="${esc(r.name)}, ${U.pad(h)}:00 — добавить бронь" title="${U.pad(h)}:00"></button>`;
          const blocks = dayList.filter(b => b.room === r.id).map(b => {
            const s = Math.max(0, U.absStart(b) - base), e = Math.min(24, U.absStart(b) + Number(b.dur) - base);
            return `<button type="button" class="blk s-${b.status}" data-id="${esc(b.id)}" style="grid-column:${s + 1}/${e + 1}" title="${esc(U.timeRange(b.start, b.dur))} ${esc(b.name || b.comment || "")}">${esc(b.status === "blocked" ? "Закрыто" : b.name)}<small>${esc(U.timeRange(b.start, b.dur))}</small></button>`;
          }).join("");
          return `<div class="srow"><b>${esc(r.name)}</b><div class="sgrid">${cells}${blocks}</div></div>`;
        }).join("")}
        <div class="saxis"><span></span><div>${Array.from({ length: 24 }, (_, h) => `<span>${h % 3 === 0 ? U.pad(h) : ""}</span>`).join("")}</div></div>
        <div class="legend">${["new", "confirmed", "done", "blocked"].map(s => stBadge(s)).join("")}<span class="muted">Нажмите на пустой час, чтобы добавить бронь или закрыть время</span></div>
      </div>
      <div class="panel" style="margin-top:16px"><h2>Брони на этот день</h2>
      ${dayList.length ? bookingTable(dayList.sort((a, b) => U.absStart(a) - U.absStart(b)), true) : `<div class="empty">На этот день броней нет.</div>`}</div>`;
    $("view").querySelectorAll(".sgrid .h").forEach(c => c.onclick = () => bookingDialog(null, { room: c.dataset.room, date: k, start: +c.dataset.h }));
    $("view").querySelectorAll(".sgrid .blk").forEach(c => c.onclick = () => bookingDialog(bookings.find(b => b.id === c.dataset.id)));
    wireTable();
  }

  /* ===== Сауны ===== */
  function rooms() {
    $("topAct").innerHTML = `<button class="btn btn-ghost" id="addRoom" type="button">Добавить сауну</button>`;
    $("addRoom").onclick = () => {
      draft.rooms.push({ id: "r" + Date.now().toString(36), name: "Новая сауна", desc: "", price: 8000, max: 6, amenities: [], photos: [], tone: "wood", active: false });
      markDirty(); route();
    };
    $("view").innerHTML = draft.rooms.map((r, i) => `
      <div class="panel">
        <h2>${esc(r.name)} ${r.active === false ? "<small>скрыта на сайте</small>" : ""}</h2>
        <div class="grid3">
          ${fld("Название", `rooms.${i}.name`)}
          ${fld("Цена за час, ₸", `rooms.${i}.price`, { type: "number", kind: "num" })}
          ${fld("Максимум гостей", `rooms.${i}.max`, { type: "number", kind: "num" })}
        </div>
        ${fld("Описание", `rooms.${i}.desc`, { rows: 2 })}
        ${fld("Что есть в сауне", `rooms.${i}.amenities`, { kind: "list", hint: "Через запятую: Парная, Купель, Караоке" })}
        <div class="grid2">
          ${fld("Заставка, если нет фото", `rooms.${i}.tone`, { options: [["wood", "Тёплая (дерево)"], ["water", "Холодная (вода)"]] })}
          <div style="padding-top:26px">${chk("Показывать на сайте и принимать брони", `rooms.${i}.active`)}</div>
        </div>
        <span class="f"><span>Фотографии (первая — главная)</span></span>
        <div class="photos">${(r.photos || []).map((p, j) => `
          <div class="photo"><img src="${esc(p)}" alt="Фото ${j + 1}">
            <div class="acts">
              <button class="icon-btn" type="button" data-ph="left" data-r="${i}" data-j="${j}" aria-label="Сдвинуть влево" ${j === 0 ? "disabled" : ""}>‹</button>
              <button class="icon-btn" type="button" data-ph="right" data-r="${i}" data-j="${j}" aria-label="Сдвинуть вправо" ${j === r.photos.length - 1 ? "disabled" : ""}>›</button>
              <button class="btn btn-danger btn-sm" type="button" data-ph="del" data-r="${i}" data-j="${j}">Удалить</button>
            </div></div>`).join("") || '<span class="muted">Фото пока нет — на сайте показывается заставка.</span>'}</div>
        <div class="upload">
          <label class="btn btn-ghost">Загрузить фото<input type="file" accept="image/*" multiple hidden data-up="${i}"></label>
          <input type="url" placeholder="или вставьте ссылку на фото" data-url="${i}" aria-label="Ссылка на фото">
          <button class="btn btn-ghost" type="button" data-addurl="${i}">Добавить</button>
        </div>
        <div style="margin-top:16px;text-align:right"><button class="btn btn-danger" type="button" data-delroom="${i}">Удалить сауну</button></div>
      </div>`).join("");
    bind($("view"));
    $("view").querySelectorAll("[data-ph]").forEach(b => b.onclick = () => {
      const ph = draft.rooms[+b.dataset.r].photos, j = +b.dataset.j;
      if (b.dataset.ph === "del") ph.splice(j, 1);
      else { const t = b.dataset.ph === "left" ? j - 1 : j + 1; [ph[j], ph[t]] = [ph[t], ph[j]]; }
      markDirty(); route();
    });
    $("view").querySelectorAll("[data-up]").forEach(inp => inp.onchange = async () => {
      const r = draft.rooms[+inp.dataset.up];
      r.photos = r.photos || [];
      toast("Загружаем фото…");
      try { for (const file of inp.files) r.photos.push(await S.uploadImage(file)); markDirty(); route(); toast("Фото добавлены. Нажмите «Сохранить изменения»."); }
      catch (e) { toast(e.message, true); }
    });
    $("view").querySelectorAll("[data-addurl]").forEach(b => b.onclick = () => {
      const i = b.dataset.addurl, inp = $("view").querySelector(`[data-url="${i}"]`), v = inp.value.trim();
      if (!/^https?:\/\//.test(v)) return toast("Ссылка должна начинаться с https://", true);
      (draft.rooms[i].photos = draft.rooms[i].photos || []).push(v); markDirty(); route();
    });
    $("view").querySelectorAll("[data-delroom]").forEach(b => b.onclick = () => {
      const r = draft.rooms[+b.dataset.delroom];
      const n = bookings.filter(x => x.room === r.id && x.date >= U.today() && U.ACTIVE.includes(x.status)).length;
      if (draft.rooms.length === 1) return toast("Должна остаться хотя бы одна сауна", true);
      if (!confirm(n ? `У «${r.name}» есть ${n} предстоящих броней. Лучше скрыть сауну галочкой. Всё равно удалить?` : `Удалить «${r.name}»?`)) return;
      draft.rooms.splice(+b.dataset.delroom, 1); markDirty(); route();
    });
  }

  /* ===== Доп. услуги ===== */
  function extras() {
    $("topAct").innerHTML = `<button class="btn btn-ghost" id="addEx" type="button">Добавить услугу</button>`;
    $("addEx").onclick = () => { draft.extras.push({ id: "e" + Date.now().toString(36), name: "Новая услуга", note: "", price: 1000, active: true }); markDirty(); route(); };
    $("view").innerHTML = `<div class="panel"><h2>Услуги, которые гость может добавить к брони</h2>
      ${draft.extras.map((e, i) => `<div class="item"><div class="row-fields" style="grid-template-columns:1.2fr 1.5fr 140px auto auto">
        ${fld("Название", `extras.${i}.name`)}
        ${fld("Пояснение", `extras.${i}.note`)}
        ${fld("Цена, ₸", `extras.${i}.price`, { type: "number", kind: "num" })}
        <div>${chk("Показывать", `extras.${i}.active`)}</div>
        <div style="margin-bottom:12px"><button class="btn btn-danger" type="button" data-del="${i}">Удалить</button></div>
      </div></div>`).join("") || '<div class="empty">Услуг нет. Добавьте первую.</div>'}</div>`;
    bind($("view"));
    $("view").querySelectorAll("[data-del]").forEach(b => b.onclick = () => { draft.extras.splice(+b.dataset.del, 1); markDirty(); route(); });
  }

  /* ===== Отзывы ===== */
  function reviews() {
    $("topAct").innerHTML = `<button class="btn btn-ghost" id="addRev" type="button">Добавить отзыв</button>`;
    $("addRev").onclick = () => { draft.reviews.push({ name: "", rating: 5, text: "" }); markDirty(); route(); };
    $("view").innerHTML = `
      <div class="panel"><h2>Рейтинг</h2><div class="grid3">
        ${fld("Средняя оценка", "brand.rating", { type: "number", kind: "num", hint: "Например, 4.8. Оставьте 0, чтобы скрыть." })}
        ${fld("Количество оценок", "brand.ratingCount", { type: "number", kind: "num" })}
      </div></div>
      <div class="panel"><h2>Отзывы на сайте <small>лучше переносить настоящие отзывы из 2ГИС</small></h2>
      ${draft.reviews.map((r, i) => `<div class="item">
        <div class="row-fields" style="grid-template-columns:1fr 160px auto">
          ${fld("Имя", `reviews.${i}.name`)}
          ${fld("Оценка", `reviews.${i}.rating`, { kind: "num", options: [[5, "5 звёзд"], [4, "4 звезды"], [3, "3 звезды"], [2, "2 звезды"], [1, "1 звезда"]] })}
          <div style="margin-bottom:12px"><button class="btn btn-danger" type="button" data-del="${i}">Удалить</button></div>
        </div>
        ${fld("Текст отзыва", `reviews.${i}.text`, { rows: 2 })}
      </div>`).join("") || '<div class="empty">Отзывов нет — блок скрыт на сайте.</div>'}</div>`;
    bind($("view"));
    $("view").querySelectorAll("[data-del]").forEach(b => b.onclick = () => { draft.reviews.splice(+b.dataset.del, 1); markDirty(); route(); });
  }

  /* ===== Тексты и контакты ===== */
  function settings() {
    while ((draft.about.features || []).length < 3) (draft.about.features = draft.about.features || []).push({ title: "", text: "" });
    $("view").innerHTML = `
      <div class="panel"><h2>Контакты</h2>
        <div class="grid3">
          ${fld("Название заведения", "brand.name")}
          ${fld("Город", "brand.city")}
          ${fld("Адрес", "brand.address")}
          ${fld("Телефон для звонков", "brand.phone")}
          ${fld("WhatsApp для заявок", "brand.whatsapp", { hint: "Сюда приходят заявки. Формат: 77011234567" })}
          ${fld("Instagram", "brand.instagram", { placeholder: "@parmelnitsa" })}
        </div>
        <div class="grid2">
          ${fld("Режим работы", "brand.hours")}
          ${fld("Адрес для карты", "brand.mapQuery", { hint: "Как искать на Яндекс Картах и в 2ГИС" })}
        </div>
      </div>
      <div class="panel"><h2>Главный экран</h2>
        ${fld("Заголовок", "hero.title")}
        ${fld("Подзаголовок", "hero.subtitle", { rows: 2 })}
      </div>
      <div class="panel"><h2>Блок «О нас»</h2>
        ${fld("Заголовок", "about.title")}
        ${fld("Текст", "about.text", { rows: 4, hint: "Пустая строка — новый абзац" })}
        <div class="grid3">${[0, 1, 2].map(i => `<div>${fld(`Преимущество ${i + 1}`, `about.features.${i}.title`)}${fld("Пояснение", `about.features.${i}.text`, { rows: 2 })}</div>`).join("")}</div>
      </div>
      <div class="panel"><h2>Бронирование</h2>
        <div class="grid3">
          ${fld("На сколько дней вперёд можно бронировать", "booking.daysAhead", { type: "number", kind: "num" })}
          ${fld("Варианты длительности, часов", "booking.durations", { kind: "numlist", hint: "Через запятую: 2, 3, 4, 5, 6" })}
          ${fld("Адрес Telegram-прокси (необязательно)", "booking.telegramProxyUrl", { placeholder: "https://…" })}
        </div>
        ${chk("После заявки открывать у гостя WhatsApp с готовым сообщением администратору", "booking.whatsappOnSubmit")}
        ${chk("Показывать полосу «Демо-версия» вверху сайта", "brand.demoBanner")}
      </div>
      <div class="panel"><h2>Резервная копия</h2>
        <p class="muted" style="margin-bottom:12px">Скачайте все тексты, цены и брони одним файлом или восстановите их из файла.</p>
        <div class="upload">
          <button class="btn btn-ghost" type="button" id="bkDown">Скачать копию</button>
          <label class="btn btn-ghost">Восстановить из файла<input type="file" accept="application/json,.json" hidden id="bkUp"></label>
          ${S.mode === "demo" ? `<button class="btn btn-danger" type="button" id="resetDemo">Сбросить демо-данные</button>` : ""}
        </div>
      </div>`;
    bind($("view"));
    $("bkDown").onclick = () => download(`parmelnitsa-backup-${U.today()}.json`, JSON.stringify({ site, bookings }, null, 2), "application/json");
    $("bkUp").onchange = async e => {
      try {
        const data = JSON.parse(await e.target.files[0].text());
        if (!data.site || !data.site.rooms) throw new Error("В файле нет данных сайта");
        if (!confirm("Заменить тексты и цены данными из файла? Брони из файла будут добавлены к текущим.")) return;
        await S.saveSite(data.site); site = data.site; draft = U.clone(site);
        let added = 0;
        for (const b of data.bookings || []) if (!bookings.some(x => x.id === b.id)) { try { const { created_at, ...rec } = b; await S.createBooking(rec); added++; } catch (err) {} }
        await reloadBookings(); clearDirty(); route(); toast(`Восстановлено. Добавлено броней: ${added}`);
      } catch (err) { toast("Не удалось прочитать файл: " + err.message, true); }
    };
    const rd = $("resetDemo");
    if (rd) rd.onclick = async () => {
      if (!confirm("Вернуть демо-тексты и примеры броней? Ваши изменения в этом браузере будут удалены.")) return;
      await S.resetDemo(); dirty = false; location.reload();
    };
  }

  boot();
})();

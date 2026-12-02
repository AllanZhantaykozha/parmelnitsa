(async function () {
  const { util: U, store: S } = window.PM;
  const $ = id => document.getElementById(id);
  const esc = U.esc;
  const WD = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
  const MON = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
  const MONF = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  const ICON = {
    wood: '<path d="M12 22c4 0 7-2.8 7-6.8 0-3.6-2.4-5.9-4.2-8.2-.4 2-1.4 3.3-2.6 3.9.3-3.3-1.1-6.4-4-8.9.2 3.6-1.6 5.6-3 7.6C4 11.3 5 13.6 5 15.2 5 19.2 8 22 12 22z"/>',
    water: '<path d="M2 8c2 0 2-1.5 4-1.5S8 8 10 8s2-1.5 4-1.5S16 8 18 8s2-1.5 4-1.5"/><path d="M2 13c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5"/><path d="M2 18c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5"/>',
    f0: '<path d="M12 21c3.6 0 6-2.5 6-6 0-3.2-2-5.2-3.6-7.2-.4 1.8-1.2 2.9-2.3 3.4.3-2.9-1-5.6-3.5-7.8.2 3.1-1.4 4.9-2.6 6.6C5 11.4 6 13.5 6 15c0 3.5 2.4 6 6 6z"/>',
    f1: '<path d="M12 3s6 6.4 6 11a6 6 0 01-12 0c0-4.6 6-11 6-11z"/>',
    f2: '<path d="M3 18h18M5 18V9h14v9M8 9V6h8v3"/>'
  };

  let site, busy = [];
  const st = { room: null, date: U.today(), dur: 2, start: null, guests: 2, extras: new Set() };

  try { site = await S.getSite(); }
  catch (e) { site = U.clone(window.PM_DEFAULTS); console.error(e); }
  const rooms = () => site.rooms.filter(r => r.active !== false);
  const extras = () => site.extras.filter(e => e.active !== false);
  const room = () => rooms().find(r => r.id === st.room) || rooms()[0];
  st.room = rooms()[0] && rooms()[0].id;
  st.dur = site.booking.durations[0] || 2;

  async function loadBusy() {
    const t = U.today();
    try { busy = await S.getBusy(U.addDays(t, -1), U.addDays(t, site.booking.daysAhead + 1)); }
    catch (e) { console.error(e); busy = []; }
  }
  function busyAbs(roomId) {
    const s = new Set();
    busy.filter(b => b.room === roomId).forEach(b => { const a = U.absStart(b); for (let k = 0; k < b.dur; k++) s.add(a + k); });
    return s;
  }
  function rangeFree(roomId, date, start, dur, set = busyAbs(roomId)) {
    const base = U.dayNum(date) * 24, now = U.nowAbs();
    for (let k = 0; k < dur; k++) { const a = base + start + k; if (a <= now || set.has(a)) return false; }
    return true;
  }

  /* ===== Статичный контент ===== */
  function renderContent() {
    const b = site.brand;
    document.title = `${b.name} — сауны в ${b.city === "Кокшетау" ? "Кокшетау" : b.city}, онлайн-бронирование`;
    $("demoBanner").hidden = !b.demoBanner;
    $("logo").textContent = b.name;
    $("navPhone").textContent = b.phone;
    $("navPhone").href = "tel:+" + U.normPhone(b.phone);
    $("heroTitle").textContent = site.hero.title;
    $("heroSub").textContent = site.hero.subtitle;
    const minPrice = Math.min(...rooms().map(r => r.price));
    $("heroFacts").innerHTML =
      (b.rating ? `<li><svg class="star" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.5L12 17.3l-5.9 3.2 1.3-6.5L2.5 9.4l6.6-.8z"/></svg><b>${esc(b.rating)}</b> · ${esc(b.ratingCount)} оценок</li>` : "") +
      `<li><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>${esc(b.hours.split(",")[0])}</li>` +
      (isFinite(minPrice) ? `<li>от <b>${esc(U.fmt(minPrice))}</b>/час</li>` : "");
    $("roomList").innerHTML = rooms().map(r => `
      <article class="room">
        <div class="gal" data-room="${esc(r.id)}">${galleryMain(r, 0)}${r.photos && r.photos.length > 1 ? `<div class="thumbs">${r.photos.map((p, i) => `<button type="button" class="${i ? "" : "on"}" data-i="${i}" aria-label="Фото ${i + 1}"><img src="${esc(p)}" alt=""></button>`).join("")}</div>` : ""}</div>
        <div class="room-b">
          <div class="room-t"><h3>${esc(r.name)}</h3><span class="price">${esc(U.fmt(r.price))} <small>/ час</small></span></div>
          <p>${esc(r.desc)} До ${esc(r.max)} гостей.</p>
          <ul class="amen">${(r.amenities || []).map(a => `<li>${esc(a)}</li>`).join("")}</ul>
          <button class="btn btn-main" type="button" data-book="${esc(r.id)}">Выбрать время</button>
        </div>
      </article>`).join("");
    $("roomList").querySelectorAll(".thumbs button").forEach(btn => btn.onclick = () => {
      const g = btn.closest(".gal"), r = rooms().find(x => x.id === g.dataset.room), i = +btn.dataset.i;
      g.querySelector(".gal-main").outerHTML = galleryMain(r, i);
      g.querySelectorAll(".thumbs button").forEach(x => x.classList.toggle("on", x === btn));
    });
    $("roomList").querySelectorAll("[data-book]").forEach(btn => btn.onclick = () => { selectRoom(btn.dataset.book); goBook(); });

    $("aboutTitle").textContent = site.about.title;
    $("aboutText").innerHTML = String(site.about.text || "").split(/\n+/).filter(Boolean).map(p => `<p>${esc(p)}</p>`).join("");
    $("features").innerHTML = (site.about.features || []).map((f, i) =>
      `<li><svg viewBox="0 0 24 24" aria-hidden="true">${ICON["f" + (i % 3)]}</svg><div><b>${esc(f.title)}</b><span>${esc(f.text)}</span></div></li>`).join("");

    $("ratingLine").innerHTML = b.rating ? `<b>${esc(b.rating)}</b> из 5 · ${esc(b.ratingCount)} оценок в 2ГИС` : "";
    $("revList").innerHTML = (site.reviews || []).map(r =>
      `<figure class="rev"><div class="stars" aria-label="Оценка ${esc(r.rating)} из 5">${"★".repeat(r.rating || 5)}${"☆".repeat(5 - (r.rating || 5))}</div><p>${esc(r.text)}</p><b>${esc(r.name)}</b></figure>`).join("");
    document.getElementById("reviews").hidden = !(site.reviews || []).length;

    $("contactList").innerHTML = `
      <dt>Адрес</dt><dd>${esc(b.city)}, ${esc(b.address)}</dd>
      <dt>Телефон</dt><dd><a href="tel:+${U.normPhone(b.phone)}">${esc(b.phone)}</a></dd>
      <dt>Режим</dt><dd>${esc(b.hours)}</dd>
      ${b.instagram ? `<dt>Instagram</dt><dd><a href="https://instagram.com/${esc(b.instagram.replace(/^@/, ""))}" target="_blank" rel="noopener">@${esc(b.instagram.replace(/^@/, ""))}</a></dd>` : ""}`;
    $("waBtn").href = U.waLink(b.whatsapp, "Здравствуйте! Вопрос по бронированию сауны.");
    $("routeBtn").href = "https://2gis.kz/search/" + encodeURIComponent(b.mapQuery || `${b.city}, ${b.address}`);
    $("map").src = "https://yandex.ru/map-widget/v1/?text=" + encodeURIComponent(b.mapQuery || `${b.city}, ${b.address}`) + "&z=16";
    $("footName").textContent = b.name;
    $("footAddr").textContent = `${b.city}, ${b.address} · ${b.phone}`;
  }
  function galleryMain(r, i) {
    const p = r.photos && r.photos[i];
    return p ? `<img class="gal-main" src="${esc(p)}" alt="${esc(r.name)}">`
      : `<div class="gal-main ph ${r.tone === "water" ? "water" : "wood"}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[r.tone === "water" ? "water" : "wood"]}</svg></div>`;
  }

  /* ===== Живое расписание в шапке ===== */
  function renderLive() {
    const t = U.today(), d = new Date(), now = U.nowAbs();
    $("liveTitle").textContent = `Свободное время сегодня, ${d.getDate()} ${MONF[d.getMonth()]}`;
    $("liveRows").innerHTML = rooms().map(r => {
      const set = busyAbs(r.id), base = U.dayNum(t) * 24;
      let cells = "";
      for (let h = 0; h < 24; h++) {
        const a = base + h, past = a < now, b = set.has(a);
        const cls = past ? "past" : b ? "busy" : "";
        const label = `${r.name}, ${U.pad(h)}:00 — ${past ? "прошло" : b ? "занято" : "свободно"}`;
        cells += `<button type="button" class="${cls}${a === now ? " now" : ""}" data-room="${esc(r.id)}" data-h="${h}" ${past || b || a === now ? "disabled" : ""} aria-label="${esc(label)}" title="${U.pad(h)}:00"></button>`;
      }
      let status;
      if (!set.has(now)) status = `<small class="now-free">Свободна сейчас</small>`;
      else { let a = now; while (set.has(a)) a++; status = `<small>Занята до ${U.pad(a % 24)}:00</small>`; }
      return `<div class="lrow"><div class="lname"><b>${esc(r.name)}</b>${status}</div><div class="tl">${cells}</div></div>`;
    }).join("");
    $("liveRows").querySelectorAll("button:not(:disabled)").forEach(b => b.onclick = () => {
      st.room = b.dataset.room; st.date = U.today();
      const h = +b.dataset.h;
      if (!rangeFree(st.room, st.date, h, st.dur)) {
        const fit = site.booking.durations.filter(d => rangeFree(st.room, st.date, h, d));
        if (fit.length) st.dur = Math.max(...fit);
      }
      st.start = rangeFree(st.room, st.date, h, st.dur) ? h : null;
      clampGuests(); renderBooking();
      if (st.start === null) $("slotErr").textContent = `С ${U.pad(h)}:00 нет ${st.dur} свободных часов подряд.`;
      goBook();
    });
  }
  function goBook() { document.getElementById("book").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }); }

  /* ===== Форма бронирования ===== */
  function selectRoom(id) { st.room = id; if (st.start !== null && !rangeFree(st.room, st.date, st.start, st.dur)) st.start = null; clampGuests(); renderBooking(); }
  function clampGuests() { const m = room() ? room().max : 1; if (st.guests > m) st.guests = m; if (st.guests < 1) st.guests = 1; }

  function renderBooking() {
    const r = room();
    if (!r) return;
    $("roomPick").innerHTML = rooms().map(x =>
      `<button type="button" class="opt ${x.id === st.room ? "sel" : ""}" data-id="${esc(x.id)}" aria-pressed="${x.id === st.room}">${esc(x.name)}<small>${esc(U.fmt(x.price))}/час · до ${esc(x.max)} гостей</small></button>`).join("");
    $("roomPick").querySelectorAll(".opt").forEach(b => b.onclick = () => selectRoom(b.dataset.id));

    let dates = "";
    for (let i = 0; i < site.booking.daysAhead; i++) {
      const k = U.addDays(U.today(), i), d = U.parse(k);
      dates += `<button type="button" class="opt ${k === st.date ? "sel" : ""}" data-k="${k}" aria-pressed="${k === st.date}"><small>${i === 0 ? "Сегодня" : i === 1 ? "Завтра" : WD[d.getDay()]}</small><b>${d.getDate()}</b><small>${MON[d.getMonth()]}</small></button>`;
    }
    $("datePick").innerHTML = dates;
    $("datePick").querySelectorAll(".opt").forEach(b => b.onclick = () => { st.date = b.dataset.k; st.start = null; $("slotErr").textContent = ""; renderBooking(); });

    $("durPick").innerHTML = site.booking.durations.map(h =>
      `<button type="button" class="opt ${h === st.dur ? "sel" : ""}" data-h="${h}" aria-pressed="${h === st.dur}">${h} ${h % 10 === 1 && h !== 11 ? "час" : (h % 10 >= 2 && h % 10 <= 4 && (h < 10 || h > 20)) ? "часа" : "часов"}</button>`).join("");
    $("durPick").querySelectorAll(".opt").forEach(b => b.onclick = () => {
      st.dur = +b.dataset.h;
      if (st.start !== null && !rangeFree(st.room, st.date, st.start, st.dur)) { st.start = null; $("slotErr").textContent = `Выбранное время не вмещает ${st.dur} ч — выберите другое начало.`; }
      renderBooking();
    });

    const set = busyAbs(st.room), base = U.dayNum(st.date) * 24, now = U.nowAbs();
    let slots = "";
    for (let h = 0; h < 24; h++) {
      const a = base + h, off = a <= now || set.has(a);
      const inRange = st.start !== null && h > st.start && h < st.start + st.dur;
      slots += `<button type="button" class="slot ${h === st.start ? "sel" : inRange ? "range" : ""}" data-h="${h}" ${off ? "disabled" : ""}>${U.pad(h)}:00</button>`;
    }
    $("slotPick").innerHTML = slots;
    $("slotPick").querySelectorAll(".slot:not(:disabled)").forEach(b => b.onclick = () => {
      const h = +b.dataset.h;
      if (rangeFree(st.room, st.date, h, st.dur, set)) { st.start = h; $("slotErr").textContent = ""; }
      else { st.start = null; $("slotErr").textContent = `С ${U.pad(h)}:00 нет ${st.dur} свободных часов подряд. Выберите другое время или меньше часов.`; }
      renderBooking();
    });

    $("guests").textContent = st.guests;
    $("guestMax").textContent = `максимум ${r.max}`;
    $("extraPick").innerHTML = extras().map(e =>
      `<label class="extra"><input type="checkbox" data-id="${esc(e.id)}" ${st.extras.has(e.id) ? "checked" : ""}><span>${esc(e.name)} · <b>${esc(U.fmt(e.price))}</b><small>${esc(e.note)}</small></span></label>`).join("");
    $("extraPick").querySelectorAll("input").forEach(i => i.onchange = () => { i.checked ? st.extras.add(i.dataset.id) : st.extras.delete(i.dataset.id); renderSummary(); });
    renderSummary();
  }

  function total() {
    const r = room();
    return r.price * st.dur + extras().filter(e => st.extras.has(e.id)).reduce((a, e) => a + Number(e.price), 0);
  }
  function renderSummary() {
    const r = room(), d = U.parse(st.date);
    const ex = extras().filter(e => st.extras.has(e.id)).map(e => e.name).join(", ");
    $("sumList").innerHTML = `
      <dt>Сауна</dt><dd>${esc(r.name)}</dd>
      <dt>Дата</dt><dd>${d.getDate()} ${MONF[d.getMonth()]}, ${WD[d.getDay()].toLowerCase()}</dd>
      <dt>Время</dt><dd>${st.start === null ? "не выбрано" : esc(U.timeRange(st.start, st.dur))}</dd>
      <dt>Часов</dt><dd>${st.dur} × ${esc(U.fmt(r.price))}</dd>
      <dt>Гостей</dt><dd>${st.guests}</dd>
      ${ex ? `<dt>Доп.</dt><dd>${esc(ex)}</dd>` : ""}`;
    const ready = st.start !== null;
    $("sumTotal").textContent = ready ? U.fmt(total()) : "—";
    $("submit").disabled = !ready;
    $("mbarText").textContent = ready ? `${r.name}, ${U.timeRange(st.start, st.dur)}` : "Выберите время";
    $("mbarTotal").textContent = ready ? U.fmt(total()) : "—";
    $("mbarBtn").textContent = ready ? "Оформить" : "Забронировать";
    $("mbarBtn").href = ready ? "#summary" : "#book";
  }

  $("gMinus").onclick = () => { if (st.guests > 1) { st.guests--; $("guests").textContent = st.guests; renderSummary(); } };
  $("gPlus").onclick = () => { if (st.guests < room().max) { st.guests++; $("guests").textContent = st.guests; renderSummary(); } };

  /* ===== Контакты ===== */
  try {
    const c = JSON.parse(localStorage.getItem("pm_contact") || "null");
    if (c) { $("name").value = c.name || ""; $("phone").value = c.phone ? U.fmtPhone(c.phone) : ""; }
  } catch (e) {}
  $("phone").addEventListener("input", e => {
    const d = U.normPhone(e.target.value).slice(0, 11);
    if (d.length < 2) return;
    const p = d.slice(1);
    e.target.value = "+7 " + [p.slice(0, 3), p.slice(3, 6), p.slice(6, 8), p.slice(8, 10)].filter(Boolean).join(" ");
  });

  /* ===== Отправка ===== */
  $("submit").onclick = async () => {
    const name = $("name").value.trim(), phone = U.normPhone($("phone").value);
    $("formErr").textContent = "";
    if (name.length < 2) { $("formErr").textContent = "Укажите имя."; $("name").focus(); return; }
    if (phone.length !== 11) { $("formErr").textContent = "Проверьте номер телефона: нужно 11 цифр, например +7 701 234 56 78."; $("phone").focus(); return; }
    if (st.start === null || !rangeFree(st.room, st.date, st.start, st.dur)) { $("slotErr").textContent = "Это время уже занято, выберите другое."; renderBooking(); return; }

    try {
      if ($("remember").checked) localStorage.setItem("pm_contact", JSON.stringify({ name, phone }));
      else localStorage.removeItem("pm_contact");
    } catch (e) {}

    const b = {
      id: U.shortId(), room: st.room, date: st.date, start: st.start, dur: st.dur, guests: st.guests,
      extras: [...st.extras], total: total(), name, phone, comment: $("comment").value.trim(), status: "new", source: "site"
    };
    const btn = $("submit");
    btn.disabled = true; btn.textContent = "Отправляем…";
    let saved = true;
    try { const r = await S.createBooking(b); if (r && r.total != null) b.total = r.total; }
    catch (e) {
      if (e.code === "slot_taken") {
        await loadBusy(); st.start = null; renderBooking(); renderLive();
        $("slotErr").textContent = "Это время только что заняли. Выберите другое.";
        btn.textContent = "Отправить заявку";
        document.getElementById("slotPick").scrollIntoView({ block: "center" });
        return;
      }
      console.error(e); saved = false;
    }
    btn.textContent = "Отправить заявку";

    const msg = U.message(site, b);
    if (site.booking.telegramProxyUrl) {
      fetch(site.booking.telegramProxyUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...b, text: msg }) }).catch(() => {});
    }
    const wa = U.waLink(site.brand.whatsapp, msg);
    if (!saved || site.booking.whatsappOnSubmit) window.open(wa, "_blank");

    $("mTitle").textContent = saved ? "Заявка отправлена" : "Отправьте заявку в WhatsApp";
    $("mList").innerHTML = `<dt>Сауна</dt><dd>${esc(room().name)}</dd><dt>Дата</dt><dd>${U.dmy(b.date)}</dd>
      <dt>Время</dt><dd>${esc(U.timeRange(b.start, b.dur))}</dd><dt>Гостей</dt><dd>${b.guests}</dd>
      <dt>Сумма</dt><dd><b>${esc(U.fmt(b.total))}</b></dd><dt>Номер</dt><dd>${b.id}</dd>`;
    $("mWa").href = wa;
    $("modal").hidden = false;
    $("mClose").focus();

    if (saved) busy.push({ room: b.room, date: b.date, start: b.start, dur: b.dur });
    st.start = null; renderBooking(); renderLive();
  };
  const closeModal = () => { $("modal").hidden = true; };
  $("mClose").onclick = closeModal;
  $("modal").addEventListener("click", e => { if (e.target.id === "modal") closeModal(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("modal").hidden) closeModal(); });

  /* ===== Старт ===== */
  renderContent();
  await loadBusy();
  renderLive();
  renderBooking();
  // Обновляем занятость раз в 2 минуты
  setInterval(async () => { await loadBusy(); renderLive(); renderBooking(); }, 120000);
})();

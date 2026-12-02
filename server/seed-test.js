// Тестовые заявки для проверки админки.
//   node seed-test.js          — добавить 50 заявок за последние 2 месяца (+ несколько на ближайшие дни)
//   node seed-test.js --clear  — удалить все тестовые заявки
// Тестовые заявки помечены source = 'test' и не трогают настоящие.
const crypto = require("crypto");
const { pool, migrate } = require("./db");

const COUNT = 50;
const NAMES = ["Айгерим", "Ерлан", "Дмитрий", "Асель", "Нурлан", "Ольга", "Бауыржан", "Сергей", "Динара", "Арман",
  "Жанна", "Максим", "Айдана", "Тимур", "Камила", "Руслан", "Мадина", "Алексей", "Гульнара", "Данияр"];
const COMMENTS = ["", "", "", "", "День рождения", "Придём с детьми", "Нужен чайник и посуда", "Будем к 10 минут позже", "Корпоратив"];
const SLOTS = [[11, 4], [16, 4], [20, 4]]; // начало и максимум часов — слоты не пересекаются

const pad = n => String(n).padStart(2, "0");
const key = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const pick = a => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

(async () => {
  await migrate();
  if (process.argv.includes("--clear")) {
    const { rowCount } = await pool.query("delete from bookings where source = 'test'");
    console.log(`Удалено тестовых заявок: ${rowCount}`);
    return pool.end();
  }

  const site = (await pool.query("select data from site where id = 1")).rows[0].data;
  const rooms = site.rooms.filter(r => r.active !== false);
  const now = new Date();
  let added = 0, attempts = 0;

  while (added < COUNT && attempts < COUNT * 20) {
    attempts++;
    // ~85% — прошедшие за 60 дней, остальные — на ближайшие 10 дней
    const offset = Math.random() < 0.85 ? -rnd(1, 60) : rnd(0, 10);
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    const [start, maxDur] = pick(SLOTS);
    if (offset === 0 && start <= now.getHours()) continue;
    const room = pick(rooms);
    const dur = rnd(2, Math.min(maxDur, Math.max(...site.booking.durations)));
    const extras = site.extras.filter(() => Math.random() < 0.3).map(e => e.id);
    const total = room.price * dur + site.extras.filter(e => extras.includes(e.id)).reduce((a, e) => a + Number(e.price), 0);

    let status;
    if (offset < 0) status = Math.random() < 0.85 ? "done" : "cancelled";
    else status = Math.random() < 0.5 ? "confirmed" : "new";

    // Заявка поступила за 0–5 дней до посещения, днём или вечером, но не позже текущего момента
    const created = new Date(day.getFullYear(), day.getMonth(), day.getDate() - rnd(0, 5), rnd(9, 22), rnd(0, 59));
    if (created > now) created.setTime(now.getTime() - rnd(5, 600) * 60000);

    const id = crypto.randomBytes(3).toString("hex").toUpperCase() + "T" + added;
    try {
      await pool.query(
        `insert into bookings (id, room, date, start, dur, guests, extras, total, name, phone, comment, status, source, created_at)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'test',$13)`,
        [id, room.id, key(day), start, dur, rnd(2, room.max), JSON.stringify(extras), total, pick(NAMES),
          "7701" + rnd(1000000, 9999999), pick(COMMENTS), status, created]);
      added++;
    } catch (e) {
      if (!String(e.message).includes("slot_taken")) throw e; // слот занят — пробуем другой
    }
  }
  console.log(`Добавлено тестовых заявок: ${added}. Удалить: node seed-test.js --clear`);
  await pool.end();
})().catch(e => { console.error(e.message); process.exit(1); });

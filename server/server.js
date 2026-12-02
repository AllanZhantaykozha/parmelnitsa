// Сервер «Пармельницы»: API бронирований на PostgreSQL и раздача React-сборки (client/dist).
// Запуск: npm start из корня проекта  →  http://localhost:3000
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { pool, checkPassword, migrate } = require("./db");
const DEFAULTS = require("./defaults");

const PORT = Number(process.env.PORT) || 3000;
const DIST = path.resolve(__dirname, "..", "client", "dist");
const UPLOADS = path.join(__dirname, "uploads");
const COOKIE_SECURE = process.env.COOKIE_SECURE === "1"; // включить за HTTPS
const TG_TOKEN = process.env.TELEGRAM_BOT_TOKEN, TG_CHAT = process.env.TELEGRAM_CHAT_ID;
fs.mkdirSync(UPLOADS, { recursive: true });

// Секрет для подписи сессий хранится в файле, чтобы вход не сбрасывался при перезапуске
const SECRET_FILE = path.join(__dirname, ".secret");
const SECRET = process.env.SESSION_SECRET || (fs.existsSync(SECRET_FILE)
  ? fs.readFileSync(SECRET_FILE, "utf8").trim()
  : (() => { const s = crypto.randomBytes(32).toString("hex"); fs.writeFileSync(SECRET_FILE, s); return s; })());

const ACTIVE = ["new", "confirmed", "blocked"];
const STATUSES = ["new", "confirmed", "done", "cancelled", "blocked"];
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
  ".svg": "image/svg+xml", ".ico": "image/x-icon", ".woff2": "font/woff2" };

/* ===== Сессии в httpOnly-cookie ===== */
const SESSION_DAYS = 30;
const sign = s => crypto.createHmac("sha256", SECRET).update(s).digest("base64url");
function makeToken(email) {
  const body = Buffer.from(JSON.stringify({ email, exp: Date.now() + SESSION_DAYS * 864e5 })).toString("base64url");
  return body + "." + sign(body);
}
function readCookie(req, name) {
  const m = new RegExp("(?:^|;\\s*)" + name + "=([^;]+)").exec(req.headers.cookie || "");
  return m ? m[1] : null;
}
function readSession(req) {
  const t = readCookie(req, "pm_session");
  if (!t) return null;
  const [body, sig] = t.split(".");
  if (!body || !sig) return null;
  const a = Buffer.from(sig), b = Buffer.from(sign(body));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try { const p = JSON.parse(Buffer.from(body, "base64url").toString()); return p.exp > Date.now() ? p : null; } catch (e) { return null; }
}
const sessionCookie = (value, maxAge) =>
  `pm_session=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${COOKIE_SECURE ? "; Secure" : ""}`;
async function currentAdmin(req) {
  const s = readSession(req);
  if (!s) return null;
  const { rowCount } = await pool.query("select 1 from admins where email = $1", [s.email]);
  return rowCount ? s.email : null;
}

/* ===== Помощники ===== */
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
function send(res, status, data, headers = {}) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers });
  res.end(data === undefined ? "" : JSON.stringify(data));
}
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on("data", c => { size += c.length; if (size > limit) { reject(new HttpError(413, "Слишком большой запрос")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}
async function readJson(req, limit = 2e6) {
  if (!String(req.headers["content-type"] || "").startsWith("application/json")) throw new HttpError(415, "Ожидается JSON");
  const buf = await readBody(req, limit);
  try { return buf.length ? JSON.parse(buf.toString("utf8")) : {}; } catch (e) { throw new HttpError(400, "Некорректный JSON"); }
}
const pad = n => String(n).padStart(2, "0");
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const addDays = (k, n) => { const [y, m, d] = k.split("-").map(Number); const x = new Date(y, m - 1, d + n); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
const isDate = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
const int = (v, min, max) => { const n = Number(v); return Number.isInteger(n) && n >= min && n <= max ? n : null; };
const str = (v, max) => String(v ?? "").trim().slice(0, max);
const money = n => Number(n || 0).toLocaleString("ru-RU") + " ₸";

// Дополняет сохранённые данные новыми полями из defaults
function withDefaults(data) {
  const d = JSON.parse(JSON.stringify(DEFAULTS));
  for (const k of Object.keys(d)) {
    if (!data || data[k] === undefined) continue;
    d[k] = Array.isArray(d[k]) || typeof d[k] !== "object" ? data[k] : { ...d[k], ...data[k] };
  }
  return d;
}
async function getSite() { return withDefaults((await pool.query("select data from site where id = 1")).rows[0]?.data); }

// Проверяет и нормализует бронь. Для гостей сумма пересчитывается по ценам из базы.
async function cleanBooking(b, admin, site) {
  const room = site.rooms.find(r => r.id === b.room);
  const out = {
    room: str(b.room, 40), date: b.date, start: int(b.start, 0, 23), dur: int(b.dur, 1, admin ? 24 : 12),
    guests: int(b.guests, 0, 100) ?? 1, extras: Array.isArray(b.extras) ? b.extras.map(x => str(x, 40)).slice(0, 20) : [],
    total: int(b.total, 0, 1e8) ?? 0, name: str(b.name, 100), phone: String(b.phone || "").replace(/\D/g, "").slice(0, 15),
    comment: str(b.comment, 1000), status: admin && STATUSES.includes(b.status) ? b.status : "new",
    source: admin ? str(b.source || "admin", 20) : "site"
  };
  if (!isDate(out.date)) throw new HttpError(400, "Неверная дата");
  if (out.start === null || out.dur === null) throw new HttpError(400, "Неверное время или длительность");
  if (admin && !room) throw new HttpError(400, "Такой сауны нет");
  if (!admin) {
    if (!room || room.active === false) throw new HttpError(400, "Сауна недоступна для бронирования");
    if (out.name.length < 2 || out.phone.length !== 11) throw new HttpError(400, "Укажите имя и телефон");
    if (!site.booking.durations.includes(out.dur)) throw new HttpError(400, "Такая длительность недоступна");
    const t = todayKey();
    if (out.date < t || out.date > addDays(t, site.booking.daysAhead)) throw new HttpError(400, "Дата вне периода бронирования");
    if (out.date === t && out.start <= new Date().getHours()) throw new HttpError(400, "Это время уже прошло");
    if (out.guests < 1 || out.guests > room.max) throw new HttpError(400, "Неверное количество гостей");
    const extras = site.extras.filter(e => e.active !== false && out.extras.includes(e.id));
    out.extras = extras.map(e => e.id);
    out.total = room.price * out.dur + extras.reduce((a, e) => a + Number(e.price), 0);
  }
  return out;
}
function dbError(e) {
  if (String(e.message).includes("slot_taken")) return new HttpError(409, "slot_taken");
  if (e.code === "23505") return new HttpError(409, "Бронь с таким номером уже есть");
  return e;
}

// Уведомление администратору в Telegram (если заданы TELEGRAM_BOT_TOKEN и TELEGRAM_CHAT_ID)
function notifyTelegram(site, id, b) {
  if (!TG_TOKEN || !TG_CHAT) return;
  const room = site.rooms.find(r => r.id === b.room);
  const end = (b.start + b.dur) % 24;
  const extras = site.extras.filter(e => b.extras.includes(e.id)).map(e => e.name).join(", ") || "—";
  const [y, m, d] = b.date.split("-");
  const text = `Новая бронь № ${id}\n${room ? room.name : b.room}, ${d}.${m}.${y}, ${pad(b.start)}:00–${pad(end)}:00 (${b.dur} ч)\n` +
    `Гостей: ${b.guests}\nДоп.: ${extras}\nСумма: ${money(b.total)}\n${b.name}, +${b.phone}` + (b.comment ? `\n«${b.comment}»` : "");
  fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: TG_CHAT, text })
  }).then(r => { if (!r.ok) console.error("Telegram: " + r.status); }).catch(e => console.error("Telegram: " + e.message));
}

/* ===== API ===== */
const loginTries = new Map();

async function api(req, res, url) {
  const p = url.pathname, m = req.method;
  const needAdmin = async () => { const a = await currentAdmin(req); if (!a) throw new HttpError(401, "Нужно войти в админку"); return a; };

  if (p === "/api/site" && m === "GET") return send(res, 200, await getSite());
  if (p === "/api/site" && m === "PUT") {
    await needAdmin();
    const data = await readJson(req, 5e6);
    if (!data || !Array.isArray(data.rooms) || !data.rooms.length || !data.brand || !data.booking) throw new HttpError(400, "Неполные данные сайта");
    await pool.query("update site set data = $1, updated_at = now() where id = 1", [data]);
    return send(res, 204);
  }

  if (p === "/api/busy" && m === "GET") {
    const from = url.searchParams.get("from"), to = url.searchParams.get("to");
    if (!isDate(from) || !isDate(to)) throw new HttpError(400, "Неверный период");
    const { rows } = await pool.query("select room, date, start, dur from bookings where status = any($1) and date between $2 and $3", [ACTIVE, from, to]);
    return send(res, 200, rows);
  }

  if (p === "/api/bookings" && m === "POST") {
    const admin = !!(await currentAdmin(req));
    const site = await getSite();
    const b = await cleanBooking(await readJson(req), admin, site);
    const id = crypto.randomBytes(3).toString("hex").toUpperCase() + Date.now().toString(36).slice(-3).toUpperCase();
    try {
      await pool.query(
        `insert into bookings (id, room, date, start, dur, guests, extras, total, name, phone, comment, status, source)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [id, b.room, b.date, b.start, b.dur, b.guests, JSON.stringify(b.extras), b.total, b.name, b.phone, b.comment, b.status, b.source]);
    } catch (e) { throw dbError(e); }
    if (!admin) notifyTelegram(site, id, b);
    return send(res, 201, { id, total: b.total });
  }
  if (p === "/api/bookings" && m === "GET") {
    await needAdmin();
    const { rows } = await pool.query("select * from bookings order by date desc, start desc limit 10000");
    return send(res, 200, rows);
  }
  const bm = /^\/api\/bookings\/([A-Za-z0-9]+)$/.exec(p);
  if (bm && m === "PATCH") {
    await needAdmin();
    const cur = (await pool.query("select * from bookings where id = $1", [bm[1]])).rows[0];
    if (!cur) throw new HttpError(404, "Бронь не найдена");
    const b = await cleanBooking({ ...cur, ...(await readJson(req)) }, true, await getSite());
    try {
      await pool.query(
        `update bookings set room=$2, date=$3, start=$4, dur=$5, guests=$6, extras=$7, total=$8, name=$9, phone=$10, comment=$11, status=$12, source=$13 where id=$1`,
        [bm[1], b.room, b.date, b.start, b.dur, b.guests, JSON.stringify(b.extras), b.total, b.name, b.phone, b.comment, b.status, b.source]);
    } catch (e) { throw dbError(e); }
    return send(res, 204);
  }
  if (bm && m === "DELETE") {
    await needAdmin();
    await pool.query("delete from bookings where id = $1", [bm[1]]);
    return send(res, 204);
  }

  if (p === "/api/login" && m === "POST") {
    const ip = req.socket.remoteAddress, now = Date.now();
    const tries = (loginTries.get(ip) || []).filter(t => now - t < 10 * 60e3);
    if (tries.length >= 10) throw new HttpError(429, "Слишком много попыток. Подождите 10 минут.");
    const { email, password } = await readJson(req);
    const row = (await pool.query("select * from admins where email = lower($1)", [str(email, 200)])).rows[0];
    if (!row || !checkPassword(String(password || ""), row.password_hash)) {
      tries.push(now); loginTries.set(ip, tries);
      throw new HttpError(401, "Неверная почта или пароль");
    }
    loginTries.delete(ip);
    return send(res, 200, { email: row.email }, { "Set-Cookie": sessionCookie(makeToken(row.email), SESSION_DAYS * 86400) });
  }
  if (p === "/api/logout" && m === "POST") return send(res, 204, undefined, { "Set-Cookie": sessionCookie("", 0) });
  if (p === "/api/me" && m === "GET") return send(res, 200, { email: await needAdmin() });

  if (p === "/api/upload" && m === "POST") {
    await needAdmin();
    const ext = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" }[req.headers["content-type"]];
    if (!ext) throw new HttpError(415, "Поддерживаются JPG, PNG и WebP");
    const buf = await readBody(req, 8e6);
    const name = Date.now().toString(36) + crypto.randomBytes(4).toString("hex") + ext;
    fs.writeFileSync(path.join(UPLOADS, name), buf);
    return send(res, 201, { url: "/uploads/" + name });
  }

  throw new HttpError(404, "Нет такого адреса API");
}

/* ===== Статика: React-сборка и загруженные фото ===== */
function sendFile(res, file, cache) {
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }); return res.end("Не найдено"); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": cache });
    res.end(data);
  });
}
function serveStatic(req, res, url) {
  const rel = decodeURIComponent(url.pathname);
  if (rel.startsWith("/uploads/")) return sendFile(res, path.join(UPLOADS, path.basename(rel)), "public, max-age=31536000, immutable");
  const file = path.resolve(DIST, "." + rel);
  if (file.startsWith(DIST + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile())
    return sendFile(res, file, rel.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache");
  // Маршруты одностраничных приложений
  const entry = rel === "/admin" || rel.startsWith("/admin/") ? path.join(DIST, "admin", "index.html") : path.join(DIST, "index.html");
  if (!fs.existsSync(entry)) {
    res.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Фронтенд не собран. Выполните: npm run build");
  }
  sendFile(res, entry, "no-cache");
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (!url.pathname.startsWith("/api/")) return serveStatic(req, res, url);
  try { await api(req, res, url); }
  catch (e) {
    if (!e.status) console.error(e);
    if (!res.headersSent) send(res, e.status || 500, { error: e.status ? e.message : "Внутренняя ошибка сервера" });
  }
});

migrate()
  .then(() => server.listen(PORT, () => {
    console.log(`Сайт:    http://localhost:${PORT}/`);
    console.log(`Админка: http://localhost:${PORT}/admin/`);
    if (!TG_TOKEN) console.log("Telegram-уведомления выключены (нет TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID).");
  }))
  .catch(e => {
    console.error("Не удалось подключиться к PostgreSQL: " + e.message);
    console.error("Проверьте, что служба PostgreSQL запущена и база существует (createdb -U postgres parmelnitsa), или задайте DATABASE_URL.");
    process.exit(1);
  });

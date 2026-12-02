// Сервер «Пармельницы»: раздаёт сайт и API бронирований на PostgreSQL.
// Запуск: cd server && npm install && npm start  →  http://localhost:3000
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { pool, checkPassword, migrate } = require("./db");

const PORT = Number(process.env.PORT) || 3000;
const ROOT = path.resolve(__dirname, "..");
const UPLOADS = path.join(__dirname, "uploads");
fs.mkdirSync(UPLOADS, { recursive: true });

// Секрет для подписи сессий хранится в файле, чтобы вход не сбрасывался при перезапуске
const SECRET_FILE = path.join(__dirname, ".secret");
const SECRET = process.env.SESSION_SECRET || (fs.existsSync(SECRET_FILE)
  ? fs.readFileSync(SECRET_FILE, "utf8").trim()
  : (() => { const s = crypto.randomBytes(32).toString("hex"); fs.writeFileSync(SECRET_FILE, s); return s; })());

const ACTIVE = ["new", "confirmed", "blocked"];
const STATUSES = ["new", "confirmed", "done", "cancelled", "blocked"];
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".ico": "image/x-icon" };

/* ===== Сессии ===== */
const sign = s => crypto.createHmac("sha256", SECRET).update(s).digest("base64url");
function makeToken(email) {
  const body = Buffer.from(JSON.stringify({ email, exp: Date.now() + 30 * 864e5 })).toString("base64url");
  return body + "." + sign(body);
}
function readToken(req) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || "");
  if (!m) return null;
  const [body, sig] = m[1].split(".");
  if (!body || !sig) return null;
  const a = Buffer.from(sig), b = Buffer.from(sign(body));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try { const p = JSON.parse(Buffer.from(body, "base64url").toString()); return p.exp > Date.now() ? p : null; } catch (e) { return null; }
}
async function isAdmin(req) {
  const t = readToken(req);
  if (!t) return false;
  const { rowCount } = await pool.query("select 1 from admins where email = $1", [t.email]);
  return rowCount > 0;
}

/* ===== Помощники ===== */
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
function send(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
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
  const buf = await readBody(req, limit);
  try { return buf.length ? JSON.parse(buf.toString("utf8")) : {}; } catch (e) { throw new HttpError(400, "Некорректный JSON"); }
}
const pad = n => String(n).padStart(2, "0");
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const addDays = (k, n) => { const [y, m, d] = k.split("-").map(Number); const x = new Date(y, m - 1, d + n); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
const isDate = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
const int = (v, min, max) => { const n = Number(v); return Number.isInteger(n) && n >= min && n <= max ? n : null; };
const str = (v, max) => String(v ?? "").trim().slice(0, max);

async function getSite() { return (await pool.query("select data from site where id = 1")).rows[0].data; }

// Проверяет и нормализует бронь. Для гостей пересчитывает сумму по ценам из базы.
async function cleanBooking(b, admin) {
  const site = await getSite();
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
  if (!admin) {
    if (!room || room.active === false) throw new HttpError(400, "Сауна недоступна для бронирования");
    if (out.name.length < 2 || out.phone.length !== 11) throw new HttpError(400, "Укажите имя и телефон");
    const t = todayKey();
    if (out.date < t || out.date > addDays(t, (site.booking.daysAhead || 14) + 1)) throw new HttpError(400, "Дата вне периода бронирования");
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

/* ===== API ===== */
const loginTries = new Map();

async function api(req, res, url) {
  const p = url.pathname, m = req.method;
  const needAdmin = async () => { if (!(await isAdmin(req))) throw new HttpError(401, "Нужно войти в админку"); };

  if (p === "/api/site" && m === "GET") return send(res, 200, await getSite());
  if (p === "/api/site" && m === "PUT") {
    await needAdmin();
    const data = await readJson(req, 5e6);
    if (!data || !Array.isArray(data.rooms) || !data.brand) throw new HttpError(400, "Неполные данные сайта");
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
    const admin = await isAdmin(req);
    const body = await readJson(req);
    const b = await cleanBooking(body, admin);
    const id = /^[A-Z0-9]{4,24}$/.test(body.id || "") ? body.id : crypto.randomBytes(4).toString("hex").toUpperCase();
    try {
      await pool.query(
        `insert into bookings (id, room, date, start, dur, guests, extras, total, name, phone, comment, status, source)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [id, b.room, b.date, b.start, b.dur, b.guests, JSON.stringify(b.extras), b.total, b.name, b.phone, b.comment, b.status, b.source]);
    } catch (e) { throw dbError(e); }
    return send(res, 201, { id, total: b.total });
  }
  if (p === "/api/bookings" && m === "GET") {
    await needAdmin();
    const { rows } = await pool.query("select * from bookings order by date desc, start desc limit 5000");
    return send(res, 200, rows);
  }
  const bm = /^\/api\/bookings\/([A-Za-z0-9]+)$/.exec(p);
  if (bm && m === "PATCH") {
    await needAdmin();
    const cur = (await pool.query("select * from bookings where id = $1", [bm[1]])).rows[0];
    if (!cur) throw new HttpError(404, "Бронь не найдена");
    const b = await cleanBooking({ ...cur, ...(await readJson(req)) }, true);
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
    return send(res, 200, { token: makeToken(row.email), email: row.email });
  }

  if (p === "/api/upload" && m === "POST") {
    await needAdmin();
    const ext = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" }[req.headers["content-type"]];
    if (!ext) throw new HttpError(415, "Поддерживаются JPG, PNG и WebP");
    const buf = await readBody(req, 8e6);
    const name = Date.now().toString(36) + crypto.randomBytes(4).toString("hex") + ext;
    fs.writeFileSync(path.join(UPLOADS, name), buf);
    return send(res, 201, { url: "uploads/" + name });
  }

  throw new HttpError(404, "Нет такого адреса API");
}

/* ===== Статика ===== */
function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === "/") rel = "/index.html";
  // Фронтенд узнаёт, что работает с сервером, из подменённого config.js
  if (rel === "/js/config.js") {
    res.writeHead(200, { "Content-Type": TYPES[".js"], "Cache-Control": "no-store" });
    return res.end('window.PM_CONFIG = { API_URL: "api" };\n');
  }
  let file;
  if (rel.startsWith("/uploads/")) file = path.join(UPLOADS, path.basename(rel));
  else {
    if (/^\/(server|node_modules|\.git)(\/|$)/.test(rel)) { res.writeHead(404); return res.end("Not found"); }
    file = path.resolve(ROOT, "." + rel);
    if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end("Forbidden"); }
  }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }); return res.end("Не найдено"); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream" });
    res.end(data);
  });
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
    console.log(`Админка: http://localhost:${PORT}/admin.html`);
  }))
  .catch(e => {
    console.error("Не удалось подключиться к PostgreSQL: " + e.message);
    console.error("Проверьте, что служба PostgreSQL запущена и база существует (createdb -U postgres parmelnitsa), или задайте DATABASE_URL.");
    process.exit(1);
  });

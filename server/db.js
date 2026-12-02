const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { Pool, types } = require("pg");

// Даты отдаём строками "YYYY-MM-DD", без перевода в часовой пояс
types.setTypeParser(1082, v => v);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || "postgres://postgres@localhost:5432/parmelnitsa"
});

const MIN_PASSWORD = 10;

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  return salt + ":" + crypto.scryptSync(password, salt, 64).toString("hex");
}
function checkPassword(password, stored) {
  const [salt, hash] = String(stored).split(":");
  if (!salt || !hash) return false;
  const a = crypto.scryptSync(password, salt, 64), b = Buffer.from(hash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function randomPassword() {
  const abc = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(crypto.randomBytes(16), b => abc[b % abc.length]).join("");
}

async function setPassword(password) {
  await pool.query(
    `insert into admin_auth (id, password_hash) values (1, $1)
     on conflict (id) do update set password_hash = excluded.password_hash, updated_at = now()`,
    [hashPassword(password)]);
}
async function getPasswordHash() {
  return (await pool.query("select password_hash from admin_auth where id = 1")).rows[0]?.password_hash || null;
}

async function migrate() {
  await pool.query(fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8"));
  const { rowCount } = await pool.query("select 1 from site where id = 1");
  if (!rowCount) await pool.query("insert into site (id, data) values (1, $1)", [require("./defaults")]);

  if (await getPasswordHash()) return;
  // Переход со старого входа «почта + пароль»: сохраняем действующий пароль
  const legacy = (await pool.query("select to_regclass('public.admins') as t")).rows[0].t;
  if (legacy) {
    const row = (await pool.query("select password_hash from admins order by (email = 'admin@local') desc, created_at limit 1")).rows[0];
    if (row) {
      await pool.query("insert into admin_auth (id, password_hash) values (1, $1)", [row.password_hash]);
      await pool.query("drop table admins");
      console.log("Вход в админку переведён на пароль без почты. Пароль остался прежним.");
      return;
    }
    await pool.query("drop table admins");
  }
  // Первый запуск: пароль из ADMIN_PASSWORD или случайный
  const fromEnv = process.env.ADMIN_PASSWORD;
  if (fromEnv && fromEnv.length >= MIN_PASSWORD) {
    await setPassword(fromEnv);
    console.log("Пароль администратора задан из ADMIN_PASSWORD.");
  } else {
    const pw = randomPassword();
    await setPassword(pw);
    console.log(`Пароль администратора: ${pw}\nСохраните его. Сменить: node server/set-password.js <новый пароль>`);
  }
}

module.exports = { pool, hashPassword, checkPassword, migrate, setPassword, getPasswordHash, MIN_PASSWORD };

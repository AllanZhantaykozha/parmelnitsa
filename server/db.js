const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const vm = require("vm");
const { Pool, types } = require("pg");

// Даты отдаём строками "YYYY-MM-DD", без перевода в часовой пояс
types.setTypeParser(1082, v => v);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || "postgres://postgres@localhost:5432/parmelnitsa"
});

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

// Начальное содержимое сайта берём из того же файла, что и фронтенд
function loadDefaults() {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "js", "defaults.js"), "utf8"), ctx);
  return ctx.window.PM_DEFAULTS;
}

async function migrate() {
  await pool.query(fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8"));
  const { rowCount } = await pool.query("select 1 from site where id = 1");
  if (!rowCount) await pool.query("insert into site (id, data) values (1, $1)", [loadDefaults()]);
  const admins = await pool.query("select count(*)::int as n from admins");
  if (!admins.rows[0].n) {
    await pool.query("insert into admins (email, password_hash) values ($1, $2)", ["admin@local", hashPassword("admin")]);
    console.log("Создан администратор по умолчанию: admin@local / admin — смените пароль: npm run create-admin");
  }
}

module.exports = { pool, hashPassword, checkPassword, migrate };

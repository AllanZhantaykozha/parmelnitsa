// Создать администратора или сменить ему пароль:
//   node create-admin.js owner@mail.kz НовыйПароль
const { pool, hashPassword, migrate } = require("./db");

(async () => {
  const [email, password] = process.argv.slice(2);
  if (email === "--remove-default") {
    await migrate();
    const { rows } = await pool.query("select count(*)::int as n from admins where email <> 'admin@local'");
    if (!rows[0].n) { console.log("Сначала создайте свою учётку, потом удаляйте admin@local."); process.exit(1); }
    await pool.query("delete from admins where email = 'admin@local'");
    console.log("Учётка admin@local удалена.");
    return pool.end();
  }
  if (!email || !password || password.length < 6) {
    console.log("Использование: node create-admin.js <почта> <пароль не короче 6 символов>");
    process.exit(1);
  }
  await migrate();
  await pool.query(
    "insert into admins (email, password_hash) values (lower($1), $2) on conflict (email) do update set password_hash = excluded.password_hash",
    [email, hashPassword(password)]
  );
  console.log("Готово: " + email.toLowerCase() + " может входить в админку.");
  if (email.toLowerCase() !== "admin@local") console.log("Чтобы удалить учётку по умолчанию: node create-admin.js --remove-default");
  await pool.end();
})().catch(e => { console.error(e.message); process.exit(1); });

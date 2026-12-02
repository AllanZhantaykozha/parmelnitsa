// Сменить пароль администратора (все текущие входы будут сброшены):
//   node server/set-password.js "НовыйНадёжныйПароль"
// В Docker: docker compose exec app node server/set-password.js "НовыйНадёжныйПароль"
const { pool, migrate, setPassword, MIN_PASSWORD } = require("./db");

(async () => {
  const password = process.argv[2] || "";
  if (password.length < MIN_PASSWORD) {
    console.log(`Использование: node server/set-password.js <пароль не короче ${MIN_PASSWORD} символов>`);
    process.exit(1);
  }
  await migrate();
  await setPassword(password);
  console.log("Пароль администратора изменён. Все прежние входы в админку сброшены.");
  await pool.end();
})().catch(e => { console.error(e.message); process.exit(1); });

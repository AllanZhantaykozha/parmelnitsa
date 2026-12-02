# Пармельница — сайт онлайн-бронирования саун

React + Node.js + PostgreSQL.

```
client/   фронтенд на React (Vite, TypeScript)
  index.html        сайт для гостей
  admin/index.html  админ-панель (/admin/)
  src/site/         компоненты сайта
  src/admin/        компоненты админки
  src/lib/          API-клиент, типы, утилиты
server/   API на Node.js + PostgreSQL, раздаёт собранный фронтенд
```

Старые файлы в корне (`index.html`, `admin.html`, `css/`, `js/`) — демо-версия для GitHub Pages,
к новому сайту не относятся.

## Запуск на компьютере

Нужны Node.js 20+ и PostgreSQL.

1. Создайте базу (один раз): `createdb -U postgres parmelnitsa`
2. Дважды кликните `start.bat` — или вручную:
   ```
   npm run setup
   npm run build
   npm start
   ```
3. Сайт: http://localhost:3000/ · Админка: http://localhost:3000/admin/

При первом запуске сервер сам создаёт таблицы, заполняет тексты и создаёт
администратора **admin@local / admin**. Смените его:
```
cd server
node create-admin.js owner@mail.kz НадёжныйПароль
node create-admin.js --remove-default
```

## Разработка

Два терминала:
```
npm run dev:server   # API на :3000, перезапуск при изменениях
npm run dev:client   # Vite на :5173 с горячей перезагрузкой, /api проксируется на :3000
```
Проверка типов: `npm run typecheck`.

Тестовые данные: `npm run seed:test` добавляет 50 заявок за 2 месяца (помечены как тестовые),
`npm run seed:clear` удаляет только их.

## Настройки сервера (переменные окружения)

| Переменная | Назначение |
|---|---|
| `DATABASE_URL` | подключение к PostgreSQL, по умолчанию `postgres://postgres@localhost:5432/parmelnitsa` |
| `PORT` | порт, по умолчанию 3000 |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | уведомления о новых бронях в Telegram |
| `COOKIE_SECURE=1` | включить на хостинге с HTTPS |
| `SESSION_SECRET` | секрет сессий (иначе создаётся `server/.secret`) |

## Что делает сервер

- Хранит тексты, цены, сауны и брони в PostgreSQL.
- Пересчитывает сумму брони по ценам из базы — гость не может её подменить.
- Не даёт занять одно время дважды (проверка в базе, с учётом ночных броней через полночь).
- Вход в админку — httpOnly-cookie на 30 дней, ограничение попыток входа.
- Фото из админки сохраняются в `server/uploads/`.

## Перенос на хостинг

VPS с Node.js и PostgreSQL: скопировать проект, `npm run setup && npm run build`,
задать `DATABASE_URL` и `COOKIE_SECURE=1`, запустить `npm start` через pm2 или systemd,
поставить перед ним nginx с HTTPS. Резервное копирование: `pg_dump parmelnitsa` и папка `server/uploads/`.

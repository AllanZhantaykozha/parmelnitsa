-- Схема базы «Пармельница». Применяется автоматически при запуске сервера.

create table if not exists site (
  id int primary key default 1 check (id = 1),
  data jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists bookings (
  id text primary key,
  room text not null,
  date date not null,
  start int not null check (start between 0 and 23),
  dur int not null check (dur between 1 and 24),
  guests int not null default 0,
  extras jsonb not null default '[]',
  total int not null default 0,
  name text not null default '',
  phone text not null default '',
  comment text not null default '',
  status text not null default 'new' check (status in ('new','confirmed','done','cancelled','blocked')),
  source text not null default 'site',
  created_at timestamptz not null default now()
);
create index if not exists bookings_date_idx on bookings (date);

-- Пароль администратора (одна строка). Вход в админку — только по паролю.
create table if not exists admin_auth (
  id int primary key default 1 check (id = 1),
  password_hash text not null,
  updated_at timestamptz not null default now()
);

-- Защита от двойного бронирования (с учётом перехода через полночь)
create or replace function check_booking_overlap() returns trigger language plpgsql as $$
begin
  if new.status in ('new','confirmed','blocked') and exists (
    select 1 from bookings b
    where b.room = new.room and b.id <> new.id
      and b.status in ('new','confirmed','blocked')
      and tsrange(b.date + make_interval(hours => b.start), b.date + make_interval(hours => b.start + b.dur))
       && tsrange(new.date + make_interval(hours => new.start), new.date + make_interval(hours => new.start + new.dur))
  ) then
    raise exception 'slot_taken';
  end if;
  return new;
end $$;

drop trigger if exists bookings_overlap on bookings;
create trigger bookings_overlap before insert or update on bookings
  for each row execute function check_booking_overlap();

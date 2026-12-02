-- Схема базы для сайта «Пармельница».
-- Выполните целиком в Supabase: SQL Editor → New query → вставить → Run.

-- Содержимое сайта (тексты, цены, фото) — одна строка с JSON
create table if not exists public.site (
  id int primary key default 1 check (id = 1),
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Брони
create table if not exists public.bookings (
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
create index if not exists bookings_date_idx on public.bookings (date);

-- Защита от двойного бронирования одного времени (с учётом перехода через полночь)
create or replace function public.check_booking_overlap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('new','confirmed','blocked') and exists (
    select 1 from public.bookings b
    where b.room = new.room and b.id <> new.id
      and b.status in ('new','confirmed','blocked')
      and tsrange(b.date + make_interval(hours => b.start), b.date + make_interval(hours => b.start + b.dur))
       && tsrange(new.date + make_interval(hours => new.start), new.date + make_interval(hours => new.start + new.dur))
  ) then
    raise exception 'slot_taken';
  end if;
  return new;
end $$;
drop trigger if exists bookings_overlap on public.bookings;
create trigger bookings_overlap before insert or update on public.bookings
  for each row execute function public.check_booking_overlap();

-- Занятые часы для публичного сайта (без имён и телефонов)
create or replace function public.busy_slots(d_from date, d_to date)
returns table (room text, date date, start int, dur int)
language sql stable security definer set search_path = public as $$
  select room, date, start, dur from public.bookings
  where status in ('new','confirmed','blocked') and date between d_from and d_to;
$$;
grant execute on function public.busy_slots(date, date) to anon, authenticated;

-- Администраторы: только эти почты могут управлять сайтом.
-- Замените почту на свою и выполните строку insert (можно добавить несколько).
create table if not exists public.admins (email text primary key);
alter table public.admins enable row level security;
-- insert into public.admins (email) values ('owner@example.com');

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where lower(email) = lower(auth.jwt() ->> 'email'));
$$;

-- Права доступа
alter table public.site enable row level security;
alter table public.bookings enable row level security;

drop policy if exists "site read" on public.site;
create policy "site read" on public.site for select to anon, authenticated using (true);
drop policy if exists "site admin write" on public.site;
create policy "site admin write" on public.site for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Гости могут только создать новую заявку; читать чужие брони нельзя
drop policy if exists "guest insert" on public.bookings;
create policy "guest insert" on public.bookings for insert to anon
  with check (status = 'new' and source = 'site' and dur between 1 and 12);
drop policy if exists "admin all" on public.bookings;
create policy "admin all" on public.bookings for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Хранилище фотографий
insert into storage.buckets (id, name, public) values ('photos', 'photos', true)
  on conflict (id) do nothing;
drop policy if exists "photos admin upload" on storage.objects;
create policy "photos admin upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and public.is_admin());
drop policy if exists "photos admin delete" on storage.objects;
create policy "photos admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and public.is_admin());

-- Ruka Tools — skema Supabase. Jalankan di SQL Editor (sekali).
-- Sebelum itu: Authentication → Providers → Email → matikan "Confirm email".

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_.]{3,20}$'),
  email text check (email is null or length(email) <= 120),
  avatar_url text check (avatar_url is null or avatar_url ~ '^https://res\.cloudinary\.com/'),
  is_dev boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists "profiles read" on public.profiles;
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles read" on public.profiles for select to authenticated using (true);
create policy "profiles update own" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
-- username tidak boleh diganti dari klien
revoke update on public.profiles from authenticated;
grant update (email, avatar_url) on public.profiles to authenticated;

-- buat profil otomatis saat user baru (username dari metadata; user Google dapat username dari email + sufiks)
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare base text; uname text; n int := 0;
begin
  base := lower(coalesce(new.raw_user_meta_data->>'username', split_part(coalesce(new.email, 'user'), '@', 1)));
  base := regexp_replace(base, '[^a-z0-9_.]', '', 'g');
  if length(base) < 3 then base := 'user' || base; end if;
  base := left(base, 14); uname := base;
  while exists (select 1 from public.profiles where username = uname) loop
    n := n + 1; uname := left(base, 14) || floor(random() * 9000 + 1000)::int::text;
    exit when n > 20;
  end loop;
  insert into public.profiles (id, username, avatar_url)
  values (new.id, uname, case when new.raw_user_meta_data->>'avatar_url' ~ '^https://res\.cloudinary\.com/' then new.raw_user_meta_data->>'avatar_url' else null end);
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.username_available(u text) returns boolean language sql security definer set search_path = public stable as $$
  select not exists (select 1 from public.profiles where username = lower(u));
$$;
grant execute on function public.username_available(text) to anon, authenticated;

-- Global chat
create table if not exists public.messages (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  username text not null default '',
  is_dev boolean not null default false,
  text text check (text is null or length(text) <= 500),
  image_url text check (image_url is null or image_url ~ '^https://res\.cloudinary\.com/'),
  created_at timestamptz not null default now(),
  check (text is not null or image_url is not null)
);
create index if not exists messages_created_idx on public.messages (created_at desc);
alter table public.messages enable row level security;
drop policy if exists "messages read" on public.messages;
drop policy if exists "messages insert own" on public.messages;
create policy "messages read" on public.messages for select to authenticated using (true);
create policy "messages insert own" on public.messages for insert to authenticated with check (user_id = auth.uid());

-- username diisi server (tidak bisa dipalsukan) + batasi 1 pesan / detik per user
create or replace function public.messages_before_insert() returns trigger language plpgsql security definer set search_path = public as $$
begin
  select username, is_dev into new.username, new.is_dev from public.profiles where id = auth.uid();
  if not found then new.username := ''; new.is_dev := false; end if;
  if exists (select 1 from public.messages where user_id = auth.uid() and created_at > now() - interval '1 second') then
    raise exception 'Terlalu cepat, tunggu sebentar';
  end if;
  return new;
end $$;
drop trigger if exists messages_bi on public.messages;
create trigger messages_bi before insert on public.messages for each row execute function public.messages_before_insert();

do $$ begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null; end $$;

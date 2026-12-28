-- Lencana Developer. Jalankan SEKALI di Supabase → SQL Editor (aman diulang).

alter table public.profiles add column if not exists is_dev boolean not null default false;
alter table public.messages add column if not exists is_dev boolean not null default false;

-- is_dev tidak bisa diubah dari aplikasi (hanya kolom email & avatar_url yang boleh)
revoke update on public.profiles from authenticated;
grant update (email, avatar_url) on public.profiles to authenticated;

-- pesan chat: username & is_dev diisi server, tidak bisa dipalsukan
create or replace function public.messages_before_insert() returns trigger language plpgsql security definer set search_path = public as $$
begin
  select username, is_dev into new.username, new.is_dev from public.profiles where id = auth.uid();
  if not found then new.username := ''; new.is_dev := false; end if;
  if exists (select 1 from public.messages where user_id = auth.uid() and created_at > now() - interval '1 second') then
    raise exception 'Terlalu cepat, tunggu sebentar';
  end if;
  return new;
end $$;

-- JADIKAN AKUNMU DEVELOPER: ganti USERNAME_KAMU dengan username-mu (huruf kecil), lalu jalankan baris ini
update public.profiles set is_dev = true where username = 'USERNAME_KAMU';

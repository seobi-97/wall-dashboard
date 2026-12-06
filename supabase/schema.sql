-- 품앗이 보드 Supabase 스키마
-- 새 프로젝트를 만들면 SQL Editor에 이 파일 전체를 붙여 한 번 실행한다.

-- ───────── 테이블 ─────────

create table public.cards (
  id          text primary key default gen_random_uuid()::text,
  text        text not null check (char_length(text) between 1 and 40),
  author      text not null default '' check (char_length(author) <= 20),
  x           double precision not null,
  y           double precision not null,
  rotation    double precision not null default 0,
  hidden      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index cards_created_at_idx on public.cards (created_at);

create table public.links (
  id          text primary key default gen_random_uuid()::text,
  from_id     text not null references public.cards(id) on delete cascade,
  to_id       text not null references public.cards(id) on delete cascade,
  source      text not null default 'admin' check (source in ('visitor','admin')),
  created_at  timestamptz not null default now(),
  check (from_id <> to_id)
);
-- A→B와 B→A를 같은 실로 본다
create unique index links_pair_uniq
  on public.links (least(from_id, to_id), greatest(from_id, to_id));

create table public.settings (
  id          int primary key default 1 check (id = 1),
  data        jsonb not null,
  updated_at  timestamptz not null default now()
);
insert into public.settings (id, data) values (1, '{}'::jsonb);

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger cards_touch before update on public.cards
  for each row execute function public.touch_updated_at();
create trigger settings_touch before update on public.settings
  for each row execute function public.touch_updated_at();

-- ───────── 권한(RLS) ─────────

create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

alter table public.cards    enable row level security;
alter table public.links    enable row level security;
alter table public.settings enable row level security;
alter table public.admins   enable row level security;

create policy "read cards"    on public.cards    for select using (true);
create policy "read links"    on public.links    for select using (true);
create policy "read settings" on public.settings for select using (true);

create policy "visitor add card" on public.cards for insert
  to anon, authenticated
  with check (hidden = false);

create policy "admin update cards" on public.cards for update
  to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin delete cards" on public.cards for delete
  to authenticated using (public.is_admin());
create policy "admin insert hidden cards" on public.cards for insert
  to authenticated with check (public.is_admin());

create policy "admin links" on public.links for all
  to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "admin settings" on public.settings for update
  to authenticated using (public.is_admin()) with check (public.is_admin());

-- ───────── 실시간 ─────────

alter publication supabase_realtime add table public.cards, public.links, public.settings;

-- ───────── 관리자 등록 (계정마다) ─────────
-- 1) Authentication → Users → Add user 로 이메일 계정을 만든다.
-- 2) 아래 이메일을 바꿔 실행한다.
-- insert into public.admins (user_id)
-- select id from auth.users where email = 'admin@example.com';

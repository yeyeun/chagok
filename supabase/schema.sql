-- 차곡 (계획·습관 체크 앱) Supabase 스키마
-- Supabase 대시보드 > SQL Editor 에 통째로 붙여넣고 Run 하세요.

create extension if not exists "pgcrypto";

-- 카테고리 (자유 깊이 트리)
create table if not exists public.categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  parent_id   uuid references public.categories(id) on delete cascade,
  name        text not null,
  color       text,
  sort        integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- 계획 (단기 = short, 장기/습관 = long)
create table if not exists public.plans (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  category_id      uuid references public.categories(id) on delete cascade,
  title            text not null,
  type             text not null check (type in ('short', 'long')),
  -- 단기
  due_date         date,
  done             boolean not null default false,
  done_at          timestamptz,
  -- 장기(습관) 반복: daily | weekdays | weekly_n | monthly_day | every_n
  repeat_kind      text check (repeat_kind in ('daily', 'weekdays', 'weekly_n', 'monthly_day', 'every_n')),
  repeat_weekdays  smallint[],          -- 0=일 ~ 6=토 (weekdays 일 때)
  repeat_n         integer,             -- 주 N회 / 매월 N일 / N일마다
  start_date       date,
  archived         boolean not null default false,
  memo             text,
  sort             integer not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- 습관 실천 체크 (하루 1건)
create table if not exists public.checks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  plan_id     uuid not null references public.plans(id) on delete cascade,
  date        date not null,
  created_at  timestamptz not null default now(),
  unique (plan_id, date)
);

-- 사용자 설정
create table if not exists public.settings (
  user_id     uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  week_start  smallint not null default 1,   -- 1=월요일, 0=일요일
  seeded      boolean not null default false,
  updated_at  timestamptz not null default now()
);

create index if not exists categories_user_idx on public.categories(user_id);
create index if not exists plans_user_idx on public.plans(user_id);
create index if not exists checks_user_date_idx on public.checks(user_id, date);

-- 행 수준 보안: 본인 데이터만 읽고 쓸 수 있음
alter table public.categories enable row level security;
alter table public.plans      enable row level security;
alter table public.checks     enable row level security;
alter table public.settings   enable row level security;

drop policy if exists "own categories" on public.categories;
create policy "own categories" on public.categories
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own plans" on public.plans;
create policy "own plans" on public.plans
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own checks" on public.checks;
create policy "own checks" on public.checks
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own settings" on public.settings;
create policy "own settings" on public.settings
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 앱(로그인한 사용자)이 Data API로 테이블에 접근할 수 있게 권한 부여
-- (2026년 5월 이후 만든 Supabase 프로젝트는 이 GRANT가 없으면 접근이 막힘. 누가 무엇을 볼지는 위 RLS 정책이 제한함)
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.categories, public.plans, public.checks, public.settings to authenticated;

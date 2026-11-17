-- 메인 화면 팝업. 관리자 → 콘텐츠 관리 → 팝업에서 만들고 고칩니다. (src/lib/admin/content.js)
-- 노출이 켜져 있고 노출 기간 안인 팝업만 손님에게 보입니다. (src/lib/content/home.js listHomePopups)
-- 여러 개면 sort_order 순서대로 하나씩 뜨고, 손님이 '오늘 하루 보지 않기'를 누르면 그날은 다시 뜨지 않습니다(브라우저에만 기억).
-- 적용: Supabase 대시보드 → SQL Editor에 이 파일 전체를 붙여 넣고 Run. 여러 번 실행해도 안전합니다.

create table if not exists public.popups (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  body        text,
  image_url   text,
  link        text,
  link_label  text,
  sort_order  int not null default 0,
  active      boolean not null default false,
  starts_at   timestamptz,
  ends_at     timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint popups_period check (starts_at is null or ends_at is null or starts_at <= ends_at)
);

comment on table public.popups is '메인 화면 팝업. 새로 만들면 꺼진 상태(active = false)로 시작한다.';
comment on column public.popups.link_label is '링크 버튼 글자. 비우면 화면이 "자세히 보기"를 쓴다.';

create index if not exists popups_active_order_idx on public.popups (sort_order) where active;

drop trigger if exists popups_touch on public.popups;
create trigger popups_touch before update on public.popups
  for each row execute function public.touch_updated_at();

alter table public.popups enable row level security;
drop policy if exists "팝업 공개" on public.popups;
drop policy if exists "관리자 팝업" on public.popups;
create policy "팝업 공개" on public.popups for select using (active);
create policy "관리자 팝업" on public.popups for all using (public.is_admin()) with check (public.is_admin());

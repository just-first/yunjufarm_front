-- 사이트 방문 기록. 손님 화면을 열 때마다 한 줄씩 쌓고, 관리자 대시보드 '방문자'가 오늘 시간대별·최근 7일 추세를 봅니다.
-- 쓰기: /api/visit (src/app/api/visit/route.js) 가 서버 키로만 넣습니다. 읽기: src/lib/admin/visits.js
-- 개인정보: IP·브라우저 정보(User-Agent)는 저장하지 않습니다. visitor는 IP+브라우저+날짜+서버 비밀값을 해시한 값이라
--   같은 날 같은 사람만 묶이고, 다음 날이면 달라져 사람을 따라갈 수 없습니다. (쿠키 없음)
-- 보관: 90일. 예약 작업 /api/cron/orders 가 하루 한 번 지웁니다. (src/lib/visits.js pruneOldVisits)
-- 적용: Supabase 대시보드 → SQL Editor에 이 파일 전체를 붙여 넣고 Run. 여러 번 실행해도 안전합니다.

create table if not exists public.site_visits (
  id             bigserial primary key,
  visited_at     timestamptz not null default now(),
  day            date not null default (now() at time zone 'Asia/Seoul')::date,
  visitor        text not null,
  path           text not null,
  referrer_host  text,
  is_mobile      boolean not null default false
);

comment on table public.site_visits is '손님 화면 조회 기록(관리자 · 주인 화면 제외). IP·User-Agent는 저장하지 않는다. 90일 보관.';
comment on column public.site_visits.day is '한국 날짜(KST).';
comment on column public.site_visits.visitor is 'sha256(IP + User-Agent + 한국 날짜 + 서버 비밀값) 앞부분. 그날 안에서만 같은 사람으로 묶인다.';
comment on column public.site_visits.referrer_host is '다른 사이트에서 들어왔을 때 그 사이트 주소(호스트만). 사이트 안 이동이면 비움.';

create index if not exists site_visits_day_idx on public.site_visits (day);
create index if not exists site_visits_visited_at_idx on public.site_visits (visited_at);

-- 정책 없이 RLS만 켜 둡니다: 브라우저(anon·로그인 회원)는 읽기·쓰기 모두 막히고, 서버 키만 다룹니다.
alter table public.site_visits enable row level security;

-- 대시보드 집계: 최근 p_days일(오늘 포함, 한국 날짜)의 날짜·시간대별 조회 수와 방문자 수.
-- hour가 null인 줄은 그날 전체 합계입니다(시간대별 방문자를 더하면 한 사람이 여러 번 세지므로 따로 셉니다).
create or replace function public.site_visit_stats(p_days int default 7)
returns table (day date, hour int, views bigint, visitors bigint)
language sql
stable
set search_path = public
as $$
  select v.day, v.hour, count(*), count(distinct v.visitor)
  from (
    select day, visitor, extract(hour from visited_at at time zone 'Asia/Seoul')::int as hour
    from public.site_visits
    where day > (now() at time zone 'Asia/Seoul')::date - least(greatest(p_days, 1), 90)
  ) v
  group by grouping sets ((v.day, v.hour), (v.day))
$$;

revoke all on function public.site_visit_stats(int) from public, anon, authenticated;
grant execute on function public.site_visit_stats(int) to service_role;

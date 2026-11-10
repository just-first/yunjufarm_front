-- API 호출 횟수 제한(AI 비용·저장소 방어).
--
-- 서버 메모리에 세면 Vercel처럼 서버가 여러 대로 뜰 때 대마다 따로 세어 한도가 무의미해진다.
-- 그래서 DB 한 곳에서 센다. 키는 'copy:ip:1.2.3.4'(한 사람)나 'copy:all'(전체 하루 상한)처럼 앱이 정한다.
-- 창(window)은 고정 구간이고, 하루 창은 한국 시각 자정에 바뀐다.

create table if not exists public.api_quota (
  key          text not null,
  window_start timestamptz not null,
  hits         int not null default 0,
  primary key (key, window_start)
);
comment on table public.api_quota is 'API 호출 횟수(take_api_quota). service_role만 씀';

-- 정책 없이 RLS만 켜 두면 anon·authenticated는 읽지도 쓰지도 못한다.
alter table public.api_quota enable row level security;

create or replace function public.take_api_quota(p_key text, p_limit int, p_window_seconds int)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  kst_offset constant int := 9 * 3600;
  w timestamptz := to_timestamp(
    floor((extract(epoch from now()) + kst_offset) / p_window_seconds) * p_window_seconds - kst_offset
  );
  n int;
begin
  insert into public.api_quota as q (key, window_start, hits) values (p_key, w, 1)
  on conflict (key, window_start) do update set hits = q.hits + 1
  returning q.hits into n;

  -- 지난 창은 가끔 정리한다 (100번에 한 번꼴)
  if random() < 0.01 then
    delete from public.api_quota where window_start < now() - interval '2 days';
  end if;

  return n <= p_limit;
end;
$$;

revoke execute on function public.take_api_quota(text, int, int) from public, anon, authenticated;
grant execute on function public.take_api_quota(text, int, int) to service_role;

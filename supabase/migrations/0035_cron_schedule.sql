-- 예약 작업을 Supabase pg_cron이 부르게 합니다. (배포를 Railway로 옮긴 뒤 vercel.json crons는 돌지 않음)
-- pg_cron이 정해진 시각에 pg_net으로 배포 주소의 /api/cron/* 를 Authorization: Bearer <CRON_SECRET> 으로 부릅니다.
--
-- 배포 주소와 비밀값은 이 파일에 넣지 않고 Vault에 둡니다. 처음 한 번(또는 값이 바뀌면) SQL Editor에서:
--   select vault.create_secret('https://<배포 주소>', 'cron_site_url');
--   select vault.create_secret('<Railway의 CRON_SECRET과 같은 값>', 'cron_secret');
--   (바꿀 때) select vault.update_secret((select id from vault.secrets where name = 'cron_secret'), '<새 값>');
-- 둘 중 하나라도 없으면 호출하지 않고 넘어갑니다.
--
-- 확인:  select * from cron.job;
--        select * from cron.job_run_details order by start_time desc limit 10;
--        select id, status_code, left(content, 200) from net._http_response order by created desc limit 10;

create extension if not exists pg_cron;
create extension if not exists pg_net;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.call_cron(path text)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  site text := (select decrypted_secret from vault.decrypted_secrets where name = 'cron_site_url');
  secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret');
begin
  if site is null or secret is null then
    raise notice 'cron_site_url / cron_secret 이 Vault에 없어 % 호출을 건너뜁니다.', path;
    return null;
  end if;
  return net.http_get(
    url := rtrim(site, '/') || path,
    headers := jsonb_build_object('Authorization', 'Bearer ' || secret),
    timeout_milliseconds := 60000
  );
end;
$$;

revoke all on function private.call_cron(text) from public, anon, authenticated;

-- 시각은 UTC 기준 (한국 시간 = UTC + 9)
select cron.schedule('yunju-alerts',        '0 0 * * *',  $$select private.call_cron('/api/cron/alerts')$$);        -- 09:00 KST 재고·판매자 알림
select cron.schedule('yunju-orders',        '30 0 * * *', $$select private.call_cron('/api/cron/orders')$$);        -- 09:30 KST 주문 자동 처리
select cron.schedule('yunju-market-prices', '0 7 * * *',  $$select private.call_cron('/api/cron/market-prices')$$); -- 16:00 KST 시세 저장

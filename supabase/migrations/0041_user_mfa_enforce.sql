-- 0041: 2단계 인증(인증 앱, Supabase Auth MFA TOTP)을 켠 계정은 코드까지 확인한 세션(aal2)으로만 본인 데이터를 읽고 쓰게 합니다.
--
-- 왜: 화면(로그인 창)과 서버(getServerUser)에서 코드를 묻더라도, 비밀번호만 맞힌 세션(aal1) 토큰으로
--     Supabase REST를 직접 부르면 RLS만 지나면 됩니다. 그래서 DB에서도 같은 조건을 겁니다.
-- 영향: 인증 앱을 등록하지 않은 계정(2026-11-27 기준 전원, auth.mfa_factors 0행)은 아무것도 바뀌지 않습니다.
--       비회원(anon)과 서버(secret key, service_role)도 바뀌지 않습니다 — 아래 정책은 authenticated에만 겁니다.
-- 방식: 기존 정책은 그대로 두고 RESTRICTIVE 정책을 하나 더 겁니다(기존 허용 조건 AND 이 조건).
--       Supabase 문서 "Enforce MFA for enrolled users" 방식입니다.

-- authenticated는 auth.mfa_factors를 읽을 수 없어서, 노출되지 않는 private 스키마의 확인 함수를 씁니다.
-- 이 함수는 "지금 부른 본인"의 상태만 돌려주고 다른 사람 정보는 알려주지 않습니다.
create schema if not exists private;

create or replace function private.mfa_ok()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
      or not exists (
        select 1
        from auth.mfa_factors f
        where f.user_id = (select auth.uid())
          and f.status = 'verified'
      )
$$;

comment on function private.mfa_ok() is
  '2단계 인증을 켠 계정이면 aal2 토큰일 때만 true. 켜지 않은 계정은 항상 true. (0041)';

revoke all on function private.mfa_ok() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.mfa_ok() to authenticated;

-- 본인 데이터 정책(auth.uid())이 걸린 표 34개 (2026-11-27 pg_policies 기준)
do $$
declare
  t text;
begin
  foreach t in array array[
    'addresses', 'admin_profiles', 'ai_generations', 'buyer_profiles', 'cart_items', 'chat_messages', 'consents',
    'disputes', 'farmer_follows', 'farmers', 'inquiries', 'inquiry_messages', 'notifications', 'order_groups',
    'orders', 'payments', 'point_transactions', 'product_copy', 'product_facts', 'product_images',
    'product_options', 'product_price_comparisons', 'products', 'profiles', 'refunds', 'reports', 'reviews',
    'seller_profiles', 'settlement_items', 'settlements', 'shipments', 'survey_responses', 'user_roles', 'wishlists'
  ]
  loop
    if to_regclass('public.' || t) is null then
      raise notice '0041: public.% 없음, 건너뜀', t;
      continue;
    end if;
    execute format('drop policy if exists mfa_required on public.%I', t);
    execute format(
      'create policy mfa_required on public.%I as restrictive for all to authenticated '
      || 'using ((select private.mfa_ok())) with check ((select private.mfa_ok()))',
      t
    );
  end loop;
end
$$;

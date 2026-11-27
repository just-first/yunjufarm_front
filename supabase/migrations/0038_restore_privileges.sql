-- 2026-11-27 싱가포르 프로젝트로 옮긴 뒤 권한(grant/revoke)이 기본값으로 돌아가 있던 것을 되돌립니다.
-- 이전 마이그레이션(0002·0012·0014·0016·0017·0021·0022·0023·0026·0027·0032)에 있던 revoke/grant를 한곳에 모았습니다.
-- 빠져 있으면: 공개 키만으로 /rest/v1/rpc/grant_admin 을 불러 스스로 관리자가 되거나,
-- decrement_stock·restore_stock 으로 재고를 바꾸거나, resolve_login_email 로 아이디→이메일을 알아낼 수 있습니다.
-- 몇 번 실행해도 결과가 같습니다.

-- 서버(service_role)만 부르는 함수
revoke execute on function public.grant_admin(uuid, text)                 from public, anon, authenticated;
revoke execute on function public.decrement_stock(uuid, int)              from public, anon, authenticated;
revoke execute on function public.restore_stock(uuid, int)                from public, anon, authenticated;
revoke execute on function public.purge_retired_options()                 from public, anon, authenticated;
revoke execute on function public.take_api_quota(text, int, int)          from public, anon, authenticated;
revoke execute on function public.resolve_login_email(text)               from public, anon, authenticated;
revoke execute on function public.resolve_admin_login_email(text)         from public, anon, authenticated;
revoke execute on function public.search_knowledge(text, extensions.vector, int, int) from public, anon, authenticated;
revoke execute on function public._json_insert(regclass, jsonb)           from public, anon, authenticated;
revoke execute on function public._json_update(regclass, text, uuid, jsonb) from public, anon, authenticated;
revoke execute on function public.edit_seller_product(uuid, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.save_seller_recipes(uuid, text, jsonb)  from public, anon, authenticated;
revoke all     on function public.site_visit_stats(int)                   from public, anon, authenticated;

grant execute on function public.grant_admin(uuid, text)                  to service_role;
grant execute on function public.decrement_stock(uuid, int)               to service_role;
grant execute on function public.restore_stock(uuid, int)                 to service_role;
grant execute on function public.purge_retired_options()                  to service_role;
grant execute on function public.take_api_quota(text, int, int)           to service_role;
grant execute on function public.resolve_login_email(text)                to service_role;
grant execute on function public.resolve_admin_login_email(text)          to service_role;
grant execute on function public.search_knowledge(text, extensions.vector, int, int) to service_role;
grant execute on function public._json_insert(regclass, jsonb)            to service_role;
grant execute on function public._json_update(regclass, text, uuid, jsonb) to service_role;
grant execute on function public.edit_seller_product(uuid, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) to service_role;
grant execute on function public.save_seller_recipes(uuid, text, jsonb)   to service_role;
grant execute on function public.site_visit_stats(int)                    to service_role;

-- 트리거 함수 (트리거로만 실행되므로 직접 호출할 이유가 없음)
revoke execute on function public.handle_new_user()                from public, anon, authenticated;
revoke execute on function public.seller_profiles_after_approve()  from public, anon, authenticated;
revoke execute on function public.sync_product_stock()             from public, anon, authenticated;
revoke execute on function public.inquiry_messages_after_insert()  from public, anon, authenticated;

-- 로그인 토큰 훅: Supabase Auth만 부름
grant  execute on function public.custom_access_token_hook to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook from authenticated, anon, public;

-- 관리자 세션 표: 서버만
revoke all on public.admin_sessions from anon, authenticated;

-- 사이트 설정: 공개 칸만 (알림 수신자 연락처 등은 숨김)
revoke select on public.site_settings from anon, authenticated;
grant select (
  id, shipping_fee, free_shipping_over, ship_cutoff_hour, ship_weekdays, auto_confirm_days,
  company_name, company_ceo, company_address, company_phone, company_email, company_biz_number,
  company_mail_order_no, updated_at
) on public.site_settings to anon, authenticated;

-- 개발용 기초 데이터. 로그인이 붙기 전까지 화면이 쓰는 판매자·농가를 DB에 만든다.
--
-- 실행: Supabase 대시보드 → SQL Editor에 붙여 넣고 Run (여러 번 실행해도 안전)
-- 운영 DB에 넣을 데이터가 아니라서 migrations가 아니라 seed에 둔다.
--
-- id를 고정값으로 두는 이유: 화면은 아직 src/data/farmers.js의 숫자 id(1~6)로 농가를 찾는다.
-- src/lib/db/ids.js가 숫자 id ↔ 아래 uuid를 서로 바꾼다. 로그인·농가 관리가 붙으면 지운다.

-- ── 개발용 판매자 계정 ─────────────────────────────────────
-- 비밀번호가 없어 로그인은 안 되고, products.seller_id(NOT NULL)를 채우는 용도다.
-- 가입 트리거(handle_new_user)가 profiles·buyer 역할을 같이 만든다.
insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values (
  '00000000-0000-0000-0000-000000000000',
  '00000000-0000-4000-8000-0000000000a1',
  'authenticated', 'authenticated',
  'dev-seller@yunjufarm.local',
  '{"provider": "email", "providers": ["email"]}',
  '{"name": "개발용 판매자"}',
  now(), now()
)
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
values ('00000000-0000-4000-8000-0000000000a1', 'seller')
on conflict do nothing;

-- src/data/sellerProfile.js와 같은 값
insert into public.seller_profiles
  (user_id, shop_name, biz_number, mail_order_number, ceo, address, contact_phone, contact_email, status, approved_at)
values (
  '00000000-0000-4000-8000-0000000000a1',
  '성환 배 농가', '235-87-03341', '2025-충남천안-2000', '배윤주',
  '충남 천안시 서북구 동서대로 163, 충남타워 1002호', '041-544-2566', 'olive7083@naver.com',
  'active', now()
)
on conflict (user_id) do nothing;

-- ── 농가 (src/data/farmers.js의 id 1~6) ────────────────────
insert into public.farmers (id, seller_id, name, region, years, image_url, quote) values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-0000000000a1', '성환 배 농가', '충남 천안 성환', 30, '/images/farm-orchard.jpg', '황토밭에서 자란 배는 과즙부터 다릅니다. 한 알 한 알 봉지를 씌워 정성으로 키웁니다.'),
  ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-0000000000a1', '천안 사과 농가', '충남 천안', 18, '/images/farm-apple.jpg', '일조량을 고르게 받도록 가지를 다듬고, 다 익었을 때만 수확합니다.'),
  ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-0000000000a1', '금산 깻잎 농가', '충남 금산', 12, '/images/farm-perilla.jpg', '맑은 물로 키운 깻잎이라 향이 진해요. 매일 아침 손으로 한 장씩 땁니다.'),
  ('00000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-0000000000a1', '논산 쌈채소 농가', '충남 논산', 9, '/images/greenhouse.jpg', '농약 대신 천적 곤충으로 지키는 밭입니다. 아이가 먹는다는 마음으로 키웁니다.'),
  ('00000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-0000000000a1', '당진 해나루 농가', '충남 당진', 22, '/images/farm-soil.jpg', '바닷바람과 황토가 만나는 땅이라 뿌리채소가 달고 단단하게 자랍니다.'),
  ('00000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-0000000000a1', '부여 토마토 농가', '충남 부여', 7, '/images/farm-tomato.jpg', '나무에서 충분히 익힌 뒤 따기 때문에 단맛이 살아있어요.')
on conflict (id) do nothing;

-- 관리자 콘텐츠 관리(메인 배너·메인 섹션)를 DB에 연결하면서 모자란 부분을 채운다.
-- 배너는 사진 위에 제목·부제목을 얹어 보여 주므로 두 칸을 더한다.
alter table public.banners
  add column if not exists title text,
  add column if not exists subtitle text;

-- 메인 섹션은 관리자 화면에서 새로 만들지 않고 순서·노출만 바꾼다.
-- 지금 메인 화면(src/app/page.jsx)에 있는 칸을 처음 한 번만 넣어 둔다.
insert into public.home_sections (kind, title, sort_order, active)
select v.kind, v.title, v.sort_order, true
from (values
  ('season', '이달의 제철상품', 1),
  ('processed', '가공식품', 2),
  ('farmers', '천안의 농부들', 3),
  ('join', '입점 안내', 4)
) as v(kind, title, sort_order)
where not exists (select 1 from public.home_sections);

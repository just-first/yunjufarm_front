-- 구매 후기 적립금을 관리자 → 설정에서 켜고 끄고 금액을 바꿉니다. (src/lib/shop/points.js)
-- 금액이 비어 있으면(null) 환경 변수 REVIEW_POINTS_PHOTO / REVIEW_POINTS_TEXT, 없으면 500 / 100원을 씁니다.

alter table public.site_settings
  add column if not exists review_points_on boolean not null default true,
  add column if not exists review_points_photo integer check (review_points_photo between 0 and 100000),
  add column if not exists review_points_text integer check (review_points_text between 0 and 100000);

comment on column public.site_settings.review_points_on is '구매 후기 적립 켜기 (false면 적립 안 함)';
comment on column public.site_settings.review_points_photo is '사진 후기 적립금(원). null이면 환경 변수·기본 500';
comment on column public.site_settings.review_points_text is '글 후기 적립금(원). null이면 환경 변수·기본 100';

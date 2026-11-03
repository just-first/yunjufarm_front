-- 아이디(username) 로그인 — DB 변경
--
-- 이 파일은 로컬 초안이다. 실제 프로젝트 DB에는 아직 적용하지 않았다(검토 후 별도로 적용할 것).
-- 선행: 0009(RLS)·0012(profiles 트리거, handle_new_user 최신 정의)가 먼저 적용돼 있어야 한다.
--
-- 범위
--   0. citext 확장 (대소문자 구분 없는 비교)
--   1. 일반 회원 아이디: public.profiles.username (null 허용 — 기존 회원·구글 가입자는 영향 없음)
--   2. 가입 시 아이디 저장: handle_new_user() 갱신 (0012의 기존 동작은 전부 그대로 둔다)
--   3. "아이디 → 이메일" 조회: 서버(service_role) 전용 함수, 관리자 계정은 제외
--   4. 관리자 전용 아이디: public.admin_profiles.login_id (profiles.username과 완전히 분리)
--   5. 관리자용 "아이디 → 이메일" 조회: 역시 서버 전용 함수
--
-- 이 마이그레이션이 바꾸지 않는 것
--   - profiles/admin_profiles의 기존 RLS 정책(0009). "본인 프로필 수정" 정책이 이미
--     id = auth.uid() 체크만 하므로 username 칸도 그대로 본인만 쓸 수 있다.
--     admin_profiles는 select 정책만 있고 insert/update 정책이 없으므로(0009), login_id도
--     지금처럼 service_role(서버)만 쓸 수 있다 — 새 정책을 추가하지 않는다.
--   - 기존 가입자·기존 로그인 방식(이메일, Google). username이 비어 있어도 그대로 동작한다.

-- ══════════════════════════════════════════════════════════
-- 0. 대소문자 구분 없는 비교
-- ══════════════════════════════════════════════════════════

create extension if not exists citext with schema extensions;

-- ══════════════════════════════════════════════════════════
-- 1. 일반 회원 아이디 — profiles.username
-- ══════════════════════════════════════════════════════════
--
-- null 허용: 기존 회원·구글 가입자는 아이디 없이 이메일/구글 로그인을 그대로 쓴다.
-- citext라 'Yunju'와 'yunju'를 같은 아이디로 본다. unique 제약에서 null끼리는 충돌하지 않는다
-- (Postgres의 표준 동작 — 같은 테이블에 username이 null인 행이 여러 개 있어도 된다).
--
-- CHECK에서 username::text로 캐스팅해 citext의 대소문자 무시 ~ 연산자 대신
-- 일반 text의 (대소문자 구분하는) ~ 를 쓴다. 어차피 패턴 자체가 소문자만 허용하므로
-- 대소문자 구분 여부가 결과에 영향을 주지 않고, 뒤에 나올 함수들과 캐스팅 방식을 통일한다.
alter table public.profiles
  add column username extensions.citext,
  add constraint profiles_username_format
    check (username is null or username::text ~ '^[a-z0-9_]{4,20}$'),
  add constraint profiles_username_key unique (username);

comment on column public.profiles.username is
  '선택 항목. 로그인용 아이디(소문자·숫자·밑줄 4~20자). null이면 이메일/구글 로그인만 가능 — 기존 회원·구글 가입자는 그대로 null.';

-- ══════════════════════════════════════════════════════════
-- 2. 가입 시 아이디 저장 — handle_new_user() 갱신
-- ══════════════════════════════════════════════════════════
--
-- 0012의 정의를 그대로 가져오고 username 한 줄만 더한다 — 이름 폴백 순서(name → full_name →
-- nickname → user_name), buyer_profiles 생성, user_roles에 buyer 부여는 전부 그대로다.
--
-- 이메일 회원가입 화면이 options.data.username으로 보낸 값을 반영한다. 값이 없으면
-- (구글 가입, 또는 아이디 없이 가입) null로 남는다.
--
-- 같은 트랜잭션 안에서 도는 AFTER INSERT 트리거라서, 중복 아이디로 가입을 시도하면
-- (경쟁 상태 등으로 "중복확인"을 통과했는데 그 사이 다른 사람이 먼저 가입한 경우)
-- 이 insert가 unique 제약에 걸려 실패하고, auth.users 생성 자체가 롤백된다.
-- → signUp() 호출이 에러로 돌아오므로, 화면에서는 "이미 사용 중인 아이디입니다" 안내 후
--   가입 폼(아이디 입력 단계)으로 되돌리면 된다. 이게 최종 방어선이고,
--   가입 버튼을 누르기 전에 "중복확인" API를 먼저 거치게 하면 거의 발생하지 않는다.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, name, username)
    values (
      new.id,
      coalesce(new.raw_user_meta_data ->> 'name',
               new.raw_user_meta_data ->> 'full_name',
               new.raw_user_meta_data ->> 'nickname',
               new.raw_user_meta_data ->> 'user_name'),
      nullif(lower(new.raw_user_meta_data ->> 'username'), '')
    );
  insert into public.buyer_profiles (user_id) values (new.id);
  insert into public.user_roles (user_id, role) values (new.id, 'buyer');
  return new;
end;
$$;

-- create or replace는 함수 시그니처(이름+인자)가 같으면 기존 권한(ACL)을 그대로 유지한다.
-- 0012가 이미 "revoke execute on function public.handle_new_user() from public, anon, authenticated"를
-- 해 두었으므로 여기서 다시 revoke할 필요는 없다(참고용으로만 남긴다. 실행하지 않아도 된다):
--   revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- ══════════════════════════════════════════════════════════
-- 3. 아이디 → 이메일 조회 (일반 회원 전용) — 서버(secret key)만 호출
-- ══════════════════════════════════════════════════════════
--
-- PostgREST는 public 스키마 함수를 자동으로 /rest/v1/rpc에 노출한다. revoke를 빠뜨리면
-- "아이디로 이메일 조회"가 그대로 공개 API가 되므로 반드시 막는다 — 로그인 API 라우트가
-- src/lib/db/supabase.js(secret key = service_role)로만 이 함수를 불러야 한다.
--
-- 관리자 계정은 이 함수로 찾지 못하게 user_roles.role = 'admin'인 사용자를 제외한다
-- (6번: 관리자 전용 아이디 로그인과 일반 회원 로그인 분리).
--
-- set search_path = '' 안에서는 citext의 전용 연산자(=, ~ 등)가 속한 "extensions" 스키마가
-- 검색 경로에 없어 이름으로 찾아지지 않는다(0014/0015의 pgvector·pg_trgm 함수가
-- operator(extensions.<=>) 식으로 직접 스키마를 지정하는 것과 같은 이유). username::text로
-- 캐스팅해 일반 text의 내장 lower()/= 비교만 쓰면 이 문제를 피하면서 대소문자 무시 비교가 된다.
create or replace function public.resolve_login_email(p_identifier text)
returns text
language sql stable security definer set search_path = ''
as $$
  select u.email
    from public.profiles p
    join auth.users u on u.id = p.id
   where lower(p.username::text) = lower(p_identifier)
     and not exists (
       select 1 from public.user_roles r
        where r.user_id = u.id and r.role = 'admin'
     )
   limit 1;
$$;

revoke execute on function public.resolve_login_email(text) from public, anon, authenticated;
grant  execute on function public.resolve_login_email(text) to service_role;

-- ══════════════════════════════════════════════════════════
-- 4. 관리자 전용 아이디 — admin_profiles.login_id (일반 회원과 완전히 분리)
-- ══════════════════════════════════════════════════════════
--
-- 관리자는 "가입"이 아니라 "생성"이다(docs/db-schema.md 기존 원칙) — 공개 가입 폼으로는
-- 절대 들어오지 않는다. profiles.username과 같은 칸을 쓰지 않고 테이블 자체를 분리해서,
-- 코드 버그가 나더라도 일반 회원 로그인 경로가 관리자 계정을 찾아낼 수 없게 한다.
--
-- admin_profiles는 0009에서 select 정책만 있고 insert/update 정책이 없다 — 즉 일반
-- 사용자는(관리자 본인조차) 이 칸을 브라우저에서 직접 못 쓴다. service_role(서버 스크립트 ·
-- super 관리자 화면)만 쓸 수 있다. 여기서 새 정책을 추가하지 않는다 — 그대로가 안전하다.
alter table public.admin_profiles
  add column login_id extensions.citext,
  add constraint admin_profiles_login_id_format
    check (login_id is null or login_id::text ~ '^[a-z0-9_]{4,20}$'),
  add constraint admin_profiles_login_id_key unique (login_id);

comment on column public.admin_profiles.login_id is
  '관리자 전용 로그인 아이디. public.profiles.username과 별개이며, 일반 회원 로그인 경로(resolve_login_email)는 이 칸을 절대 조회하지 않는다. service_role(서버)만 값을 쓸 수 있다.';

-- ══════════════════════════════════════════════════════════
-- 5. 아이디 → 이메일 조회 (관리자 전용) — 서버(secret key)만 호출
-- ══════════════════════════════════════════════════════════
--
-- 관리자 로그인 화면(추후 구현)이 쓸 함수. 일반 회원 함수(3번)와 완전히 분리된 별도
-- 코드 경로 — 한쪽 버그가 다른 쪽 계정을 찾아내지 못하게 한다.
create or replace function public.resolve_admin_login_email(p_identifier text)
returns text
language sql stable security definer set search_path = ''
as $$
  select u.email
    from public.admin_profiles a
    join auth.users u on u.id = a.user_id
   where lower(a.login_id::text) = lower(p_identifier)
   limit 1;
$$;

revoke execute on function public.resolve_admin_login_email(text) from public, anon, authenticated;
grant  execute on function public.resolve_admin_login_email(text) to service_role;

-- ══════════════════════════════════════════════════════════
-- 적용 전 점검 메모 (실행 코드 아님 — 사람이 읽는 메모)
-- ══════════════════════════════════════════════════════════
--
-- 적용 순서: 0~5번은 위에서 아래로 순서대로 실행돼야 한다(citext 확장이 가장 먼저 필요하고,
-- handle_new_user()는 profiles.username 컬럼이 생긴 뒤에 바꿔야 한다). 이 파일은 그 순서대로
-- 이미 정렬돼 있으므로 파일 전체를 통째로 실행하면 된다.
--
-- 롤백이 필요하면(이 마이그레이션만 되돌리기):
--   drop function if exists public.resolve_admin_login_email(text);
--   drop function if exists public.resolve_login_email(text);
--   alter table public.admin_profiles drop column if exists login_id;
--   alter table public.profiles drop column if exists username;
--   -- handle_new_user()는 0012의 원래 정의로 다시 create or replace 한다(이 파일 2번 참고).
--   -- citext 확장은 다른 테이블이 안 쓰면 그대로 둬도 무해하므로 보통 drop하지 않는다.

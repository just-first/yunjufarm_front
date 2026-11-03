-- 관리자 계정 발급 — grant_admin()
--
-- 이 파일은 로컬 초안이다. 실제 프로젝트 DB에는 아직 적용하지 않았다(검토 후 별도로 적용할 것).
-- 선행: 0021(admin_profiles.login_id, resolve_admin_login_email)이 먼저 적용돼 있어야 한다.
--
-- 범위
--   관리자 계정은 공개 가입 화면으로 만들 수 없고, 서버 전용 스크립트
--   (scripts/create-admin.mjs, service_role)가 Supabase Auth로 계정을 먼저 만든 뒤
--   이 함수 하나로 admin_profiles.login_id 등록과 user_roles.role = 'admin' 부여를
--   한 트랜잭션에서 처리한다. 두 테이블 중 하나라도 실패하면 둘 다 아무 것도 남지 않는다.
--
--   Auth 계정 생성(auth.users)과 이 함수 호출은 서로 다른 시스템(GoTrue ↔ Postgres)이라
--   하나의 트랜잭션으로 묶을 수 없다. 그래서 이 함수가 실패하면, 이미 만들어진 auth.users
--   계정을 그대로 둘 것이 아니라 호출 쪽(스크립트)이 auth.admin.deleteUser()로 정리해야
--   한다 — 이 함수가 책임지는 원자성의 범위는 어디까지나 admin_profiles/user_roles
--   두 테이블뿐이다.
--
-- 이 마이그레이션이 바꾸지 않는 것 (중요 — 알고 있어야 할 기존 동작)
--   - handle_new_user() 트리거(0002/0021)는 모든 신규 auth.users 행에 대해 profiles ·
--     buyer_profiles를 만들고 user_roles에 'buyer'를 자동으로 넣는다. 이 함수로 admin
--     권한을 부여해도 buyer 역할은 그대로 남는데, 의도한 동작이다 — 역할은 쌓이는 구조다
--     (buyer → 승인받으면 seller 추가 → 관리자는 admin 추가). 관리자도 쇼핑몰을 구매자처럼
--     둘러볼 수 있어야 하고, 윤주 본사 판매자로서 seller 역할도 함께 가진다.
--   - 이미 있는 계정(예: 윤주 판매자 계정)에도 그대로 부를 수 있다 — 기존 역할은 건드리지
--     않고 admin만 더한다.
--   - 일반 회원가입 경로(이메일 signUp, /api/auth/username/*)는 이 함수를 전혀 호출하지
--     않고 호출할 수도 없다(아래 grant에서 service_role에만 실행 권한을 준다). 일반
--     사용자가 스스로에게 admin 권한을 부여할 방법은 없다.

create or replace function public.grant_admin(p_user_id uuid, p_login_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- 0021의 profiles.username과 동일한 정규화: 소문자로 맞추고 양끝 공백을 없앤다.
  v_login_id text := lower(trim(p_login_id));
begin
  -- 1. 아이디 형식 — 영문 소문자·숫자·밑줄 4~20자 (admin_profiles_login_id_format과 동일 규칙).
  --    제약조건에도 이미 걸려 있지만, 여기서 먼저 걸러서 더 분명한 메시지를 준다.
  if v_login_id !~ '^[a-z0-9_]{4,20}$' then
    raise exception '관리자 아이디는 영문 소문자·숫자·밑줄 4~20자여야 합니다.';
  end if;

  -- 2. auth.users에 실제 존재하는 사용자만 처리한다(없는 id로 관리자 레코드만 먼저 만들어지는 걸 막는다).
  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception '해당 사용자를 찾을 수 없습니다(auth.users에 없음): %', p_user_id;
  end if;

  -- 3. 중복 아이디 검사. login_id는 citext라 대소문자를 구분하지 않는데, search_path를
  --    비워 둔 상태에서는 citext 전용 연산자(=)가 속한 extensions 스키마를 못 찾으므로
  --    0021의 resolve_login_email()과 같은 방식으로 ::text로 캐스팅해 일반 text 비교를 쓴다.
  if exists (select 1 from public.admin_profiles where login_id::text = v_login_id) then
    raise exception '이미 사용 중인 관리자 아이디입니다: %', v_login_id;
  end if;

  -- 4. 이미 관리자로 등록된 사용자인지 검사(아이디만 다시 바꾸러 온 것처럼 보이는 호출을 막는다).
  if exists (select 1 from public.admin_profiles where user_id = p_user_id)
     or exists (select 1 from public.user_roles where user_id = p_user_id and role = 'admin') then
    raise exception '이미 관리자로 등록된 사용자입니다: %', p_user_id;
  end if;

  -- 5. 실제 쓰기. 위 3·4번 검사와 실제 insert 사이의 경쟁 상태(동시에 같은 아이디로 호출)는
  --    admin_profiles_login_id_key(unique)와 user_roles의 기본키(user_id, role)가 막아주고,
  --    그 경우 unique_violation으로 떨어져 아래 예외 블록에서 두 insert를 함께 롤백한다.
  --    (이 BEGIN..EXCEPTION 블록이 암묵적 savepoint라서, 둘 중 하나만 성공한 채로 남지 않는다.)
  begin
    insert into public.admin_profiles (user_id, login_id)
      values (p_user_id, v_login_id);

    insert into public.user_roles (user_id, role)
      values (p_user_id, 'admin');
  exception
    when unique_violation then
      raise exception '관리자 아이디 또는 역할 부여 중 중복이 발생해 처리를 취소했습니다. 이미 사용 중인 아이디이거나, 이미 관리자로 등록된 사용자일 수 있습니다.';
  end;
end;
$$;

comment on function public.grant_admin(uuid, text) is
  '서버 전용. 이미 존재하는 auth.users 계정에 관리자 아이디(admin_profiles.login_id)와 '
  'user_roles.role = ''admin''을 한 트랜잭션으로 함께 부여한다. 둘 중 하나라도 실패하면 '
  '모두 롤백된다. scripts/create-admin.mjs(service_role)에서만 호출한다.';

-- resolve_login_email/resolve_admin_login_email과 같은 이유로 공개 호출을 막는다 —
-- PostgREST는 public 스키마 함수를 자동으로 /rest/v1/rpc에 노출하므로, revoke를
-- 빠뜨리면 "관리자 권한 부여"가 그대로 공개 API가 된다.
revoke execute on function public.grant_admin(uuid, text) from public, anon, authenticated;
grant  execute on function public.grant_admin(uuid, text) to service_role;

-- ══════════════════════════════════════════════════════════
-- 적용 전 점검 메모 (실행 코드 아님 — 사람이 읽는 메모)
-- ══════════════════════════════════════════════════════════
--
-- 적용 순서: 0021이 먼저 적용돼 있어야 한다(admin_profiles.login_id 칼럼·제약이 선행 조건).
--
-- 롤백이 필요하면(이 마이그레이션만 되돌리기):
--   drop function if exists public.grant_admin(uuid, text);
-- (이 함수로 만든 admin_profiles/user_roles 행 자체는 되돌리지 않는다 — 특정 계정의
--  관리자 권한을 회수하려면 해당 행을 직접 지우거나 별도 revoke_admin() 함수를 만들 것.)

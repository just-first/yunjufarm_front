# 관리자 → 회원 관리가 "회원 데이터를 읽지 못했습니다"로 안 열릴 때

## 증상

- 회원 관리 화면이 비고, 서버 로그에 `Supabase: Database error finding users`
- 원인: Supabase 대시보드나 SQL로 `auth.users`에 직접 넣은 계정 중 토큰 칸이 `NULL`인 줄이 있으면,
  Supabase Auth가 그 줄이 든 목록 요청 전체를 실패시킵니다. (2026-11 기준 11월 7~21일에 만든 계정 7개)
- 코드(`src/lib/admin/members.js`)는 이제 그런 계정만 건너뛰고 나머지 회원을 보여 줍니다.
  건너뛴 계정은 회원 목록에 이메일·최근 로그인이 비어 보이고, 로그인·비밀번호 찾기도 안 될 수 있습니다.

## 고치는 법 (Supabase 대시보드 → SQL Editor, 프로젝트 관리자)

먼저 어떤 계정인지 봅니다.

```sql
select id, email, created_at
from auth.users
where confirmation_token is null
   or recovery_token is null
   or email_change_token_new is null
   or email_change is null
order by created_at;
```

비어 있는 칸을 빈 문자열로 채웁니다. (계정 내용은 바뀌지 않습니다)

```sql
update auth.users set
  confirmation_token         = coalesce(confirmation_token, ''),
  recovery_token             = coalesce(recovery_token, ''),
  email_change_token_new     = coalesce(email_change_token_new, ''),
  email_change_token_current = coalesce(email_change_token_current, ''),
  email_change               = coalesce(email_change, ''),
  phone_change               = coalesce(phone_change, ''),
  phone_change_token         = coalesce(phone_change_token, ''),
  reauthentication_token     = coalesce(reauthentication_token, '')
where confirmation_token is null
   or recovery_token is null
   or email_change_token_new is null
   or email_change_token_current is null
   or email_change is null
   or phone_change is null
   or phone_change_token is null
   or reauthentication_token is null;
```

앞으로 계정은 SQL로 직접 넣지 말고 `supabase.auth.admin.createUser()`나 대시보드의 *Add user*로 만드세요.

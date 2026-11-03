// 아이디(username) 로그인·회원가입에서 클라이언트·서버가 함께 쓰는 규칙입니다.
//
// 형식은 supabase/migrations/0016_username_login.sql의 CHECK 제약과 같아야 합니다
// (영문 소문자·숫자·밑줄 4~20자). 화면에서 먼저 걸러두면 DB 제약 위반으로 넘어가는 경우가 줄어듭니다.

export const USERNAME_PATTERN = /^[a-z0-9_]{4,20}$/

/** 아이디 형식이 올바른지 (영문 소문자·숫자·밑줄 4~20자) */
export const isValidUsername = (value) => USERNAME_PATTERN.test(String(value ?? ''))

/** '@'가 있으면 이메일, 없으면 아이디로 봅니다. 아이디 형식에는 '@'를 쓸 수 없어 서로 겹치지 않습니다. */
export const isEmailLike = (value) => String(value ?? '').includes('@')

// 아이디를 못 찾았을 때와 비밀번호가 틀렸을 때를 다르게 안내하면 "이 아이디가 있구나"를 외부에서
// 알아낼 수 있습니다(계정 열거). 그래서 이메일 로그인 실패 메시지와도 똑같은 문구로 통일합니다.
export const LOGIN_FAILED_MESSAGE = '이메일/아이디 또는 비밀번호가 일치하지 않습니다.'

// 0016 마이그레이션이 아직 적용되지 않은 DB에는 profiles.username 칼럼과 resolve_login_email()
// 함수가 없습니다. PostgREST/Postgres는 이를 아래 코드로 돌려줍니다.
//   PGRST204 - 칼럼을 스키마 캐시에서 찾지 못함
//   PGRST202 - 함수를 스키마 캐시에서 찾지 못함
//   42703/42883 - Postgres가 직접 돌려주는 "칼럼/함수 없음"(스키마 캐시를 안 거친 경우)
const SCHEMA_NOT_READY_CODES = new Set(['PGRST204', 'PGRST202', '42703', '42883'])

/** 0016 마이그레이션 미적용으로 아이디 관련 칼럼·함수가 없을 때 true */
export const isSchemaNotReadyError = (error) => SCHEMA_NOT_READY_CODES.has(error?.code)

// 화면은 아직 src/data/farmers.js의 숫자 id(1~6)로 농가를 찾고(/people/1),
// DB의 farmers.id는 uuid입니다. supabase/seed.sql이 숫자 n번 농가를 아래 고정 uuid로 만들어 두었고,
// 이 두 함수가 서로 바꿉니다. 농가 관리 화면이 DB를 직접 읽게 되면 지우세요.

const PREFIX = '00000000-0000-4000-8000-'

/** 1 → '00000000-0000-4000-8000-000000000001' */
export const farmerUuid = (no) => `${PREFIX}${String(no).padStart(12, '0')}`

/** '00000000-0000-4000-8000-000000000001' → 1 (고정 uuid가 아니면 null) */
export const farmerNo = (uuid) =>
  typeof uuid === 'string' && uuid.startsWith(PREFIX) ? Number(uuid.slice(PREFIX.length)) : null

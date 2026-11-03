import { createRateLimiter } from '@/lib/api/rateLimit.js'
import { handle } from '@/lib/api/handle.js'
import { db, must } from '@/lib/db/supabase.js'
import { isValidUsername, isSchemaNotReadyError } from '@/lib/auth/username.js'

// 회원가입 화면에서 아이디를 입력하는 동안 중복 여부를 미리 확인합니다.
//
// POST /api/auth/username/check  { username }
// → { available: boolean }
//
// 최종 방어선은 DB의 unique 제약(0016)입니다. 이 API는 화면에 바로 안내하기 위한 보조 확인이라
// 경쟁 상태(동시에 같은 아이디로 가입)까지 막지는 못합니다 — 0016 마이그레이션 파일 주석 참고.
//
// 로그인 없이 누구나 부를 수 있어 IP당 호출 수를 제한합니다. "있다/없다"만 돌려주고
// 그 외 회원 정보는 절대 포함하지 않습니다.

const limited = createRateLimiter({ limit: 20 })

export const POST = handle(async (request) => {
  if (limited(request)) return Response.json({ error: '확인 요청이 너무 잦아요. 잠시 후 다시 시도해 주세요.' }, { status: 429 })

  const body = await request.json().catch(() => null)
  const username = String(body?.username ?? '').trim().toLowerCase()
  if (!isValidUsername(username)) {
    return Response.json({ error: '아이디는 영문 소문자·숫자·밑줄 4~20자로 입력해 주세요.' }, { status: 400 })
  }

  try {
    const rows = must(await db().from('profiles').select('id').eq('username', username).limit(1))
    return Response.json({ available: rows.length === 0 })
  } catch (error) {
    if (!isSchemaNotReadyError(error)) throw error
    // 0016 마이그레이션이 아직 적용되지 않아 profiles.username 칼럼이 없습니다.
    return Response.json({ error: '아이디 중복 확인 기능이 아직 준비되지 않았어요. 잠시 후 다시 시도해 주세요.' }, { status: 503 })
  }
})

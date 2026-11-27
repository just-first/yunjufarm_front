import 'server-only'
import { db } from '@/lib/db/supabase.js'

// API 호출 한도. AI(OpenRouter 크레딧)와 사진 저장소를 로그인 없이 부를 수 있어서 둡니다.
// DB(public.take_api_quota, 0017)에서 세므로 서버가 여러 대여도 같은 한도입니다.
//
//   const blocked = await takeQuota(request, 'copy')
//   if (blocked) return Response.json({ error: blocked }, { status: 429 })
//
// 한 사람(IP) 분당 · 한 사람 하루 · 사이트 전체 하루. 하루는 한국 시각 자정에 초기화됩니다.
// 전체 하루 상한은 "최악의 경우 하루 AI 비용"입니다. 값은 Sonnet 기준 1회 2~3원으로 잡았습니다.

const MINUTE = 60
const DAY = 86_400

export const QUOTAS = {
  // 상품 소개 문구 (Sonnet, 약 2원) — 하루 최대 약 1,000원
  copy: { perMinute: 10, perDay: 60, allDay: 400 },
  // 표시사항 사진 읽기 (Sonnet + 사진, 약 3원) — 하루 최대 약 600원
  label: { perMinute: 10, perDay: 30, allDay: 200 },
  // 당도 성적서 사진 읽기 (Sonnet + 사진, 약 3원) — 상품마다 가끔 한 번이라 적게. 하루 최대 약 300원
  brix: { perMinute: 5, perDay: 20, allDay: 100 },
  // 레시피 새로 쓰기 (Sonnet, 약 3원) — 하루 최대 약 600원. 저장된 레시피를 보는 건 세지 않음
  recipe: { perMinute: 10, perDay: 30, allDay: 200 },
  // 상품 등록 '말로 한 번에 채우기' (Haiku, 1원 미만)
  voice: { perMinute: 10, perDay: 60, allDay: 600 },
  // 사진 정리는 썸네일 최대 12장을 한 번에 비교하며, 실제 비용은 사진·응답 길이와 대체 모델에 따라 달라집니다.
  photoLayout: { perMinute: 5, perDay: 30, allDay: 300 },
  // 상추봇 상담 (Haiku, 1원 미만)
  chat: { perMinute: 20, perDay: 300, allDay: 5000 },
  // 상품 사진 올리기 (Storage 용량)
  upload: { perMinute: 30, perDay: 300, allDay: 3000 },
  // 비회원 주문 만들기 (비회원 계정이 하나씩 생기므로 막 만들지 못하게)
  guestOrder: { perMinute: 5, perDay: 30, allDay: 5000 },
  // 비회원 주문 조회 (주문번호+비밀번호 맞히기 방지)
  guestLookup: { perMinute: 5, perDay: 30, allDay: 20000 },
  // 손님 '배송 상황 보기' (택배 조회 API 호출 수)
  tracking: { perMinute: 20, perDay: 200, allDay: 20000 },
  // 엑셀로 올리기 — 상품 하나(사진 최대 6장 내려받기 포함)마다 한 번 셉니다
  import: { perMinute: 40, perDay: 300, allDay: 3000 },
}

// Vercel은 x-real-ip·x-forwarded-for를 플랫폼이 채워 손님이 바꿀 수 없습니다. 로컬 개발은 'local'.
const clientIp = (request) =>
  request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local'

async function take(key, limit, windowSeconds) {
  const { data, error } = await db().rpc('take_api_quota', { p_key: key, p_limit: limit, p_window_seconds: windowSeconds })
  // 셀 수 없으면 막습니다. 비용 방어라 '모르면 허용'보다 '모르면 거절'이 안전합니다.
  if (error) {
    console.error('[quota] 한도를 확인하지 못했습니다', error.message)
    return false
  }
  return data === true
}

/**
 * 한도 안이면 null, 넘었으면 화면에 보여 줄 문장을 돌려줍니다.
 * @param {Request} request
 * @param {keyof typeof QUOTAS} name
 */
export async function takeQuota(request, name) {
  const q = QUOTAS[name]
  const ip = clientIp(request)
  if (!(await take(`${name}:ip:${ip}`, q.perMinute, MINUTE))) return '잠시 후 다시 눌러 주세요.'
  if (!(await take(`${name}:ipday:${ip}`, q.perDay, DAY))) return '오늘 사용할 수 있는 횟수를 다 썼어요. 내일 다시 이용해 주세요.'
  if (!(await take(`${name}:all`, q.allDay, DAY))) return '오늘 사이트 전체 사용량이 다 찼어요. 내일 다시 이용하거나 직접 입력해 주세요.'
  return null
}

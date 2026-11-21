import { handle } from '@/lib/api/handle.js'
import { takeQuota } from '@/lib/api/quota.js'
import { planPhotoLayout } from '@/lib/ai/photoLayout.js'
import { PHOTO_LAYOUT_LIMITS, validatePhotoLayoutRequest } from '@/lib/ai/photoLayoutContract.js'
import { requireSeller } from '@/lib/catalog/sellerAuth.js'

// POST /api/products/photo-layout
//   { images: [{ id: 'a1', dataUrl: 'data:image/jpeg;base64,...' }], context: '성환 신고배 7.5kg, 무농약 인증 …' }
//   여러 사진 중 겹침·흐림·무관 사진을 빼고, 남은 사진을 사진 자리(PHOTO_SLOTS)에 배치하고 설명을 씁니다. (Claude Haiku 한 번)
//   저장하지 않습니다. 화면은 결과를 미리보기에 넣고 판매자가 고친 뒤 저장합니다.
//   응답: { selected: [{ id, slot, title, text, reason }], excluded: [{ id, reason }] }  — selected는 대표(hero)부터, 0장일 수 있음
//
// 한도: 사진 12장, 한 장 data URL 180KB(JPEG만, 인터넷 주소 X), 본문 3MB, context 2000자. (src/lib/ai/photoLayoutContract.js)
// 오류: 400 형식 · 401 로그인 · 413 너무 큼 · 429 횟수 · 502 AI 실패

const tooLarge = () =>
  Response.json({ error: '사진 용량이 너무 커요. 장수를 줄이거나 작게 줄여 다시 보내 주세요.' }, { status: 413 })

// 본문을 읽으면서 한도를 넘으면 바로 끊습니다. (Content-Length는 없거나 거짓일 수 있음)
async function readLimitedText(request, maxBytes) {
  const declared = Number(request.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > maxBytes) return { tooLarge: true }
  if (!request.body) return { text: '' }

  const reader = request.body.getReader()
  const chunks = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel().catch(() => {})
      return { tooLarge: true }
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  return { text: new TextDecoder().decode(bytes) }
}

// 판매자 로그인이 필요합니다. (생산자 센터 전용 AI 기능)
export const POST = handle(async (request) => {
  const login = await requireSeller()
  if (login.error) return login.error

  const read = await readLimitedText(request, PHOTO_LAYOUT_LIMITS.maxBodyBytes)
  if (read.tooLarge) return tooLarge()
  let body
  try {
    body = JSON.parse(read.text)
  } catch {
    return Response.json({ error: '요청 형식이 올바르지 않아요.' }, { status: 400 })
  }

  const input = validatePhotoLayoutRequest(body)
  if (input.error) return Response.json({ error: input.error }, { status: input.status })

  // 형식이 맞는 요청만 셉니다. (src/lib/api/quota.js)
  const blocked = await takeQuota(request, 'photoLayout')
  if (blocked) return Response.json({ error: blocked }, { status: 429 })

  try {
    // 판매자가 화면을 떠나 요청을 끊으면 AI 호출도 멈춥니다. (60초 안에 답이 없어도 멈춤)
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(60_000)])
    return Response.json(await planPhotoLayout(input.images, input.context, { signal }))
  } catch (error) {
    console.error('[api/products/photo-layout] 정리 실패', error)
    return Response.json({ error: '사진을 정리하지 못했어요. 다시 눌러 주거나 직접 배치해 주세요.' }, { status: 502 })
  }
})

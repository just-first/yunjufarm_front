// 'AI로 한 번에': 생산자가 말하거나 적은 글을 /api/products/voice로 보내 칸별 값을 받습니다.
// 받은 값을 어디에 어떻게 넣고 무엇을 확인받을지는 SellerWizard가 정합니다.
// demo: API를 부르지 않고 예시 값을 돌려줍니다. (로그인 없는 데모 화면)

export const VOICE_TEXT_MAX = 1000
export const VOICE_EXAMPLE = '성환 신고배 7.5키로 한 박스에 4만 5천 원이에요. 당도는 13브릭스 나오고, 발송하는 날 아침에 따서 보내유.'

const DEMO_FIELDS = {
  category: 'produce',
  kind: 'fruit',
  name: '성환 신고배',
  variety: '신고',
  options: [{ amount: '7.5', unit: 'kg', price: 45000, note: '' }],
  brix: '13',
  harvest_note: '발송 당일 아침 수확',
  seller_note: '성환에서 키운 신고배예요. 발송하는 날 아침에 따서 보내 드려요.',
}

/**
 * 칸별 값(fields)과 법에 걸릴 수 있어 고치거나 뺀 문장(dropped). 못 읽으면 Error(생산자에게 보여 줄 문장)
 * @returns {Promise<{fields: object, dropped: Array<{text: string, fix?: string, reason?: string, type?: string, words?: string[]}>}>}
 */
export async function readVoice(text, demo) {
  if (demo) {
    await new Promise((r) => setTimeout(r, 600))
    return { fields: DEMO_FIELDS, dropped: [] }
  }
  const res = await fetch('/api/products/voice', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: text.trim().slice(0, VOICE_TEXT_MAX) }),
  }).catch(() => null)
  const data = await res?.json().catch(() => null)
  if (!res?.ok || !data?.fields) throw new Error(data?.error ?? '말씀을 칸으로 나누지 못했어요. 다시 눌러 주거나 2단계에서 직접 적어 주세요.')
  const dropped = Array.isArray(data.dropped) ? data.dropped : []
  if (!Object.keys(data.fields).length) {
    throw new Error(`채울 내용을 찾지 못했어요. 상품 이름과 무게·가격을 넣어 다시 말해 주세요.${dropped.length ? ` ${droppedMessage(dropped)}` : ''}`)
  }
  return { fields: data.fields, dropped }
}

/**
 * '이 표현은 고쳤어요·뺐어요' 안내 문장
 * @param {Array<{text: string, fix?: string, reason?: string, type?: string, words?: string[]}>} dropped
 */
export function droppedMessage(dropped) {
  const parts = dropped.map((d) => {
    const why = d.reason || (d.words?.length ? `‘${d.words.join('’, ‘')}’ 같은 표현은 쓸 수 없어요` : '쓸 수 없는 표현이에요')
    const cert = d.type === 'cert' ? ' 인증서가 있으면 인증 칸에 적고 다시 써 주세요.' : ''
    return d.fix ? `‘${d.text}’ → ‘${d.fix}’ (${why})` : `‘${d.text}’ 뺌 (${why})${cert}`
  })
  return `상품 페이지에 쓸 수 없는 표현을 고쳤어요. ${parts.join(' ')}`
}

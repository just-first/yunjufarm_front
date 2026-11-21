import 'server-only'
import {
  KIND_FIELDS_MAX,
  MAX_AMOUNT,
  MAX_OPTIONS,
  MILLED_ON_ORDER,
  NOTE_MAX,
  PRODUCE_KINDS,
  STORAGE_TYPES,
  UNIT_BASES,
  BRIX_MAX,
  baseOfUnit,
  thisYear,
  unitBases,
} from '@/app/seller/productForm.js'
import { dropBannedSentences } from '@/lib/catalog/bannedWords.js'
import { checkClaims } from './claimCheck.js'
import { FEATURE_MODELS } from './models.js'
import { chat } from './openrouter.js'

// 상품 등록 'AI로 한 번에'의 이야기 칸. 생산자가 말하거나 적은 문장을 등록 폼 칸으로 나눕니다.
//
// 말한 것만 옮기고 짐작하지 않습니다. 사투리는 뜻을 살려 표준어로 바꿉니다. 화면(AiDraft.jsx·SellerWizard)은
//   - 이름·품종·특징 같은 칸은 바로 채우고 연두색으로 표시합니다
//   - 무게·가격은 크게 다시 보여 주고 '맞아요'를 눌러야 판매를 시작할 수 있습니다
//   - 보관 방법·도정일(법정 표시)은 칸에 넣지 않고 '맞아요'를 눌러야 넣습니다

export const VOICE_TEXT_MAX = 1000

const ALL_UNITS = [...new Set(UNIT_BASES.flatMap((b) => b.units))]

const SYSTEM = `농산물 생산자가 상품을 말로 설명한 문장을 상품 등록 칸으로 나눠 JSON으로 옮깁니다.
문장은 음성 인식 결과라 띄어쓰기·맞춤법이 틀릴 수 있습니다.
- 사투리(충청·전라·경상 등)는 뜻을 바꾸지 말고 표준어로 옮깁니다. 손님이 읽는 칸(name·variety·harvest_note·seller_note)은 모두 표준어로 씁니다.
  예) 겁나 달아유 → 아주 달아요, 오늘 아적에 땄당께 → 오늘 아침에 땄어요, 억수로 아삭합니더 → 정말 아삭해요, 한 짝 → 한 상자
  사투리로 말한 숫자·단위도 같은 뜻으로 옮깁니다. 예) 십 키로짜리 → 10kg
- 생산자가 말한 것만 옮깁니다. 말하지 않은 칸은 빈 문자열(숫자는 0, 목록은 빈 배열)로 둡니다. 짐작해서 채우지 않습니다.
- 한글로 읽은 숫자는 아라비아 숫자로 바꿉니다. 예) 사만 오천 원 → 45000, 칠 점 오 키로 → 7.5 kg, 만 이천 원 → 12000
- category: 거둔 그대로 파는 농산물은 produce, 여러 가지를 한 상자에 담은 선물세트는 set, 즙·농축액·잼처럼 만든 것은 base.
- kind: category가 produce일 때만 fruit(과일)·veg(채소·버섯)·grain(쌀·잡곡·콩·견과)을 고르고, 아니면 빈 문자열.
- name: 손님에게 보일 상품 이름. 산지와 품목을 붙여 짧게. 예) 성환 신고배, 천안 햅쌀. 무게·가격은 넣지 않습니다.
- variety: 품종(신고, 부사, 삼광, 추청 등)을 말했을 때만.
- options: 파는 단위마다 하나씩. amount는 숫자 문자열, unit은 kg·g·개·과·봉·팩·단·병·포·박스·ml·L 중 하나, price는 원 단위 정수(말하지 않았으면 0),
  note는 '8~10과'처럼 단위에 붙는 짧은 설명. '한 박스 7.5키로'는 amount 7.5, unit kg입니다.
  즙처럼 여러 개를 묶어 파는 상품은 가격이 붙은 묶음 수가 amount·unit입니다. '30포 32000원, 한 포 110미리'는 amount 30, unit 포, note '한 포 110ml'입니다.
- brix: 당도를 브릭스로 말했을 때 숫자만. production_year: 생산연도(햅쌀·올해산은 올해 연도)를 네 자리로.
- milled_on: 도정일을 말했으면 YYYY-MM-DD, 주문받고 도정한다고 했으면 '${MILLED_ON_ORDER}'.
- storage_type: 보관 방법을 말했을 때만 실온·냉장·냉동 중 하나.
- harvest_note: 수확·선별·발송 방식. 예) 발송 당일 아침 수확
- seller_note: 맛·키운 방법·특별한 점 등 나머지 설명을 표준어의 자연스러운 '~요' 문장으로. 내용은 더하거나 부풀리지 않고, 위 칸에 옮긴 숫자를 되풀이하지 않습니다.`

const str = { type: 'string' }
const schema = {
  type: 'json_schema',
  json_schema: {
    name: 'voice_product',
    strict: true,
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['category', 'kind', 'name', 'variety', 'options', 'brix', 'production_year', 'milled_on', 'storage_type', 'harvest_note', 'seller_note'],
      properties: {
        category: { type: 'string', enum: ['produce', 'set', 'base', ''] },
        kind: { type: 'string', enum: [...PRODUCE_KINDS.map((k) => k.value), ''] },
        name: str,
        variety: str,
        options: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['amount', 'unit', 'price', 'note'],
            properties: { amount: str, unit: { type: 'string', enum: [...ALL_UNITS, ''] }, price: { type: 'integer' }, note: str },
          },
        },
        brix: str,
        production_year: str,
        milled_on: str,
        storage_type: { type: 'string', enum: [...STORAGE_TYPES, ''] },
        harvest_note: str,
        seller_note: str,
      },
    },
  },
}

const clip = (value, max) => String(value ?? '').trim().replace(/\s+/g, ' ').slice(0, max)

// 한국 날짜 'YYYY-MM-DD' (어제 도정 같은 말을 날짜로 바꾸려고 알려 줍니다)
const todayKst = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)

/** AI 답에서 말이 되는 판매 단위만 남깁니다. 단위 기준(무게·개수·용량)은 첫 단위를 따릅니다. */
function cleanOptions(list, category) {
  const allowed = unitBases(category).flatMap((b) => b.units)
  let base = null
  const out = []
  for (const o of Array.isArray(list) ? list : []) {
    const amount = String(o?.amount ?? '').replace(/,/g, '').trim()
    const unit = String(o?.unit ?? '')
    if (!/^\d+(\.\d{1,3})?$/.test(amount) || !(Number(amount) > 0) || Number(amount) > MAX_AMOUNT) continue
    if (!allowed.includes(unit)) continue
    base ??= baseOfUnit(unit)
    if (baseOfUnit(unit) !== base) continue
    const price = Number.isInteger(o?.price) && o.price > 0 && o.price <= 10_000_000 ? o.price : 0
    out.push({ amount: String(Number(amount)), unit, price, note: clip(o?.note, NOTE_MAX) })
    if (out.length >= MAX_OPTIONS) break
  }
  return out
}

/**
 * @param {string} text 생산자가 말한 문장
 * @returns {Promise<{fields: object, dropped: Array<{text: string, fix?: string, reason?: string, type?: string, words?: string[]}>}>}
 *   fields: 말한 칸만 들어 있습니다. options는 [{amount, unit, price, note}]
 *   dropped: 법에 걸릴 수 있어 고치거나(fix) 뺀 문장. AI 검사는 reason, 금지어 목록은 words
 */
export async function fillFromVoice(text) {
  const answer = await chat([{ role: 'user', content: `오늘: ${todayKst()}\n\n생산자가 한 말:\n${text}` }], {
    system: SYSTEM,
    model: FEATURE_MODELS.voice,
    maxTokens: 1500,
    responseFormat: schema,
    signal: AbortSignal.timeout(30_000),
  })
  const raw = JSON.parse(String(answer).replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, ''))

  const category = ['produce', 'set', 'base'].includes(raw.category) ? raw.category : ''
  const kind = (category || 'produce') === 'produce' && PRODUCE_KINDS.some((k) => k.value === raw.kind) ? raw.kind : ''
  const brix = Number(String(raw.brix ?? '').replace(/[^0-9.]/g, ''))
  const year = Number(String(raw.production_year ?? '').replace(/[^0-9]/g, ''))
  const milled = String(raw.milled_on ?? '').trim()

  const fields = {
    category,
    kind,
    name: clip(raw.name, 40),
    variety: clip(raw.variety, KIND_FIELDS_MAX.variety),
    options: cleanOptions(raw.options, category || 'produce'),
    brix: brix > 0 && brix <= BRIX_MAX ? String(brix) : '',
    production_year: year >= 2000 && year <= thisYear() + 1 ? String(year) : '',
    milled_on: /^\d{4}-\d{2}-\d{2}$/.test(milled) || milled === MILLED_ON_ORDER ? milled : '',
    storage_type: STORAGE_TYPES.includes(raw.storage_type) ? raw.storage_type : '',
    harvest_note: clip(raw.harvest_note, 300),
    seller_note: String(raw.seller_note ?? '').trim().slice(0, 800),
  }

  // 손님이 읽는 칸에서 법에 걸릴 수 있는 문장을 고치거나 빼고, 무엇을 바꿨는지 화면에 알려 줍니다.
  // 말한 그대로 칸에 넣으면 저장할 때 막히므로 여기서 미리 고칩니다.
  //   1) AI 검사(claimCheck.js): '기침·가래에 좋아요', '농약 안 쳤어요'처럼 낱말은 달라도 뜻으로 걸리는 말. 최상급은 평범한 말로 고침
  //      인증 정보는 아직 모르므로 무농약 같은 주장도 뺍니다. (인증이 있으면 인증 칸에 적고 다시 쓰면 저장 검사가 허용)
  //   2) 금지어 목록(bannedWords.js): AI가 놓쳐도 목록에 있는 말은 반드시 뺍니다. 인증 표현은 저장 검사에 맡깁니다.
  let texts = Object.fromEntries(SHOWN_FIELDS.map((key) => [key, fields[key]]))
  for (const [i, o] of fields.options.entries()) texts[`option_${i}`] = o.note
  let changed = []
  try {
    const claims = await checkClaims(texts)
    texts = claims.texts
    changed = claims.changed.map((c) => ({ text: c.text, fix: c.fix, reason: c.reason, type: c.type }))
  } catch (error) {
    // AI 검사가 실패해도 말로 채우기는 계속합니다. 금지어 목록 검사와 저장 검사는 그대로 합니다.
    console.error('[voiceFill] 표현 검사 실패', error.message)
  }
  const clean = await dropBannedSentences(texts, { cert: false })
  for (const key of SHOWN_FIELDS) fields[key] = clean.texts[key]
  fields.options = fields.options.map((o, i) => ({ ...o, note: clean.texts[`option_${i}`] }))

  // 빈 칸은 빼고 돌려줍니다. 화면은 받은 칸만 채웁니다.
  return {
    fields: Object.fromEntries(Object.entries(fields).filter(([, v]) => (Array.isArray(v) ? v.length : v))),
    dropped: [...changed, ...clean.dropped.map((d) => ({ text: d.text, words: d.words }))],
  }
}

const SHOWN_FIELDS = ['name', 'variety', 'harvest_note', 'seller_note']

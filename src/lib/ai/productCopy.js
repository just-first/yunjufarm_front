import 'server-only'
import { createHash } from 'node:crypto'
import { CATEGORIES } from '@/app/seller/productForm.js'
import { MARKET_ITEMS } from '@/data/marketItems.js'
import { normalizeSeason } from '@/data/season.js'
import { TAG_GUIDE, fitTags, tagsFor } from '@/data/tags.js'
import { findBannedWords } from '@/lib/catalog/bannedWords.js'
import { FEATURE_MODELS, resolveModel } from './models.js'
import { chat } from './openrouter.js'

// 생산자가 필수 정보(사실)만 적으면 손님에게 보일 상품 문구와 나머지 칸(태그·제철·원물)을 채웁니다.
// 설계: docs/ai-product-copy.md
//
//   사실 입력 → Sonnet이 JSON으로 작성 → 금지어·숫자 날조·길이 검사 → 실패하면 이유를 붙여 1회 재작성
//   → 생산자가 화면에서 고친 뒤 저장 (생산자가 곧 검수자)
//
// 가격은 문구에 넣지 않습니다. 가격이 바뀔 때마다 문구가 틀려지기 때문입니다.

// v2: 태그를 과일·채소·선물세트·가공식품별 목록에서 고름
// v3: 상품 설명을 한두 문장으로 짧게 (긴 이야기는 등록 화면의 사진 카드에 적음)
export const PROMPT_VERSION = 'v3'
const MODEL = FEATURE_MODELS.copy // Claude Sonnet 5.5
export const MODEL_ID = resolveModel(MODEL).model

// 이 키들이 AI에게 주는 '사실'입니다. 순서대로 프롬프트에 들어갑니다.
const SOURCE_FIELDS = {
  name: '상품 이름',
  category: '종류',
  unit: '판매 단위',
  quantity: '단위별 구성',
  origin: '원산지',
  producer: '생산자',
  harvest_note: '수확·선별 방식',
  seller_note: '생산자 메모 (손님께 알려줄 점 포함)',
  cultivation: '재배 방식',
  grade: '등급',
  storage_type: '보관 방법',
  storage_temp: '보관 온도·방법',
  shelf_life_days: '받고 드시면 좋은 기간(일)',
  safety_notice: '알레르기·주의 표시',
  composition: '구성',
  food_type: '식품 유형',
  ingredients: '원재료',
  consume_by_rule: '소비기한',
  certification: '인증',
}

const FIELD_LABELS = {
  summary: '한 줄 소개',
  description: '상품 설명',
  taste: '맛·특징',
  storage_tip: '보관 팁',
  dishes: '이렇게 드세요',
  seo_description: '검색용 설명',
  season: '제철',
}

const LIMITS = { summary: 40, paragraph: 300, taste: 80, storage_tip: 120, dish: 30, seo_description: 120, season: 20 }
// AI가 쓰는 상품 설명 전체 길이. 저장 한도(paragraph)는 생산자가 직접 길게 쓴 글을 자르지 않도록 그대로 둡니다.
const AI_DESCRIPTION = 120
const PRODUCE_ITEMS = MARKET_ITEMS.map((m) => m.produce)
// AI는 4개까지만 붙입니다. 생산자는 화면에서 5개까지 고를 수 있습니다.
const MAX_AI_TAGS = 4

const SYSTEM = `당신은 농산물 직거래 쇼핑몰의 상품 문구 작성자입니다. 생산자가 적은 사실을 손님이 읽기 좋은 문장으로 바꿉니다.

반드시 지킬 것:
1. 주어진 사실에만 근거합니다. 당도·크기·개수·연도·수상·경력·인증처럼 입력에 없는 사실은 만들지 않습니다. 정보가 적으면 짧게 씁니다.
2. 숫자는 입력에 있는 것만 씁니다. 보관 기간·온도처럼 입력에 없는 숫자는 쓰지 않습니다.
3. 효능·건강·질병 표현(면역력, 피로회복, 다이어트, 혈압, 해독, 항산화 등)은 쓰지 않습니다. 식품표시광고법 위반입니다.
4. "최고", "최상급", "국내 유일", "최저가" 같은 근거 없는 최상급·비교 표현은 쓰지 않습니다.
5. 유기농·무농약·친환경·GAP 같은 인증 표현은 입력의 '인증'에 있을 때만 씁니다.
6. 가격은 쓰지 않습니다.
7. 품목의 일반적인 특징(예: 배는 아삭하고 즙이 많다)은 써도 되지만, 이 상품만의 특징은 입력에 있는 것만 씁니다.

어조:
- 농산물·선물세트: 받는 사람과 제철, 산지를 떠올리게 하는 따뜻하고 담백한 말투
- 가공식품: 카페·가게 사장님이 읽는다고 보고 용량·활용·보관 중심의 실무적인 말투
- 존댓말(~해요/~습니다)로, 과장 없이 씁니다.

칸마다:
- summary: 상품 카드에 보일 한 줄 소개, ${LIMITS.summary}자 이내
- description: 상품 이름 아래 보일 짧은 소개. 한두 문장을 문단 하나로, 합쳐서 ${AI_DESCRIPTION}자 이내
  재배 과정·농장 이야기는 생산자가 사진 카드에 따로 적으므로 여기서 길게 풀지 않습니다.
- taste: 맛·식감 한 문장, ${LIMITS.taste}자 이내
- storage_tip: 받은 뒤 보관·손질 팁 한두 문장, ${LIMITS.storage_tip}자 이내
- dishes: 먹는 방법·활용법 3개, 각각 ${LIMITS.dish}자 이내의 짧은 이름 (예: 배숙, 생과로)
- tags: 주어진 태그 목록에서 1~${MAX_AI_TAGS}개. 태그마다 적힌 기준에 맞고, 그 근거가 입력(이름·원물·메모·구성)이나 품목의 흔한 쓰임에 있을 때만 고릅니다.
  손님이 보고 "이 상품에 왜?" 싶은 태그는 빼고, 확실한 것이 하나뿐이면 하나만 고릅니다. 개수를 채우려고 고르지 않습니다.
- seo_description: 검색 결과에 보일 설명, ${LIMITS.seo_description}자 이내
- season: 이 품목의 일반적인 제철을 '9월 ~ 11월'처럼. 가공식품이거나 모르면 빈 문자열
- produce_item: 주어진 원물 목록 중 이 상품의 원물. 해당 없거나 가공식품이면 빈 문자열
- used_facts: 문구를 쓸 때 근거로 삼은 입력 항목의 키`

/** 상품·사실 행에서 AI에게 줄 사실만 { 키: 값 }으로 꺼냅니다. 빈 값은 뺍니다. */
export function copySource(product, facts) {
  const values = {
    ...facts,
    name: product.name,
    unit: facts.net_weight ?? product.unit, // 판매 단위 전부 (예: 3kg / 5kg / 10kg)
    category: CATEGORIES.find((c) => c.value === product.category)?.label ?? product.category,
  }
  return Object.fromEntries(
    Object.keys(SOURCE_FIELDS)
      .map((key) => [key, String(values[key] ?? '').trim()])
      .filter(([, value]) => value),
  )
}

// 입력이 같으면 다시 만들지 않으려고 씁니다. 프롬프트가 바뀌면 다시 만들어야 하므로 버전도 넣습니다.
const hashOf = (source) =>
  createHash('sha256').update(`${PROMPT_VERSION}\n${JSON.stringify(source)}`).digest('hex').slice(0, 32)

function schemaFor(source, category, name) {
  const str = { type: 'string' }
  const strings = { type: 'array', items: str }
  const properties = {
    summary: str,
    description: strings,
    taste: str,
    storage_tip: str,
    dishes: strings,
    tags: { type: 'array', items: { type: 'string', enum: tagsFor(category, { name }) } },
    seo_description: str,
    season: str,
    produce_item: { type: 'string', enum: [...PRODUCE_ITEMS, ''] },
    used_facts: { type: 'array', items: { type: 'string', enum: Object.keys(source) } },
  }
  return {
    type: 'json_schema',
    json_schema: {
      name: 'product_copy',
      strict: true,
      schema: { type: 'object', additionalProperties: false, required: Object.keys(properties), properties },
    },
  }
}

function userPrompt(source, category, name) {
  const lines = Object.entries(source).map(([key, value]) => `- ${key} (${SOURCE_FIELDS[key]}): ${value}`)
  return [
    '## 생산자가 적은 사실',
    ...lines,
    '',
    // 태그마다 뜻·기준을 붙여야 '배에 찜용'처럼 이름만 보고 고르는 일이 줄어듭니다.
    `## 고를 수 있는 태그 (태그: 붙이는 기준)\n${tagsFor(category, { name })
      .map((t) => `- ${t}: ${TAG_GUIDE[t]}`)
      .join('\n')}`,
    `## 고를 수 있는 원물\n${PRODUCE_ITEMS.join(', ')}`,
    '',
    '위 사실로 상품 문구를 JSON으로 써 주세요.',
  ].join('\n')
}

// 구조화 출력을 못 지키는 대체 모델이 ```json 으로 감싸 보내도 읽습니다.
function parseJson(text) {
  const body = String(text ?? '').replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '')
  try {
    return JSON.parse(body)
  } catch {
    const start = body.indexOf('{')
    const end = body.lastIndexOf('}')
    if (start === -1 || end <= start) return null
    try {
      return JSON.parse(body.slice(start, end + 1))
    } catch {
      return null
    }
  }
}

const text = (value, max) => String(value ?? '').trim().slice(0, max)
const list = (value) =>
  (Array.isArray(value) ? value : String(value ?? '').split(/\n+/))
    .map((v) => String(v ?? '').trim())
    .filter(Boolean)

/**
 * AI 결과나 생산자가 고친 문구를 저장할 모양으로 다듬습니다. 길이를 자르고 목록 밖의 태그·원물은 뺍니다.
 * 저장(sellerProducts.toRows)할 때도 같은 함수로 다시 다듬습니다. 화면 값은 믿지 않습니다.
 *
 * @param {object} raw
 * @param {string} category products.category
 * @param {string} [name] 상품 이름. 원물이 없을 때 과일·채소 태그를 가르는 데 씁니다.
 */
export function cleanCopy(raw, category, name = '') {
  const base = category === 'base'
  const produce = !base && PRODUCE_ITEMS.includes(raw?.produce_item) ? raw.produce_item : null
  return {
    summary: text(raw?.summary, LIMITS.summary),
    description: list(raw?.description).slice(0, 3).map((p) => p.slice(0, LIMITS.paragraph)),
    taste: text(raw?.taste, LIMITS.taste),
    storage_tip: text(raw?.storage_tip, LIMITS.storage_tip),
    dishes: list(raw?.dishes).slice(0, 3).map((d) => d.slice(0, LIMITS.dish)),
    // 등록 화면 태그 버튼과 같은 목록으로 거릅니다. (원물이 있으면 원물, 없으면 이름으로 과일·채소를 가림)
    tags: fitTags(list(raw?.tags), category, { produce, name }).slice(0, 5),
    seo_description: text(raw?.seo_description, LIMITS.seo_description),
    // 손으로 적은 '9~11월'도 '9월 ~ 11월'로 맞추고, 읽을 수 없는 글은 비웁니다(→ 저장 때 AI가 채움)
    season: base ? '' : normalizeSeason(text(raw?.season, LIMITS.season)),
    produce_item: produce,
  }
}

// 손님에게 보이는 문장 칸. season은 '9월 ~ 11월'처럼 숫자가 당연히 들어가 숫자 검사에서 뺍니다.
const copyTexts = (copy) =>
  Object.fromEntries(['summary', 'description', 'taste', 'storage_tip', 'dishes', 'seo_description'].map((k) => [k, copy[k]]))

const numbersIn = (value) => ([value].flat().join(' ').match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, ''))

/**
 * 문구를 검사합니다. AI 판단 없이 문자열로만 봅니다.
 *   banned : 금지 표현 (저장을 막음)
 *   number : 입력에 없는 숫자 (지어냈을 가능성)
 *   length : 글자 수 초과
 *
 * @returns {Promise<Array<{field: string, type: 'banned'|'number'|'length', text: string}>>}
 */
export async function checkCopy(copy, source, facts = {}) {
  const texts = copyTexts(copy)
  const known = new Set(numbersIn(Object.values(source)))
  const problems = await findBannedWords(texts, facts)

  for (const [field, value] of Object.entries(texts)) {
    for (const n of new Set(numbersIn(value))) {
      if (!known.has(n)) problems.push({ field, type: 'number', text: n })
    }
  }
  if (String(copy.summary ?? '').length > LIMITS.summary) {
    problems.push({ field: 'summary', type: 'length', text: `${LIMITS.summary}자 초과` })
  }
  return problems
}

const describe = (p) => {
  const field = FIELD_LABELS[p.field] ?? p.field
  if (p.type === 'banned') return `${field}: '${p.text}'는 쓸 수 없는 표현입니다. 빼고 다시 쓰세요.`
  if (p.type === 'number') return `${field}: 숫자 '${p.text}'는 입력에 없습니다. 숫자 없이 쓰세요.`
  return `${field}: ${p.text}입니다. 더 짧게 쓰세요.`
}

// AI가 쓴 설명이 길면 다시 쓰게 합니다. 저장 검사(checkCopy)에는 넣지 않습니다. 생산자가 직접 쓴 글은 막지 않습니다.
const longDescription = (raw) =>
  list(raw?.description).join(' ').length > AI_DESCRIPTION
    ? [{ field: 'description', type: 'length', text: `${AI_DESCRIPTION}자 초과` }]
    : []

/** 생산자 화면에 보여줄 경고 문장 */
export function warningMessage(p) {
  const field = FIELD_LABELS[p.field] ?? p.field
  if (p.type === 'banned') return `${field}에 쓸 수 없는 표현이 있어요: '${p.text}'`
  return `${field}의 '${p.text}'는 적어 주신 정보에 없는 숫자예요. 맞는지 확인해 주세요.`
}

// 같은 입력으로 다시 부르면 저장해 둔 결과를 줍니다. (서버를 재시작하면 비워짐)
const memo = new Map()
const MEMO_SIZE = 200

/**
 * 상품 문구를 만듭니다.
 *
 * @param {{product: object, facts: object}} rows sellerProducts.toRows()의 product·facts
 * @returns {Promise<{copy: ReturnType<typeof cleanCopy>, usedFacts: string[], warnings: Array<object>, sourceHash: string, model: string, promptVersion: string}>}
 */
export async function generateProductCopy({ product, facts }) {
  const source = copySource(product, facts)
  const sourceHash = hashOf(source)
  if (memo.has(sourceHash)) return memo.get(sourceHash)

  const messages = [{ role: 'user', content: userPrompt(source, product.category, product.name) }]
  let raw = null
  let problems = []

  // 검사에 걸리면 이유를 붙여 한 번만 다시 씁니다. 두 번째도 걸리면 경고와 함께 생산자에게 보여 줍니다.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const answer = await chat(messages, {
      system: SYSTEM,
      model: MODEL,
      maxTokens: 4000, // Sonnet 5.5는 생각(thinking)에도 토큰을 쓰므로 넉넉히 둡니다
      responseFormat: schemaFor(source, product.category, product.name),
      signal: AbortSignal.timeout(60_000),
    })
    const parsed = parseJson(answer)
    if (!parsed) {
      if (attempt === 0) {
        messages.push({ role: 'assistant', content: answer || '(빈 답)' }, { role: 'user', content: '정해진 JSON 형식으로만 다시 답해 주세요.' })
        continue
      }
      break
    }
    raw = parsed
    problems = [...(await checkCopy({ ...raw, summary: String(raw.summary ?? '').trim() }, source, facts)), ...longDescription(raw)]
    if (!problems.length) break
    messages.push({ role: 'assistant', content: answer }, { role: 'user', content: `다음을 고쳐서 같은 형식으로 다시 써 주세요.\n${problems.map(describe).join('\n')}` })
  }
  if (!raw) throw new Error('AI 응답을 JSON으로 읽지 못했습니다.')
  const copy = cleanCopy(raw, product.category, product.name)

  const result = {
    copy: { ...copy, tags: copy.tags.slice(0, MAX_AI_TAGS) },
    usedFacts: list(raw.used_facts).filter((key) => key in source),
    warnings: problems.filter((p) => p.type !== 'length').map((p) => ({ ...p, message: warningMessage(p) })),
    sourceHash,
    model: MODEL_ID,
    promptVersion: PROMPT_VERSION,
  }
  if (memo.size >= MEMO_SIZE) memo.delete(memo.keys().next().value)
  memo.set(sourceHash, result)
  return result
}

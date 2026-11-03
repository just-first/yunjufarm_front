import 'server-only'
import { STORAGE_TYPES } from '@/app/seller/productForm.js'
import { FEATURE_MODELS } from './models.js'
import { chat } from './openrouter.js'

// 가공식품 포장 뒷면의 '표시사항' 사진을 읽어 상품 등록 폼 칸에 넣을 값을 돌려줍니다. (Claude Sonnet, 사진 입력)
//
// 표시사항은 법정 표시라 한 글자라도 틀리면 안 됩니다. 그래서
//   - 사진에 적힌 글자 그대로만 옮기고, 흐리거나 없는 칸은 빈 값 + unreadable에 넣게 합니다
//   - 화면은 읽은 값을 바로 저장하지 않고 '확인해 주세요'를 띄웁니다 (LabelScanner.jsx)

const FIELDS = {
  name: '제품명',
  food_type: '식품의 유형',
  item_report_no: '품목보고번호',
  ingredients: '원재료명 및 함량',
  net_weight: '내용량',
  consume_by_rule: '소비기한',
  storage_type: '보관 방법',
  safety_notice: '알레르기·주의 표시',
}

const SYSTEM = `식품 포장의 표시사항 사진을 읽어 JSON으로 옮깁니다.
- 사진에 인쇄된 글자를 그대로 옮깁니다. 고치거나 짐작하지 않습니다.
- 흐리거나, 잘렸거나, 사진에 없는 칸은 빈 문자열로 두고 그 칸의 키를 unreadable에 넣습니다.
- item_report_no는 숫자만 적습니다.
- net_weight는 '1.9kg', '500ml'처럼 숫자와 단위만 적습니다.
- storage_type은 보관 방법이 실온·상온이면 '실온', 냉장이면 '냉장', 냉동이면 '냉동', 알 수 없으면 빈 문자열입니다.
- safety_notice에는 알레르기 유발물질 표시와 주의사항을 적습니다.
- 표시사항 사진이 아니면 모든 칸을 비우고 not_label을 true로 둡니다.`

const schema = {
  type: 'json_schema',
  json_schema: {
    name: 'food_label',
    strict: true,
    schema: {
      type: 'object',
      additionalProperties: false,
      required: [...Object.keys(FIELDS), 'unreadable', 'not_label'],
      properties: {
        ...Object.fromEntries(
          Object.keys(FIELDS).map((key) => [
            key,
            key === 'storage_type' ? { type: 'string', enum: [...STORAGE_TYPES, ''] } : { type: 'string' },
          ]),
        ),
        unreadable: { type: 'array', items: { type: 'string', enum: Object.keys(FIELDS) } },
        not_label: { type: 'boolean' },
      },
    },
  },
}

/**
 * @param {string} dataUrl 'data:image/jpeg;base64,...'
 * @returns {Promise<{fields: Record<string, string>, unreadable: string[], notLabel: boolean}>}
 *   fields: 읽은 칸만 / unreadable: 못 읽은 칸의 이름(한글)
 */
export async function readFoodLabel(dataUrl) {
  const answer = await chat(
    [
      {
        role: 'user',
        content: [
          { type: 'text', text: '이 표시사항을 읽어 주세요.' },
          { type: 'image_url', image_url: { url: dataUrl } },
        ],
      },
    ],
    { system: SYSTEM, model: FEATURE_MODELS.label, maxTokens: 3000, responseFormat: schema, signal: AbortSignal.timeout(60_000) },
  )
  const raw = JSON.parse(String(answer).replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, ''))

  const fields = Object.fromEntries(
    Object.keys(FIELDS)
      .map((key) => [key, String(raw[key] ?? '').trim()])
      .filter(([, value]) => value),
  )
  if (fields.item_report_no) fields.item_report_no = fields.item_report_no.replace(/\D/g, '')
  if (fields.storage_type && !STORAGE_TYPES.includes(fields.storage_type)) delete fields.storage_type

  const unreadable = (raw.unreadable ?? []).filter((key) => key in FIELDS && !fields[key]).map((key) => FIELDS[key])
  return { fields, unreadable, notLabel: raw.not_label === true }
}

import 'server-only'
import { normalizeOcr } from '@/lib/catalog/brixCertificate.js'
import { FEATURE_MODELS } from './models.js'
import { chat } from './openrouter.js'

// 농업기술센터 등에서 받은 '당도 측정 결과지' 사진을 읽어 당도·측정일·기관·시료를 돌려줍니다. (Claude Sonnet, 사진 입력)
//
// 상품 상세에 그대로 보이는 숫자라 틀리면 안 됩니다. 그래서
//   - 결과지에 적힌 글자 그대로만 옮기고, 안 보이면 빈 값으로 둡니다 (짐작 금지)
//   - 읽은 값은 저장하지 않고 화면 칸에만 넣어, 판매자가 확인하고 '저장'을 눌러야 저장됩니다 (BrixCertificate.jsx)
//   - 값이 말이 되는지는 brixCertificate.js가 한 번 더 봅니다 (0~40 Brix, 오늘 이후 날짜 X)

const SYSTEM = `농산물 당도(Brix) 측정 결과지(성적서) 사진을 읽어 JSON으로 옮깁니다.
- 사진에 인쇄되거나 적힌 글자를 그대로 옮깁니다. 고치거나 짐작하지 않습니다. 안 보이는 칸은 빈 문자열입니다.
- brix: 당도 측정값 숫자만 (예: "13.2"). 단위(°Bx, Brix, %)는 빼고, 소수점은 점으로 씁니다.
- measured_on: 측정일(분석일·시험일). 없으면 접수일·발급일. "YYYY-MM-DD"로 적습니다.
- agency: 측정한 기관 이름 (예: "○○군농업기술센터"). 직인·머리글에 적힌 이름을 그대로.
- sample_note: 시료 설명 (품목·품종·시료 이름·수량 등) 짧게.
- samples: 시료가 여러 개고 각각 당도가 있으면 [{name, brix}]로 모두 적습니다. 하나면 빈 배열.
- 시료가 여러 개면 brix에는 첫 번째 시료 값을 적습니다.
- 당도 결과지가 아니면 모든 칸을 비우고 not_certificate를 true로 둡니다.`

const schema = {
  type: 'json_schema',
  json_schema: {
    name: 'brix_certificate',
    strict: true,
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['brix', 'measured_on', 'agency', 'sample_note', 'samples', 'not_certificate'],
      properties: {
        brix: { type: 'string' },
        measured_on: { type: 'string' },
        agency: { type: 'string' },
        sample_note: { type: 'string' },
        samples: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['name', 'brix'],
            properties: { name: { type: 'string' }, brix: { type: 'string' } },
          },
        },
        not_certificate: { type: 'boolean' },
      },
    },
  },
}

/**
 * @param {string} dataUrl 'data:image/jpeg;base64,...'
 * @returns {Promise<{fields: {brix, measuredOn, agency, sampleNote}, samples: {name, brix}[], notCertificate: boolean}>}
 *   못 읽었거나 말이 안 되는 칸은 빈 문자열
 */
export async function readBrixCertificate(dataUrl) {
  const answer = await chat(
    [
      {
        role: 'user',
        content: [
          { type: 'text', text: '이 당도 측정 결과지를 읽어 주세요.' },
          { type: 'image_url', image_url: { url: dataUrl } },
        ],
      },
    ],
    { system: SYSTEM, model: FEATURE_MODELS.brix, maxTokens: 1500, responseFormat: schema, signal: AbortSignal.timeout(60_000) },
  )
  const raw = JSON.parse(String(answer).replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, ''))
  return normalizeOcr(raw)
}

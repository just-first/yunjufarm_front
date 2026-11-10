import 'server-only'
import { findBannedWords } from '@/lib/catalog/bannedWords.js'
import { FEATURE_MODELS, resolveModel } from './models.js'
import { chat } from './openrouter.js'

// 상품 소개의 '이렇게 드세요' 요리마다 레시피를 씁니다. (Claude Sonnet)
// 생산자 센터에서 상품을 올릴 때만 부릅니다(/api/products/recipes). 생산자가 읽고 고친 뒤 상품과 함께 저장하고,
// 상품 상세는 저장된 레시피만 보여 줍니다(src/lib/catalog/recipes.js). 화면에는 'AI가 쓴 참고 레시피'로 표시합니다.

const MODEL = FEATURE_MODELS.recipe
export const RECIPE_MODEL_ID = resolveModel(MODEL).model
export const RECIPE_LIMITS = { title: 40, summary: 80, ingredient: 30, amount: 20, step: 200 }

const SYSTEM = `당신은 집밥 레시피 작성자입니다. 농산물 쇼핑몰 상품 페이지에 올릴 레시피를 씁니다.
- 집에서 흔한 도구와 재료로 만들 수 있게 씁니다. 분량은 2인분 기준입니다.
- 주어진 상품을 주재료로 꼭 씁니다.
- summary는 한 문장, 60자 이내로 씁니다.
- 재료 분량은 숫자나 '약간'처럼 짧게 씁니다(예: 1개, 2큰술, 약간). 괄호 설명은 꼭 필요할 때만 붙입니다.
- 단계는 3~8개, 단계마다 한두 문장으로 씁니다. 존댓말(~하세요)로 씁니다.
- 효능·건강·질병 표현(면역력, 해독, 다이어트, 감기에 좋다 등)과 "최고" 같은 최상급 표현은 쓰지 않습니다.
- 요리가 아니라 먹는 방법(예: 생과로 먹기)이면 고르기·씻기·손질·보관 위주로 씁니다.
- cook_minutes는 대략 걸리는 분, difficulty는 쉬움·보통·어려움 중 하나입니다.`

const schema = {
  type: 'json_schema',
  json_schema: {
    name: 'recipe',
    strict: true,
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['summary', 'cook_minutes', 'difficulty', 'ingredients', 'steps'],
      properties: {
        summary: { type: 'string' },
        cook_minutes: { type: 'integer' },
        difficulty: { type: 'string', enum: ['쉬움', '보통', '어려움'] },
        ingredients: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['name', 'amount'],
            properties: { name: { type: 'string' }, amount: { type: 'string' } },
          },
        },
        steps: { type: 'array', items: { type: 'string' } },
      },
    },
  },
}

const text = (value, max) => String(value ?? '').trim().slice(0, max)

/** AI 답과 생산자가 고친 레시피를 같은 기준(길이·개수)으로 다듬습니다 */
export function cleanRecipe(raw) {
  const minutes = Math.round(Number(raw?.cook_minutes))
  return {
    summary: text(raw?.summary, RECIPE_LIMITS.summary) || null,
    cook_minutes: minutes > 0 && minutes <= 600 ? minutes : null,
    difficulty: ['쉬움', '보통', '어려움'].includes(raw?.difficulty) ? raw.difficulty : null,
    ingredients: (Array.isArray(raw?.ingredients) ? raw.ingredients : [])
      .map((i) => ({ name: text(i?.name, RECIPE_LIMITS.ingredient), amount: text(i?.amount, RECIPE_LIMITS.amount) }))
      .filter((i) => i.name)
      .slice(0, 20),
    steps: (Array.isArray(raw?.steps) ? raw.steps : []).map((s) => text(s, RECIPE_LIMITS.step)).filter(Boolean).slice(0, 10),
  }
}

/**
 * @param {{title: string, product: {name: string, category: string, units: string, produce: string}}} input
 * @returns {Promise<ReturnType<typeof cleanRecipe>>}
 */
export async function writeRecipe({ title, product }) {
  const messages = [
    {
      role: 'user',
      content: [
        `요리: ${text(title, RECIPE_LIMITS.title)}`,
        `상품: ${product.name} (${product.units})`,
        `원물: ${product.produce}`,
        product.category === 'base' ? '가공식품입니다. 원재료가 아니라 이 제품을 그대로 쓰는 레시피로 써 주세요.' : '',
      ]
        .filter(Boolean)
        .join('\n'),
    },
  ]

  // 금지 표현이 나오면 이유를 붙여 한 번만 다시 씁니다. 두 번째도 걸리면 저장하지 않고 실패로 돌립니다.
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const answer = await chat(messages, {
      system: SYSTEM,
      model: MODEL,
      maxTokens: 4000,
      responseFormat: schema,
      signal: AbortSignal.timeout(60_000),
    })
    const recipe = cleanRecipe(JSON.parse(String(answer).replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '')))
    if (recipe.steps.length < 2) throw new Error('레시피 단계가 비어 있습니다.')

    const banned = await findBannedWords({ summary: recipe.summary ?? '', steps: recipe.steps })
    if (!banned.length) return recipe
    messages.push(
      { role: 'assistant', content: answer },
      { role: 'user', content: `'${[...new Set(banned.map((b) => b.text))].join("', '")}'는 쓸 수 없는 표현입니다. 빼고 같은 형식으로 다시 써 주세요.` },
    )
  }
  throw new Error('레시피에 쓸 수 없는 표현이 남아 저장하지 않았습니다.')
}

import 'server-only'
import { unstable_cache } from 'next/cache'

// OpenRouter 모델 가격(실시간). 관리자 → 사용량 화면의 요금표에 씁니다.
// 모델 목록 API는 키 없이 열려 있고 응답이 커서, 필요한 모델 가격만 골라 하루 동안 저장해 둡니다.
// 가격은 토큰 1개당 달러로 오므로 100만 토큰당 달러로 바꿉니다.

const LIST_URLS = ['https://openrouter.ai/api/v1/models', 'https://openrouter.ai/api/v1/embeddings/models']
const perMillion = (v) => (v == null || v === '' ? null : Math.round(Number(v) * 1e6 * 1e4) / 1e4)

async function fetchPrices(ids) {
  const want = new Set(ids)
  const lists = await Promise.all(
    LIST_URLS.map(async (url) => {
      const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10_000) })
      if (!res.ok) throw new Error(`OpenRouter ${res.status}`)
      return (await res.json()).data ?? []
    }),
  )
  const prices = {}
  for (const m of lists.flat()) {
    if (!want.has(m.id) || !m.pricing) continue
    prices[m.id] = {
      name: m.name ?? m.id,
      inputUsd: perMillion(m.pricing.prompt),
      outputUsd: perMillion(m.pricing.completion),
      imageUsd: perMillion(m.pricing.image),
    }
  }
  return prices
}

const cachedPrices = unstable_cache(fetchPrices, ['openrouter-model-prices'], { revalidate: 86_400 })

/**
 * @param {string[]} ids OpenRouter 모델 ID 목록
 * @returns {Promise<Record<string, {name: string, inputUsd: number|null, outputUsd: number|null, imageUsd: number|null}>>}
 *   목록에 없는(없어졌거나 이름이 바뀐) 모델은 빠집니다.
 */
export function getModelPrices(ids) {
  return cachedPrices([...new Set(ids)].sort())
}

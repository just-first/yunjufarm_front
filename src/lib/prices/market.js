import 'server-only'
import { MARKET_ITEMS } from '@/data/marketItems.js'
import { db, must } from '@/lib/db/supabase.js'
import { fetchRetailPrices, pickMarketPrices } from './kamis.js'

// KAMIS 소매 시세를 market_prices에 모으고(하루 1회), 화면용으로 읽습니다.
// 화면에는 반드시 기준일·출처·단위를 함께 보여 줍니다. (기획서 9장, 표시광고법)

const SOURCE = 'KAMIS'
// 주말·공휴일은 조사하지 않아 자료가 없습니다. 자료가 있는 날까지 이만큼 거슬러 올라갑니다.
const LOOKBACK_DAYS = 7

/** 한국 시각 기준 'YYYY-MM-DD' */
export const koreaDate = (date = new Date()) => date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })

const minusDays = (ymd, n) => {
  const d = new Date(`${ymd}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - n)
  return d.toISOString().slice(0, 10)
}

/**
 * 가장 최근 조사일의 소매 시세를 받아 market_prices에 저장합니다. 같은 날 다시 돌려도 덮어쓰기라 안전합니다.
 *
 * @param {{date?: string}} [options] 기준일(기본: 오늘, 한국 시각)
 * @returns {Promise<{date: string | null, saved: number, missing: string[]}>}
 *   date: 실제로 자료가 있던 조사일 / missing: 그날 KAMIS에 없던 원물
 */
export async function collectMarketPrices({ date = koreaDate() } = {}) {
  for (let back = 0; back < LOOKBACK_DAYS; back += 1) {
    const day = minusDays(date, back)
    const picked = pickMarketPrices(await fetchRetailPrices(day))
    if (!picked.length) continue

    const rows = picked.map((p) => ({
      produce_item: p.produce,
      item_code: p.itemCode,
      kind: 'retail',
      grade: p.grade,
      unit: p.unit,
      price: p.price,
      price_date: day,
      source: SOURCE,
      fetched_at: new Date().toISOString(),
    }))
    must(await db().from('market_prices').upsert(rows, { onConflict: 'produce_item,kind,grade,unit,price_date' }))

    const got = new Set(picked.map((p) => p.produce))
    return { date: day, saved: rows.length, missing: MARKET_ITEMS.map((m) => m.produce).filter((p) => !got.has(p)) }
  }
  return { date: null, saved: 0, missing: MARKET_ITEMS.map((m) => m.produce) }
}

/**
 * 원물별 가장 최근 소매 시세. 화면 표시용으로 이전 조사일 가격도 붙여 줍니다(오르내림 표시).
 *
 * @param {string[]} [produceItems] 비우면 MARKET_ITEMS 전체
 * @returns {Promise<Array<{produce: string, price: number, unit: string, grade: string|null, date: string, source: string, previous: {price: number, date: string} | null}>>}
 */
export async function getLatestMarketPrices(produceItems = MARKET_ITEMS.map((m) => m.produce)) {
  const since = minusDays(koreaDate(), 45)
  const rows = must(
    await db()
      .from('market_prices')
      .select('produce_item, price, unit, grade, price_date, source')
      .eq('kind', 'retail')
      .in('produce_item', produceItems)
      .gte('price_date', since)
      .order('price_date', { ascending: false }),
  )

  const byItem = new Map()
  for (const r of rows) {
    const list = byItem.get(r.produce_item) ?? []
    // 단위가 바뀐 날(예: 10개 → 1kg)과는 비교하지 않습니다.
    if (!list.length || list[0].unit === r.unit) list.push(r)
    byItem.set(r.produce_item, list)
  }

  return produceItems
    .filter((p) => byItem.has(p))
    .map((p) => {
      const [latest, previous] = byItem.get(p)
      return {
        produce: p,
        price: latest.price,
        unit: latest.unit,
        grade: latest.grade,
        date: latest.price_date,
        source: latest.source,
        previous: previous ? { price: previous.price, date: previous.price_date } : null,
      }
    })
}

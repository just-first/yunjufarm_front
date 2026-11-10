import 'server-only'
import { KAMIS_CATEGORIES, MARKET_ITEMS } from '../../data/marketItems.js'
import { ExternalApiError, fetchJson, str, toNumber } from '../external/http.js'

// KAMIS(농산물유통정보, 한국농수산식품유통공사) 소매가격 조회.
// 명세: kamis.or.kr → 고객센터 → Open-API → "일별 부류별 도.소매가격정보"(dailyPriceByCategoryList)
//
// - User-Agent가 브라우저가 아니면 KAMIS가 연결을 끊습니다. fetchJson이 넣어 줍니다.
// - http 주소는 https로 리다이렉트되므로 처음부터 https를 씁니다.
// - 빈 값은 '' 대신 []로 오고, 가격은 '12,500' 같은 문자열, 조사 안 된 날은 '-'입니다.

const API_URL = 'https://www.kamis.or.kr/service/price/xml.do'

const ERRORS = { '001': '해당 날짜 자료 없음', 200: '요청 값이 잘못됨', 900: '인증 실패 (키·아이디 확인)' }

function credentials() {
  const key = process.env.KAMIS_CERT_KEY?.trim()
  const id = process.env.KAMIS_CERT_ID?.trim()
  if (!key || !id) {
    throw new ExternalApiError('KAMIS', 'KAMIS_CERT_KEY · KAMIS_CERT_ID가 없습니다. .env.local에 넣고 서버를 다시 시작하세요.', {
      status: 401,
    })
  }
  return { p_cert_key: key, p_cert_id: id }
}

/**
 * 응답에서 품목 행을 꺼냅니다. 자료가 없는 날(001)은 빈 배열입니다.
 * 성공: { data: { error_code: '000', item: [...] } } / 실패: { data: ['900'] } 또는 { data: { error_code: '900' } }
 */
export function parseKamisRows(json) {
  const data = json?.data
  const code = Array.isArray(data) ? str(data[0]) : str(data?.error_code)
  if (code === '001') return []
  if (code && code !== '000') {
    throw new ExternalApiError('KAMIS', `${code} ${ERRORS[code] ?? '알 수 없는 오류'}`, {
      code,
      status: code === '900' ? 401 : undefined,
    })
  }
  const items = data?.item ?? []
  // 명세 문서에는 itemcode·kindcode로 적혀 있지만 실제 응답은 item_code·kind_code입니다(2026-11 확인). 둘 다 받습니다.
  return (Array.isArray(items) ? items : [items]).map((r) => ({
    itemName: str(r.item_name),
    itemCode: str(r.item_code) || str(r.itemcode),
    kindName: str(r.kind_name),
    kindCode: str(r.kind_code) || str(r.kindcode),
    rank: str(r.rank), // 상품 · 중품
    unit: str(r.unit), // 예: 10개, 1kg, 100g
    price: toNumber(r.dpr1), // 조회일 가격
    weekAgo: toNumber(r.dpr3),
    monthAgo: toNumber(r.dpr5),
    yearAgo: toNumber(r.dpr6),
    normalYear: toNumber(r.dpr7), // 평년
  }))
}

/**
 * 하루치 소매가격을 부류별로 받아 합칩니다.
 *
 * @param {string} date 'YYYY-MM-DD' (KAMIS 조사일)
 * @param {object} [options]
 * @param {string} [options.countryCode] 지역 코드. 비우면 전국 평균. 천안은 '3411'
 * @param {string[]} [options.categories]
 */
export async function fetchRetailPrices(date, { countryCode, categories = KAMIS_CATEGORIES } = {}) {
  const auth = credentials()
  const lists = await Promise.all(
    categories.map(async (category) => {
      const url = new URL(API_URL)
      url.search = new URLSearchParams({
        action: 'dailyPriceByCategoryList',
        p_product_cls_code: '01', // 01 소매 · 02 도매
        p_item_category_code: category,
        p_regday: date,
        p_convert_kg_yn: 'N', // 조사 단위 그대로 (예: 배 10개)
        p_returntype: 'json',
        ...(countryCode && { p_country_code: countryCode }),
        ...auth,
      }).toString()
      return parseKamisRows(await fetchJson('KAMIS', url, { timeoutMs: 15000 }))
    }),
  )
  return lists.flat()
}

/**
 * KAMIS 행들에서 MARKET_ITEMS의 원물마다 대표 가격 하나를 고릅니다.
 * '상품' 등급 > 선호 품종 순서 > 응답 순서. 가격이 없는 행은 뺍니다. item.strict면 kinds의 품종만 고릅니다.
 *
 * @returns {Array<{produce: string, itemCode: string, kindName: string, grade: string, unit: string, price: number, weekAgo: number|null, monthAgo: number|null, yearAgo: number|null}>}
 */
export function pickMarketPrices(rows, items = MARKET_ITEMS) {
  const picked = []
  for (const item of items) {
    // 품목명이 정확히 같은 행만. (품종 이름으로 찾으면 '배'에 '얼갈이배추'가 섞입니다)
    const candidates = rows.filter((r) => r.price !== null && r.itemName === item.itemName)
    const kindRank = (r) => {
      const i = item.kinds.findIndex((k) => r.kindName.includes(k))
      return i === -1 ? item.kinds.length : i
    }
    // strict면 kinds에 있는 품종만 (예: 땅콩은 국산만 — 국산이 없는 날 수입산 값으로 비교하지 않게)
    const pool = item.strict ? candidates.filter((r) => kindRank(r) < item.kinds.length) : candidates
    if (!pool.length) continue
    const [best] = [...pool].sort(
      (a, b) => Number(b.rank === '상품') - Number(a.rank === '상품') || kindRank(a) - kindRank(b),
    )
    picked.push({
      produce: item.produce,
      itemCode: [best.itemCode, best.kindCode].filter(Boolean).join('-'),
      kindName: best.kindName,
      grade: best.rank || null,
      unit: best.unit,
      price: Math.round(best.price),
      weekAgo: best.weekAgo,
      monthAgo: best.monthAgo,
      yearAgo: best.yearAgo,
    })
  }
  return picked
}

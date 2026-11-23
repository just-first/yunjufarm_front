import 'server-only'
import { CATEGORIES, parseLabel, toTaxType } from '@/app/seller/productForm.js'
import { updateSellerProduct } from '@/lib/catalog/sellerProducts.js'
import { db, must } from '@/lib/db/supabase.js'
import { getLatestMarketPrices } from '@/lib/prices/market.js'
import { SOLD_STATUSES } from '@/lib/shop/soldStatus.js'

// 관리자 → 상품 관리. 전체 상품을 보고 숨기거나 가격·재고를 강제로 고치고, 신고를 처리합니다.
//
// 관리자가 숨기면 products.hidden_reason에 이유가 남고, 그동안 생산자는 판매로 되돌릴 수 없습니다. (0019)
// 가격·재고 수정은 판매자 센터와 같은 updateSellerProduct()를 써서 판매 단위·품절 처리가 똑같이 맞춰집니다.

export const REASON_MAX = 300
const DAY = 864e5

const categoryLabel = (value) => CATEGORIES.find((c) => c.value === value)?.label ?? value

// '2kg' 3만 원 → kg당 1만 5천 원. 무게 단위가 아니면 null (개수·박스는 시세와 비교하지 않음)
function perKg(unit, price) {
  const { amount, unit: u } = parseLabel(unit)
  const kg = u === 'kg' ? Number(amount) : u === 'g' ? Number(amount) / 1000 : NaN
  return kg > 0 && price > 0 ? price / kg : null
}

// 시세 비교 상태: ok 시세 있음 / failed 원물은 정했는데 최근 시세가 없음 / none 비교 대상 아님(가공식품 등)
function priceCheck(product, market) {
  if (!product.produce_item) return { status: 'none' }
  if (!market) return { status: 'failed', error: `최근 45일 KAMIS 시세에 '${product.produce_item}'이(가) 없습니다.` }
  const mine = perKg(product.unit, product.price)
  const theirs = perKg(market.unit, market.price)
  return {
    status: 'ok',
    marketPrice: market.price,
    marketUnit: market.unit,
    checkedAt: market.date,
    // 둘 다 무게 단위일 때만 kg당 가격으로 차이를 냅니다.
    diffPct: mine && theirs ? Math.round(((mine - theirs) / theirs) * 1000) / 10 : null,
  }
}

async function soldLast30Days() {
  const since = new Date(Date.now() - 30 * DAY).toISOString()
  const rows = must(
    await db()
      .from('order_items')
      .select('product_id, qty, orders!inner(created_at, status)')
      .gte('orders.created_at', since)
      // 손님 화면 판매 순과 같은 기준 (soldStatus.js)
      .in('orders.status', SOLD_STATUSES),
  )
  const sold = new Map()
  for (const r of rows) sold.set(r.product_id, (sold.get(r.product_id) ?? 0) + r.qty)
  return sold
}

// tax_type은 0033에서 생긴 칸이라 이름으로 고르지 않고 *로 받습니다. 적용 전 DB에서도 목록이 열리게 합니다.
const PRODUCT_COLUMNS = '*, seller:seller_profiles(shop_name), farmer:farmers(name)'

/** 전체 상품. 최근에 올린 것이 앞입니다. */
export async function listAdminProducts() {
  const rows = must(await db().from('products').select(PRODUCT_COLUMNS).order('created_at', { ascending: false }))
  const items = [...new Set(rows.map((r) => r.produce_item).filter(Boolean))]
  const [sold, prices] = await Promise.all([
    soldLast30Days(),
    items.length ? getLatestMarketPrices(items) : [],
  ])
  const market = new Map(prices.map((p) => [p.produce, p]))
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    sellerName: r.seller?.shop_name || r.farmer?.name || '-',
    farmerName: r.farmer?.name ?? null,
    category: categoryLabel(r.category),
    price: r.price,
    unit: r.unit,
    stock: r.stock,
    status: r.status,
    hiddenReason: r.hidden_reason ?? undefined,
    // '' 미지정 · undefined는 DB에 칸이 아직 없음(0033 적용 전)
    taxType: 'tax_type' in r ? (r.tax_type ?? '') : undefined,
    sold30d: sold.get(r.id) ?? 0,
    priceCrawl: priceCheck(r, market.get(r.produce_item)),
  }))
}

/** 대시보드 알림용: 원물을 정했는데 시세가 없는 상품 수 */
export async function countMissingMarketPrices() {
  const products = await listAdminProducts()
  return products.filter((p) => p.priceCrawl.status === 'failed').length
}

const productRow = async (id) =>
  must(await db().from('products').select('id, name, stock, status, hidden_reason').eq('id', id).maybeSingle())

/**
 * 관리자가 상품을 숨깁니다. 손님 화면·상추봇에서 바로 빠집니다.
 * @returns {Promise<{error: string, status?: number} | {item: object}>}
 */
export async function hideProduct(id, reason) {
  const text = typeof reason === 'string' ? reason.trim() : ''
  if (!text) return { error: '숨김 사유를 입력해 주세요.' }
  if (text.length > REASON_MAX) return { error: `숨김 사유는 ${REASON_MAX}자까지 쓸 수 있어요.` }
  if (!(await productRow(id))) return { error: '상품을 찾을 수 없습니다.', status: 404 }

  const item = must(
    await db()
      .from('products')
      .update({ status: 'hidden', hidden_reason: text, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('id, status, stock, hidden_reason')
      .single(),
  )
  return { item }
}

/**
 * 숨김을 풉니다. 재고가 있으면 판매 중, 없으면 품절로 돌아갑니다.
 * 판매로 돌릴 때의 표시 의무 항목 검사는 판매자 센터와 같습니다. 빠진 게 있으면 이유를 돌려줍니다.
 */
export async function unhideProduct(id) {
  const current = await productRow(id)
  if (!current) return { error: '상품을 찾을 수 없습니다.', status: 404 }
  if (current.status !== 'hidden') return { error: '숨긴 상품이 아닙니다.' }

  const result = await updateSellerProduct(id, { status: current.stock > 0 ? 'active' : 'soldout' }, { admin: true })
  if (result.error) return result
  must(await db().from('products').update({ hidden_reason: null }).eq('id', id))
  return { item: { id, status: result.product.status, stock: result.product.stock, hidden_reason: null } }
}

/** 가격·재고 강제 수정. 판매자 센터의 수정과 같은 규칙(재고 0 → 품절)을 따릅니다. */
/**
 * 부가세 구분을 정합니다. 판매자가 '잘 모르겠어요'로 둔 상품을 관리자가 확인해 채웁니다.
 * 이미 받은 주문의 구분(order_items.tax_type)은 바꾸지 않습니다. 지난 주문은 따로 채웁니다.
 * @param {'taxable' | 'tax_free' | ''} value ''이면 미지정으로 되돌립니다
 */
export async function setProductTaxType(id, value) {
  if (!['taxable', 'tax_free', ''].includes(value)) return { error: '부가세 구분은 과세·면세·미지정 중 하나입니다.' }
  if (!(await productRow(id))) return { error: '상품을 찾을 수 없습니다.', status: 404 }
  const { data, error } = await db()
    .from('products')
    .update({ tax_type: toTaxType(value), updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('id, status, stock, hidden_reason, tax_type')
    .single()
  if (error?.code === '42703') return { error: 'DB에 부가세 칸이 아직 없습니다. 0033 마이그레이션을 먼저 적용해 주세요.', status: 409 }
  must({ error })
  return { item: data }
}

export async function forceEditProduct(id, { price, stock }) {
  const result = await updateSellerProduct(id, { price, stock }, { admin: true })
  if (result.error) return result
  const { status, price: p, stock: s, hidden_reason } = result.product
  return { item: { id, status, price: p, stock: s, hidden_reason } }
}

// ---- 신고 ----

const REPORT_COLUMNS = 'id, target_type, target_id, reason, detail, reporter_id, status, resolution, created_at'
const koreaDay = (iso) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })
const snippet = (text, max = 20) => (text.length > max ? `${text.slice(0, max)}…` : text)

/** 신고 목록. 대상 이름(상품명·구매 후기 일부)과 신고자 이름을 붙입니다. */
export async function listReports() {
  const rows = must(await db().from('reports').select(REPORT_COLUMNS).order('created_at', { ascending: false }))
  if (!rows.length) return []

  const ids = (type) => [...new Set(rows.filter((r) => r.target_type === type).map((r) => r.target_id))]
  const reviewIds = ids('review')
  const reviews = reviewIds.length
    ? must(await db().from('reviews').select('id, body, product_id, status').in('id', reviewIds))
    : []
  const productIds = [...new Set([...ids('product'), ...reviews.map((r) => r.product_id)])]
  const reporterIds = [...new Set(rows.map((r) => r.reporter_id).filter(Boolean))]
  const [products, people] = await Promise.all([
    productIds.length ? db().from('products').select('id, name').in('id', productIds).then(must) : [],
    reporterIds.length ? db().from('profiles').select('id, name').in('id', reporterIds).then(must) : [],
  ])
  const productName = (id) => products.find((p) => p.id === id)?.name ?? '지워진 상품'

  return rows.map((r) => {
    const review = r.target_type === 'review' ? reviews.find((v) => v.id === r.target_id) : null
    return {
      id: r.id,
      target: r.target_type,
      targetId: r.target_id,
      targetLabel:
        r.target_type === 'product'
          ? productName(r.target_id)
          : review
            ? `${productName(review.product_id)} 구매 후기 · "${snippet(review.body ?? '')}"`
            : '지워진 구매 후기',
      reviewHidden: review?.status === 'hidden',
      reason: r.reason,
      detail: r.detail ?? '',
      reporter: people.find((p) => p.id === r.reporter_id)?.name ?? (r.reporter_id ? '회원' : '탈퇴한 회원'),
      status: r.status,
      resolution: r.resolution ?? undefined,
      createdAt: koreaDay(r.created_at),
    }
  })
}

export async function countPendingReports() {
  const { count, error } = await db().from('reports').select('id', { count: 'exact', head: true }).eq('status', 'pending')
  must({ data: null, error })
  return count ?? 0
}

// 신고 처리 방법 → 신고에 남길 결과
const ACTIONS = {
  dismiss: { status: 'dismissed', resolution: '기각' },
  hide_product: { status: 'resolved', resolution: '상품 숨김' },
  hide_review: { status: 'resolved', resolution: '구매 후기 숨김' },
}

/**
 * 신고를 처리합니다.
 *   dismiss      문제없음(기각)
 *   hide_product 신고된 상품을 숨김 (숨김 사유: '신고 처리: {신고 사유}')
 *   hide_review  신고된 구매 후기를 숨김. 지우지 않아 나중에 되돌리거나 분쟁 때 확인할 수 있습니다.
 * @returns {Promise<{error: string, status?: number} | {item: object}>}
 */
export async function resolveReport(id, action) {
  const outcome = ACTIONS[action]
  if (!outcome) return { error: `action은 ${Object.keys(ACTIONS).join(', ')} 중 하나입니다.` }
  const report = must(await db().from('reports').select(REPORT_COLUMNS).eq('id', id).maybeSingle())
  if (!report) return { error: '신고를 찾을 수 없습니다.', status: 404 }
  if (report.status !== 'pending') return { error: '이미 처리한 신고입니다.', status: 409 }

  if (action === 'hide_product') {
    if (report.target_type !== 'product') return { error: '상품 신고가 아닙니다.' }
    const hidden = await hideProduct(report.target_id, `신고 처리: ${report.reason}`)
    if (hidden.error) return hidden
  }
  if (action === 'hide_review') {
    if (report.target_type !== 'review') return { error: '구매 후기 신고가 아닙니다.' }
    must(await db().from('reviews').update({ status: 'hidden' }).eq('id', report.target_id))
  }

  const item = must(await db().from('reports').update(outcome).eq('id', id).select('id, status, resolution').single())
  return { item }
}

// 상품 목록 정렬. 정렬용 값(stats)은 서버(storefront.listStoreProducts({stats: true}))가 붙입니다.
// 판매·재구매는 정확한 수가 아니라 순위(salesRank·repurchaseRank, 1이 가장 많음)만 옵니다.
// 값이 같으면 원래 순서(최근에 올린 것이 앞)를 지킵니다. 품절 상품은 어느 정렬이든 맨 뒤로 보냅니다.

// 별점 순에 넣으려면 후기가 이만큼은 있어야 합니다. (후기 1개짜리 5점이 맨 앞에 오지 않게)
export const MIN_RATING_REVIEWS = 3

const stat = (p, key) => p.stats?.[key] ?? 0
// 순위를 모르면 맨 뒤
const rank = (p, key) => p.stats?.[key] ?? Number.MAX_SAFE_INTEGER
const rated = (p) => stat(p, 'reviews') >= MIN_RATING_REVIEWS
// 가격을 모르는 상품은 가격순에서 0원으로 앞에 오지 않게 뒤로 보냅니다.
const noPrice = (p) => typeof p.price !== 'number' || !Number.isFinite(p.price)
const byPrice = (dir) => (a, b) => noPrice(a) - noPrice(b) || (noPrice(a) ? 0 : dir * (a.price - b.price))

export const SORTS = [
  { id: 'new', label: '최신순', by: null },
  { id: 'sales', label: '판매 많은 순', by: (a, b) => rank(a, 'salesRank') - rank(b, 'salesRank') },
  { id: 'reviews', label: '후기 많은 순', by: (a, b) => stat(b, 'reviews') - stat(a, 'reviews') },
  {
    id: 'rating',
    label: '별점 높은 순',
    // 후기가 MIN_RATING_REVIEWS개 미만이면 뒤로, 별점이 같으면 후기가 많은 것이 앞
    by: (a, b) => rated(b) - rated(a) || (rated(a) ? stat(b, 'rating') - stat(a, 'rating') || stat(b, 'reviews') - stat(a, 'reviews') : 0),
  },
  { id: 'repurchase', label: '재구매 많은 순', by: (a, b) => rank(a, 'repurchaseRank') - rank(b, 'repurchaseRank') },
  { id: 'price-low', label: '낮은 가격 순', by: byPrice(1) },
  { id: 'price-high', label: '높은 가격 순', by: byPrice(-1) },
]

export const DEFAULT_SORT = 'new'

export const isSort = (id) => SORTS.some((s) => s.id === id)

/** 정렬한 새 배열 (원래 배열은 그대로) */
export function sortProducts(list, id) {
  const by = SORTS.find((s) => s.id === id)?.by
  return list
    .map((p, i) => [p, i])
    .sort(([a, i], [b, j]) => Number(Boolean(a.soldOut)) - Number(Boolean(b.soldOut)) || (by ? by(a, b) : 0) || i - j)
    .map(([p]) => p)
}

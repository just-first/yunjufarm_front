import { POLICY_DOCS } from '@/data/policies.js'
import { listShowcaseFarmers, listStoreProducts } from '@/lib/catalog/storefront.js'
import { SITE_URL } from '@/lib/site.js'

// 검색엔진에 알려 줄 주소 목록 (/sitemap.xml). 고정 화면 + 손님에게 보이는 상품(판매 중·품절)·농가 상점.
// 한 시간마다 새로 만듭니다. DB를 못 읽으면(빌드 중 연결 실패 등) 고정 화면만 넣습니다.
export const revalidate = 3600

const STATIC_PAGES = [
  ['/', 'daily', 1],
  ['/products', 'daily', 0.9],
  ['/people', 'weekly', 0.7],
  ['/about', 'monthly', 0.6],
  ['/support', 'weekly', 0.5],
  ['/seller-apply', 'monthly', 0.4],
  ...POLICY_DOCS.map((d) => [`/policy/${d.kind}`, 'yearly', 0.2]),
  ['/credits', 'yearly', 0.1],
]

const url = (path) => (/^https?:\/\//.test(path) ? path : `${SITE_URL}${path === '/' ? '' : path}`)

async function storePages() {
  try {
    const products = await listStoreProducts()
    const farmers = await listShowcaseFarmers(products)
    return [
      ...products.map((p) => ({
        url: url(`/products/${encodeURIComponent(p.id)}`),
        changeFrequency: 'daily',
        priority: 0.8,
        ...(p.image && { images: [url(p.image)] }),
      })),
      ...farmers.map((f) => ({ url: url(`/people/${f.id}`), changeFrequency: 'weekly', priority: 0.6 })),
    ]
  } catch (error) {
    console.error('[sitemap] 상품·농가 목록을 읽지 못해 고정 화면만 넣습니다', error.message)
    return []
  }
}

export default async function sitemap() {
  const fixed = STATIC_PAGES.map(([path, changeFrequency, priority]) => ({ url: url(path), changeFrequency, priority }))
  return [...fixed, ...(await storePages())]
}

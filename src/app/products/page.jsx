import { connection } from 'next/server'
import PageHero from '@/components/PageHero.jsx'
import { listStoreProducts } from '@/lib/catalog/storefront.js'
import ProductFilter from './ProductFilter.jsx'
import '../market.css' // 상품 카드(MarketCard) 모양
import '../home.css' // 홈과 같은 카드 모양(.hm-cards)

export const metadata = {
  title: '상품',
  description: '천안 지역 생산자가 직접 올린 제철 농산물과 윤주가 만든 가공품을 만나보세요.',
}

// ?q=a&q=b처럼 같은 이름이 여러 번 오면 배열이 됩니다. 첫 값만 씁니다.
const first = (value, fallback) => (Array.isArray(value) ? value[0] : value) ?? fallback

export default async function ProductsPage({ searchParams }) {
  const params = await searchParams
  const query = String(first(params.q, '')).trim()
  const category = String(first(params.category, 'all'))
  // 판매 중·품절 상품을 DB에서 읽습니다. 생산자가 올리면 바로 보여야 해서 요청마다 읽습니다.
  await connection()
  // 읽기에 실패하면 '등록된 상품이 없다'고 하지 않고 오류로 알립니다. stats: 정렬용 후기 수·별점과 판매·재구매 순위
  const products = await listStoreProducts({ stats: true }).catch((error) => {
    console.error('[products] 상품 목록을 읽지 못했습니다', error.message)
    return null
  })

  return (
    <>
      <PageHero title="상품" description="천안 지역 생산자가 직접 올린 제철 농산물과 윤주가 만든 가공품을 만나보세요." />
      <section className="section section--list">
        <div className="container">
          {/* 검색은 상단바 검색창에서 합니다. 검색어·분류가 바뀌면 필터를 새로 그립니다. (정렬은 필터가 주소에서 바로 읽음) */}
          {products ? (
            <ProductFilter
              key={`filter-${query}-${category}`}
              query={query}
              products={products}
              initialFilter={category}
            />
          ) : (
            <div className="search-empty" role="alert">
              <p>상품 목록을 불러오지 못했어요. 잠시 후 새로고침해 주세요.</p>
            </div>
          )}
        </div>
      </section>
    </>
  )
}

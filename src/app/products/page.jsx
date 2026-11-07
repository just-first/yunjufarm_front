import { connection } from 'next/server'
import PageHero from '@/components/PageHero.jsx'
import SearchBox from '@/components/SearchBox.jsx'
import { listStoreProducts } from '@/lib/catalog/storefront.js'
import ProductFilter from './ProductFilter.jsx'

export const metadata = {
  title: '상품',
  description: '천안 지역 생산자가 직접 올린 제철 농산물과 윤주가 만든 가공품을 만나보세요.',
}

export default async function ProductsPage({ searchParams }) {
  const { q = '', category = 'all' } = await searchParams
  const query = q.trim()
  // 판매 중·품절 상품을 DB에서 읽습니다. 생산자가 올리면 바로 보여야 해서 요청마다 읽습니다.
  await connection()
  // 읽기에 실패하면 '등록된 상품이 없다'고 하지 않고 오류로 알립니다.
  const products = await listStoreProducts().catch((error) => {
    console.error('[products] 상품 목록을 읽지 못했습니다', error.message)
    return null
  })

  return (
    <>
      <PageHero eyebrow="Products" title="상품" description="천안 지역 생산자가 직접 올린 제철 농산물과 윤주가 만든 가공품을 만나보세요." />
      <section className="section">
        <div className="container">
          {/* 검색어가 바뀌면 입력칸·필터를 새로 그립니다. 두 key가 같으면 React가 둘을 구분하지 못해 검색창이 쌓이므로 접두어를 다르게 둡니다. */}
          <SearchBox key={`search-${query}`} id="products-search" defaultValue={query} className="search--page" />
          {products ? (
            <ProductFilter key={`filter-${query}-${category}`} query={query} products={products} initialFilter={category} />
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

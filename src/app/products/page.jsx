import PageHero from '@/components/PageHero.jsx'
import SearchBox from '@/components/SearchBox.jsx'
import ProductFilter from './ProductFilter.jsx'

export const metadata = {
  title: '상품',
  description: '천안 지역 생산자가 직접 올린 제철 농산물과 윤주가 만든 가공품을 만나보세요.',
}

export default async function ProductsPage({ searchParams }) {
  const { q = '' } = await searchParams
  const query = q.trim()

  return (
    <>
      <PageHero eyebrow="Products" title="상품" description="천안 지역 생산자가 직접 올린 제철 농산물과 윤주가 만든 가공품을 만나보세요." />
      <section className="section">
        <div className="container">
          {/* 검색어가 바뀌면 입력칸·필터를 새로 그립니다. 두 key가 같으면 React가 둘을 구분하지 못해 검색창이 쌓이므로 접두어를 다르게 둡니다. */}
          <SearchBox key={`search-${query}`} id="products-search" defaultValue={query} className="search--page" />
          <ProductFilter key={`filter-${query}`} query={query} />
        </div>
      </section>
    </>
  )
}

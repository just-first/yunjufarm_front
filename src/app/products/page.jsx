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
          <SearchBox key={query} id="products-search" defaultValue={query} className="search--page" />
          <ProductFilter key={query} query={query} />
        </div>
      </section>
    </>
  )
}

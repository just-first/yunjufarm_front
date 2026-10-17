import PageHero from '@/components/PageHero.jsx'
import ProductFilter from './ProductFilter.jsx'

export const metadata = {
  title: '상품',
  description: '충남 농가에서 계약재배로 키운 제철 농산물을 만나보세요.',
}

export default function ProductsPage() {
  return (
    <>
      <PageHero eyebrow="Products" title="상품" description="충남 농가에서 계약재배로 키운 제철 농산물을 만나보세요." />
      <section className="section">
        <div className="container">
          <ProductFilter />
        </div>
      </section>
    </>
  )
}

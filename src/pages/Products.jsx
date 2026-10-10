import { useState } from 'react'
import { products } from '../data/products.js'
import PageHero from '../components/PageHero.jsx'
import ProductCard from '../components/ProductCard.jsx'

const FILTERS = [
  { id: 'all', label: '전체' },
  { id: 'veg', label: '채소', ids: ['potato', 'sweet-potato', 'lettuce', 'perilla', 'onion', 'cucumber'] },
  { id: 'fruit', label: '과일', ids: ['pear', 'apple', 'strawberry', 'cherry-tomato'] },
]

export default function Products() {
  const [filter, setFilter] = useState('all')
  const active = FILTERS.find((f) => f.id === filter)
  const list = active.ids ? products.filter((p) => active.ids.includes(p.id)) : products

  return (
    <>
      <PageHero eyebrow="Products" title="상품" description="충남 농가에서 계약재배로 키운 제철 농산물을 만나보세요." />
      <section className="section">
        <div className="container">
          <div className="chips" role="tablist">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={filter === f.id}
                className={`chip ${filter === f.id ? 'is-active' : ''}`}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="product-grid">
            {list.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </div>
      </section>
    </>
  )
}

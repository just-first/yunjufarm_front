'use client'

import { useState } from 'react'
import Link from 'next/link'
import { allProducts } from '@/data/products.js'
import { concentrates } from '@/data/concentrates.js'
import { juices } from '@/data/juices.js'
import { searchProducts } from '@/data/search.js'
import ProductCard from '@/components/ProductCard.jsx'

const FILTERS = [
  { id: 'all', label: '전체' },
  { id: 'veg', label: '채소', ids: ['potato', 'sweet-potato', 'lettuce', 'perilla', 'onion', 'cucumber'] },
  { id: 'fruit', label: '과일', ids: ['pear', 'apple', 'strawberry', 'cherry-tomato'] },
  { id: 'concentrate', label: '과일 농축액', ids: concentrates.map((c) => c.id) },
  { id: 'juice', label: '과일즙', ids: juices.map((j) => j.id) },
]

const SUGGESTIONS = ['성환 배', '고구마', '깻잎', '농축액']

export default function ProductFilter({ query = '' }) {
  const [filter, setFilter] = useState('all')
  const active = FILTERS.find((f) => f.id === filter)
  const found = searchProducts(query, allProducts)
  const list = active.ids ? found.filter((p) => active.ids.includes(p.id)) : found

  return (
    <>
      {query && (
        <p className="search-result" role="status">
          ‘<strong>{query}</strong>’ 검색 결과 {found.length}개 · <Link href="/products">검색 지우기</Link>
        </p>
      )}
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
      {list.length > 0 ? (
        <div className="product-grid">
          {list.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      ) : (
        <div className="search-empty">
          <p>{query ? `‘${query}’에 맞는 상품이 없어요.` : '등록된 상품이 없습니다.'}</p>
          {query && (
            <p>
              이런 검색어는 어때요?{' '}
              {SUGGESTIONS.map((s) => (
                <Link key={s} href={`/products?q=${encodeURIComponent(s)}`} className="crop-chip">
                  {s}
                </Link>
              ))}
            </p>
          )}
        </div>
      )}
    </>
  )
}

'use client'

import { useState } from 'react'
import Link from 'next/link'
import { searchProducts } from '@/data/search.js'
import { PRODUCE_KINDS, inCategory } from '@/data/marketItems.js'
import ProductCard from '@/components/ProductCard.jsx'

// 상품 목록의 종류 필터와 검색. 상품은 page.jsx가 DB에서 읽어 넘깁니다(storefront.listStoreProducts).
const FILTERS = [
  { id: 'all', label: '전체' },
  { id: 'produce', label: '농산물' },
  ...PRODUCE_KINDS.map(({ id, label }) => ({ id, label })),
  { id: 'set', label: '선물세트' },
  { id: 'base', label: '가공식품' },
]

const SUGGESTIONS = ['성환 배', '고구마', '깻잎', '농축액']

// initialFilter: 주소의 ?category= 값(메인 분류 바로가기). 모르는 값이면 '전체'로 엽니다.
export default function ProductFilter({ query = '', products, initialFilter = 'all' }) {
  const [filter, setFilter] = useState(FILTERS.some((f) => f.id === initialFilter) ? initialFilter : 'all')
  const found = searchProducts(query, products)
  const list = filter === 'all' ? found : found.filter((p) => inCategory(p, filter))

  return (
    <>
      {query && (
        <p className="search-result" role="status">
          ‘<strong>{query}</strong>’ 검색 결과 {found.length}개 · <Link href="/products">검색 지우기</Link>
        </p>
      )}
      <div className="chips chips--center" role="tablist">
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

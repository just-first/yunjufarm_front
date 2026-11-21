'use client'

import { useState } from 'react'
import Link from 'next/link'
import { searchProducts } from '@/data/search.js'
import { PRODUCE_KINDS, inCategory } from '@/data/marketItems.js'
import ProductCard from '@/components/ProductCard.jsx'
import { DEFAULT_SORT, SORTS, isSort, sortProducts } from './productSort.js'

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
// initialSort: 주소의 ?sort= 값. 정렬을 바꾸면 주소에도 남겨 뒤로 가기·공유 때 그대로 열립니다.
export default function ProductFilter({ query = '', products, initialFilter = 'all', initialSort = DEFAULT_SORT }) {
  const [filter, setFilter] = useState(FILTERS.some((f) => f.id === initialFilter) ? initialFilter : 'all')
  const [sort, setSort] = useState(isSort(initialSort) ? initialSort : DEFAULT_SORT)
  const found = searchProducts(query, products)
  const list = sortProducts(filter === 'all' ? found : found.filter((p) => inCategory(p, filter)), sort)

  const changeSort = (id) => {
    setSort(id)
    const url = new URL(window.location.href)
    if (id === DEFAULT_SORT) url.searchParams.delete('sort')
    else url.searchParams.set('sort', id)
    window.history.replaceState(null, '', url)
  }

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
      <div className="list-toolbar">
        <p className="list-toolbar__count">
          상품 <strong>{list.length}</strong>개
        </p>
        <label className="list-toolbar__sort">
          <span>정렬</span>
          <select value={sort} onChange={(e) => changeSort(e.target.value)}>
            {SORTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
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

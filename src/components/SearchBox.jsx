'use client'

import { useRouter } from 'next/navigation'

// 상단바·상품 목록에서 쓰는 검색창. 검색하면 /products?q=검색어 로 이동합니다.
export default function SearchBox({ id, defaultValue = '', className = '' }) {
  const router = useRouter()

  const submit = (e) => {
    e.preventDefault()
    const q = new FormData(e.currentTarget).get('q').trim()
    router.push(q ? `/products?q=${encodeURIComponent(q)}` : '/products')
  }

  return (
    <form role="search" className={`search ${className}`} onSubmit={submit}>
      {/* 라벨은 칸 안 왼쪽에 보이게 둡니다(예시 문구만으로는 무엇을 적는 칸인지 지워지면 알 수 없어서). */}
      <label htmlFor={id} className="search__label">
        상품 검색
      </label>
      <input id={id} name="q" type="search" defaultValue={defaultValue} placeholder="예) 성환 배" autoComplete="off" />
      <button type="submit" aria-label="검색">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
      </button>
    </form>
  )
}

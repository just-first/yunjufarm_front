import Link from 'next/link'
import { MAX_IMPORT_PRODUCTS } from '@/lib/catalog/productTemplate.js'
import SellerBar from '../SellerBar.jsx'
import '../../market.css'

// 판매자 센터 > 상품 등록. 하나씩 올리기(/seller/new)와 엑셀로 여러 개 올리기(/seller/import) 중 고릅니다.
// 두 화면은 모양이 많이 달라 한 페이지에 합치지 않고, 여기서 나눠 보냅니다.
// 로그인·seller 권한은 src/app/seller/layout.jsx가 확인합니다.
export const metadata = {
  title: '상품 등록',
  robots: { index: false },
}

const CHOICES = [
  {
    href: '/seller/new',
    title: '하나씩 올리기',
    body: '사진부터 가격까지 한 단계씩 물어봐요. 적는 동안 실제 상품 페이지 모습을 옆에서 볼 수 있어요.',
    when: '처음 올리거나 상품이 몇 개뿐일 때',
    icon: <path d="M12 5v14M5 12h14" />,
  },
  {
    href: '/seller/import',
    title: '엑셀로 여러 개 올리기',
    body: `양식에 적어 한 번에 ${MAX_IMPORT_PRODUCTS}개까지 올려요. 저장하기 전에 미리보기로 확인하고 상품마다 사진을 붙여요.`,
    when: '상품이 많거나 정리해 둔 목록이 있을 때',
    icon: (
      <>
        <rect x="4" y="4" width="16" height="16" rx="2" />
        <path d="M4 10h16M4 15h16M10 4v16" />
      </>
    ),
  },
]

export default function SellerRegisterPage() {
  return (
    <div className="mk mk-studio">
      <SellerBar />
      <div className="mk-wrap mk-register">
        <h1>상품 등록</h1>
        <p className="mk-form__hint">어떻게 올릴까요? 올린 상품은 ‘상품 관리’에서 고치고 품절로 바꿀 수 있어요.</p>
        <div className="mk-register__choices">
          {CHOICES.map((c) => (
            <Link key={c.href} href={c.href} className="mk-register__card">
              <span className="mk-register__icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  {c.icon}
                </svg>
              </span>
              <strong>{c.title}</strong>
              <span>{c.body}</span>
              <small>{c.when}</small>
              <span className="mk-register__go">{c.title} →</span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}

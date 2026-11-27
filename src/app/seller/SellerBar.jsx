'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import SellerNotices from './SellerNotices.jsx'

// 판매자 센터 모든 화면의 위쪽 바와 메뉴. 메뉴를 바꾸려면 여기만 고치면 됩니다.
// match: 이 주소들에 있으면 그 메뉴를 '지금 화면'으로 표시합니다. (/seller는 정확히 같을 때만)
const MENU = [
  { label: '상품 등록', href: '/seller/register', match: ['/seller/register', '/seller/new', '/seller/import'] },
  { label: '상품 관리', href: '/seller' },
  { label: '주문 확인', href: '/seller/orders' },
  { label: '정산 내역', href: '/seller/settlements' },
  { label: '부가세 자료', href: '/seller/tax' },
  { label: '문의·구매 후기함', href: '/seller/inbox' },
  { label: '판매자 정보', href: '/seller/settings' },
]

const isCurrent = (path, item) =>
  item.match ? item.match.some((m) => path === m || path.startsWith(`${m}/`)) : path === item.href || (item.href !== '/seller' && path.startsWith(`${item.href}/`))

// demo: 로그인 없이 보는 데모(/demo/seller-new)에서는 알림 API를 부르지 않습니다. (부르면 401)
export default function SellerBar({ farmer = null, demo = false }) {
  const path = usePathname() ?? ''
  return (
    <>
      <div className="mk-studio__bar">
        <div className="mk-wrap">
          <strong>윤주(주)농업회사법인 · 판매자 센터</strong>
          {farmer && (
            <span>
              {farmer.name} 님 · <Link href={`/people/${farmer.id}`}>내 상점 보기 →</Link>
            </span>
          )}
        </div>
      </div>
      <nav className="mk-seller-menu" aria-label="판매자 메뉴">
        <div className="mk-wrap">
          {MENU.map((m) => (
            <Link key={m.href} href={m.href} aria-current={isCurrent(path, m) ? 'page' : undefined}>
              {m.label}
            </Link>
          ))}
        </div>
      </nav>
      {!demo && <SellerNotices />}
    </>
  )
}

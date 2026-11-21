import { SITE_URL } from '@/lib/site.js'

// 검색엔진 안내 (/robots.txt). 손님이 보는 화면만 수집하고, 로그인·주문·관리 화면과 API는 막습니다.
// 막은 화면에는 noindex도 붙여 두었습니다. (다른 곳에 링크가 걸려도 검색 결과에 나오지 않게)
// /seller는 판매자 센터만 막고 입점 신청(/seller-apply)은 열어 둡니다.
export default function robots() {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/seller$', '/seller/', '/api/', '/mypage', '/order', '/cart', '/auth/', '/demo/'],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}

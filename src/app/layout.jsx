import { AuthProvider } from '@/components/AuthContext.jsx'
import { CartProvider } from '@/components/CartContext.jsx'
import Header from '@/components/Header.jsx'
import Footer from '@/components/Footer.jsx'
import FloatingButtons from '@/components/FloatingButtons.jsx'
import SiteChrome from '@/components/SiteChrome.jsx'
import VisitBeacon from '@/components/VisitBeacon.jsx'
import { FONT_SIZE_BOOT } from '@/components/fontSize.js'
import { OPEN_GRAPH, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from '@/lib/site.js'
import './globals.css'

// 검색엔진 소유 확인 코드 (구글 서치 콘솔·네이버 서치어드바이저의 'HTML 태그' 방식). 값이 있을 때만 붙입니다.
const google = process.env.GOOGLE_SITE_VERIFICATION
const naver = process.env.NAVER_SITE_VERIFICATION
const verification = {
  ...(google && { google }),
  ...(naver && { other: { 'naver-site-verification': naver } }),
}

export const metadata = {
  // 공유 이미지 같은 상대 주소(/images/…)를 이 주소 기준의 전체 주소로 바꿉니다.
  metadataBase: new URL(SITE_URL),
  title: {
    default: '윤주 | 로컬푸드 전문기업',
    template: '%s | 윤주',
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  // icons를 직접 적으면 파일 규칙(apple-icon.jsx)이 자동으로 붙지 않아 apple도 같이 적습니다.
  icons: { icon: '/favicon.svg', apple: '/apple-icon' },
  openGraph: {
    ...OPEN_GRAPH,
    images: [{ url: '/images/hero-field.jpg', width: 1024, height: 683, alt: '줄지어 자라는 채소밭' }],
  },
  twitter: { card: 'summary_large_image' },
  // 관리자·판매자 센터·주문 화면은 각 레이아웃·페이지에서 noindex로 바꿉니다.
  robots: { index: true, follow: true },
  ...(Object.keys(verification).length > 0 && { verification }),
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }) {
  return (
    // data-font-size는 아래 스크립트가 화면을 그리기 전에 붙이므로 서버 HTML과 다를 수 있습니다.
    <html lang="ko" suppressHydrationWarning>
      <head>
        {/* 손님이 고른 글자 크기(오른쪽 아래 '가가' 버튼)를 첫 화면부터 적용합니다. (src/components/FontSizeFab.jsx) */}
        <script dangerouslySetInnerHTML={{ __html: FONT_SIZE_BOOT }} />
        {/* 제목: 마루부리(globals.css @font-face), 본문: IBM Plex Sans KR. 둘 다 SIL OFL 1.1이라 상업적으로 써도 됩니다. */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="preconnect" href="https://hangeul.pstatic.net" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <AuthProvider>
          <CartProvider>
            <SiteChrome
              header={<Header />}
              footer={
                <>
                  <Footer />
                  <FloatingButtons />
                </>
              }
            >
              {children}
            </SiteChrome>
          </CartProvider>
        </AuthProvider>
        <VisitBeacon />
      </body>
    </html>
  )
}

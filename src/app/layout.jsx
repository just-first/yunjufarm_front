import { AuthProvider } from '@/components/AuthContext.jsx'
import { CartProvider } from '@/components/CartContext.jsx'
import Header from '@/components/Header.jsx'
import Footer from '@/components/Footer.jsx'
import FloatingButtons from '@/components/FloatingButtons.jsx'
import SiteChrome from '@/components/SiteChrome.jsx'
import VisitBeacon from '@/components/VisitBeacon.jsx'
import { FONT_SIZE_BOOT } from '@/components/fontSize.js'
import './globals.css'

export const metadata = {
  title: {
    default: '윤주 | 로컬푸드 전문기업',
    template: '%s | 윤주',
  },
  description: '천안 지역 생산자가 직접 올린 로컬푸드를 산지·수확 시기와 함께 만나는 마켓, 윤주(주)농업회사법인',
  icons: { icon: '/favicon.svg' },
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

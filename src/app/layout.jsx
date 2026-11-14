import { AuthProvider } from '@/components/AuthContext.jsx'
import { CartProvider } from '@/components/CartContext.jsx'
import Header from '@/components/Header.jsx'
import Footer from '@/components/Footer.jsx'
import FloatingButtons from '@/components/FloatingButtons.jsx'
import SiteChrome from '@/components/SiteChrome.jsx'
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
    <html lang="ko">
      <head>
        {/* 제목: 마루부리(@font-face는 globals.css), 본문: Pretendard — 둘 다 SIL OFL 1.1, 상업적 사용 가능 */}
        <link rel="preconnect" href="https://hangeul.pstatic.net" crossOrigin="" />
        {/* Pretendard: 화면에 나오는 글자만 나눠 받는 가변 글꼴 */}
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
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
      </body>
    </html>
  )
}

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
        {/* 제목: 마루부리, 본문: 나눔스퀘어라운드 — 둘 다 네이버 글꼴(SIL OFL 1.1, 상업적 사용 가능). @font-face는 globals.css */}
        <link rel="preconnect" href="https://hangeul.pstatic.net" crossOrigin="" />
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

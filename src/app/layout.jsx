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
  description: '충남에서 자란 친환경 농산물을 정직하게 전달하는 로컬푸드 전문기업, 윤주(주)농업회사법인',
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
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700&family=Noto+Serif+KR:wght@600;700&display=swap"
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
      </body>
    </html>
  )
}

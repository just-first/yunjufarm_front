import './admin.css'

export const metadata = {
  title: { default: '관리자', template: '%s | 윤주 관리자' },
  robots: { index: false, follow: false },
}

export default function AdminRootLayout({ children }) {
  return <div className="admin">{children}</div>
}

import Link from 'next/link'

export const metadata = {
  title: '페이지를 찾을 수 없습니다',
  robots: { index: false },
}

export default function NotFound() {
  return (
    <section className="section not-found">
      <div className="container">
        <p className="not-found__code">404</p>
        <h1>페이지를 찾을 수 없어요</h1>
        <p>주소가 바뀌었거나 삭제된 페이지입니다.</p>
        <Link href="/" className="btn btn--primary">
          홈으로
        </Link>
      </div>
    </section>
  )
}

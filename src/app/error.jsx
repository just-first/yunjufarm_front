'use client'

import { useEffect } from 'react'
import Link from 'next/link'

// 페이지를 그리다 예상 못 한 오류가 나면 이 화면을 대신 보여 줍니다. 상단바·푸터는 그대로 남습니다.
// 오류 내용(error.message)은 화면에 띄우지 않습니다. 내부 정보가 섞일 수 있어서요.
// 서버 오류면 error.digest가 붙는데, 서버 로그에서 같은 값을 찾으면 원인을 볼 수 있습니다.
export default function ErrorPage({ error, retry }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  const digest = error instanceof Error ? error.digest : undefined

  return (
    <section className="section not-found">
      <div className="container">
        <p className="not-found__code">500</p>
        <h1>잠시 문제가 생겼어요</h1>
        <p>
          화면을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.
          {digest && (
            <>
              <br />
              <small>오류 코드: {digest}</small>
            </>
          )}
        </p>
        <button type="button" className="btn btn--primary" onClick={() => retry()}>
          다시 시도
        </button>{' '}
        <Link href="/" className="btn btn--outline">
          홈으로
        </Link>
      </div>
    </section>
  )
}

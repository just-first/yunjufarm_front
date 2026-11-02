'use client'

// 루트 layout 자체가 깨졌을 때 보여 주는 마지막 화면입니다. layout을 대신하므로 <html>·<body>를 직접 두고,
// globals.css가 안 붙어 있어 스타일도 여기 직접 적습니다.
export default function GlobalError({ error, retry }) {
  const digest = error instanceof Error ? error.digest : undefined

  return (
    <html lang="ko">
      <body style={styles.body}>
        <title>오류가 발생했습니다 | 윤주</title>
        <main style={styles.box}>
          <p style={styles.code}>500</p>
          <h1 style={styles.title}>잠시 문제가 생겼어요</h1>
          <p style={styles.text}>
            화면을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.
            {digest && (
              <>
                <br />
                <small>오류 코드: {digest}</small>
              </>
            )}
          </p>
          <button type="button" style={styles.button} onClick={() => retry()}>
            다시 시도
          </button>
          {/* 레이아웃이 깨진 상태라 Link 대신 새로 불러옵니다 */}
          <a href="/" style={{ ...styles.button, ...styles.outline }}>
            홈으로
          </a>
        </main>
      </body>
    </html>
  )
}

const styles = {
  body: {
    margin: 0,
    minHeight: '100vh',
    display: 'grid',
    placeItems: 'center',
    fontFamily: "'Noto Sans KR', system-ui, sans-serif",
    background: '#f8f6ef',
    color: '#232a25',
  },
  box: { textAlign: 'center', padding: '0 16px' },
  code: { fontFamily: "'Noto Serif KR', serif", fontSize: '4.5rem', fontWeight: 700, color: '#a8c686', lineHeight: 1, margin: 0 },
  title: { fontSize: '1.8rem', margin: '12px 0 8px' },
  text: { color: '#677069', marginBottom: 24 },
  button: {
    display: 'inline-block',
    margin: '0 4px',
    padding: '12px 22px',
    borderRadius: 8,
    border: '1.5px solid #3e7b4f',
    background: '#3e7b4f',
    color: '#fff',
    fontSize: '0.95rem',
    fontWeight: 700,
    textDecoration: 'none',
    cursor: 'pointer',
  },
  outline: { background: '#fff', color: '#3e7b4f' },
}

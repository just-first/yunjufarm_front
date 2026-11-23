// 화면(브라우저)에서 엑셀 파일 내려받기. 실패하면 서버가 보낸 { error }를 담아 throw 합니다.
// 링크(<a href>)로 바로 받으면 로그인이 풀렸을 때 오류 JSON이 새 화면에 그대로 떠서 fetch로 받습니다.

export async function downloadFile(url, fallbackName = 'download.xlsx') {
  const res = await fetch(url, { cache: 'no-store' })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error ?? '파일을 받지 못했어요.')
  }
  const blob = await res.blob()
  const disposition = res.headers.get('Content-Disposition') ?? ''
  const match = disposition.match(/filename\*=UTF-8''([^;]+)/)
  const name = match ? decodeURIComponent(match[1]) : fallbackName
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}

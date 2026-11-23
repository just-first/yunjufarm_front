// 브라우저에서 엑셀 같은 파일을 받아 저장합니다. (관리자·판매자 정산 화면 공용, 클라이언트 전용)
// <a href>로 바로 열면 오류(JSON)도 파일로 받아지므로, fetch로 받아 보고 실패면 오류 문구를 던집니다.

/** Content-Disposition의 filename*(UTF-8) → filename 순서로 파일 이름을 읽습니다. */
function fileNameFrom(header, fallback) {
  const star = /filename\*=UTF-8''([^;]+)/i.exec(header ?? '')
  if (star) {
    try {
      return decodeURIComponent(star[1])
    } catch {
      // 잘못 인코딩된 이름이면 아래로
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header ?? '')
  return plain?.[1] ?? fallback
}

export async function downloadFile(url, fallbackName = 'download.xlsx') {
  const res = await fetch(url)
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error ?? `파일을 만들지 못했어요. (${res.status})`)
  }
  const blob = await res.blob()
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = fileNameFrom(res.headers.get('Content-Disposition'), fallbackName)
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}

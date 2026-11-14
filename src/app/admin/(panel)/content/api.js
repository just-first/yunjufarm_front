// 콘텐츠 관리 저장 요청 (/api/admin/content/...). 실패하면 서버가 준 문구로 Error를 던집니다.
export async function send(path, method, body) {
  const res = await fetch(`/api/admin/content/${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  if (res.status === 204) return {}
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? `저장하지 못했습니다. (${res.status})`)
  return data
}

// 메인 배너 사진 올리기 (/api/admin/banner-image). 성공하면 저장소 공개 주소를 돌려줍니다.
export async function uploadBannerImage(blob) {
  const form = new FormData()
  form.append('file', blob, 'banner.jpg')
  const res = await fetch('/api/admin/banner-image', { method: 'POST', body: form })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? `사진을 올리지 못했습니다. (${res.status})`)
  return data.url
}

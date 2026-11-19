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

// 메인 배너 영상·GIF 올리기. 서버(/api/admin/banner-video)에서 1회용 업로드 주소를 받아 Supabase Storage에 바로 올리고,
// 성공하면 공개 주소를 돌려줍니다. 서버 함수는 4.5MB 넘는 요청을 못 받아서 파일은 서버를 거치지 않습니다.
export const MAX_VIDEO_MB = 8 // 서버 MAX_VIDEO_BYTES · 버킷 file_size_limit과 같은 값
export async function uploadBannerVideo(file) {
  if (file.size > MAX_VIDEO_MB * 1024 * 1024) throw new Error(`영상이 너무 커요. ${MAX_VIDEO_MB}MB 이하로 올려 주세요. (15초 안팎 720p 권장)`)
  const res = await fetch('/api/admin/banner-video', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: file.type, size: file.size }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? `영상을 올리지 못했습니다. (${res.status})`)

  const { supabase } = await import('@/lib/db/supabaseClient.js')
  const { error } = await supabase.storage
    .from('banner-videos')
    .uploadToSignedUrl(data.path, data.token, file, { contentType: file.type, cacheControl: '31536000' })
  if (error) throw new Error(`영상을 올리지 못했습니다. (${error.message})`)
  return data.url
}

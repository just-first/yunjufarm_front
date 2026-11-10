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

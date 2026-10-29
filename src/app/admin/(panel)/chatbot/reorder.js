// order 순으로 정렬된 목록에서 id 항목을 위(-1)·아래(+1)로 한 칸 옮기고 order를 1부터 다시 매깁니다.
export function move(list, id, dir) {
  const sorted = [...list].sort((a, b) => a.order - b.order)
  const i = sorted.findIndex((x) => x.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= sorted.length) return list
  ;[sorted[i], sorted[j]] = [sorted[j], sorted[i]]
  return sorted.map((x, idx) => ({ ...x, order: idx + 1 }))
}

export const byOrder = (list) => [...list].sort((a, b) => a.order - b.order)

export const newId = (prefix) => `${prefix}${Date.now().toString(36)}`

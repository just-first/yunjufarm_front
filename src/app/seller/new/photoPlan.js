import { PHOTO_SLOTS } from '../productForm.js'

export const BATCH_PHOTO_MAX = 12
export const BATCH_FILE_MAX = 20 * 1024 * 1024

// 같은 사진을 두 자리에 넣지 않고, 뺀 사진도 후보로 남깁니다.
// 사진 내용은 AI가 판단하고, 여기서는 선택 결과의 일관성만 다룹니다.
export function choosePhoto(plan, items, id, slot) {
  if (!PHOTO_SLOTS.some((s) => s.slot === slot) || !items.some((p) => p.id === id)) return plan
  const before = plan?.selected ?? []
  const excluded = [...(plan?.excluded ?? []), ...before.filter((p) => p.id !== id && p.slot === slot)]
  const old = before.find((p) => p.id === id) ?? excluded.find((p) => p.id === id)
  const selected = [
    ...before.filter((p) => p.id !== id && p.slot !== slot),
    { id, slot, title: old?.title ?? '', text: old?.text ?? '', reason: '직접 고른 사진' },
  ].sort((a, b) => PHOTO_SLOTS.findIndex((s) => s.slot === a.slot) - PHOTO_SLOTS.findIndex((s) => s.slot === b.slot))
  return completePlan({ selected, excluded }, items)
}

// 후보(items)에 없는 사진은 선택에서도 빼고, 선택되지 않은 후보는 모두 '뺀 사진'에 둡니다.
// 이미 고른 사진의 자리·제목·설명은 그대로 둡니다. (사진을 더하거나 빼도 고친 글이 남음)
export function completePlan(plan, items, newReason = '이 자리에는 다른 사진을 골랐어요') {
  const ids = new Set(items.map((p) => p.id))
  const selected = plan.selected.filter((p) => ids.has(p.id))
  const chosen = new Set(selected.map((p) => p.id))
  return {
    selected,
    excluded: items.filter((p) => !chosen.has(p.id)).map((p) => {
      const previous = plan.excluded.find((x) => x.id === p.id)
      return {
        id: p.id,
        title: previous?.title ?? '',
        text: previous?.text ?? '',
        reason: previous?.reason ?? newReason,
      }
    }),
  }
}

'use client'

import { useEffect, useRef, useState } from 'react'
import { shrinkImage, toDataUrl } from '../image.js'
import { PHOTO_SLOTS } from '../productForm.js'

// 'AI로 한 번에'에 넣을 사진 후보. Wizard가 들고 있어 단계를 바꿔도 후보가 남습니다.
// AI에는 작은 썸네일만 보내고(layout), 실제로 쓸 사진만 기존 이미지 업로드 API로 올립니다(upload).

export const DRAFT_PHOTO_MAX = 12
const FILE_MAX = 20 * 1024 * 1024

export default function useDraftPhotos({ demo, farmerId }) {
  const [items, setItems] = useState([])
  const [adding, setAdding] = useState(false)
  const [notice, setNotice] = useState('')
  const mounted = useRef(false)
  const urls = useRef(new Set())
  const uploaded = useRef(new Map())

  useEffect(() => {
    mounted.current = true
    const objectUrls = urls.current
    return () => {
      mounted.current = false
      objectUrls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [])

  const addFiles = async (files) => {
    if (adding) return
    const list = Array.from(files)
    // { done, total }: 몇 장 중 몇 장을 읽었는지 (화면에 진행 막대로)
    setAdding({ done: 0, total: list.length })
    const added = []
    const warnings = []
    const signatures = new Set(items.map((p) => p.signature))
    for (const [i, file] of list.entries()) {
      setAdding({ done: i, total: list.length })
      if (items.length + added.length >= DRAFT_PHOTO_MAX) {
        warnings.push(`사진은 ${DRAFT_PHOTO_MAX}장까지예요. 넘는 사진은 넣지 않았어요.`)
        break
      }
      const signature = `${file.name}:${file.size}:${file.lastModified}`
      if (signatures.has(signature)) continue
      if (!file.type.startsWith('image/') || file.size > FILE_MAX) {
        warnings.push(`‘${file.name}’은 넣지 못했어요. 20MB 이하 사진을 골라 주세요.`)
        continue
      }
      try {
        // 480px 썸네일로 비교합니다. 그래도 크면 한 번 더 줄여 요청 한도를 지킵니다.
        let thumb = await shrinkImage(file, 480)
        if (thumb.size > 120 * 1024) thumb = await shrinkImage(file, 320)
        const dataUrl = await toDataUrl(thumb)
        if (dataUrl.length > 180 * 1024) throw new Error('too large')
        const preview = URL.createObjectURL(file)
        urls.current.add(preview)
        added.push({ id: crypto.randomUUID(), file, preview, dataUrl, signature })
        signatures.add(signature)
      } catch {
        warnings.push(`‘${file.name}’을 읽지 못했어요. JPG·PNG 사진으로 골라 주세요.`)
      }
    }
    if (!mounted.current) return
    if (added.length) setItems((prev) => [...prev, ...added].slice(0, DRAFT_PHOTO_MAX))
    setNotice(warnings.join(' '))
    setAdding(false)
  }

  const remove = (id) => setItems((prev) => prev.filter((p) => p.id !== id))

  /** AI가 고른 사진 { selected: [{id, slot, title, text}], excluded: [id] }. selected는 대표부터. slot은 사진 종류. 실패하면 Error */
  const layout = async (context) => {
    let result
    if (demo) {
      await new Promise((r) => setTimeout(r, 700))
      result = { selected: items.slice(0, PHOTO_SLOTS.length).map((p) => ({ id: p.id, title: '', text: '' })) }
    } else {
      const res = await fetch('/api/products/photo-layout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ images: items.map(({ id, dataUrl }) => ({ id, dataUrl })), context }),
      }).catch(() => null)
      result = await res?.json().catch(() => null)
      if (!res?.ok || !Array.isArray(result?.selected)) throw new Error(result?.error ?? 'AI가 사진을 고르지 못했어요.')
    }
    const known = new Set(items.map((p) => p.id))
    const seen = new Set()
    const selected = result.selected.filter((s) => known.has(s.id) && !seen.has(s.id) && seen.add(s.id))
    return {
      selected: selected.map((s) => ({ id: s.id, slot: s.slot ?? '', title: s.title ?? '', text: s.text ?? '' })),
      excluded: items.filter((p) => !seen.has(p.id)).map((p) => p.id),
    }
  }

  /** 후보 사진(ids)을 올리고 주소를 돌려줍니다 [{id, url}]. 이미 올린 사진은 다시 올리지 않습니다. */
  const upload = async (ids) => {
    const out = []
    for (const id of ids) {
      const item = items.find((p) => p.id === id)
      if (!item) continue
      let url = demo ? item.preview : uploaded.current.get(id)
      if (!url) {
        const blob = await shrinkImage(item.file)
        const body = new FormData()
        body.append('file', new File([blob], 'photo.jpg', { type: 'image/jpeg' }))
        body.append('farmerId', String(farmerId))
        const res = await fetch('/api/products/images', { method: 'POST', body }).catch(() => null)
        const data = await res?.json().catch(() => null)
        if (!res?.ok || !data?.url) throw new Error(data?.error ?? '사진을 올리지 못했어요.')
        url = data.url
        uploaded.current.set(id, url)
      }
      out.push({ id, url })
    }
    return out
  }

  return { items, adding, notice, addFiles, remove, layout, upload, ownsUrl: (url) => urls.current.has(url) }
}

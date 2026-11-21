'use client'

import { useEffect, useRef, useState } from 'react'
import { shrinkImage, toDataUrl } from '../image.js'
import { PHOTO_SLOTS } from '../productForm.js'
import { BATCH_FILE_MAX, BATCH_PHOTO_MAX, choosePhoto, completePlan } from './photoPlan.js'

// Wizard에서 호출하므로 단계를 바꿔도 사진 후보·AI 선택·업로드 재시도 정보가 남습니다.
// AI에는 작은 썸네일만 전송하고, 실제 적용할 사진만 기존 이미지 업로드 API로 보냅니다.
export default function usePhotoBatch({ demo, farmerId, onApply }) {
  const [items, setItems] = useState([])
  const [plan, setPlan] = useState(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [applied, setApplied] = useState(false)
  const [notes, setNotes] = useState('')
  const working = useRef(false)
  const mounted = useRef(false)
  const urls = useRef(new Set())
  const uploaded = useRef(new Map())
  const request = useRef(null)

  useEffect(() => {
    mounted.current = true
    const objectUrls = urls.current
    return () => {
      mounted.current = false
      request.current?.abort()
      objectUrls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [])

  const run = async (message, task) => {
    if (working.current) return
    working.current = true
    setBusy(message)
    setError('')
    try {
      await task()
    } catch (err) {
      if (mounted.current && err.name !== 'AbortError') setError(err.message || '사진을 처리하지 못했어요. 다시 눌러 주세요.')
    } finally {
      working.current = false
      if (mounted.current) setBusy('')
    }
  }

  const addFiles = (files) => run('사진을 준비하고 있어요…', async () => {
    const candidates = Array.from(files)
    const room = BATCH_PHOTO_MAX - items.length
    const added = []
    const warnings = []
    const signatures = new Set(items.map((p) => p.signature))
    for (const file of candidates) {
      if (items.length + added.length >= BATCH_PHOTO_MAX) {
        warnings.push(`한 번에 ${BATCH_PHOTO_MAX}장까지 골라 주세요. 넘는 사진은 추가하지 않았어요.`)
        break
      }
      const signature = `${file.name}:${file.size}:${file.lastModified}`
      if (signatures.has(signature)) {
        warnings.push(`‘${file.name}’은 이미 골랐어요.`)
        continue
      }
      if (!file.type.startsWith('image/') || file.size > BATCH_FILE_MAX) {
        warnings.push(`‘${file.name}’은 넣지 못했어요. 한 장에 20MB 이하 사진을 골라 주세요.`)
        continue
      }
      try {
        // 480px 썸네일로 비교합니다. 압축 후에도 큰 사진은 한 번 더 줄여 요청 한도를 지킵니다.
        let thumb = await shrinkImage(file, 480)
        if (thumb.size > 120 * 1024) thumb = await shrinkImage(file, 320)
        const dataUrl = await toDataUrl(thumb)
        if (dataUrl.length > 180 * 1024) throw new Error('사진 용량이 커요')
        if (!mounted.current) return
        const preview = URL.createObjectURL(file)
        urls.current.add(preview)
        added.push({ id: crypto.randomUUID(), file, preview, dataUrl, signature })
        signatures.add(signature)
      } catch {
        warnings.push(`‘${file.name}’을 읽지 못했어요. JPG·PNG 사진으로 다시 골라 주세요.`)
      }
    }
    if (!mounted.current) return
    if (added.length) {
      const next = [...items, ...added].slice(0, BATCH_PHOTO_MAX)
      setItems(next)
      // 이미 고른 사진과 고친 설명은 두고, 새 사진은 '뺀 사진'에 넣어 직접 자리를 고르게 합니다.
      setPlan((prev) => prev && completePlan(prev, next, '새로 더한 사진이에요. 자리를 골라 주세요.'))
      setApplied(false)
    }
    const addedNote = added.length && plan ? '새 사진은 뺀 사진 목록에 넣었어요. 자리를 고르거나 AI에게 다시 맡겨 주세요.' : ''
    setNotice(warnings.join(' ') || addedNote || (room > 0 ? '사진을 골랐어요. AI가 골라 배치하기를 누르거나 직접 자리를 골라 주세요.' : `최대 ${BATCH_PHOTO_MAX}장이에요.`))
  })

  const remove = (id) => {
    if (working.current) return
    const next = items.filter((p) => p.id !== id)
    setItems(next)
    // 적용한 데모 사진도 이 URL을 쓸 수 있어, 여기서 폐기하지 않고 화면을 떠날 때 정리합니다.
    setPlan((prev) => prev && next.length ? completePlan(prev, next) : null)
    setApplied(false)
    setNotice('후보에서 뺐어요. 이미 미리보기에 넣은 사진은 그대로예요.')
  }

  const arrange = (context) => run('AI가 사진을 비교하고 있어요…', async () => {
    if (!items.length) return
    let result
    if (demo) {
      result = {
        selected: items.slice(0, PHOTO_SLOTS.length).map((p, i) => ({
          id: p.id, slot: PHOTO_SLOTS[i].slot, title: '', text: '', reason: '데모: 고른 순서대로 넣었어요. 실제 AI 판단은 아니에요.',
        })),
        excluded: items.slice(PHOTO_SLOTS.length).map((p) => ({ id: p.id, reason: '데모: 사진 자리가 모두 찼어요.' })),
      }
    } else {
      request.current = new AbortController()
      const res = await fetch('/api/products/photo-layout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ images: items.map(({ id, dataUrl }) => ({ id, dataUrl })), context }),
        signal: request.current.signal,
      })
      result = await res.json().catch(() => null)
      if (!res.ok || !Array.isArray(result?.selected) || !Array.isArray(result?.excluded)) {
        throw new Error(result?.error ?? 'AI가 사진을 고르지 못했어요. 사진은 남아 있으니 직접 골라도 돼요.')
      }
    }
    if (!mounted.current) return
    setPlan(completePlan(result, items))
    setApplied(false)
    setNotice(result.selected.length ? 'AI가 골랐어요. 사진과 설명을 확인하고 미리보기에 넣어 주세요.' : '알맞은 사진을 고르지 못했어요. 직접 사진 자리를 고르거나 다른 사진을 추가해 주세요.')
  })

  const choose = (id, slot) => {
    if (working.current) return
    setPlan((prev) => choosePhoto(prev, items, id, slot))
    setApplied(false)
  }
  const exclude = (id) => {
    if (working.current) return
    setPlan((prev) => completePlan({
      selected: prev.selected.filter((p) => p.id !== id),
      excluded: [...prev.excluded, ...prev.selected.filter((p) => p.id === id)],
    }, items))
    setApplied(false)
  }
  const edit = (id, patch) => {
    setPlan((prev) => ({ ...prev, selected: prev.selected.map((p) => p.id === id ? { ...p, ...patch } : p) }))
    setApplied(false)
  }

  const apply = (mayReplace) => {
    if (working.current || !plan?.selected.length || !mayReplace()) return
    return run('고른 사진을 미리보기에 넣고 있어요…', async () => {
      const entries = []
      for (const selected of plan.selected) {
        const item = items.find((p) => p.id === selected.id)
        if (!item) throw new Error('사진을 다시 골라 주세요.')
        let url = uploaded.current.get(item.id)
        if (demo) url = item.preview
        else if (!url) {
          const blob = await shrinkImage(item.file)
          if (!mounted.current) return
          const body = new FormData()
          body.append('file', new File([blob], 'photo.jpg', { type: 'image/jpeg' }))
          body.append('farmerId', String(farmerId))
          request.current = new AbortController()
          const res = await fetch('/api/products/images', { method: 'POST', body, signal: request.current.signal })
          const data = await res.json().catch(() => null)
          if (!res.ok || !data?.url) throw new Error(data?.error ?? '사진을 올리지 못했어요. 다시 누르면 못 올린 사진부터 이어서 올려요.')
          url = data.url
          uploaded.current.set(item.id, url)
        }
        entries.push({ ...selected, url })
      }
      if (!mounted.current) return
      onApply(entries)
      setApplied(true)
      setNotice('미리보기에 넣었어요. 아래 사진 칸과 3단계 사진·글에서 더 고칠 수 있어요. 상품은 아직 저장되지 않았어요.')
    })
  }

  return { items, plan, busy, error, notice, applied, notes, setNotes, addFiles, remove, arrange, choose, exclude, edit, apply, ownsUrl: (url) => urls.current.has(url) }
}

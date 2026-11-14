'use client'

import { useState } from 'react'
import { shrinkImage } from '@/app/seller/image.js'

// 손님 사진 첨부 (구매 후기·1:1 문의). 고르는 즉시 줄여서 /api/uploads/images로 올립니다.
// value: [{ url, path }] — 구매 후기는 url을, 1:1 문의는 path를 저장합니다.
export default function PhotoPicker({ kind, value, onChange, max = 3, onBusy }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const pick = async (e) => {
    const files = [...(e.target.files ?? [])].slice(0, max - value.length)
    e.target.value = ''
    if (!files.length) return
    setBusy(true)
    onBusy?.(true)
    setError('')
    const added = []
    try {
      for (const file of files) {
        const blob = await shrinkImage(file)
        const body = new FormData()
        body.append('file', new File([blob], 'photo.jpg', { type: 'image/jpeg' }))
        body.append('kind', kind)
        const res = await fetch('/api/uploads/images', { method: 'POST', body })
        const data = await res.json().catch(() => null)
        if (!res.ok || !data?.url) throw new Error(data?.error ?? '사진을 올리지 못했어요.')
        added.push({ url: data.url, path: data.path })
      }
    } catch (err) {
      setError(err.message || '사진을 올리지 못했어요. 다시 골라 주세요.')
    } finally {
      if (added.length) onChange([...value, ...added])
      setBusy(false)
      onBusy?.(false)
    }
  }

  return (
    <div className="mk-photos">
      <ul className="mk-photos__list">
        {value.map((p, i) => (
          <li key={p.url}>
            <img src={p.url} alt={`첨부 사진 ${i + 1}`} />
            <button type="button" aria-label={`첨부 사진 ${i + 1} 빼기`} onClick={() => onChange(value.filter((x) => x !== p))}>
              ×
            </button>
          </li>
        ))}
        {value.length < max && (
          <li>
            <label className="mk-photos__add">
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={pick} disabled={busy} className="sr-only" />
              <span aria-hidden="true">{busy ? '…' : '+'}</span>
              <small>{busy ? '올리는 중' : `사진 ${value.length}/${max}`}</small>
            </label>
          </li>
        )}
      </ul>
      {error && (
        <p className="mk-field__error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

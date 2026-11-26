'use client'

import { useState } from 'react'
import { shrinkImage } from '@/app/seller/image.js'
import { sendForm } from '@/app/seller/uploadImage.js'
import { UploadProgress } from './Progress.jsx'

// 손님 사진 첨부 (구매 후기·1:1 문의). 고르는 즉시 줄여서 /api/uploads/images로 올립니다.
// value: [{ url, path }] — 구매 후기는 url을, 1:1 문의는 path를 저장합니다.
export default function PhotoPicker({ kind, value, onChange, max = 3, onBusy }) {
  // false 또는 { index, total, progress } — 몇 번째 사진을 얼마나 올렸는지 (진행 막대로 보입니다)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const pick = async (e) => {
    const files = [...(e.target.files ?? [])].slice(0, max - value.length)
    e.target.value = ''
    if (!files.length) return
    setBusy({ index: 0, total: files.length, progress: null })
    onBusy?.(true)
    setError('')
    const added = []
    try {
      for (const [index, file] of files.entries()) {
        setBusy({ index, total: files.length, progress: null })
        const blob = await shrinkImage(file)
        const form = new FormData()
        form.append('file', new File([blob], 'photo.jpg', { type: 'image/jpeg' }))
        form.append('kind', kind)
        const data = await sendForm({
          endpoint: '/api/uploads/images',
          form,
          // 여러 장이면 전체 진행률로: (앞서 끝난 장 + 이번 장 진행) / 전체
          onProgress: (p) => setBusy({ index, total: files.length, progress: (index + p) / files.length }),
        })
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
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={pick} disabled={Boolean(busy)} className="sr-only" />
              {busy ? (
                <UploadProgress progress={busy.progress} label={busy.total > 1 ? `사진 ${busy.index + 1}/${busy.total} 올리는 중` : '사진 올리는 중'} />
              ) : (
                <>
                  <span aria-hidden="true">+</span>
                  <small>{`사진 ${value.length}/${max}`}</small>
                </>
              )}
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

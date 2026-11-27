'use client'

import { useEffect, useRef, useState } from 'react'
import { shrinkImage, toDataUrl } from './image.js'
import { Spinner } from '@/components/Progress.jsx'
import { BRIX_BASIS, validateCertificate } from '@/lib/catalog/brixCertificate.js'

// 당도 성적서: 농업기술센터 등에서 받은 당도 결과지를 찍으면 AI가 읽어 칸을 채우고,
// 판매자가 확인한 뒤 '저장'을 눌러야 상품 페이지에 보입니다. (/api/products/brix)
// 이미 저장한 상품에서만 씁니다(상품 id가 있어야 해서). 상품 저장과 따로 바로 저장됩니다.

const EMPTY = { brix: '', measuredOn: '', agency: '', sampleNote: '' }

const api = async (url, init) => {
  const res = await fetch(url, init)
  const data = await res.json().catch(() => null)
  if (!res.ok) throw Object.assign(new Error(data?.error ?? '잠시 후 다시 해 주세요.'), { status: res.status })
  return data
}

export default function BrixCertificate({ productId }) {
  const inputRef = useRef(null)
  const [state, setState] = useState({ loading: true, ready: true, certificate: null, hasDocument: false })
  const [form, setForm] = useState(null) // 고치는 중이면 { ...값 }
  const [image, setImage] = useState('') // 새로 찍은 결과지 (저장할 때 함께 보냄)
  const [samples, setSamples] = useState([])
  const [busy, setBusy] = useState('') // 'read' | 'save' | 'delete'
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let alive = true
    api(`/api/products/brix?productId=${encodeURIComponent(productId)}`)
      .then((data) => alive && setState({ loading: false, ...data }))
      .catch(() => alive && setState({ loading: false, ready: true, certificate: null, hasDocument: false }))
    return () => {
      alive = false
    }
  }, [productId])

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy('read')
    setError('')
    setNotice('')
    try {
      const dataUrl = await toDataUrl(await shrinkImage(file))
      setImage(dataUrl)
      setForm((f) => f ?? (state.certificate ? { ...state.certificate } : { ...EMPTY }))
      const data = await api('/api/products/brix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'read', image: dataUrl }),
      })
      if (data.notCertificate) throw new Error('당도 결과지가 아닌 것 같아요. 결과지가 잘 보이게 다시 찍거나 아래에 직접 적어 주세요.')
      const filled = Object.fromEntries(Object.entries(data.fields ?? {}).filter(([, v]) => v))
      setForm((f) => ({ ...f, ...filled }))
      setSamples(data.samples ?? [])
      setNotice(Object.keys(filled).length ? '읽은 값을 채웠어요. 결과지와 숫자가 맞는지 꼭 확인해 주세요.' : '글자를 읽지 못했어요. 아래에 직접 적어 주세요.')
    } catch (err) {
      setError(err.message || '결과지를 읽지 못했어요. 아래에 직접 적어 주세요.')
    } finally {
      setBusy('')
    }
  }

  const save = async () => {
    const checked = validateCertificate(form)
    if (checked.error) return setError(checked.error)
    if (!image && !state.hasDocument) return setError('결과지 사진을 먼저 찍어 주세요.')
    setBusy('save')
    setError('')
    try {
      const data = await api('/api/products/brix', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save', productId, ...form, image: image || undefined }),
      })
      setState((s) => ({ ...s, certificate: data.certificate, hasDocument: true }))
      setForm(null)
      setImage('')
      setSamples([])
      setNotice('저장했어요. 상품 페이지에 바로 보여요.')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy('')
    }
  }

  const remove = async () => {
    if (!window.confirm('당도 성적서를 지울까요? 상품 페이지에서도 사라져요.')) return
    setBusy('delete')
    setError('')
    try {
      await api(`/api/products/brix?productId=${encodeURIComponent(productId)}`, { method: 'DELETE' })
      setState((s) => ({ ...s, certificate: null, hasDocument: false }))
      setNotice('지웠어요.')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy('')
    }
  }

  const cert = state.certificate

  return (
    <section className="mk-scan brix-cert" aria-labelledby="brix-cert-title">
      <div className="mk-scan__head">
        <strong id="brix-cert-title">당도 성적서 (선택)</strong>
        <p>농업기술센터에서 받은 당도 결과지를 찍으면 상품 페이지에 당도가 보여요.</p>
      </div>

      {state.loading ? (
        <Spinner label="불러오는 중" />
      ) : !state.ready ? (
        <p className="mk-field__hint">당도 성적서 기능을 준비하고 있어요. 조금 뒤에 다시 와 주세요.</p>
      ) : (
        <>
          {cert && !form && (
            <div className="mk-scan__result" role="status">
              <p>
                <strong>당도 {cert.brix} Brix</strong> · {cert.measuredOn} {cert.agency} 측정 · {BRIX_BASIS}
                {cert.sampleNote ? ` (시료: ${cert.sampleNote})` : ''}
              </p>
              <div className="mk-form__actions">
                <button type="button" className="mk-btn mk-btn--outline" onClick={() => setForm({ ...cert })} disabled={Boolean(busy)}>
                  고치기
                </button>
                <button type="button" className="mk-btn mk-btn--outline" onClick={remove} disabled={Boolean(busy)}>
                  {busy === 'delete' ? <Spinner label="지우는 중" /> : '지우기'}
                </button>
              </div>
            </div>
          )}

          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/*" capture="environment" onChange={pick} hidden />
          <button type="button" className="mk-btn mk-btn--dark" onClick={() => inputRef.current?.click()} disabled={Boolean(busy)}>
            {busy === 'read' ? <Spinner label="결과지 읽는 중" /> : cert ? '새 결과지 찍기' : '결과지 찍기'}
          </button>
          {busy === 'read' && (
            <span className="ui-bulk" role="progressbar" aria-label="결과지 읽는 중">
              <span className="ui-upload__bar is-indeterminate">
                <span />
              </span>
            </span>
          )}
          {!cert && !form && (
            <button type="button" className="mk-link-btn" onClick={() => setForm({ ...EMPTY })} disabled={Boolean(busy)}>
              직접 적기
            </button>
          )}

          {notice && !error && (
            <p className="mk-field__hint" role="status">
              {notice}
            </p>
          )}
          {error && (
            <p className="mk-scan__warn" role="alert">
              {error}
            </p>
          )}

          {form && (
            <div className="brix-cert__form">
              {samples.length > 0 && (
                <div className="mk-field">
                  <span className="mk-field__label" id="brix-sample-label">
                    시료가 여러 개예요. 이 상품에 맞는 것을 골라 주세요
                  </span>
                  <div className="mk-choices" role="group" aria-labelledby="brix-sample-label">
                    {samples.map((s) => (
                      <button
                        key={`${s.name}-${s.brix}`}
                        type="button"
                        className="mk-choice"
                        aria-pressed={form.brix === String(s.brix) && form.sampleNote === s.name}
                        onClick={() => setForm((f) => ({ ...f, brix: String(s.brix), sampleNote: s.name }))}
                      >
                        {s.name || '시료'} {s.brix}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="mk-field">
                <label htmlFor="brix-value">
                  당도 (Brix) <span className="mk-req">*</span>
                </label>
                <input id="brix-value" inputMode="decimal" value={form.brix} onChange={set('brix')} placeholder="예: 13.2" />
              </div>
              <div className="mk-field">
                <label htmlFor="brix-date">
                  잰 날짜 <span className="mk-req">*</span>
                </label>
                <input id="brix-date" type="date" value={form.measuredOn} onChange={set('measuredOn')} />
              </div>
              <div className="mk-field">
                <label htmlFor="brix-agency">
                  잰 곳 <span className="mk-req">*</span>
                </label>
                <input id="brix-agency" value={form.agency} onChange={set('agency')} placeholder="예: ○○군농업기술센터" maxLength={60} />
              </div>
              <div className="mk-field">
                <label htmlFor="brix-sample">시료 (선택)</label>
                <input id="brix-sample" value={form.sampleNote} onChange={set('sampleNote')} placeholder="예: 신고배 5개" maxLength={120} />
                <span className="mk-field__hint">상품 페이지에 &quot;{BRIX_BASIS}&quot;이 함께 보여요.</span>
              </div>
              <div className="mk-form__actions">
                <button
                  type="button"
                  className="mk-btn mk-btn--outline"
                  onClick={() => {
                    setForm(null)
                    setImage('')
                    setSamples([])
                    setError('')
                  }}
                  disabled={Boolean(busy)}
                >
                  취소
                </button>
                <button type="button" className="mk-btn mk-btn--green" onClick={save} disabled={Boolean(busy)}>
                  {busy === 'save' ? <Spinner label="저장 중" /> : '당도 저장'}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  )
}

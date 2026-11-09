'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { SellerBar } from '../orders/SellerOrders.jsx'

// 엑셀로 상품 한꺼번에 올리기. 서버: src/lib/catalog/productImport.js, /api/products/import
//   1) 양식 받기 → 2) 파일 올리기(미리보기, 저장 안 함) → 3) 고른 상품을 하나씩 저장
// 하나씩 보내는 건 사진 내려받기에 시간이 걸려서입니다. 진행 상황을 보여 주고, 하나가 실패해도 나머지는 올라갑니다.

const CONCURRENCY = 2
const won = (n) => `${Number(n).toLocaleString('ko-KR')}원`
const unitText = (o) => `${o.amount}${o.unit}${o.note ? `(${o.note})` : ''}`

export default function SellerImport({ farmerId, maxProducts }) {
  const fileInput = useRef(null)
  const [fileName, setFileName] = useState('')
  const [reading, setReading] = useState(false)
  const [readError, setReadError] = useState('')
  const [items, setItems] = useState(null)
  const [picked, setPicked] = useState(new Set())
  const [publish, setPublish] = useState(false)
  const [results, setResults] = useState({}) // key → { state: 'saving' | 'saved' | 'failed', ... }
  const [running, setRunning] = useState(false)

  if (!farmerId) {
    return (
      <div className="mk mk-studio">
        <SellerBar />
        <div className="mk-wrap">
          <p className="mk-panel">판매자 계정에 연결된 농가 정보를 불러오지 못했어요. 관리자에게 문의해 주세요.</p>
        </div>
      </div>
    )
  }

  const readFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setFileName(file.name)
    setReading(true)
    setReadError('')
    setItems(null)
    setResults({})
    const body = new FormData()
    body.append('file', file)
    body.append('farmerId', String(farmerId))
    try {
      const res = await fetch('/api/products/import', { method: 'POST', body })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? '파일을 읽지 못했어요.')
      setItems(data.items)
      setPicked(new Set(data.items.filter((it) => !it.errors.length).map((it) => it.key)))
    } catch (error) {
      setReadError(error.message)
    } finally {
      setReading(false)
    }
  }

  const saveOne = async (item) => {
    setResults((r) => ({ ...r, [item.key]: { state: 'saving' } }))
    try {
      const res = await fetch('/api/products/import/item', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ body: item.body, photos: item.photos, publish, farmerId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw Object.assign(new Error(data.error ?? '저장하지 못했어요.'), { photoErrors: data.photoErrors })
      setResults((r) => ({ ...r, [item.key]: { state: 'saved', ...data } }))
    } catch (error) {
      setResults((r) => ({ ...r, [item.key]: { state: 'failed', error: error.message, photoErrors: error.photoErrors ?? [] } }))
    }
  }

  const upload = async () => {
    const queue = items.filter((it) => picked.has(it.key) && results[it.key]?.state !== 'saved')
    if (!queue.length) return
    setRunning(true)
    const workers = Array.from({ length: CONCURRENCY }, async () => {
      while (queue.length) await saveOne(queue.shift())
    })
    await Promise.all(workers)
    setRunning(false)
  }

  const toggle = (key) =>
    setPicked((s) => {
      const next = new Set(s)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const valid = items?.filter((it) => !it.errors.length) ?? []
  const pickedCount = picked.size
  const done = Object.values(results).filter((r) => r.state === 'saved' || r.state === 'failed').length
  const total = Object.keys(results).length
  const saved = Object.values(results).filter((r) => r.state === 'saved')
  const failed = Object.values(results).filter((r) => r.state === 'failed').length

  return (
    <div className="mk mk-studio">
      <SellerBar />
      <div className="mk-wrap mk-import">
        <section className="mk-panel">
          <h1>엑셀로 상품 한꺼번에 올리기</h1>
          <p className="mk-form__hint">
            엑셀에 적어 둔 상품을 한 번에 올려요. 올리기 전에 미리보기로 확인하고, 고른 상품만 저장해요. 한 번에 {maxProducts}개까지 올릴 수 있어요.
          </p>

          <ol className="mk-import__steps">
            <li>
              <strong>1. 양식 받기</strong>
              <span>칸 이름이 정해진 엑셀이에요. ‘작성 예시’와 ‘도움말’ 시트를 참고해 ‘상품’ 시트에 적어 주세요.</span>
              <a className="mk-btn mk-btn--outline" href="/api/products/import" download>
                양식 엑셀 받기
              </a>
            </li>
            <li>
              <strong>2. 파일 올리기</strong>
              <span>
                한 줄에 판매 단위 하나예요. 같은 상품을 5kg·10kg로 팔면 상품명을 똑같이 적은 줄을 두 개 쓰세요. 사진은 https://로 시작하는 사진 주소를 넣으면 가져와요.
              </span>
              <button type="button" className="mk-btn mk-btn--dark" onClick={() => fileInput.current?.click()} disabled={reading || running}>
                {reading ? '읽는 중…' : '엑셀·CSV 파일 고르기'}
              </button>
              <input ref={fileInput} type="file" accept=".xlsx,.csv" hidden onChange={readFile} />
              {fileName && !reading && <span className="mk-field__hint">고른 파일: {fileName}</span>}
            </li>
          </ol>
          {readError && (
            <p className="mk-import__error" role="alert">
              {readError}
            </p>
          )}
        </section>

        {items && (
          <section className="mk-panel">
            <h2>3. 확인하고 올리기</h2>
            <p className="mk-form__hint">
              상품 {items.length}개를 찾았어요. 올릴 수 있는 상품 {valid.length}개
              {items.length > valid.length && `, 고쳐야 하는 상품 ${items.length - valid.length}개(엑셀에서 고친 뒤 다시 올려 주세요)`}.
            </p>

            <div className="mk-import__table-wrap">
              <table className="mk-import__table">
                <thead>
                  <tr>
                    <th scope="col">
                      <input
                        type="checkbox"
                        aria-label="올릴 수 있는 상품 모두 고르기"
                        checked={valid.length > 0 && valid.every((it) => picked.has(it.key))}
                        onChange={(e) => setPicked(new Set(e.target.checked ? valid.map((it) => it.key) : []))}
                        disabled={running}
                      />
                    </th>
                    <th scope="col">줄</th>
                    <th scope="col">상품</th>
                    <th scope="col">판매 단위 · 가격</th>
                    <th scope="col">사진</th>
                    <th scope="col">상태</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it) => {
                    const result = results[it.key]
                    const bad = it.errors.length > 0
                    return (
                      <tr key={it.key} className={bad ? 'is-bad' : ''}>
                        <td>
                          <input
                            type="checkbox"
                            aria-label={`${it.body.name || '이름 없음'} 고르기`}
                            checked={picked.has(it.key)}
                            onChange={() => toggle(it.key)}
                            disabled={bad || running || result?.state === 'saved'}
                          />
                        </td>
                        <td className="mk-import__rows">{it.rows.join(', ')}</td>
                        <td>
                          <strong>{it.body.name || '(이름 없음)'}</strong>
                          <span className="mk-import__sub">{it.categoryLabel}</span>
                        </td>
                        <td>
                          {it.body.options.map((o, i) => (
                            <span key={i} className="mk-import__opt">
                              {unitText(o)} · {o.price ? won(o.price) : '-'}
                            </span>
                          ))}
                        </td>
                        <td>{it.photos.length ? `${it.photos.length}장` : '없음'}</td>
                        <td className="mk-import__status">
                          <Status item={it} result={result} publish={publish} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <label className="mk-import__publish">
              <input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} disabled={running} />
              <span>
                <strong>다 채워진 상품은 바로 판매 시작</strong>
                <span className="mk-field__hint">
                  끄면 모두 ‘작성 중’으로 저장돼 손님에게 안 보여요. 내 상품에서 ‘고치기’로 확인하고 AI 소개 문구를 채운 뒤 판매를 시작하는 걸 권해요.
                </span>
              </span>
            </label>

            <div className="mk-import__actions">
              <button type="button" className="mk-btn mk-btn--dark" onClick={upload} disabled={running || pickedCount === 0}>
                {running ? `올리는 중… (${done}/${total})` : `고른 상품 ${pickedCount}개 올리기`}
              </button>
              {total > 0 && !running && (
                <span role="status">
                  {saved.length}개 저장{failed > 0 && `, ${failed}개 실패`}했어요.{' '}
                  <Link href="/seller#mine">내 상품에서 보기 →</Link>
                </span>
              )}
            </div>
            {running && (
              <progress className="mk-import__progress" max={total} value={done}>
                {done}/{total}
              </progress>
            )}
          </section>
        )}
      </div>
    </div>
  )
}

function Status({ item, result, publish }) {
  if (result?.state === 'saving') return <span className="mk-import__tag">올리는 중…</span>
  if (result?.state === 'failed') {
    return (
      <>
        <span className="mk-import__tag is-bad">실패</span>
        <span className="mk-import__msg">{result.error}</span>
        <PhotoErrors list={result.photoErrors} />
      </>
    )
  }
  if (result?.state === 'saved') {
    const live = result.product.status !== 'draft'
    return (
      <>
        <span className={`mk-import__tag ${live ? 'is-ok' : ''}`}>{live ? '판매 시작' : '작성 중으로 저장'}</span>
        {live && <Link href={`/products/${result.product.slug}`}>상품 페이지 →</Link>}
        {publish && result.draftReason && <span className="mk-import__msg">{result.draftReason}</span>}
        <PhotoErrors list={result.photoErrors} />
      </>
    )
  }
  if (item.errors.length) {
    return (
      <>
        <span className="mk-import__tag is-bad">고쳐야 해요</span>
        <ul className="mk-import__msgs">
          {item.errors.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      </>
    )
  }
  return (
    <>
      {item.missing.length ? (
        <>
          <span className="mk-import__tag">작성 중으로 저장</span>
          <span className="mk-import__msg">판매하려면 더 필요해요: {item.missing.join(', ')}</span>
        </>
      ) : (
        <span className="mk-import__tag is-ok">{publish ? '바로 판매 가능' : '준비 완료'}</span>
      )}
      {item.warnings.length > 0 && (
        <ul className="mk-import__msgs is-warn">
          {item.warnings.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      )}
    </>
  )
}

function PhotoErrors({ list }) {
  if (!list?.length) return null
  return (
    <ul className="mk-import__msgs is-warn">
      {list.map((p) => (
        <li key={p.slot}>사진을 못 가져왔어요: {p.message}</li>
      ))}
    </ul>
  )
}

'use client'

import Link from 'next/link'
import { Fragment, useRef, useState } from 'react'
import SellerBar from '../SellerBar.jsx'
import { shrinkDetailImage, shrinkImage } from '../image.js'
import { DETAIL_IMAGE_SLOT, PHOTO_LABELS, PHOTO_SLOTS } from '../productForm.js'
import { Spinner, UploadProgress } from '@/components/Progress.jsx'
import { uploadImage } from '../uploadImage.js'

// 엑셀로 상품 한꺼번에 올리기. 서버: src/lib/catalog/productImport.js, /api/products/import
//   1) 양식 받기(저장소에 보관한 파일) → 2) 파일 올리기(미리보기, 저장 안 함) → 3) 사진 붙이고 고른 상품을 하나씩 저장
// 사진은 미리보기에서 상품마다 붙입니다. 고르는 즉시 줄여서 /api/products/images로 올리고(상품 등록 폼과 같음),
// 저장할 때 그 주소를 images로 함께 보냅니다. 엑셀 사진 칸에 적힌 주소는 저장할 때 서버가 받아 옵니다.
// 하나씩 보내는 건 사진 내려받기에 시간이 걸려서입니다. 진행 상황을 보여 주고, 하나가 실패해도 나머지는 올라갑니다.

const CONCURRENCY = 2
const won = (n) => `${Number(n).toLocaleString('ko-KR')}원`
const unitText = (o) => `${o.amount}${o.unit}${o.note ? `(${o.note})` : ''}`
const SLOTS = [...PHOTO_SLOTS.map((p) => p.slot), DETAIL_IMAGE_SLOT]

export default function SellerImport({ farmerId, maxProducts, templateHref, templateName }) {
  const fileInput = useRef(null)
  const photoInput = useRef(null)
  const photoTarget = useRef(null) // { key, slot } — slot이 null이면 여러 장을 빈 칸에 차례로 넣습니다
  const [fileName, setFileName] = useState('')
  const [reading, setReading] = useState(false)
  const [readError, setReadError] = useState('')
  const [items, setItems] = useState(null)
  const [notice, setNotice] = useState(null)
  const [picked, setPicked] = useState(new Set())
  const [publish, setPublish] = useState(false)
  const [results, setResults] = useState({}) // key → { state: 'saving' | 'saved' | 'failed', ... }
  const [running, setRunning] = useState(false)
  const [attached, setAttached] = useState({}) // key → { slot: 우리 버킷 주소 }
  const [uploading, setUploading] = useState({}) // 'key:slot' → true
  const [photoErrors, setPhotoErrors] = useState({}) // key → 안내 문구
  const [openPhotos, setOpenPhotos] = useState(new Set())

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
    setNotice(null)
    setResults({})
    setAttached({})
    setPhotoErrors({})
    setOpenPhotos(new Set())
    const body = new FormData()
    body.append('file', file)
    body.append('farmerId', String(farmerId))
    try {
      const res = await fetch('/api/products/import', { method: 'POST', body })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error ?? '파일을 읽지 못했어요.')
      setItems(data.items)
      setNotice(data.notice ?? null)
      // 이미 있는 상품(같은 파일을 다시 올린 경우 등)은 두 벌 생기지 않게 기본으로 빼 둡니다. 직접 고르면 올라갑니다.
      setPicked(new Set(data.items.filter((it) => !it.errors.length && !it.existing).map((it) => it.key)))
    } catch (error) {
      setReadError(error.message)
    } finally {
      setReading(false)
    }
  }

  // ── 사진 붙이기 ──

  // 칸마다 지금 들어 있는 사진. 붙인 사진이 엑셀 주소보다 먼저입니다.
  const slotsOf = (item) => {
    const map = {}
    for (const p of item.photos) map[p.slot] = { kind: 'link', url: p.url }
    for (const [slot, url] of Object.entries(attached[item.key] ?? {})) map[slot] = { kind: 'attached', url }
    return map
  }
  const hasGalleryPhoto = (item) => Object.keys(slotsOf(item)).some((slot) => slot !== DETAIL_IMAGE_SLOT)
  const anyUploading = Object.values(uploading).some(Boolean)

  const choosePhotos = (key, slot = null) => {
    photoTarget.current = { key, slot }
    photoInput.current.multiple = slot === null
    photoInput.current.click()
  }

  const uploadPhoto = async (key, slot, file) => {
    const id = `${key}:${slot}`
    setUploading((u) => ({ ...u, [id]: { progress: null } }))
    try {
      const blob = await (slot === DETAIL_IMAGE_SLOT ? shrinkDetailImage(file) : shrinkImage(file))
      const url = await uploadImage({
        blob,
        farmerId,
        onProgress: (progress) => setUploading((u) => ({ ...u, [id]: { progress } })),
      })
      setAttached((a) => ({ ...a, [key]: { ...a[key], [slot]: url } }))
    } catch (error) {
      // 브라우저가 열지 못하는 형식(일부 컴퓨터의 HEIC 등)이면 createImageBitmap에서 실패합니다.
      const message = error?.name === 'InvalidStateError' || /decode|bitmap/i.test(error?.message ?? '')
        ? '이 사진은 열 수 없어요. JPG·PNG 사진으로 골라 주세요.'
        : error.message || '사진을 올리지 못했어요. 다시 골라 주세요.'
      setPhotoErrors((p) => ({ ...p, [key]: `${PHOTO_LABELS[slot]}: ${message}` }))
    } finally {
      setUploading((u) => ({ ...u, [id]: false }))
    }
  }

  const pickPhotos = async (e) => {
    const files = [...(e.target.files ?? [])]
    e.target.value = ''
    const target = photoTarget.current
    if (!files.length || !target) return
    const item = items.find((it) => it.key === target.key)
    setPhotoErrors((p) => ({ ...p, [target.key]: '' }))
    if (target.slot) {
      await uploadPhoto(target.key, target.slot, files[0])
      return
    }
    // 여러 장을 고르면 비어 있는 사진 칸(대표 사진부터)에 차례로 넣습니다. 상세 이미지는 따로 고릅니다.
    const filled = slotsOf(item)
    const empty = PHOTO_SLOTS.map((p) => p.slot).filter((slot) => !filled[slot])
    if (!empty.length) {
      setPhotoErrors((p) => ({ ...p, [target.key]: '사진 칸이 다 찼어요. 바꿀 칸의 ‘바꾸기’를 눌러 주세요.' }))
      return
    }
    await Promise.all(empty.slice(0, files.length).map((slot, i) => uploadPhoto(target.key, slot, files[i])))
    if (files.length > empty.length) {
      setPhotoErrors((p) => ({ ...p, [target.key]: `사진은 ${PHOTO_SLOTS.length}장까지예요. ${files.length - empty.length}장은 넣지 않았어요.` }))
    }
  }

  const removePhoto = (item, slot) => {
    if (attached[item.key]?.[slot]) {
      setAttached((a) => {
        const rest = { ...a[item.key] }
        delete rest[slot]
        return { ...a, [item.key]: rest }
      })
      return
    }
    // 엑셀 사진 칸에 적힌 주소를 뺍니다.
    setItems((list) => list.map((it) => (it.key === item.key ? { ...it, photos: it.photos.filter((p) => p.slot !== slot) } : it)))
  }

  const togglePhotos = (key) =>
    setOpenPhotos((s) => {
      const next = new Set(s)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  // ── 저장 ──

  const saveOne = async (item) => {
    setResults((r) => ({ ...r, [item.key]: { state: 'saving' } }))
    const images = Object.entries(attached[item.key] ?? {}).map(([slot, url]) => ({ slot, url }))
    try {
      const res = await fetch('/api/products/import/item', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ body: item.body, images, photos: item.photos, publish, farmerId }),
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
  const noPhoto = valid.filter((it) => picked.has(it.key) && !hasGalleryPhoto(it)).length

  return (
    <div className="mk mk-studio">
      <SellerBar />
      <div className="mk-wrap mk-import">
        <section className="mk-panel">
          <h1>엑셀로 상품 한꺼번에 올리기</h1>
          <p className="mk-form__hint">
            엑셀에 적어 둔 상품을 한 번에 올려요. 올리기 전에 미리보기로 확인하고 사진을 붙인 뒤, 고른 상품만 저장해요. 한 번에 {maxProducts}개까지
            올릴 수 있어요.
          </p>

          <ol className="mk-import__steps">
            <li>
              <strong>1. 양식 받기</strong>
              <span>‘상품’ 시트에 작성 · ‘작성 예시’ 참고</span>
              <a className="mk-btn mk-btn--outline" href={templateHref} download={templateName}>
                양식 엑셀 받기
              </a>
            </li>
            <li>
              <strong>2. 파일 올리기</strong>
              <span>
                한 줄에 판매 단위 하나예요. 같은 상품을 5kg·10kg로 팔면 상품명을 똑같이 적은 줄을 두 개 쓰세요. 사진은 엑셀에 넣지 말고, 다음
                화면에서 상품마다 붙여 주세요.
              </span>
              <button type="button" className="mk-btn mk-btn--dark" onClick={() => fileInput.current?.click()} disabled={reading || running}>
                {reading ? <Spinner label="파일 읽는 중" /> : '엑셀·CSV 파일 고르기'}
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
            <h2>3. 사진 붙이고 올리기</h2>
            <p className="mk-form__hint">
              상품 {items.length}개를 찾았어요. 올릴 수 있는 상품 {valid.length}개
              {items.length > valid.length && `, 고쳐야 하는 상품 ${items.length - valid.length}개(엑셀에서 고친 뒤 다시 올려 주세요)`}. ‘사진
              붙이기’를 눌러 상품마다 사진을 골라 주세요. 여러 장을 한 번에 고르면 대표 사진부터 차례로 들어가요.
            </p>
            {notice && <p className="mk-import__notice">{notice}</p>}
            <input ref={photoInput} type="file" accept="image/*" hidden onChange={pickPhotos} />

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
                    const slots = slotsOf(it)
                    const count = Object.keys(slots).length
                    const busyPhotos = SLOTS.some((slot) => uploading[`${it.key}:${slot}`])
                    const locked = bad || running || result?.state === 'saved'
                    const open = openPhotos.has(it.key) && !bad
                    const missing = hasGalleryPhoto(it) ? it.missing : [...it.missing, '사진 1장']
                    return (
                      <Fragment key={it.key}>
                        <tr className={`${bad ? 'is-bad' : ''} ${open ? 'is-open' : ''}`}>
                          <td>
                            <input
                              type="checkbox"
                              aria-label={`${it.body.name || '이름 없음'} 고르기`}
                              checked={picked.has(it.key)}
                              onChange={() => toggle(it.key)}
                              disabled={locked}
                            />
                          </td>
                          <td className="mk-import__rows">{it.rows.join(', ')}</td>
                          <td>
                            <strong>{it.body.name || '(이름 없음)'}</strong>
                            <span className="mk-import__sub">{it.categoryLabel}</span>
                            {it.existing && !result && (
                              <span className="mk-import__sub mk-import__existing">이미 있는 상품 · 다시 올리면 한 벌 더 생겨요</span>
                            )}
                          </td>
                          <td>
                            {it.body.options.map((o, i) => (
                              <span key={i} className="mk-import__opt">
                                {unitText(o)} · {o.price ? won(o.price) : '-'}
                              </span>
                            ))}
                          </td>
                          <td className="mk-import__photo-cell">
                            <span>{busyPhotos ? <Spinner label="사진 올리는 중" /> : count ? `${count}장` : '없음'}</span>
                            {!bad && (
                              <button
                                type="button"
                                className="mk-btn mk-btn--outline mk-btn--sm"
                                aria-expanded={open}
                                onClick={() => togglePhotos(it.key)}
                                disabled={result?.state === 'saved'}
                              >
                                {open ? '접기' : count ? '사진 고치기' : '사진 붙이기'}
                              </button>
                            )}
                          </td>
                          <td className="mk-import__status">
                            <Status item={it} missing={missing} result={result} publish={publish} />
                          </td>
                        </tr>
                        {open && (
                          <tr className="mk-import__photo-row">
                            <td colSpan={6}>
                              <PhotoSlots
                                slots={slots}
                                uploading={(slot) => uploading[`${it.key}:${slot}`] || false}
                                disabled={locked}
                                onPickMany={() => choosePhotos(it.key)}
                                onPick={(slot) => choosePhotos(it.key, slot)}
                                onRemove={(slot) => removePhoto(it, slot)}
                              />
                              {photoErrors[it.key] && (
                                <p className="mk-import__msgs is-warn" role="alert">
                                  {photoErrors[it.key]}
                                </p>
                              )}
                            </td>
                          </tr>
                        )}
                      </Fragment>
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
                  끄면 모두 ‘작성 중’(손님에게 안 보임)
                </span>
              </span>
            </label>

            <div className="mk-import__actions">
              <button type="button" className="mk-btn mk-btn--dark" onClick={upload} disabled={running || anyUploading || pickedCount === 0}>
                {running ? (
                  <>
                    <Spinner label="상품 저장 중" /> {done}/{total}
                  </>
                ) : anyUploading ? (
                  <Spinner label="사진 올리는 중" />
                ) : (
                  `고른 상품 ${pickedCount}개 올리기`
                )}
              </button>
              {!running && total === 0 && noPhoto > 0 && (
                <span className="mk-field__hint">사진이 없는 상품 {noPhoto}개는 ‘작성 중’으로 저장돼요. 나중에 상품 관리에서 붙여도 돼요.</span>
              )}
              {total > 0 && !running && (
                <span role="status">
                  {saved.length}개 저장{failed > 0 && `, ${failed}개 실패`}했어요.{' '}
                  <Link href="/seller">상품 관리에서 보기 →</Link>
                </span>
              )}
            </div>
            {running && (
              <div className="ui-bulk" role="progressbar" aria-label="상품 저장" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
                <span className="ui-upload__bar">
                  <span style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }} />
                </span>
                <span className="ui-upload__pct">
                  {done}/{total} ({total ? Math.round((done / total) * 100) : 0}%)
                </span>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  )
}

// 상품 하나의 사진 칸들. 붙인 사진은 작게 보여 주고, 엑셀 주소는 저장할 때 받아 오므로 글자로만 알립니다.
function PhotoSlots({ slots, uploading, disabled, onPickMany, onPick, onRemove }) {
  return (
    <div className="mk-import__photos">
      <button type="button" className="mk-btn mk-btn--dark mk-btn--sm" onClick={onPickMany} disabled={disabled}>
        사진 여러 장 고르기
      </button>
      <ul className="mk-import__slots">
        {SLOTS.map((slot) => {
          const photo = slots[slot]
          const busy = uploading(slot)
          return (
            <li key={slot} className={`mk-import__slot ${photo ? 'is-filled' : ''}`}>
              <span className="mk-import__slot-label">
                {PHOTO_LABELS[slot]}
                {slot === PHOTO_SLOTS[0].slot && ' *'}
                {slot === DETAIL_IMAGE_SLOT && ' (선택)'}
              </span>
              <span className="mk-import__thumb">
                {busy ? (
                  <UploadProgress progress={busy.progress ?? null} />
                ) : photo?.kind === 'attached' ? (
                  <img src={photo.url} alt={PHOTO_LABELS[slot]} />
                ) : photo?.kind === 'link' ? (
                  '엑셀에 적은 주소 (저장할 때 가져와요)'
                ) : (
                  '비어 있음'
                )}
              </span>
              <span className="mk-import__slot-actions">
                <button type="button" className="mk-btn mk-btn--outline mk-btn--sm" onClick={() => onPick(slot)} disabled={disabled || busy}>
                  {photo ? '바꾸기' : '고르기'}
                </button>
                {photo && (
                  <button type="button" className="mk-import__remove" onClick={() => onRemove(slot)} disabled={disabled || busy}>
                    빼기
                  </button>
                )}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Status({ item, missing, result, publish }) {
  if (result?.state === 'saving')
    return (
      <span className="mk-import__tag">
        <Spinner size={14} label="저장 중" />
      </span>
    )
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
      {missing.length ? (
        <>
          <span className="mk-import__tag">작성 중으로 저장</span>
          <span className="mk-import__msg">판매하려면 더 필요해요: {missing.join(', ')}</span>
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

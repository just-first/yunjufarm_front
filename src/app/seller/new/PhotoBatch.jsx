'use client'

import { useRef } from 'react'
import VoiceButton from '../VoiceButton.jsx'
import { BLOCK_TEXT_MAX, BLOCK_TITLE_MAX } from '../productForm.js'
import { BATCH_PHOTO_MAX } from './photoPlan.js'

export default function PhotoBatch({ batch, slots, context, demo, mayReplace, onPreview, onEditBlocks }) {
  const input = useRef(null)
  const { items, plan, busy, error, notice, applied, notes } = batch
  const photos = new Map(items.map((p) => [p.id, p]))
  const allContext = [context, notes && `생산자가 추가로 알려 준 점: ${notes}`].filter(Boolean).join('\n')
  const pick = (e) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    batch.addFiles(files)
  }
  const slotSelect = (id, value = '') => (
    <select aria-label={`${(photos.get(id)?.file.name ?? '사진')} 넣을 자리`} value={value} disabled={Boolean(busy)} onChange={(e) => batch.choose(id, e.target.value)}>
      <option value="" disabled>이 사진 쓰기…</option>
      {slots.map((s) => <option key={s.slot} value={s.slot}>{s.label}</option>)}
    </select>
  )

  return (
    <section className="sw-photo-batch" aria-labelledby="sw-batch-title" aria-busy={Boolean(busy)}>
      <div className="sw-photo-batch__head">
        <span className="sw-photo-batch__eyebrow">사진은 한 번에, 배치는 AI가</span>
        <h3 id="sw-batch-title">사진 여러 장으로 상품 페이지 만들기</h3>
        <p>상품·포장·농장 사진을 함께 골라 주세요. AI가 중복되거나 흐린 사진을 빼고, 대표 사진과 사진별 설명을 골라 드려요.</p>
      </div>
      <input ref={input} type="file" accept="image/*" multiple onChange={pick} hidden />
      <div className="sw-photo-batch__actions">
        <button type="button" className="mk-btn mk-btn--outline" disabled={Boolean(busy) || items.length >= BATCH_PHOTO_MAX} onClick={() => input.current?.click()}>
          {items.length ? '사진 더 고르기' : '사진 여러 장 고르기'}
        </button>
        <span>{items.length} / {BATCH_PHOTO_MAX}장 · 한 장에 20MB까지</span>
      </div>

      {items.length > 0 && (
        <>
          {!plan && (
            <ul className="sw-photo-batch__pool" aria-label="고른 사진">
              {items.map((p, i) => (
                <li key={p.id}>
                  <img src={p.preview} alt={`후보 사진 ${i + 1}`} />
                  <span title={p.file.name}>{p.file.name}</span>
                  {slotSelect(p.id)}
                  <button type="button" className="mk-link-btn" disabled={Boolean(busy)} onClick={() => batch.remove(p.id)} aria-label={`${p.file.name} 후보에서 빼기`}>빼기</button>
                </li>
              ))}
            </ul>
          )}
          <div className="sw-photo-batch__notes">
            <label htmlFor="sw-photo-notes">사진에 덧붙일 이야기 (선택)</label>
            <p>위에서 말로 채운 내용도 함께 써요. 사진만 보고 맛·당도·인증을 지어내지는 않아요.</p>
            <VoiceButton onText={(text) => batch.setNotes((prev) => [prev, text].filter(Boolean).join(' ').slice(0, 450))} disabled={Boolean(busy)} />
            <textarea id="sw-photo-notes" rows={3} maxLength={450} value={notes} disabled={Boolean(busy)} onChange={(e) => batch.setNotes(e.target.value)} placeholder="예) 첫 사진은 판매할 배이고, 마지막 사진은 배를 키운 우리 과수원이에요." />
          </div>
          <button type="button" className="mk-btn mk-btn--dark" disabled={Boolean(busy)} onClick={() => batch.arrange(allContext)}>
            {busy || (plan ? 'AI가 다시 골라 배치하기' : 'AI가 골라 배치하기')}
          </button>
          <p className="sw-photo-batch__hint">AI는 작은 사진으로 한 번에 비교해요. AI 없이 사진마다 자리를 직접 골라도 되고, 사진을 바꾸거나 되살릴 때는 AI를 다시 부르지 않아요.</p>
        </>
      )}

      {plan && (
        <>
          <div className="sw-photo-batch__result">
            <h4>이 사진을 쓸게요 · {plan.selected.length}장</h4>
            <p>자리를 바꾸면 그 자리에 있던 사진은 ‘뺀 사진’으로 옮겨요. 설명도 바로 고칠 수 있어요.</p>
            {plan.selected.map((entry) => {
              const photo = photos.get(entry.id)
              if (!photo) return null
              return (
                <article className="sw-photo-batch__chosen" key={entry.id}>
                  <img src={photo.preview} alt={`${slots.find((s) => s.slot === entry.slot)?.label ?? '선택 사진'} 후보`} />
                  <div>
                    {slotSelect(entry.id, entry.slot)}
                    <p className="sw-photo-batch__reason">{entry.reason}</p>
                    <label>
                      사진 설명 제목
                      <input value={entry.title} maxLength={BLOCK_TITLE_MAX} disabled={Boolean(busy)} onChange={(e) => batch.edit(entry.id, { title: e.target.value })} placeholder="제목 없이 사진만 넣어도 돼요" />
                    </label>
                    <label>
                      사진에 붙일 설명
                      <textarea rows={2} value={entry.text} maxLength={BLOCK_TEXT_MAX} disabled={Boolean(busy)} onChange={(e) => batch.edit(entry.id, { text: e.target.value })} placeholder="손님에게 알려 줄 점을 적어 주세요" />
                    </label>
                    <button type="button" className="mk-link-btn" disabled={Boolean(busy)} onClick={() => batch.exclude(entry.id)}>이 사진은 빼기</button>
                  </div>
                </article>
              )
            })}
          </div>
          {plan.excluded.length > 0 && (
            <details className="sw-photo-batch__excluded" open>
              <summary>뺀 사진 {plan.excluded.length}장 · 다시 고를 수 있어요</summary>
              <ul className="sw-photo-batch__pool">
                {plan.excluded.map((entry) => {
                  const photo = photos.get(entry.id)
                  return photo && (
                    <li key={entry.id}>
                      <img src={photo.preview} alt={`제외 후보: ${photo.file.name}`} />
                      <p>{entry.reason}</p>
                      {slotSelect(entry.id)}
                      <button type="button" className="mk-link-btn" disabled={Boolean(busy)} onClick={() => batch.remove(entry.id)} aria-label={`${photo.file.name} 후보에서 빼기`}>후보에서 빼기</button>
                    </li>
                  )
                })}
              </ul>
            </details>
          )}
          <div className="sw-photo-batch__actions">
            <button type="button" className="mk-btn mk-btn--green" disabled={Boolean(busy) || !plan.selected.length || applied} onClick={() => batch.apply(mayReplace)}>
              {applied ? '미리보기에 넣었어요 ✓' : '이대로 미리보기에 넣기'}
            </button>
            {applied && <button type="button" className="mk-btn mk-btn--outline" onClick={onPreview}>손님 화면 보기</button>}
            {applied && <button type="button" className="mk-link-btn" onClick={onEditBlocks}>사진·글 더 고치기</button>}
          </div>
        </>
      )}
      {demo && <p className="sw-photo-batch__hint">데모는 AI를 부르지 않고 고른 순서대로 배치해요. 실제 사진 선별은 판매자 로그인 후 가능해요.</p>}
      {notice && <p className="sw-photo-batch__notice" role="status">{notice}</p>}
      {error && <p className="mk-field__error" role="alert">{error}</p>}
      <p className="sw-photo-batch__hint">사진은 삭제하지 않아요. 원본 대신 웹용으로 줄인 사진만 올리고, 상품은 마지막에 저장해야 등록돼요. 기존처럼 아래 칸에 한 장씩 넣어도 돼요.</p>
    </section>
  )
}

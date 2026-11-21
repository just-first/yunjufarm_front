'use client'

import { useRef } from 'react'
import VoiceButton from '../VoiceButton.jsx'
import { BLOCK_TEXT_MAX, BLOCK_TITLE_MAX, BLOCK_TOPICS } from '../productForm.js'
import { MAX_CARDS } from './cards.js'

// 상품 등록 1단계의 '사진+글 카드'. 카드 하나에 사진 1장과 제목·글을 함께 넣습니다. AI를 쓰지 않습니다.
// 카드가 상세페이지의 어디에 보이는지는 cards.js(cardsToPage)가 정합니다.
// 사진 올리기·카드 고치기는 SellerWizard가 합니다(onPick·onAddFiles·onChange…).

export function PhotoSlot({ slot, label, url, onPick, onRemove, detail, uploading }) {
  return (
    <div className={`mk-photo${detail ? ' mk-photo--detail' : ''}`}>
      {url ? (
        <>
          <img src={url} alt={label} />
          <button type="button" className="mk-photo__remove" onClick={() => onRemove(slot)} aria-label={`${label} 빼기`}>
            ×
          </button>
        </>
      ) : (
        <button type="button" className="mk-photo-add" onClick={() => onPick(slot)} disabled={uploading}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
            <circle cx="12" cy="13" r="3.5" />
          </svg>
          {uploading ? '올리는 중…' : '사진 넣기'}
        </button>
      )}
      {!detail && label && <span className="mk-photo__label">{label}</span>}
    </div>
  )
}

/**
 * @param {object} props
 * @param {Array} props.cards 카드 목록 (cards.js의 newCard 모양)
 * @param {Set<string>} props.hidden 손님에게 안 보이는 카드 id
 * @param {Record<string, boolean>} props.uploading 올리는 중인 자리('card:<id>')
 * @param {{slot: string, message: string} | null} props.photoError
 */
export default function PhotoCards({ cards, hidden, uploading, photoError, onPick, onAddFiles, onChange, onAdd, onMove, onRemove, onRemoveImage, onHero }) {
  const many = useRef(null)
  const room = MAX_CARDS - cards.length
  const appendText = (id) => (said) => onChange(id, (c) => ({ text: [c.text.trim(), said].filter(Boolean).join(' ').slice(0, BLOCK_TEXT_MAX) }))

  return (
    <div className="mk-field sw-cards" id="sw-cards">
      <span className="mk-field__label">
        사진과 글 <span className="mk-req">*</span>
      </span>
      <span className="mk-field__hint">
        카드 하나에 사진 한 장과 짧은 글을 넣어요. ★대표 사진이 손님에게 가장 먼저 보이고, 글을 적은 카드는 상품 설명 아래에 사진과 글로 번갈아 보여요.
      </span>

      {cards.map((c, i) => (
        <div className={`sw-block sw-pcard${c.hero ? ' is-hero' : ''}`} key={c.id}>
          <PhotoSlot
            slot={`card:${c.id}`}
            label={`${i + 1}번 사진`}
            url={c.image}
            uploading={uploading[`card:${c.id}`]}
            onPick={onPick}
            onRemove={() => onRemoveImage(c)}
          />
          <div className="sw-block__text">
            <button
              type="button"
              className="sw-pcard__hero"
              aria-pressed={c.hero}
              disabled={!c.image}
              onClick={() => onHero(c.id)}
              title={c.image ? undefined : '사진을 넣으면 대표로 고를 수 있어요'}
            >
              {c.hero ? '★ 대표 사진' : '☆ 대표로 하기'}
            </button>
            <input
              aria-label={`${i + 1}번 제목`}
              maxLength={BLOCK_TITLE_MAX}
              value={c.title}
              onChange={(e) => onChange(c.id, { title: e.target.value })}
              placeholder="제목 (선택) 예) 이렇게 키웠어요"
            />
            <textarea
              aria-label={`${i + 1}번 글`}
              rows={3}
              maxLength={BLOCK_TEXT_MAX}
              value={c.text}
              onChange={(e) => onChange(c.id, { text: e.target.value })}
              placeholder="글 (선택) 예) 해마다 볏짚을 논에 돌려 흙을 살려요."
            />
            <div className="sw-block__actions">
              <VoiceButton onText={appendText(c.id)} />
              <button type="button" className="mk-link-btn" disabled={i === 0} onClick={() => onMove(c.id, -1)}>
                위로
              </button>
              <button type="button" className="mk-link-btn" disabled={i === cards.length - 1} onClick={() => onMove(c.id, 1)}>
                아래로
              </button>
              <button type="button" className="mk-link-btn sw-recipe__remove" onClick={() => onRemove(c)}>
                카드 빼기
              </button>
            </div>
            {hidden.has(c.id) && <span className="mk-field__hint sw-pcard__hidden">사진 자리가 다 차서 이 카드는 손님에게 보이지 않아요. 다른 카드를 빼거나 글을 적어 주세요.</span>}
            {photoError?.slot === `card:${c.id}` && <span className="mk-field__error">{photoError.message}</span>}
          </div>
        </div>
      ))}

      {room > 0 ? (
        <div className="sw-cards__add">
          <input
            ref={many}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              const files = Array.from(e.target.files ?? [])
              e.target.value = ''
              if (files.length) onAddFiles(files)
            }}
          />
          <button type="button" className="mk-btn mk-btn--outline mk-btn--sm" onClick={() => many.current?.click()}>
            사진 여러 장 넣기
          </button>
          <div className="mk-choices">
            {BLOCK_TOPICS.filter((t) => !cards.some((c) => c.title === t)).map((t) => (
              <button key={t} type="button" className="mk-chip-btn" onClick={() => onAdd({ title: t })}>
                + {t}
              </button>
            ))}
            <button type="button" className="mk-chip-btn" onClick={() => onAdd()}>
              + 빈 카드
            </button>
          </div>
          <span className="mk-field__hint">
            사진 여러 장을 고르면 한 장마다 카드가 생겨요. 글을 비워 둔 사진은 맨 위 사진 넘김에만 나와요. (카드는 {MAX_CARDS}개까지)
          </span>
        </div>
      ) : (
        <span className="mk-field__hint">카드는 {MAX_CARDS}개까지예요. 더 넣으려면 하나를 빼 주세요.</span>
      )}
    </div>
  )
}

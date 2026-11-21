'use client'

import { useRef, useState } from 'react'
import VoiceButton from '../VoiceButton.jsx'
import { DRAFT_PHOTO_MAX } from './useDraftPhotos.js'
import { VOICE_EXAMPLE, VOICE_TEXT_MAX } from './readVoice.js'

// 'AI로 한 번에' 재료 칸: ① 사진 여러 장 ② 말(또는 글) 한마디 → 버튼 하나로 초안을 만듭니다.
// 초안 만들기(말 읽기·사진 고르기·소개 문구)는 SellerWizard의 runDraft가 하고, 여기서는 재료와 진행 상황만 보여 줍니다.
// 결과는 '직접 하나씩'과 같은 사진+글 카드로 들어가 그 자리에서 고칩니다.

const STAGES = [
  { key: 'read', label: '말씀 읽고 이름·가격 칸 채우기' },
  { key: 'photos', label: '사진 고르고 카드 만들기' },
  { key: 'copy', label: '소개 문구·레시피 쓰기' },
]
const MARK = { wait: '·', run: '…', ok: '✓', skip: '–', fail: '!' }

/**
 * @param {object} props
 * @param {ReturnType<import('./useDraftPhotos.js').default>} props.draft 사진 후보
 * @param {{running: boolean, stages: Record<string, {state: string, msg?: string}>, excluded: string[]} | null} props.run 마지막 초안 결과
 * @param {boolean} props.open 재료 칸을 펼쳐 둘지 (초안을 만든 뒤에는 접어 둡니다)
 * @param {() => string} props.getText / onText: 적어 둔 글을 부모가 보관해 단계를 오가도 남깁니다
 */
export default function AiDraft({ draft, demo, run, open, onOpen, onRun, getText, onText, onUseExcluded, canAddCard }) {
  // 한글 조합 중 입력값은 브라우저가 관리하고, 버튼을 누를 때만 읽습니다. (입력이 밀리지 않게)
  const input = useRef(null)
  const picker = useRef(null)
  const [initial] = useState(() => getText?.() ?? '')
  const [hasText, setHasText] = useState(() => Boolean(initial.trim()))
  const [interim, setInterim] = useState('')
  const [listening, setListening] = useState(false)
  const running = Boolean(run?.running)

  const append = (said) => {
    if (!input.current) return
    input.current.value = [input.current.value.trim(), said].filter(Boolean).join(' ').slice(0, VOICE_TEXT_MAX)
    setHasText(Boolean(input.current.value.trim()))
    onText?.(input.current.value)
  }
  const start = () => {
    if (running || listening) return
    onRun(input.current?.value.trim() ?? '')
  }
  const ready = hasText || draft.items.length > 0
  const excluded = (run?.excluded ?? []).map((id) => draft.items.find((p) => p.id === id)).filter(Boolean)

  const progress = run && (
    <ul className="sw-draft__stages" aria-live="polite">
      {STAGES.filter((s) => run.stages[s.key]).map((s) => {
        const { state, msg } = run.stages[s.key]
        return (
          <li key={s.key} className={`is-${state}`}>
            <span aria-hidden="true">{MARK[state]}</span>
            <span>
              {s.label}
              {state === 'run' && ' 중…'}
              {msg && <small>{msg}</small>}
            </span>
          </li>
        )
      })}
    </ul>
  )

  if (!open) {
    return (
      <div className="mk-scan sw-draft sw-draft--done">
        <div className="mk-scan__head">
          <strong>{run ? 'AI 초안을 만들었어요' : 'AI로 한 번에 다시 만들 수 있어요'}</strong>
          <p>
            {run
              ? '아래 카드와 다음 단계에서 고쳐 주세요. 무게·가격·보관 방법은 꼭 확인해 주세요.'
              : '사진과 이야기를 새로 넣으면 지금 카드와 소개 문구를 새 초안으로 바꿔요.'}
          </p>
        </div>
        {progress}
        {excluded.length > 0 && (
          <div className="sw-draft__excluded">
            <span className="mk-field__label">AI가 뺀 사진 · 누르면 카드로 넣어요</span>
            <div className="sw-draft__thumbs">
              {excluded.map((p) => (
                <button key={p.id} type="button" className="sw-draft__thumb" disabled={!canAddCard || running} onClick={() => onUseExcluded(p.id)}>
                  <img src={p.preview} alt="" />
                  <span>+ 카드로</span>
                </button>
              ))}
            </div>
            {!canAddCard && <span className="mk-field__hint">카드가 꽉 찼어요. 하나를 빼면 넣을 수 있어요.</span>}
          </div>
        )}
        <button type="button" className="mk-link-btn" onClick={onOpen} disabled={running}>
          재료 바꿔 다시 만들기
        </button>
      </div>
    )
  }

  return (
    <div className="mk-scan sw-draft">
      <div className="mk-scan__head">
        <strong>AI로 한 번에 만들기</strong>
        <p>사진을 여러 장 넣고 상품 이야기를 편하게 말해 주세요. AI가 사진을 골라 카드로 만들고, 이름·가격·소개 문구까지 채워요.</p>
      </div>

      <div className="sw-draft__part">
        <span className="mk-field__label">
          ① 사진 ({draft.items.length}/{DRAFT_PHOTO_MAX})
        </span>
        <input
          ref={picker}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            const files = Array.from(e.target.files ?? [])
            e.target.value = ''
            if (files.length) draft.addFiles(files)
          }}
        />
        <div className="sw-draft__thumbs">
          {draft.items.map((p, i) => (
            <span key={p.id} className="sw-draft__thumb">
              <img src={p.preview} alt={`후보 사진 ${i + 1}`} />
              <button type="button" className="mk-photo__remove" onClick={() => draft.remove(p.id)} disabled={running} aria-label={`후보 사진 ${i + 1} 빼기`}>
                ×
              </button>
            </span>
          ))}
          {draft.items.length < DRAFT_PHOTO_MAX && (
            <button type="button" className="sw-draft__thumb sw-draft__thumb--add" onClick={() => picker.current?.click()} disabled={draft.adding || running}>
              {draft.adding ? '읽는 중…' : '+ 사진'}
            </button>
          )}
        </div>
        <span className="mk-field__hint">휴대폰에 있는 사진을 한꺼번에 골라도 돼요. 흔들린 사진·같은 사진은 AI가 빼요.</span>
        {draft.notice && <span className="mk-field__error">{draft.notice}</span>}
      </div>

      <div className="sw-draft__part">
        <span className="mk-field__label" id="sw-draft-say">
          ② 상품 이야기
        </span>
        <VoiceButton onText={append} onInterim={setInterim} onListeningChange={setListening} label="말하기 시작" disabled={running} />
        <textarea
          ref={input}
          aria-labelledby="sw-draft-say"
          rows={3}
          maxLength={VOICE_TEXT_MAX}
          readOnly={listening || running}
          defaultValue={initial}
          onInput={(e) => {
            setHasText(Boolean(e.currentTarget.value.trim()))
            onText?.(e.currentTarget.value)
          }}
          placeholder={`예) ${VOICE_EXAMPLE}`}
        />
        {interim && <p className="mk-scan__note" role="status">인식 중: {interim}</p>}
        <span className="mk-field__hint">이름, 무게와 가격, 품종, 어떻게 키웠는지 편하게 말해 주세요. 사투리도 괜찮아요.</span>
      </div>

      <button type="button" className="sw-ai" onClick={start} disabled={running || listening || draft.adding || !ready}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
          <path d="M10 3l1.8 5.2L17 10l-5.2 1.8L10 17l-1.8-5.2L3 10l5.2-1.8zM18 3v4M16 5h4" />
        </svg>
        {running ? 'AI가 초안을 만들고 있어요…' : 'AI로 초안 만들기'}
      </button>
      {!ready && <span className="mk-field__hint">사진이나 이야기 중 하나는 넣어 주세요.</span>}
      {running && !demo && <p className="mk-ai__status">20초쯤 걸려요. 그동안 아래 칸을 채워도 괜찮아요.</p>}
      {demo && <p className="mk-scan__note">데모에서는 AI를 부르지 않고 예시 값으로 채워요.</p>}
      {progress}
    </div>
  )
}

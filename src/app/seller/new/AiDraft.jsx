'use client'

import { useRef, useState } from 'react'
import VoiceButton from '../VoiceButton.jsx'
import { DRAFT_PHOTO_MAX } from './useDraftPhotos.js'
import { VOICE_EXAMPLE, VOICE_TEXT_MAX } from './readVoice.js'
import { UploadProgress } from '@/components/Progress.jsx'

// 'AI로 한 번에' 재료 칸: ① 사진 여러 장 ② 말(또는 글) 한마디 → 버튼 하나로 초안을 만듭니다.
// 초안 만들기(말 읽기·사진 고르기·소개 문구)는 SellerWizard의 runDraft가 하고, 여기서는 재료와 진행 상황만 보여 줍니다.
// 결과는 '직접 하나씩'과 같은 사진+글 카드로 들어가 그 자리에서 고칩니다.

const STAGES = [
  { key: 'read', label: '이름·가격 채우기' },
  { key: 'photos', label: '사진 골라 카드 만들기' },
  { key: 'copy', label: '소개 문구·레시피 쓰기' },
]

// 단계 표시: 기다림(빈 원) · 진행(돌아가는 원) · 완료(초록 체크) · 건너뜀(–) · 실패(!)
function StageMark({ state }) {
  if (state === 'run') return <span className="sw-stage__mark sw-stage__mark--run" aria-hidden="true" />
  if (state === 'ok')
    return (
      <span className="sw-stage__mark sw-stage__mark--ok" aria-hidden="true">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3.5 8.5l3 3 6-7" />
        </svg>
      </span>
    )
  return (
    <span className={`sw-stage__mark sw-stage__mark--${state}`} aria-hidden="true">
      {state === 'fail' ? '!' : state === 'skip' ? '–' : ''}
    </span>
  )
}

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

  const shown = run ? STAGES.filter((s) => run.stages[s.key]) : []
  const finished = shown.filter((s) => ['ok', 'skip', 'fail'].includes(run.stages[s.key].state)).length
  const progress = run && (
    <div className={`sw-gen ${running ? 'is-running' : 'is-finished'}`} aria-live="polite">
      {running && (
        <div className="sw-gen__head">
          <strong className="sw-gen__title">AI가 상품 페이지를 만드는 중</strong>
          <span className="sw-gen__count">
            {finished}/{shown.length}
          </span>
        </div>
      )}
      {running && (
        <div className="sw-gen__bar" role="progressbar" aria-valuemin={0} aria-valuemax={shown.length} aria-valuenow={finished}>
          <span style={{ width: `${Math.max(8, (finished / Math.max(1, shown.length)) * 100)}%` }} />
        </div>
      )}
      <ul className="sw-draft__stages">
        {shown.map((s) => {
          const { state, msg } = run.stages[s.key]
          return (
            <li key={s.key} className={`is-${state}`}>
              <StageMark state={state} />
              <span>
                {s.label}
                {msg && <small>{msg}</small>}
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )

  if (!open) {
    return (
      <div className="mk-scan sw-draft sw-draft--done">
        <div className="mk-scan__head">
          <strong>{run ? 'AI 초안 완성' : 'AI로 한 번에'}</strong>
          {run && <p>무게·가격·보관 방법은 꼭 확인</p>}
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
        <p>사진 + 말 한마디 → 상품 페이지 초안</p>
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
            <button type="button" className="sw-draft__thumb sw-draft__thumb--add" onClick={() => picker.current?.click()} disabled={Boolean(draft.adding) || running}>
              {draft.adding ? (
                <UploadProgress progress={draft.adding.total ? draft.adding.done / draft.adding.total : null} label="사진 읽는 중" />
              ) : (
                '+ 사진'
              )}
            </button>
          )}
        </div>
        <span className="mk-field__hint">여러 장 한꺼번에 · 흔들린 사진은 AI가 뺌</span>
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
        <span className="mk-field__hint">이름 · 무게와 가격 · 품종 · 재배 방법</span>
      </div>

      <button type="button" className="sw-ai" onClick={start} disabled={running || listening || draft.adding || !ready}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
          <path d="M10 3l1.8 5.2L17 10l-5.2 1.8L10 17l-1.8-5.2L3 10l5.2-1.8zM18 3v4M16 5h4" />
        </svg>
        {running ? '만드는 중…' : 'AI로 초안 만들기'}
      </button>
      {running && !demo && <p className="mk-ai__status">약 20초</p>}
      {demo && <p className="mk-scan__note">데모: 예시 값으로 채움</p>}
      {progress}
    </div>
  )
}

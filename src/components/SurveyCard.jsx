'use client'

import { useEffect, useState } from 'react'

// 진행 중인 설문 카드. 마이페이지와 주문 완료 화면에 보입니다. (/api/surveys)
// 로그인한 회원이 아직 답하지 않은 설문만 보이고, 없거나 로그인 전이면 아무것도 그리지 않습니다.
// 관리자 화면: 콘텐츠 관리 → 설문 (응답 수를 선택지별로 셉니다)

export default function SurveyCard() {
  const [surveys, setSurveys] = useState([])

  useEffect(() => {
    let active = true
    fetch('/api/surveys')
      .then((res) => (res.ok ? res.json() : { surveys: [] }))
      .then((data) => active && setSurveys(data.surveys ?? []))
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  if (!surveys.length) return null

  return (
    <section className="mk-panel mk-survey" aria-label="설문">
      <h2 className="mk-panel__title">잠깐, 설문에 답해 주세요</h2>
      <p className="mk-form__hint">더 좋은 장터를 만드는 데 써요. 한 번만 답할 수 있어요.</p>
      {surveys.map((s) => (
        <SurveyForm key={s.id} survey={s} />
      ))}
    </section>
  )
}

function SurveyForm({ survey }) {
  const [picked, setPicked] = useState([])
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  const multiple = survey.type === 'multiple'
  const labelId = `survey-${survey.id}`

  const toggle = (id) => {
    setError('')
    if (!multiple) setPicked([id])
    else setPicked((list) => (list.includes(id) ? list.filter((v) => v !== id) : [...list, id]))
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!picked.length) return setError('답을 골라 주세요.')
    setSending(true)
    setError('')
    try {
      const res = await fetch('/api/surveys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ surveyId: survey.id, optionIds: picked }),
      })
      const data = await res.json().catch(() => ({}))
      // 이미 답한 설문(다른 탭에서 답함 등)도 끝난 것으로 봅니다.
      if (res.ok || res.status === 409) setDone(true)
      else setError(data.error ?? '보내지 못했어요. 잠시 뒤 다시 눌러 주세요.')
    } catch {
      setError('보내지 못했어요. 인터넷 연결을 확인해 주세요.')
    } finally {
      setSending(false)
    }
  }

  if (done) {
    return (
      <p className="mk-survey__done" role="status">
        <strong>{survey.question}</strong> 응답해 주셔서 고마워요!
      </p>
    )
  }

  return (
    <form className="mk-survey__form" onSubmit={submit}>
      <p id={labelId} className="mk-survey__question">
        <strong>{survey.question}</strong>
        <span>{multiple ? ' (여러 개 고를 수 있어요)' : ' (하나만 골라 주세요)'}</span>
      </p>
      <div className="mk-choices" role="group" aria-labelledby={labelId}>
        {survey.options.map((o) => (
          <button
            key={o.id}
            type="button"
            className="mk-choice"
            aria-pressed={picked.includes(o.id)}
            onClick={() => toggle(o.id)}
          >
            {o.label}
          </button>
        ))}
      </div>
      {error && (
        <p className="mk-field__error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="mk-btn mk-btn--green mk-btn--sm" disabled={sending}>
        {sending ? '보내는 중…' : '답 보내기'}
      </button>
    </form>
  )
}

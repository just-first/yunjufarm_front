'use client'

import { useState } from 'react'
import { trackingUrl } from '@/lib/shop/tracking.js'

// 송장 한 줄: [택배사에서 보기] 링크 + [배송 상황] 버튼(택배사 기록을 시간순으로 펼침).
// onDelivered: 이번 조회로 주문이 배송 완료로 바뀌었을 때 부르는 함수(주문 상태 새로 읽기).
// 택배 조회 키가 없으면 버튼을 눌렀을 때 택배사 화면으로 안내합니다. (/api/tracking, docs/delivery-tracking.md)

const timeLabel = (iso) => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' })
}

export default function TrackingInfo({ carrier, trackingNo, onDelivered }) {
  const url = trackingUrl(carrier, trackingNo)
  const [state, setState] = useState(null) // null | 'loading' | { ... }

  if (!url) return null

  async function toggle() {
    if (state && state !== 'loading') return setState(null)
    setState('loading')
    try {
      const res = await fetch(`/api/tracking?carrier=${encodeURIComponent(carrier ?? '')}&no=${encodeURIComponent(trackingNo)}`)
      const json = await res.json()
      setState(res.ok ? json : { error: json.error ?? '불러오지 못했어요.' })
      // 이번 조회로 주문이 '배송 완료'로 바뀌었으면 화면의 주문 상태도 다시 읽게 합니다.
      if (res.ok && json.changed) onDelivered?.()
    } catch {
      setState({ error: '불러오지 못했어요. 잠시 후 다시 눌러 주세요.' })
    }
  }

  const open = state && state !== 'loading'
  return (
    <>
      <a className="mk-track-link" href={url} target="_blank" rel="noreferrer">
        택배사에서 보기
      </a>
      <button type="button" className="mk-track-link" onClick={toggle} aria-expanded={Boolean(open)} disabled={state === 'loading'}>
        {state === 'loading' ? '불러오는 중…' : open ? '접기' : '배송 상황'}
      </button>
      {open && (
        <div className="mk-trackinfo" role="region" aria-label="배송 상황">
          {state.error ? (
            <p className="mk-trackinfo__note">{state.error}</p>
          ) : state.enabled === false ? (
            <p className="mk-trackinfo__note">‘택배사에서 보기’를 누르면 택배사 화면에서 배송 상황을 볼 수 있어요.</p>
          ) : (
            <>
              <p className="mk-trackinfo__now">
                지금: <strong>{state.delivered ? '배달 완료' : state.status || '확인 중'}</strong>
              </p>
              {state.events?.length ? (
                <ol className="mk-trackinfo__list">
                  {state.events.map((e, i) => (
                    <li key={`${e.time}-${i}`} className={i === 0 ? 'is-now' : undefined}>
                      <time dateTime={e.time}>{timeLabel(e.time)}</time>
                      <span>
                        {e.status}
                        {e.location && ` · ${e.location}`}
                      </span>
                      {e.description && e.description !== e.status && <small>{e.description}</small>}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mk-trackinfo__note">아직 택배사 기록이 없어요. 보통 발송한 날 저녁이나 다음 날부터 보여요.</p>
              )}
            </>
          )}
        </div>
      )}
    </>
  )
}

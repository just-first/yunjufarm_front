'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { isGif } from '@/lib/content/media.js'

// 홈 맨 위 큰 화면(한 장). 관리자 메인 배너 첫 장의 영상(없으면 사진)을 틀에 채우고,
// 제목·설명·버튼은 틀 아래쪽의 단색 상자에 둡니다(사진 위에 글을 바로 얹지 않아 늘 읽힙니다).
// 나머지 배너·오늘의 추천은 페이지가 바로 아래 '이번 주 장터 소식'에 카드로 보여 줍니다(넘김 없음).
// 영상은 소리 없이 반복 재생하고, 오른쪽 아래 버튼으로 멈출 수 있습니다. 데이터 절약 모드면 사진만 보여 줍니다.

const subscribe = () => () => {}
const canMove = () => !navigator.connection?.saveData
const useCanMove = () => useSyncExternalStore(subscribe, canMove, () => false)

function Action({ href, className, children }) {
  if (href.startsWith('/') || href.startsWith('#')) {
    return (
      <Link href={href} className={className}>
        {children}
      </Link>
    )
  }
  return (
    <a href={href} className={className} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}

export default function HomeHero({ title, lead, media, primary, secondary }) {
  const ref = useRef(null)
  const moving = useCanMove()
  const [playing, setPlaying] = useState(true)
  const video = media.video && !isGif(media.video) ? media.video : null
  const gif = media.video && isGif(media.video) ? media.video : null

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (playing && moving) el.play().catch(() => {}) // 자동 재생이 막혀도 대표 사진이 보입니다.
    else el.pause()
  }, [playing, moving])

  return (
    <section className="mk hm hm-hero" data-enter aria-labelledby="hm-hero-h">
      <div className="container">
        <div className="hm-hero__frame">
          {video ? (
            <video
              ref={ref}
              className="hm-hero__media"
              src={video}
              poster={media.image}
              muted
              loop
              playsInline
              preload={moving ? 'auto' : 'none'}
              aria-hidden="true"
            />
          ) : (
            <img
              className="hm-hero__media"
              src={gif && moving && playing ? gif : media.image}
              alt={media.alt ?? ''}
              fetchPriority="high"
            />
          )}

          <div className="hm-hero__box">
            <h1 id="hm-hero-h">{title}</h1>
            {lead && <p className="hm-hero__lead">{lead}</p>}
            <div className="hm-btns">
              <Action href={primary.href} className="hm-btn hm-btn--primary">
                {primary.label}
              </Action>
              {secondary && (
                <Action href={secondary.href} className="hm-btn hm-btn--secondary">
                  {secondary.label}
                </Action>
              )}
            </div>
          </div>

          {(video || gif) && (
            <button
              type="button"
              className="hm-hero__toggle"
              aria-pressed={!playing}
              aria-label={playing ? '배경 영상 멈추기' : '배경 영상 다시 재생'}
              onClick={() => setPlaying((p) => !p)}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                {playing ? <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /> : <path d="M8 5v14l11-7z" />}
              </svg>
            </button>
          )}
        </div>
      </div>
    </section>
  )
}

'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { isGif } from '@/lib/content/media.js'
import { openChat } from './chat.js'

const INTERVAL = 5000
const MAX_VIDEO_INTERVAL = 20000 // 영상 배너는 영상 길이만큼 보여 주되, 너무 길면 이만큼에서 넘깁니다.

// 움직임 줄이기를 켰거나 데이터 절약 모드면 영상·GIF 대신 대표 사진만 보여 줍니다.
// 서버 화면과 첫 그리기에서는 사진부터 보이고, 브라우저에서 확인한 뒤 움직입니다.
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'
const subscribeMotion = (onChange) => {
  const query = window.matchMedia(REDUCED_MOTION)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}
const canMove = () => !window.matchMedia(REDUCED_MOTION).matches && !navigator.connection?.saveData
const useCanMove = () => useSyncExternalStore(subscribeMotion, canMove, () => false)

// 홈 맨 위 큰 화면. 5초마다 다음 장으로 넘어가고, 마우스를 올리거나 일시정지를 누르면 멈춥니다.
// 움직임 줄이기를 켠 사용자에게는 자동으로 넘기지 않습니다.
// 영상 배너는 보이는 장일 때만 재생하고, 일시정지를 누르면 영상도 멈춥니다.
export default function HeroSlider({ slides }) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [durations, setDurations] = useState({}) // 영상 배너 장 번호 → 보여 줄 시간(ms)

  useEffect(() => {
    if (paused || hovered || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setTimeout(() => setIndex((i) => (i + 1) % slides.length), durations[index] ?? INTERVAL)
    return () => clearTimeout(timer)
  }, [index, paused, hovered, slides.length, durations])

  const go = (i) => setIndex((i + slides.length) % slides.length)

  return (
    <section
      className="mk-hero__frame mk-slider"
      aria-roledescription="carousel"
      aria-label="오늘의 윤주"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
    >
      {slides.map((s, i) => (
        <div
          key={s.key ?? s.kind}
          className={`mk-slide mk-slide--${s.kind} ${s.kind === 'banner' ? 'mk-slide--photo' : ''} ${i === index ? 'is-active' : ''}`}
          role="group"
          aria-roledescription="slide"
          aria-label={`${i + 1} / ${slides.length}`}
          aria-hidden={i !== index}
          inert={i !== index}
        >
          <Slide
            slide={s}
            active={i === index}
            playing={i === index && !paused}
            onDuration={(ms) => setDurations((d) => (d[i] === ms ? d : { ...d, [i]: ms }))}
          />
        </div>
      ))}

      {/* 오른쪽 아래: 멈춤 버튼 · 쪽수 */}
      <div className="mk-slider__controls">
        <button type="button" className="mk-slider__pause" aria-label={paused ? '자동 넘김 다시 시작' : '자동 넘김 멈추기'} onClick={() => setPaused(!paused)}>
          <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
            {paused ? <path d="M8 5v14l11-7z" /> : <path d="M8 5h3v14H8zM13 5h3v14h-3z" />}
          </svg>
        </button>
        <div className="mk-slider__pill">
          <button type="button" aria-label="이전 화면" onClick={() => go(index - 1)}>
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
          <span className="mk-slider__count" aria-hidden="true">
            <b>{index + 1}</b>
            <i />
            {slides.length}
          </span>
          <button type="button" aria-label="다음 화면" onClick={() => go(index + 1)}>
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        </div>
      </div>
    </section>
  )
}

// 관리자 메인 배너의 링크. 사이트 안 주소(/...)는 화면 이동만, 바깥 주소는 새 탭으로 엽니다.
function BannerLink({ href, children }) {
  if (href.startsWith('/')) {
    return (
      <Link href={href} className="mk-btn mk-btn--white">
        {children}
      </Link>
    )
  }
  return (
    <a href={href} className="mk-btn mk-btn--white" target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}

// 배너 영상·GIF. 처음과 멈췄을 때·움직임 줄이기 사용자에게는 대표 사진(banner.image)이 보입니다.
// 보이지 않는 장의 영상은 받지 않아서(preload none) 메인 첫 화면이 무거워지지 않습니다.
function BannerMedia({ banner, active, playing, onDuration }) {
  const ref = useRef(null)
  const moving = useCanMove() // 영상·GIF를 움직여도 되는 손님인지

  useEffect(() => {
    const video = ref.current
    if (!video) return
    if (playing && moving) video.play().catch(() => {}) // 자동 재생이 막혀도 대표 사진이 보이니 그대로 둡니다.
    else video.pause()
  }, [playing, moving])

  if (!banner.video || isGif(banner.video)) {
    // GIF는 멈출 수 없어서, 멈춘 동안에는 대표 사진으로 바꿔 보여 줍니다.
    const src = banner.video && moving && playing ? banner.video : banner.image
    return <img className="mk-hero__video mk-intro__photo" src={src} alt="" />
  }
  return (
    <video
      ref={ref}
      className="mk-hero__video mk-intro__photo"
      src={banner.video}
      poster={banner.image}
      muted
      loop
      playsInline
      preload={active && moving ? 'auto' : 'none'}
      aria-hidden="true"
      onLoadedMetadata={(e) => {
        const ms = e.currentTarget.duration * 1000
        if (Number.isFinite(ms)) onDuration(Math.min(Math.max(ms, INTERVAL), MAX_VIDEO_INTERVAL))
      }}
    />
  )
}

function Slide({ slide, active, playing, onDuration }) {
  // 관리자 메인 배너: 사진(또는 영상) 전체 + 왼쪽 흰 글자. 제목은 굵게, 부제목은 그 아래.
  if (slide.kind === 'banner') {
    const { banner } = slide
    return (
      <>
        <BannerMedia banner={banner} active={active} playing={playing} onDuration={onDuration} />
        <div className="mk-intro">
          <h2>{banner.title}</h2>
          {banner.subtitle && <p>{banner.subtitle}</p>}
          {banner.link && (
            <div className="mk-hero__actions">
              <BannerLink href={banner.link}>자세히 보기</BannerLink>
            </div>
          )}
        </div>
      </>
    )
  }

  // 오늘의 추천 상품·레시피 장: 왼쪽 글, 오른쪽 상품 사진(잘리지 않게 전체, 남는 칸은 같은 사진을 흐리게)
  const { product } = slide
  const pick = slide.kind === 'pick'
  const photo = slide.photo ?? product.image
  return (
    <div className="mk-slide__split">
      <div className="mk-slide__text">
        <p className="mk-slide__tag">{pick ? '오늘의 추천 상품' : '오늘의 추천 레시피'}</p>
        <h2>{pick ? product.name : slide.dish}</h2>
        <p>{pick ? product.summary : `재료는 제철 ${product.name}`}</p>
        <p className="mk-slide__meta">
          {pick ? (
            <>
              <strong>{slide.price}</strong> / {product.unit} · {slide.seller}
            </>
          ) : (
            `재료 · ${product.name} (${slide.seller})`
          )}
        </p>
        <div className="mk-hero__actions">
          <Link href={`/products/${product.id}`} className="mk-btn mk-btn--green">
            {pick ? '상품 보러 가기' : '재료 담으러 가기'}
          </Link>
          {!pick && (
            <button type="button" className="mk-btn mk-btn--outline" onClick={openChat}>
              상추봇에게 레시피 묻기
            </button>
          )}
        </div>
      </div>
      <div className="mk-slide__media">
        <img className="mk-slide__backdrop" src={photo} alt="" aria-hidden="true" />
        <img
          className="mk-slide__photo"
          src={photo}
          alt={slide.photo ? slide.dish : pick ? product.name : `${slide.dish} 재료 ${product.name}`}
        />
      </div>
    </div>
  )
}

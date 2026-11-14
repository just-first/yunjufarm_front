'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { openChat } from './chat.js'

const INTERVAL = 5000

// 홈 맨 위 큰 화면. 5초마다 다음 장으로 넘어가고, 마우스를 올리거나 일시정지를 누르면 멈춥니다.
// 움직임 줄이기를 켠 사용자에게는 자동으로 넘기지 않습니다.
export default function HeroSlider({ slides }) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [hovered, setHovered] = useState(false)

  useEffect(() => {
    if (paused || hovered || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setTimeout(() => setIndex((i) => (i + 1) % slides.length), INTERVAL)
    return () => clearTimeout(timer)
  }, [index, paused, hovered, slides.length])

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
          className={`mk-slide mk-slide--${s.kind} ${i === index ? 'is-active' : ''}`}
          role="group"
          aria-roledescription="slide"
          aria-label={`${i + 1} / ${slides.length}`}
          aria-hidden={i !== index}
          inert={i !== index}
        >
          <Slide slide={s} />
        </div>
      ))}

      {/* 양옆 이전/다음 버튼은 마우스를 올리면 보입니다. */}
      <button type="button" className="mk-slider__arrow mk-slider__arrow--prev" aria-label="이전 화면" onClick={() => go(index - 1)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m15 18-6-6 6-6" />
        </svg>
      </button>
      <button type="button" className="mk-slider__arrow mk-slider__arrow--next" aria-label="다음 화면" onClick={() => go(index + 1)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m9 18 6-6-6-6" />
        </svg>
      </button>

      {/* 오른쪽 아래: 멈춤 버튼 · 쪽수 */}
      <div className="mk-slider__controls">
        <button type="button" className="mk-slider__pause" aria-label={paused ? '자동 넘김 다시 시작' : '자동 넘김 멈추기'} onClick={() => setPaused(!paused)}>
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            {paused ? <path d="M8 5v14l11-7z" /> : <path d="M8 5h3v14H8zM13 5h3v14h-3z" />}
          </svg>
        </button>
        <span className="mk-slider__count" aria-hidden="true">
          <b>{index + 1}</b>
          <i />
          {slides.length}
        </span>
      </div>
    </section>
  )
}

// 관리자 메인 배너의 링크. 사이트 안 주소(/...)는 화면 이동만, 바깥 주소는 새 탭으로 엽니다.
function BannerLink({ href, children }) {
  if (href.startsWith('/')) {
    return (
      <Link href={href} className="mk-btn mk-btn--lime">
        {children}
      </Link>
    )
  }
  return (
    <a href={href} className="mk-btn mk-btn--lime" target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}

function Slide({ slide }) {
  if (slide.kind === 'banner') {
    const { banner } = slide
    return (
      <>
        <img className="mk-hero__video" src={banner.image} alt="" />
        <div className="mk-hero__text">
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

  // 소개 장: 화면 폭 전체 사진 위 왼쪽에 글. 사진 왼쪽을 밝게 덮어 글자가 읽히게 합니다.
  if (slide.kind === 'intro') {
    return (
      <>
        <img className="mk-hero__video mk-intro__photo" src="/images/pear.jpg" alt="" />
        <div className="mk-intro">
          <h2>
            <span className="mk-intro__light">천안 농부가 오늘 딴</span>
            <br />
            그대로 보내요
          </h2>
          <p>
            생산자가 직접 올린 상품을
            <br />
            산지·수확 시기와 함께 확인하세요.
          </p>
          <div className="mk-hero__actions">
            <Link href="/products" className="mk-btn mk-btn--green">
              상품 보러 가기
            </Link>
          </div>
        </div>
      </>
    )
  }

  const { product } = slide
  return (
    <div className="mk-slide__split">
      <div className="mk-slide__text">
        <span className="mk-pill mk-pill--lime">{slide.kind === 'pick' ? '오늘의 추천 상품' : '오늘의 추천 레시피'}</span>
        {slide.kind === 'pick' ? (
          <>
            <h2>{product.name}</h2>
            <p>{product.summary}</p>
            <p className="mk-slide__meta">
              {slide.seller} · {slide.price} / {product.unit}
            </p>
            <div className="mk-hero__actions">
              <Link href={`/products/${product.id}`} className="mk-btn mk-btn--lime">
                상품 보러 가기
              </Link>
            </div>
          </>
        ) : (
          <>
            <h2>{slide.dish}</h2>
            <p>제철 {product.name}(으)로 만들어 보세요.</p>
            <p className="mk-slide__meta">
              재료 · {product.name} ({slide.seller})
            </p>
            <div className="mk-hero__actions">
              <Link href={`/products/${product.id}`} className="mk-btn mk-btn--lime">
                재료 담으러 가기
              </Link>
              <button type="button" className="mk-btn mk-btn--ghost" onClick={openChat}>
                상추봇에게 레시피 묻기
              </button>
            </div>
          </>
        )}
      </div>
      {/* 사진이 잘리지 않게 전체를 보여주고, 남는 칸은 같은 사진을 흐리게 깔아 채웁니다. */}
      <div className="mk-slide__media">
        <img className="mk-slide__backdrop" src={slide.photo ?? product.image} alt="" aria-hidden="true" />
        <img
          className="mk-slide__photo"
          src={slide.photo ?? product.image}
          alt={slide.photo ? slide.dish : slide.kind === 'pick' ? product.name : `${slide.dish} 재료 ${product.name}`}
        />
      </div>
    </div>
  )
}

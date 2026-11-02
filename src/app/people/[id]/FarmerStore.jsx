'use client'

import { useState } from 'react'
import { openChat } from '@/components/chat.js'
import MarketCard from '@/components/MarketCard.jsx'

const TABS = ['상품', '농장 이야기', '묻고 답하기']

export default function FarmerStore({ farmer, items }) {
  const [tab, setTab] = useState(TABS[0])
  // 단골 맺기는 저장 기능이 붙기 전까지 이 화면 안에서만 유지됩니다.
  const [following, setFollowing] = useState(false)

  return (
    <div className="mk">
      <div className="mk-store__cover">{farmer.image && <img src={farmer.image} alt="" />}</div>

      <div className="mk-wrap">
        <section className="mk-store__profile">
          <div className="mk-store__avatar" aria-hidden="true">
            {farmer.name[0]}
          </div>
          <div className="mk-store__info">
            <div className="mk-store__title">
              <h1>{farmer.name}</h1>
              <span className="mk-pill mk-pill--tint">윤주 확인 생산자</span>
            </div>
            <p className="mk-store__meta">
              {[farmer.region, farmer.years && `${farmer.years}년째 농사`, `상품 ${items.length}개`].filter(Boolean).join(' · ')}
            </p>
            {farmer.quote && <p className="mk-store__quote">“{farmer.quote}”</p>}
          </div>
          <div className="mk-store__actions">
            <button
              type="button"
              className={`mk-btn ${following ? 'mk-btn--dark' : 'mk-btn--lime'}`}
              aria-pressed={following}
              onClick={() => setFollowing(!following)}
            >
              {following ? '단골 농부 ✓' : '단골 맺기'}
            </button>
            <button type="button" className="mk-btn mk-btn--outline" onClick={openChat}>
              농부에게 묻기
            </button>
          </div>
        </section>

        <div className="mk-tabs" role="tablist">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              id={`tab-${t}`}
              aria-selected={tab === t}
              aria-controls="store-panel"
              className="mk-tab"
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
        </div>

        <div id="store-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="mk-tabpanel">
          {tab === '상품' &&
            (items.length > 0 ? (
              <div className="mk-grid">
                {items.map(({ product, soldOut }) => (
                  <MarketCard key={product.id} product={product} badge={product.unit} soldOut={soldOut} />
                ))}
              </div>
            ) : (
              <p className="mk-empty">등록된 상품이 없습니다.</p>
            ))}

          {tab === '농장 이야기' && (
            <div className="mk-story">
              {farmer.image && <img src={farmer.image} alt={`${farmer.name}의 농장`} />}
              <div>
                <h2>농부가 직접 쓴 이야기</h2>
                {farmer.quote && <p>{farmer.quote}</p>}
                {/* 생산자 센터 > 판매자 정보 > 농가 소개에서 쓴 글 */}
                {farmer.story?.map((p) => (
                  <p key={p}>{p}</p>
                ))}
                {!farmer.quote && !farmer.story?.length && <p>아직 농장 이야기를 쓰지 않았어요.</p>}
              </div>
            </div>
          )}

          {tab === '묻고 답하기' && (
            <div>
              <div className="mk-note">
                <p>
                  <strong>보관법이나 배송이 궁금하신가요?</strong>
                </p>
                <p>상추봇이 상품 정보를 보고 먼저 답해 드리고, 필요하면 농부에게 전달해요.</p>
              </div>
              <button type="button" className="mk-btn mk-btn--green" style={{ marginTop: 16 }} onClick={openChat}>
                질문하기
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

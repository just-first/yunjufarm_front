'use client'

import { useState } from 'react'
import Link from 'next/link'
import { formatPrice } from '@/data/products.js'
import MarketCard from '@/components/MarketCard.jsx'

const UNITS = ['1kg', '3kg', '5kg', '7.5kg', '10개']
const MENU = ['상품 올리기', '판매 중인 상품', '주문 확인', '내 상점 꾸미기', '정산 내역']
const SAMPLE_PHOTO = '/images/pear.jpg'

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const toPrice = (text) => Number(String(text).replace(/[^0-9]/g, '')) || 0

const EMPTY = { name: '', price: '', unit: '5kg', stock: 10, harvest: today(), intro: '', storage: '' }

export default function SellerStudio({ farmer, initialItems }) {
  const [form, setForm] = useState(EMPTY)
  const [moreOpen, setMoreOpen] = useState(false)
  const [tried, setTried] = useState(false)
  const [doneName, setDoneName] = useState(null)
  // 서버 저장이 붙기 전까지 새로고침하면 처음 목록으로 돌아갑니다.
  const [items, setItems] = useState(initialItems)

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const price = toPrice(form.price)
  const nameError = tried && !form.name.trim()
  const priceError = tried && price <= 0

  const submit = (e) => {
    e.preventDefault()
    setTried(true)
    if (!form.name.trim() || price <= 0) return
    const name = `${form.name.trim()} ${form.unit}`
    setItems([{ id: `new-${Date.now()}`, name, price, image: SAMPLE_PHOTO, stock: form.stock }, ...items])
    setDoneName(name)
    setForm(EMPTY)
    setTried(false)
    setMoreOpen(false)
  }

  const toggleSoldOut = (id) =>
    setItems(items.map((it) => (it.id === id ? { ...it, stock: it.stock === 0 ? 10 : 0 } : it)))

  const [, month, day] = form.harvest ? form.harvest.split('-') : []
  const preview = {
    id: 'preview',
    name: form.name.trim() || '상품 이름',
    unit: form.unit,
    price,
    image: SAMPLE_PHOTO,
    summary: form.intro.trim() || '한 줄 자랑이 여기에 보여요',
  }

  return (
    <div className="mk mk-studio">
      <div className="mk-studio__bar">
        <div className="mk-wrap">
          <strong>윤주(주)농업회사법인 · 생산자 센터</strong>
          <span>
            {farmer.name} 님 · <Link href={`/people/${farmer.id}`}>내 상점 보기 →</Link>
          </span>
        </div>
      </div>

      <div className="mk-wrap mk-studio__layout">
        <nav className="mk-studio__menu" aria-label="생산자 메뉴">
          {MENU.map((m, i) => (
            <a key={m} href="#" aria-current={i === 0 ? 'page' : undefined}>
              {m}
            </a>
          ))}
        </nav>

        <div className="mk-studio__main">
          <p className="mk-mock">
            미리보기 화면입니다. 아직 서버에 저장되지 않아 새로고침하면 처음 상태로 돌아가요.
          </p>

          {doneName && (
            <div className="mk-done" role="status">
              <span className="mk-done__check" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m5 12 5 5L20 7" />
                </svg>
              </span>
              <div className="mk-done__text">
                <strong>판매를 시작했어요!</strong>
                <p>‘{doneName}’이(가) 아래 판매 중인 상품 맨 위에 추가됐어요.</p>
              </div>
              <button type="button" className="mk-btn mk-btn--outline" onClick={() => setDoneName(null)}>
                닫기
              </button>
            </div>
          )}

          <div className="mk-studio__row">
            <form className="mk-panel mk-form" onSubmit={submit} noValidate>
              <div>
                <h1>새 상품 올리기</h1>
                <p className="mk-form__hint">
                  <span className="mk-req">*</span> 표시만 채우면 바로 판매할 수 있어요.
                </p>
              </div>

              <div className="mk-field">
                <span className="mk-field__label">
                  상품 사진 <span className="mk-req">*</span>
                </span>
                <div className="mk-photos">
                  <img src={SAMPLE_PHOTO} alt="올린 사진" />
                  <button type="button" className="mk-photo-add">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                      <circle cx="12" cy="13" r="3.5" />
                    </svg>
                    사진 찍기
                  </button>
                </div>
              </div>

              <div className="mk-field">
                <label htmlFor="sell-name">
                  상품 이름 <span className="mk-req">*</span>
                </label>
                <input
                  id="sell-name"
                  value={form.name}
                  onChange={set('name')}
                  placeholder="예) 성환 배"
                  aria-invalid={nameError}
                  aria-describedby={nameError ? 'sell-name-error' : undefined}
                />
                {nameError && (
                  <span id="sell-name-error" className="mk-field__error">
                    상품 이름을 적어 주세요.
                  </span>
                )}
              </div>

              <div className="mk-field">
                <span className="mk-field__label" id="sell-unit">
                  한 상자 무게·개수 <span className="mk-req">*</span>
                </span>
                <div className="mk-choices" role="group" aria-labelledby="sell-unit">
                  {UNITS.map((u) => (
                    <button key={u} type="button" className="mk-choice" aria-pressed={form.unit === u} onClick={() => setForm({ ...form, unit: u })}>
                      {u}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mk-field__pair">
                <div className="mk-field">
                  <label htmlFor="sell-price">
                    가격 (원) <span className="mk-req">*</span>
                  </label>
                  <input
                    id="sell-price"
                    inputMode="numeric"
                    value={form.price}
                    onChange={set('price')}
                    placeholder="예) 39000"
                    aria-invalid={priceError}
                    aria-describedby={priceError ? 'sell-price-error' : undefined}
                  />
                  {priceError && (
                    <span id="sell-price-error" className="mk-field__error">
                      가격을 숫자로 적어 주세요.
                    </span>
                  )}
                </div>
                <div className="mk-field">
                  <span className="mk-field__label" id="sell-stock">
                    팔 수 있는 수량 <span className="mk-req">*</span>
                  </span>
                  <div className="mk-stepper" role="group" aria-labelledby="sell-stock">
                    <button type="button" aria-label="수량 하나 줄이기" onClick={() => setForm({ ...form, stock: Math.max(0, form.stock - 1) })}>
                      −
                    </button>
                    <output aria-live="polite">{form.stock}상자</output>
                    <button type="button" aria-label="수량 하나 늘리기" onClick={() => setForm({ ...form, stock: form.stock + 1 })}>
                      +
                    </button>
                  </div>
                </div>
              </div>

              <div className="mk-field">
                <label htmlFor="sell-harvest">수확일</label>
                <input id="sell-harvest" type="date" value={form.harvest} onChange={set('harvest')} />
              </div>

              <div className="mk-field">
                <label htmlFor="sell-intro">한 줄 자랑</label>
                <input id="sell-intro" value={form.intro} onChange={set('intro')} placeholder="예) 봉지 씌워 키워 껍질이 깨끗해요" />
              </div>

              <button type="button" className="mk-link-btn" aria-expanded={moreOpen} onClick={() => setMoreOpen(!moreOpen)}>
                {moreOpen ? '− 보관법 접기' : '+ 보관법도 적기 (선택)'}
              </button>
              {moreOpen && (
                <div className="mk-field">
                  <label htmlFor="sell-storage">보관법</label>
                  <textarea id="sell-storage" rows={3} value={form.storage} onChange={set('storage')} placeholder="예) 신문지에 싸서 냉장 보관하면 오래가요" />
                </div>
              )}

              <button type="submit" className="mk-btn mk-btn--green mk-submit">
                판매 시작하기
              </button>
            </form>

            <aside className="mk-preview" aria-label="구매자 화면 미리보기">
              <span className="mk-preview__label">구매자에게 이렇게 보여요</span>
              <MarketCard product={preview} farmer={farmer} badge={month ? `수확 ${month}.${day}` : null} href={null} />
            </aside>
          </div>

          <section className="mk-panel">
            <h2>판매 중인 상품</h2>
            <p className="mk-form__hint">다 팔리면 ‘품절로 바꾸기’만 누르세요.</p>
            <ul className="mk-mine">
              {items.map((it) => {
                const soldOut = it.stock === 0
                return (
                  <li key={it.id}>
                    <img src={it.image} alt="" />
                    <span className="mk-mine__info">
                      <strong>{it.name}</strong>
                      <span>
                        {formatPrice(it.price)} · {soldOut ? '품절' : `판매 중 · ${it.stock}상자`}
                      </span>
                    </span>
                    <button type="button" className={`mk-btn ${soldOut ? 'mk-btn--lime' : 'mk-btn--dark'}`} onClick={() => toggleSoldOut(it.id)}>
                      {soldOut ? '다시 팔기' : '품절로 바꾸기'}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        </div>
      </div>
    </div>
  )
}

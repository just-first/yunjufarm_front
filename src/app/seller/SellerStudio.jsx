'use client'

import { useState } from 'react'
import Link from 'next/link'
import { formatPrice } from '@/data/products.js'
import MarketCard from '@/components/MarketCard.jsx'
import {
  CATEGORIES,
  UNITS,
  emptyValues,
  legalFields,
  missingLegal,
} from './productForm.js'

const MENU = ['상품 올리기', '판매 중인 상품', '주문 확인', '내 상점 꾸미기', '정산 내역']
const SAMPLE_PHOTO = '/images/pear.jpg'

const toPrice = (text) => Number(String(text).replace(/[^0-9]/g, '')) || 0

export default function SellerStudio({ farmer, initialItems }) {
  const [form, setForm] = useState(emptyValues)
  const [legal, setLegal] = useState({})
  const [legalOpen, setLegalOpen] = useState(false)
  const [tried, setTried] = useState(false)
  const [done, setDone] = useState(null)
  // 서버 저장이 붙기 전까지 새로고침하면 처음 목록으로 돌아갑니다.
  const [items, setItems] = useState(initialItems)

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const setLegalValue = (key) => (e) => setLegal({ ...legal, [key]: e.target.value })

  const price = toPrice(form.price)
  const nameError = tried && !form.name.trim()
  const priceError = tried && price <= 0

  const fields = legalFields(form.category)
  const missing = missingLegal(form.category, legal)
  const canPublish = !missing.length && form.name.trim() && price > 0

  // 저장(작성 중)과 판매 시작을 나눕니다.
  // 법정 표시 항목을 한 번에 다 적기는 어려우므로, 먼저 저장해 두고 나중에 채웁니다.
  const save = (publish) => (e) => {
    e.preventDefault()
    setTried(true)
    if (!form.name.trim() || price <= 0) return
    if (publish && missing.length) {
      setLegalOpen(true)
      return
    }

    const name = `${form.name.trim()} ${form.unit}`
    setItems([
      {
        id: `new-${Date.now()}`,
        name,
        price,
        image: SAMPLE_PHOTO,
        stock: publish ? form.stock : 0,
        status: publish ? 'active' : 'draft',
      },
      ...items,
    ])
    setDone({ name, published: publish })
    setForm(emptyValues())
    setLegal({})
    setTried(false)
    setLegalOpen(false)
  }

  const toggleSoldOut = (id) =>
    setItems(items.map((it) => (it.id === id ? { ...it, stock: it.stock === 0 ? 10 : 0 } : it)))

  const category = CATEGORIES.find((c) => c.value === form.category)
  const preview = {
    id: 'preview',
    name: form.name.trim() || '상품 이름',
    unit: form.unit,
    price,
    image: SAMPLE_PHOTO,
    summary: form.seller_note.trim() || '소개 문구는 적어 주신 메모로 만들어 드려요',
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

          {done && (
            <div className="mk-done" role="status">
              <span className="mk-done__check" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m5 12 5 5L20 7" />
                </svg>
              </span>
              <div className="mk-done__text">
                <strong>{done.published ? '판매를 시작했어요!' : '작성 중으로 저장했어요'}</strong>
                <p>
                  {done.published
                    ? `‘${done.name}’이(가) 아래 판매 중인 상품 맨 위에 추가됐어요.`
                    : `‘${done.name}’은(는) 아직 손님에게 보이지 않아요. 남은 항목을 채우면 판매를 시작할 수 있어요.`}
                </p>
              </div>
              <button type="button" className="mk-btn mk-btn--outline" onClick={() => setDone(null)}>
                닫기
              </button>
            </div>
          )}

          <div className="mk-studio__row">
            <form className="mk-panel mk-form" onSubmit={save(true)} noValidate>
              <div>
                <h1>새 상품 올리기</h1>
                <p className="mk-form__hint">
                  <span className="mk-req">*</span> 표시를 채우면 저장할 수 있어요.
                  판매를 시작하려면 아래 ‘판매 전 필수 정보’까지 채워야 해요.
                </p>
              </div>

              <div className="mk-field">
                <span className="mk-field__label" id="sell-category">
                  무엇을 파시나요? <span className="mk-req">*</span>
                </span>
                <div className="mk-choices" role="group" aria-labelledby="sell-category">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      className="mk-choice"
                      aria-pressed={form.category === c.value}
                      onClick={() => setForm({ ...form, category: c.value })}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
                <span className="mk-field__hint">{category?.hint}</span>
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
                <label htmlFor="sell-harvest-note">수확·선별 방식</label>
                <input
                  id="sell-harvest-note"
                  value={form.harvest_note}
                  onChange={set('harvest_note')}
                  placeholder="예) 발송 당일 아침 수확"
                />
              </div>

              {/* 손님에게 보일 소개 문구는 AI가 씁니다. 판매자는 사실만 적습니다.
                  홍보 문구를 그대로 받으면 과장이 그대로 올라가기 때문입니다. */}
              <div className="mk-field">
                <label htmlFor="sell-note">상품 메모</label>
                <textarea
                  id="sell-note"
                  rows={3}
                  value={form.seller_note}
                  onChange={set('seller_note')}
                  placeholder="예) 올해는 비가 적어 당도가 높음. 봉지 씌워 키워 껍질이 깨끗함"
                />
                <span className="mk-field__hint">
                  편하게 적어 주세요. 이 메모로 손님에게 보일 소개 문구를 만들어 드려요.
                </span>
              </div>

              {/* 법정 표시 항목. 비어 있으면 판매를 시작할 수 없습니다. */}
              <button
                type="button"
                className="mk-link-btn"
                aria-expanded={legalOpen}
                onClick={() => setLegalOpen(!legalOpen)}
              >
                {legalOpen ? '− 판매 전 필수 정보 접기' : '+ 판매 전 필수 정보'}
                {missing.length > 0 && ` (${missing.length}개 남음)`}
              </button>

              {legalOpen && (
                <div className="mk-legal">
                  <p className="mk-field__hint">
                    온라인으로 식품을 팔 때 법으로 꼭 보여줘야 하는 정보예요.
                    {form.category === 'base' && ' 가공식품은 적어야 할 것이 조금 더 많아요.'}
                  </p>
                  {fields.map((f) => (
                    <div className="mk-field" key={f.key}>
                      <label htmlFor={`legal-${f.key}`}>
                        {f.label} {f.required && <span className="mk-req">*</span>}
                      </label>
                      {f.choices ? (
                        <div className="mk-choices" role="group" aria-label={f.label}>
                          {f.choices.map((c) => (
                            <button
                              key={c}
                              type="button"
                              className="mk-choice"
                              aria-pressed={legal[f.key] === c}
                              onClick={() => setLegal({ ...legal, [f.key]: c })}
                            >
                              {c}
                            </button>
                          ))}
                        </div>
                      ) : f.textarea ? (
                        <textarea
                          id={`legal-${f.key}`}
                          rows={2}
                          value={legal[f.key] ?? ''}
                          onChange={setLegalValue(f.key)}
                          placeholder={f.placeholder}
                        />
                      ) : (
                        <input
                          id={`legal-${f.key}`}
                          type={f.date ? 'date' : 'text'}
                          inputMode={f.numeric ? 'numeric' : undefined}
                          value={legal[f.key] ?? ''}
                          onChange={setLegalValue(f.key)}
                          placeholder={f.placeholder}
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}

              {tried && missing.length > 0 && (
                <p className="mk-field__error" role="alert">
                  판매를 시작하려면 이 항목이 필요해요: {missing.join(', ')}
                </p>
              )}

              <div className="mk-form__actions">
                <button type="button" className="mk-btn mk-btn--outline" onClick={save(false)}>
                  작성 중으로 저장
                </button>
                <button type="submit" className="mk-btn mk-btn--green mk-submit" disabled={!canPublish}>
                  판매 시작하기
                </button>
              </div>
            </form>

            <aside className="mk-preview" aria-label="구매자 화면 미리보기">
              <span className="mk-preview__label">구매자에게 이렇게 보여요</span>
              <MarketCard product={preview} farmer={farmer} href={null} />
            </aside>
          </div>

          <section className="mk-panel">
            <h2>판매 중인 상품</h2>
            <p className="mk-form__hint">다 팔리면 ‘품절로 바꾸기’만 누르세요.</p>
            <ul className="mk-mine">
              {items.map((it) => {
                const draft = it.status === 'draft'
                const soldOut = !draft && it.stock === 0
                return (
                  <li key={it.id}>
                    <img src={it.image} alt="" />
                    <span className="mk-mine__info">
                      <strong>{it.name}</strong>
                      <span>
                        {formatPrice(it.price)} ·{' '}
                        {draft ? '작성 중 · 손님에게 안 보임' : soldOut ? '품절' : `판매 중 · ${it.stock}상자`}
                      </span>
                    </span>
                    {!draft && (
                      <button type="button" className={`mk-btn ${soldOut ? 'mk-btn--lime' : 'mk-btn--dark'}`} onClick={() => toggleSoldOut(it.id)}>
                        {soldOut ? '다시 팔기' : '품절로 바꾸기'}
                      </button>
                    )}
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

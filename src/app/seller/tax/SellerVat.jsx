'use client'

import { useState } from 'react'
import { VatPeriodSelect } from '@/components/VatPeriod.jsx'
import { formatPrice } from '@/data/products.js'
import { useVatReport, vatSum } from '@/lib/tax/useVatReport.js'
import { lastMonthKey } from '@/lib/tax/vatPeriod.js'
import SellerBar from '../SellerBar.jsx'

// 생산자 센터 → 부가세 자료. 우리 사이트에서 판 금액을 신고서 칸에 맞게 나눠 보여 주고 엑셀로 내려받습니다.
// 본인 주문만 나옵니다. (GET /api/seller/vat · 계산: src/lib/tax/vatReport.js)

const ROW = (label, value, strong) => (
  <div className={strong ? 'mk-summary__total' : undefined}>
    <dt>{label}</dt>
    <dd>{formatPrice(value)}</dd>
  </div>
)

export default function SellerVat() {
  const [period, setPeriod] = useState(lastMonthKey)
  const { data, error, loading } = useVatReport('/api/seller/vat', period)
  const s = data?.summary[0]

  return (
    <div className="mk mk-studio">
      <SellerBar />
      <div className="mk-wrap mk-studio__layout">
        <div className="mk-studio__main">
          <section className="mk-panel">
            <h1 className="mk-panel__title">부가세 자료</h1>
            <div className="mk-field">
              <label className="mk-field__label" htmlFor="vat-period">
                기간
              </label>
              <VatPeriodSelect id="vat-period" value={period} onChange={setPeriod} />
              <p className="mk-field__hint">
                일반과세자는 1기(1~6월)·2기(7~12월)로 신고해요. 월·분기로도 볼 수 있어요.
              </p>
            </div>
            <a className="mk-btn mk-btn--green" href={`/api/seller/vat?period=${period}&format=xlsx`}>
              엑셀로 받기 (주문별 내역 포함)
            </a>
          </section>

          {loading ? (
            <p className="mk-panel">불러오고 있어요…</p>
          ) : error ? (
            <p className="mk-panel">{error}</p>
          ) : !s ? (
            <p className="mk-panel">{data.period.label}에 결제된 주문이 없어요.</p>
          ) : (
            <>
              <section className="mk-panel">
                <h2 className="mk-panel__title">{data.period.label} 판매 금액</h2>
                <dl className="mk-dl">
                  <div>
                    <dt>주문</dt>
                    <dd>{s.orders}건</dd>
                  </div>
                  {ROW('면세 (손질 안 한 농산물 등)', s.taxFree)}
                  {ROW('과세 공급가액', s.taxableSplit.supply)}
                  {ROW('과세 세액 (10%)', s.taxableSplit.vat)}
                  {s.unknown > 0 && ROW('과세·면세 미지정', s.unknown)}
                  {ROW('판매 합계', s.net, true)}
                </dl>
                {s.unknown > 0 && (
                  <p className="mk-shop__hint">
                    미지정은 상품에 과세·면세를 정하지 않은 주문이에요. 상품 수정 화면에서 정해 두면 다음 주문부터 나뉘어요.
                  </p>
                )}
              </section>

              <section className="mk-panel">
                <h2 className="mk-panel__title">결제 수단별 (신고서 칸)</h2>
                <dl className="mk-dl">
                  {ROW('신용카드·간편결제 카드', vatSum(s.byReceipt.card))}
                  {ROW('현금영수증 (소득공제)', vatSum(s.byReceipt.cashIncome))}
                  {ROW('현금영수증 (지출증빙)', vatSum(s.byReceipt.cashExpense))}
                  {ROW('그 밖 (계좌이체 등 영수증 없음)', vatSum(s.byReceipt.other))}
                </dl>
                <p className="mk-shop__hint">
                  결제일 기준이에요. 금액 = 상품 + 배송비 − 환불. 배송비는 같은 주문의 상품을 따라 과세·면세로 나눴어요.
                  신고 전에 세무사와 한 번 확인해 주세요.
                </p>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

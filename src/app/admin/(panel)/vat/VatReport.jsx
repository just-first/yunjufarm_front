'use client'

import { useState } from 'react'
import { VatPeriodSelect } from '@/components/VatPeriod.jsx'
import { useVatReport, vatSum } from '@/lib/tax/useVatReport.js'
import { lastMonthKey } from '@/lib/tax/vatPeriod.js'
import { num, won } from '../_ui/format.js'
import { Empty, PageHead, StatRow, Toolbar } from '../_ui/ui.jsx'

// 관리자 → 부가세 신고 자료. 판매자마다 과세·면세, 카드·현금영수증으로 나눈 판매 금액을 보고 엑셀로 받습니다.
// 계산 기준은 src/lib/tax/vatReport.js 위쪽 설명과 엑셀 '안내' 시트에 있습니다.

export default function VatReport() {
  const [period, setPeriod] = useState(lastMonthKey)
  const { data, error, loading } = useVatReport('/api/admin/vat', period)

  return (
    <>
      <PageHead
        title="부가세 신고 자료"
        desc="판매자별로 과세·면세, 카드·현금영수증으로 나눈 판매 금액입니다. 판매자가 신고할 때 쓰도록 엑셀로 받아 보낼 수 있습니다."
        actions={
          <a className="admin-btn admin-btn--primary" href={`/api/admin/vat?period=${period}&format=xlsx`}>
            엑셀 받기
          </a>
        }
      />

      <section className="admin-panel">
        <Toolbar>
          <label className="admin-field" style={{ margin: 0 }}>
            <span>기간</span>
            <VatPeriodSelect className="admin-input" value={period} onChange={setPeriod} />
          </label>
        </Toolbar>

        {loading ? (
          <Empty>불러오는 중…</Empty>
        ) : error ? (
          <Empty>{error}</Empty>
        ) : (
          <>
            <StatRow
              stats={[
                { label: '주문', value: `${num(data.total.orders)}건` },
                { label: '판매 합계', value: won(data.total.net) },
                { label: '과세 (부가세 포함)', value: won(data.total.taxable) },
                { label: '면세', value: won(data.total.taxFree) },
                {
                  label: '과세·면세 미지정',
                  value: won(data.total.unknown),
                  tone: data.total.unknown > 0 ? 'orange' : undefined,
                  hint: data.total.unknown > 0 ? '상품 관리 → 부가세 미지정에서 정해 주세요' : undefined,
                },
              ]}
            />

            {data.summary.length === 0 ? (
              <Empty>이 기간에 결제된 주문이 없습니다.</Empty>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>상점</th>
                      <th className="admin-table__num">주문</th>
                      <th className="admin-table__num">판매 합계</th>
                      <th className="admin-table__num">과세 공급가액</th>
                      <th className="admin-table__num">과세 세액</th>
                      <th className="admin-table__num">면세</th>
                      <th className="admin-table__num">미지정</th>
                      <th className="admin-table__num">카드</th>
                      <th className="admin-table__num">현금영수증</th>
                      <th className="admin-table__num">그 밖</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.summary.map((s) => (
                      <tr key={s.sellerId}>
                        <td>
                          {s.shopName}
                          <span className="admin-table__sub">{s.bizNumber || '사업자번호 없음'}</span>
                        </td>
                        <td className="admin-table__num">{num(s.orders)}</td>
                        <td className="admin-table__num">{won(s.net)}</td>
                        <td className="admin-table__num">{won(s.taxableSplit.supply)}</td>
                        <td className="admin-table__num">{won(s.taxableSplit.vat)}</td>
                        <td className="admin-table__num">{won(s.taxFree)}</td>
                        <td className="admin-table__num">{won(s.unknown)}</td>
                        <td className="admin-table__num">{won(vatSum(s.byReceipt.card))}</td>
                        <td className="admin-table__num">
                          {won(vatSum(s.byReceipt.cashIncome) + vatSum(s.byReceipt.cashExpense))}
                        </td>
                        <td className="admin-table__num">{won(vatSum(s.byReceipt.other))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="admin-panel__note">
              결제 승인일(한국 시간) 기준 · 금액 = 상품 + 배송비 − 끝난 환불 · 배송비·환불은 과세·면세 상품 비율로 나눔 ·
              환불은 원래 결제한 기간에서 뺌. 신고 전 세무사 확인을 권합니다.
            </p>
          </>
        )}
      </section>
    </>
  )
}


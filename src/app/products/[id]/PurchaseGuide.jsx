'use client'

import { openChat } from '@/components/chat.js'
import { company } from '@/data/company.js'
import { HeadsetIcon, KakaoIcon, PhoneIcon } from '@/components/Icons.jsx'
import { closedDaysLabel, hourLabel } from '@/data/shipping.js'

// 상품 상세 '구매 안내': 주문 진행 단계 · 취소·교환·반품 · 자주 묻는 질문 · 상담 연결.
// 네이버 스마트스토어 상세 하단 구성을 참고했습니다. 문구는 마이페이지 취소·반품 동작과 배송 규칙(rules)에 맞춥니다.

export default function PurchaseGuide({ rules, phone, preview = false }) {
  const closed = closedDaysLabel(rules.shipWeekdays)
  const steps = [
    { title: '주문', sub: `${hourLabel(rules.cutoffHour)} 마감` },
    { title: '수확·선별', sub: '주문 확인 후' },
    { title: '포장·발송', sub: closed ? `${closed} 휴무` : '매일 발송' },
    { title: '도착', sub: `발송 ${rules.transitDays}일 뒤` },
  ]

  const claims = [
    { case: '발송 전 취소', how: '마이페이지에서 바로 취소', fee: '없음' },
    { case: '상품 하자·오배송', how: '수령 후 24시간 안에 사진과 함께 접수', fee: '판매자 부담' },
    { case: '단순 변심', how: '신선식품 특성상 교환·반품 불가', fee: '-' },
  ]

  const faqs = [
    {
      q: '언제 받을 수 있나요?',
      a: `${hourLabel(rules.cutoffHour)} 전 주문은 당일 발송하고, 보통 다음 날 도착합니다.${closed ? ` ${closed}에는 발송하지 않습니다.` : ''}`,
    },
    { q: '주문을 취소하고 싶어요.', a: '발송 전이면 마이페이지 → 주문 내역에서 바로 취소됩니다. 결제한 수단으로 환불되며, 카드는 카드사에 따라 3~7일 걸립니다.' },
    { q: '받은 상품이 상했어요.', a: '수령 후 24시간 안에 상품 사진과 함께 상품 문의나 고객센터로 알려 주세요. 확인 후 교환하거나 환불합니다.' },
    { q: '비회원도 주문할 수 있나요?', a: '네. 주문할 때 정한 비밀번호로 주문조회에서 배송 상황을 확인할 수 있습니다.' },
  ]

  const stop = preview ? (e) => e.preventDefault() : undefined

  return (
    <div className="guide">
      <ol className="guide-steps">
        {steps.map((s, i) => (
          <li key={s.title}>
            <span className="guide-steps__no">{i + 1}</span>
            <strong>{s.title}</strong>
            <small>{s.sub}</small>
          </li>
        ))}
      </ol>

      <div className="guide-block">
        <h3>취소 · 교환 · 반품</h3>
        <table className="guide-table">
          <thead>
            <tr>
              <th scope="col">구분</th>
              <th scope="col">방법</th>
              <th scope="col">배송비</th>
            </tr>
          </thead>
          <tbody>
            {claims.map((c) => (
              <tr key={c.case}>
                <th scope="row">{c.case}</th>
                <td>{c.how}</td>
                <td>{c.fee}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="guide-block">
        <h3>자주 묻는 질문</h3>
        <div className="guide-faq">
          {faqs.map((f) => (
            <details key={f.q}>
              <summary>
                <span className="guide-faq__q">Q</span>
                {f.q}
              </summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </div>

      <div className="guide-contact">
        <div className="guide-contact__text">
          <strong>고객 상담</strong>
          <span>
            {company.hours.weekday} · {company.hours.closed}
          </span>
        </div>
        <div className="guide-contact__actions">
          {company.kakaoChannel && (
            <a className="guide-btn guide-btn--kakao" href={company.kakaoChannel} target="_blank" rel="noreferrer" onClick={stop}>
              <KakaoIcon /> 카카오톡 상담
            </a>
          )}
          <button type="button" className="guide-btn" onClick={preview ? undefined : openChat}>
            <HeadsetIcon /> AI 상담
          </button>
          <a className="guide-btn" href={`tel:${phone}`} onClick={stop}>
            <PhoneIcon /> {phone}
          </a>
        </div>
      </div>
    </div>
  )
}

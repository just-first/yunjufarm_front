// 생산자 센터 첫 화면의 '내 운영 기록'. 숫자와 문구는 서버(src/lib/seller/score.js)가 계산해 넘깁니다.
// 관리자가 참고로 보는 값과 같습니다. 이 점수로 판매가 자동으로 막히지는 않습니다.

const PILL = { good: 'mk-pill mk-pill--tint', ok: 'mk-pill', watch: 'mk-pill mk-pill--warn', none: 'mk-pill' }

export default function SellerScoreCard({ score }) {
  if (!score) return null
  return (
    <section className="mk-panel" aria-labelledby="seller-score-title">
      <h2 className="mk-panel__title mk-score__title" id="seller-score-title">
        내 운영 기록 (최근 {score.days}일) <span className={PILL[score.grade]}>{score.gradeLabel}</span>
      </h2>
      <dl className="mk-dl mk-dl--table">
        <div>
          <dt>주문</dt>
          <dd>{score.text.orders}</dd>
        </div>
        <div>
          <dt>늦게 보낸 주문</dt>
          <dd>{score.text.ship}</dd>
        </div>
        <div>
          <dt>문의 답변</dt>
          <dd>{score.text.reply}</dd>
        </div>
        <div>
          <dt>취소·환불</dt>
          <dd>{score.text.claim}</dd>
        </div>
      </dl>
      <p className="mk-shop__hint">
        발송 요일 마감 시각 전에 결제된 주문은 그날, 이후는 다음 발송일 안에 보내면 제때 보낸 거예요. 문의는 하루 안에 답해 주세요.
        관리자가 참고로 보는 숫자이고, 이 숫자 때문에 판매가 막히지는 않아요.
      </p>
    </section>
  )
}

// 판매 조건: 수수료와 정산을 입점 전에 숫자로 먼저 보여 줍니다. (농가는 수수료율·정산 주기로 판매처를 고릅니다)
// 값은 관리자 → 설정의 판매 수수료율·자동 구매확정 기준일이고, 정산 지급일 규칙은 관리자 정산 만들기와 같습니다.
export default function SellTerms({ rate, autoConfirmDays }) {
  const sample = 100_000
  const fee = Math.round((sample * rate) / 100)
  return (
    <section className="mk-panel mk-terms" aria-labelledby="sell-terms-h">
      <h2 id="sell-terms-h" className="mk-panel__title">
        판매 조건 · 수수료와 정산
      </h2>
      <dl className="mk-terms__list">
        <div>
          <dt>판매 수수료</dt>
          <dd>
            <strong>{rate}%</strong> · 판매 금액(상품+배송비)에서 환불을 뺀 금액 기준
          </dd>
        </div>
        <div>
          <dt>정산 대상</dt>
          <dd>구매 확정된 주문 (손님이 확정하거나, 배송 완료 후 {autoConfirmDays}일이 지나면 자동 확정. 확정 전에는 환불될 수 있어 정산하지 않아요)</dd>
        </div>
        <div>
          <dt>지급일</dt>
          <dd>
            정산 기간이 끝나고 <strong>7일 뒤</strong> 등록한 계좌로 지급
          </dd>
        </div>
        <div>
          <dt>미리 보기</dt>
          <dd>판매자 센터 → 정산 내역에서 다음 정산에 들어갈 금액을 언제든 확인</dd>
        </div>
      </dl>
      <p className="mk-terms__example">
        예) 10만 원어치 팔면 수수료 {fee.toLocaleString('ko-KR')}원을 빼고 <strong>{(sample - fee).toLocaleString('ko-KR')}원</strong>을 받아요.
      </p>
    </section>
  )
}
